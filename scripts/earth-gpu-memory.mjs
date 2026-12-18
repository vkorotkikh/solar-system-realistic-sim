// Workstation benchmarks only. No browser code or extra WebGL contexts.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, openSync, closeSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const helper = fileURLToPath(new URL('./earth-gpu-wsl.py', import.meta.url));
const maxGapMs = 3500; // one-second sampler, allow scheduling jitter

// Keep the descriptor across browser restarts. Queueing is opt-in on shared workstations.
export async function withGpuLock(run, waitSeconds = '0') {
  if (!/^\d{1,5}$/.test(waitSeconds)) throw new Error('--gpu-wait expects 0 to 99999 whole seconds');
  const fd = openSync('/tmp/earth-gpu.lock', 'a');
  try {
    execFileSync('flock', ['--wait', waitSeconds, '3'], { stdio: ['ignore', 'ignore', 'inherit', fd] });
    await run();
  } finally {
    closeSync(fd);
  }
}

export function addReading(cards, line, now = Date.now()) {
  // A blocked card can add a diagnostic line before five perfectly good CSV rows.
  const fields = line.split(',').map(field => field.trim());
  const [key, uuid, address, name, ...sizes] = fields;
  if (fields.length !== 7 || !/^\d+$/.test(key) || !/^GPU-[0-9a-f-]{36}$/i.test(uuid)
    || !/^[0-9a-f]{4,8}:[0-9a-f]{2}:[0-1][0-9a-f]\.[0-7]$/i.test(address)
    || !name || sizes.some(value => !/^\d+$/.test(value))) return;
  const [used, free, total] = sizes.map(Number);
  if (!Number.isSafeInteger(total) || !total || used > total || free > total || used + free > total + 1) return;
  const pci = address.toLowerCase().split(':').slice(1).join(':');
  const row = cards[key] ??= { index: Number(key), uuid, address, pci, name, totalMiB: total,
    initialMiB: used, samples: 0, peakMiB: 0, minFreeMiB: free, firstMs: now, lastMs: now };
  if (row.uuid !== uuid || row.name !== name || row.address !== address || row.totalMiB !== total)
    row.changed = true;
  if (now - row.lastMs > maxGapMs) row.gap = true;
  row.samples++;
  row.lastMs = now;
  row.peakMiB = row.peakUsedMiB = Math.max(row.peakMiB, used);
  row.minFreeMiB = Math.min(row.minFreeMiB, free);
}

function matchesModel(renderer, name) {
  const index = renderer.indexOf(name);
  return index >= 0 && (index + name.length === renderer.length || /^[),/]/.test(renderer.slice(index + name.length)));
}

export function identifyDevice(cards, renderer, checkpoints, now = Date.now(), startMs = now) {
  const all = Object.values(cards);
  let candidates = all;
  let evidence = { method: 'unique-model' };
  if (checkpoints.length) {
    const failure = checkpoints.find(read => read.error);
    if (failure) return { error: failure.error };
    if (checkpoints.length < 2) return { error: 'Incomplete process snapshots' };
    const pid = checkpoints[0].pid;
    const processLocalBytes = [];
    let identity;
    for (const read of checkpoints) {
      if (read.pid !== pid) return { error: 'Chromium GPU process changed' };
      // STATUS_INVALID_PARAMETER is returned here for an adapter without a
      // process entry. Other failures could mask an additional active adapter.
      if (read.adapters.some(row => row.localStatus && row.localStatus !== '0xc000000d'))
        return { error: 'Unexpected DXCore process query status' };
      const active = read.adapters.filter(row => Number.isSafeInteger(row.localBytes) && row.localBytes > 0);
      if (active.length !== 1) return { error: 'Expected one adapter with process-local memory' };
      const card = active[0];
      identity ??= card;
      if (identity.luid !== card.luid || identity.pci !== card.pci) return { error: 'Active adapter changed' };
      processLocalBytes.push(card.localBytes);
    }
    // WSL supplies bus, device and function without a PCI domain. Reject collisions.
    candidates = all.filter(row => row.pci === identity.pci);
    evidence = { method: 'wsl-dxcore', pid, luid: identity.luid, processLocalBytes };
  } else candidates = all.filter(row => matchesModel(renderer, row.name));

  if (candidates.length !== 1) return { error: 'No unique NVIDIA device for the renderer' };
  const device = candidates[0];
  if (!matchesModel(renderer, device.name)) return { error: 'Renderer and PCI device disagree' };
  if (all.some(row => row.changed) || device.gap || device.firstMs - startMs > maxGapMs
    || device.samples < 2 || now - device.lastMs > maxGapMs
    || all.some(row => row !== device && row.uuid === device.uuid))
    return { error: 'Incomplete or inconsistent device telemetry' };
  return { ...evidence, device };
}

// Browser restarts can leave the model string unchanged while moving to a different card.
export function sameBoard(rows) {
  return new Set(rows.map(row => row.attribution.device?.uuid).filter(Boolean)).size <= 1;
}

export function monitorMemory() {
  const startMs = Date.now();
  const devices = {};
  const checkpoints = [];
  const child = spawn('nvidia-smi', ['--query-gpu=index,uuid,pci.bus_id,name,memory.used,memory.free,memory.total',
    '--format=csv,noheader,nounits', '--loop=1'], { stdio: ['ignore', 'pipe', 'ignore'] });
  let stopped = false;
  child.on('error', () => { stopped = true; });
  child.on('exit', () => { stopped = true; });
  createInterface({ input: child.stdout }).on('line', line => addReading(devices, line));
  return {
    devices,
    // Called only between timed intervals. Let the app keep the same live canvas.
    async checkpoint(cdp) {
      if (!existsSync('/dev/dxg')) return;
      try {
        const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
        const gpus = processInfo.filter(p => p.type === 'GPU');
        if (gpus.length !== 1) throw new Error('Expected one Chromium GPU process');
        const pid = gpus[0].id;
        const adapters = JSON.parse(execFileSync('python3', ['-I', helper, String(pid)],
          { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
        checkpoints.push({ pid, adapters });
      } catch (error) {
        checkpoints.push({ error: 'WSL GPU check failed: ' + error.message.slice(0, 300) });
      }
    },
    identify(renderer) {
      return stopped ? { error: 'NVIDIA sampler stopped' } : identifyDevice(devices, renderer, checkpoints, Date.now(), startMs);
    },
    stop: () => child.kill(),
  };
}
