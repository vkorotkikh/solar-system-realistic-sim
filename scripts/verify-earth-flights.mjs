// Optional PR12 hardware benchmark. See docs/earth-flights.md.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, openSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  runs: { type: 'string' }, seconds: { type: 'string' }, strict: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`Usage: node scripts/verify-earth-flights.mjs URL [--runs 5] [--seconds 60] [--strict]
Use a loopback Vite dev server with TERRAIN_DIR including the verified tiles.
Flies north over the Grand Canyon and Everest at 1 km/s in each run.
The default profile repeats both 60-second flights five times in one browser.
Smoke test: --runs 1 --seconds 3. Takes /tmp/earth-gpu.lock internally.
--strict fails on a missed 16.7 ms warm p99, 23 GB device budget or missing
memory measurement. Requires at least five runs of 60 seconds.
JSON lines on stdout. Methodology and limitations in docs/earth-flights.md.`);
  process.exit(0);
}

assert.equal(positionals.length, 1, 'Provide one local Vite URL. See --help');
const url = new URL(positionals[0]);
assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && /^https?:$/.test(url.protocol)
  && !url.username && !url.password, 'Use a loopback HTTP(S) URL without credentials');
assert(!url.searchParams.has('tab') && !['earthLighting', 'earthTerrain', 'earthTiles'].some(key =>
  url.searchParams.get(key) === 'off'), 'Start in the Solar System with lighting, terrain and tiles enabled');
const runs = Number(values.runs ?? 5), seconds = Number(values.seconds ?? 60);
assert(Number.isSafeInteger(runs) && runs >= 1 && Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 120,
  'Provide a positive integer run count and 1–120 whole seconds');
assert(!values.strict || (runs >= 5 && seconds >= 60), '--strict requires five or more runs of at least 60 seconds');
const sites = [
  { name: 'Grand Canyon', lat: 36.15, lon: -112.10, heightKm: 4.5, hour: 19 },
  { name: 'Himalayas', lat: 27.98853, lon: 86.92511, heightKm: 10.5, hour: 6 },
];

function monitorMemory() {
  const devices = {};
  const child = spawn('nvidia-smi', ['--query-gpu=index,name,memory.used,memory.total',
    '--format=csv,noheader,nounits', '--loop=1'], { stdio: ['ignore', 'pipe', 'ignore'] });
  child.on('error', () => {});
  createInterface({ input: child.stdout }).on('line', line => {
    const [index, name, used, total] = line.split(/,\s*/);
    if (!Number.isFinite(+used) || !Number.isFinite(+total)) return;
    const row = devices[index] ??= { name, totalMiB: +total, initialMiB: +used, peakMiB: 0, samples: 0 };
    row.samples++;
    row.peakMiB = Math.max(row.peakMiB, +used);
  });
  return { devices, stop: () => child.kill() };
}

async function browserMemory(cdp) {
  const processes = await cdp.send('SystemInfo.getProcessInfo').catch(() => null);
  let pssKiB = 0, measured = 0;
  for (const { id } of processes?.processInfo ?? []) {
    try {
      const data = readFileSync('/proc/' + id + '/smaps_rollup', 'utf8');
      const value = Number(data.match(/^Pss:\s+(\d+) kB/m)?.[1]);
      if (Number.isFinite(value)) { pssKiB += value; measured++; }
    } catch { /* Linux process may have exited between enumeration and read. */ }
  }
  return { pssKiB: measured ? pssKiB : null, measured, processes: processes?.processInfo.length ?? null };
}

// Only the in-memory response to this browser receives references to the app's
// live objects. The usual frame stages, terrain access, safety checks and draws run.
async function attach(page) {
  const main = /\/src\/main\.ts(?:\?.*)?$/;
  let injected = false;
  await page.route(main, async route => {
    if (new URL(route.request().url()).origin !== url.origin) return route.continue();
    const response = await route.fetch();
    const code = await response.text();
    const call = 'frameLifecycle.start()';
    if (code.split(call).length !== 2) return route.fulfill({ response });
    const hook = 'window.__flightApp = { tree: earthTree, nav: earthNavigation, picker: earthPicker, renderer, camera };';
    injected = true;
    return route.fulfill({ response, body: code.replace(call, hook + '\n' + call) });
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  assert(injected, 'Could not instrument src/main.ts. Use a matching Vite development server');
  await page.unroute(main);
  await page.waitForFunction(() => !!window.__flightApp, undefined, { timeout: 60000 });
  const driver = await page.evaluate(() => {
    const { tree, nav, picker, renderer } = window.__flightApp;
    if (!tree || !nav || !picker) throw new Error('The integrated WGS84 renderer, navigation and picker are required');
    const gl = renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info');
    return debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  });
  assert(driver && /NVIDIA|Radeon|Intel|AMD/i.test(driver)
    && !/swiftshader|llvmpipe|softpipe|software|warp|basic render/i.test(driver), 'Hardware WebGL required: ' + driver);
  return driver;
}

async function waitForPack(page) {
  await page.waitForFunction(() => {
    const d = document.querySelector('#space-canvas').dataset;
    if (['none', 'error'].includes(d.terrain) || ['error', 'not-installed'].includes(d.fineTerrain)
      || ['unavailable', 'partial', 'unsupported', 'not-installed'].includes(d.colour)
      || d.terrainQuality === 'unavailable' || d.heights === 'missing'
      || [d.heights, d.colour, d.atmosphere, d.nightLights].includes('error')) {
      throw new Error('Full Earth terrain unavailable');
    }
    return d.fineTerrain === 'ready' && d.terrain === 'sharp' && d.terrainFinished === 'true'
      && d.terrainLayers === '96' && d.colourFaces === '6' && d.terrainQuality === 'ready'
      && [d.heights, d.colour, d.atmosphere, d.nightLights, d.surfaceMaps].every(state => state === 'ready')
      && window.__flightApp.tree.heightSource.cache;
  }, undefined, { timeout: 240000 });
  const toggle = page.locator('#toggle-play');
  if (await toggle.getAttribute('data-paused') !== 'true') await toggle.click();
  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
}

// Runs inside the dev page. The app queues its next RAF before processing its
// stages. This callback reads the just-rendered frame and places the next pose.
async function flight({ site, seconds, run }) {
  const { tree, nav, picker, renderer, camera } = window.__flightApp;
  const source = tree.heightSource, cache = source.cache;
  const canvas = renderer.domElement, d = canvas.dataset;
  const root = new URL('src/frontend/features/earth/', document.baseURI);
  const [{ directionToFace }, { geodetic }, { nodeId, FADE_MS }, { LEAF }] = await Promise.all(
    ['sim/cubeFaces.ts', 'terrain/shape.ts', 'tiles/cache.ts', 'terrain/patches.ts']
      .map(file => import(new URL(file, root).href)),
  );
  const next = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No animation frame for 10 seconds')), 10000);
    requestAnimationFrame(t => { clearTimeout(timer); resolve(t); });
  });
  // Invert WGS84 meridional arc using midpoint integration, including the
  // site's requested flight altitude. Distance is relative to the midpoint.
  const rad = Math.PI / 180, e2 = 1 - (6356.752 / 6378.137) ** 2;
  function pose(elapsed) {
    const distance = elapsed - seconds / 2;
    let delta = distance / 6371;
    for (let i = 0; i < 3; i++) {
      const sin = Math.sin(site.lat * rad + delta / 2);
      delta = distance / (6378.137 * (1 - e2) / (1 - e2 * sin * sin) ** 1.5 + site.heightKm);
    }
    nav.restorePose({ mode: 'free', view: {
      lat: site.lat + delta / rad, lon: site.lon, heightKm: site.heightKm, heading: 0, pitch: -65, roll: 0,
    } });
  }
  const check = () => {
    if (tree.heightSource !== source || d.fineTerrain !== 'ready' || cache.failures || !tree.matchesView()
      || d.earthDepth !== 'log' || nav.mode !== 'free' || tree.selection.capHit || !tree.selection.count
      || renderer.getContext().isContextLost() || !(nav.telemetry.clearanceKm >= nav.telemetry.floorKm - 0.001)) {
      throw new Error('Lost terrain, packed camera, depth, clearance or patch capacity');
    }
  };

  // Estimate screen share by sending a regular grid through the camera to
  // the local terrain tangent plane. Locate each intersection in its drawn
  // quadtree leaf. Only count leaves with corresponding installed tile data.
  function screen(now) {
    const selection = tree.selection, leaves = selection.leaves;
    const cells = new Map();
    const cellId = (f, l, x, y) => (((f * 12 + l) * 2048 + y) * 2048 + x);
    for (let k = 0; k < selection.count * LEAF; k += LEAF) {
      const face = leaves[k], x = leaves[k + 1], y = leaves[k + 2], level = leaves[k + 3];
      if (level < 8) continue;
      for (let t = Math.min(9, level); t >= 8; t--) {
        const a = x >> (level - t), b = y >> (level - t);
        const id = nodeId(face, t, a, b);
        if (!cache.demand.has(id)) continue;
        const tile = cache.get(id);
        cells.set(cellId(face, level, x, y), !tile || now < tile.fadeStart + FADE_MS);
        break;
      }
    }
    const eye = tree.cameraLocalPosition, p = eye.clone();
    const up = p.clone().fromArray(geodetic(eye.toArray()).n);
    const inverse = tree.group.matrixWorld.clone().invert();
    let eligible = 0, coarse = 0;
    for (let j = 0; j < 9; j++) for (let i = 0; i < 16; i++) {
      p.set((i + 0.5) / 8 - 1, (j + 0.5) / 4.5 - 1, 0).unproject(camera).applyMatrix4(inverse).sub(eye);
      if (p.dot(up) >= 0) continue;
      p.multiplyScalar(-nav.telemetry.clearanceKm / p.dot(up)).add(eye);
      const { face, s, t } = directionToFace(geodetic(p.toArray()).n);
      for (let l = 11; l >= 8; l--) {
        const key = cellId(face, l, Math.floor((s + 0.5) * 2 ** l), Math.floor((t + 0.5) * 2 ** l));
        const missing = cells.get(key);
        if (missing === undefined) continue;
        eligible++;
        if (missing) coarse++;
        break;
      }
    }
    return { eligible, coarse };
  }

  await next();
  const before = cache.supplied;
  const teleport = performance.now();
  pose(0);
  let previousDepth, maxJumpM = 0, picks = 0, refineMs, firstWanted;
  while (performance.now() - teleport < 30000) {
    const now = await next();
    check();
    firstWanted ??= cache.wanted;
    const hit = picker.pick(0, 0);
    if (!hit) throw new Error('No central ground hit during stationary refinement');
    const depth = tree.group.worldToLocal(hit).distanceTo(tree.cameraLocalPosition);
    if (previousDepth !== undefined) maxJumpM = Math.max(maxJumpM, Math.abs(previousDepth - depth) * 1000);
    previousDepth = depth;
    picks++;
    if (cache.wanted && tree.selection.deepest === 11 && nav.telemetry.spacingKm < 0.1
      && [...cache.demand.keys()].every(id => {
        const tile = cache.get(id);
        return tile && now >= tile.fadeStart + FADE_MS;
      })) {
      refineMs = performance.now() - teleport;
      break;
    }
  }
  if (refineMs === undefined) throw new Error('Teleport did not fully refine within 30 seconds');
  const teleportSupplied = cache.supplied - before;
  // Let outstanding synchronous pick work drain before collecting warm intervals.
  await next();
  const start = await next();
  const startPose = { ...nav.telemetry };
  const times = [], bins = [];
  let previous = start, wanted = cache.demand, supplied = cache.supplied, nextGrid = 0;
  let minClearanceKm = Infinity, maxSpacingKm = 0, peakResident = 0;
  for (;;) {
    const now = await next();
    check();
    const elapsed = Math.min(seconds, (now - start) / 1000);
    const slot = Math.min(seconds - 1, Math.floor(elapsed));
    const bin = bins[slot] ??= { second: slot + 1, newDemand: 0, newlySupplied: 0, peakWanted: 0, eligible: 0, coarse: 0 };
    for (const id of cache.demand.keys()) if (!wanted.has(id)) bin.newDemand++;
    bin.peakWanted = Math.max(bin.peakWanted, cache.wanted);
    bin.newlySupplied += cache.supplied - supplied;
    supplied = cache.supplied;
    wanted = cache.demand;
    minClearanceKm = Math.min(minClearanceKm, nav.telemetry.clearanceKm);
    maxSpacingKm = Math.max(maxSpacingKm, nav.telemetry.spacingKm);
    peakResident = Math.max(peakResident, cache.count);
    times.push(now - previous);
    previous = now;
    if (elapsed >= nextGrid) {
      const grid = screen(now);
      bin.eligible += grid.eligible;
      bin.coarse += grid.coarse;
      nextGrid = elapsed + 0.25;
    }
    pose(elapsed);
    if (elapsed >= seconds) break;
  }
  await next();
  check();
  const endPose = { ...nav.telemetry };
  const gl = renderer.getContext();
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error at flight end');
  const sum = field => bins.reduce((total, bin) => total + bin[field], 0);
  if (!sum('eligible') || times.length < 2) throw new Error('Insufficient flight samples');
  times.sort((a, b) => a - b);
  const percentile = p => times[Math.ceil(p * times.length) - 1];
  return {
    site: site.name, run, seconds, startPose, endPose, minClearanceKm, maxSpacingKm,
    teleport: { refineMs, firstWanted, newlySupplied: teleportSupplied, centralPicks: picks, maxCentreDepthStepM: picks > 1 ? maxJumpM : null },
    frames: times.length, durationMs: previous - start, p50Ms: percentile(0.5), p99Ms: percentile(0.99), maxMs: times.at(-1),
    newDemand: sum('newDemand'), newlySupplied: sum('newlySupplied'), estimatedCoarseShare: sum('coarse') / sum('eligible'),
    peakResident, tileCapacity: cache.capacity, tileAllocationBytes: Number(d.tileBytes), bins,
  };
}

async function benchmark() {
  const env = { ...process.env, GALLIUM_DRIVER: 'd3d12' };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  const monitor = monitorMemory();
  let browser, page;
  const rows = [], errors = [];
  try {
    browser = await chromium.launch({ channel: 'chromium', headless: true, env,
      args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'] });
    const cdp = await browser.newBrowserCDPSession();
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.on('pageerror', error => errors.push(error.message.slice(0, 500)));
    page.on('console', message => {
      if (/THREE\.WebGLProgram|Shader Error|WebGL: (?:INVALID|OUT_OF_MEMORY)|\[visualization\]/i.test(message.text())) {
        errors.push(message.text().slice(0, 500));
      }
    });
    const driver = await attach(page);
    console.log(JSON.stringify({ driver, chromium: browser.version(), runs, seconds, status: 'waiting for terrain' }));
    await waitForPack(page);
    const ready = await page.locator('#space-canvas').evaluate(canvas => ({
      pack: canvas.dataset.terrainPack, width: canvas.width, height: canvas.height, readyMs: performance.now(),
    }));
    console.log(JSON.stringify({ ready, browserMemory: await browserMemory(cdp) }));
    for (let run = 1; run <= runs; run++) for (const site of sites) {
      // Matched local daylight, paused clock. Keep the app's wall-clock and
      // RAF timestamps unchanged outside this single Jump to now action.
      await page.locator('#now-time').evaluate((button, hour) => {
        const original = Date.now;
        Date.now = () => Date.UTC(2026, 5, 21, hour);
        try { button.click(); } finally { Date.now = original; }
      }, site.hour);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.locator('#toggle-play').getAttribute('data-paused'), 'true');
      const row = await page.evaluate(flight, { site, seconds, run });
      row.browserMemory = await browserMemory(cdp);
      rows.push(row);
      console.log(JSON.stringify(row));
      assert.equal(errors.length, 0, 'Application or shader error');
    }
    const memory = monitor.devices;
    const devices = Object.values(memory).filter(gpu => driver.includes(gpu.name));
    const peakDeviceBytes = devices.length === 1 ? devices[0].peakMiB * 1024 ** 2 : null;
    const misses = [];
    if (peakDeviceBytes === null) misses.push('Device memory unavailable or ambiguous');
    else if (peakDeviceBytes > 23e9) misses.push('Device-wide peak above 23 GB');
    const worstP99Ms = {};
    for (const { name } of sites) {
      const worst = Math.max(...rows.filter(row => row.site === name).map(row => row.p99Ms));
      worstP99Ms[name] = worst;
      if (worst > 16.7 + 1e-6) misses.push(name + ' warm p99 above 16.7 ms');
    }
    console.log(JSON.stringify({ summary: { runs, seconds, worstP99Ms, peakDeviceBytes, memory, misses } }));
    if (values.strict && misses.length) process.exitCode = 1;
  } catch (error) {
    const last = await page?.locator('#space-canvas').evaluate(canvas => ({ ...canvas.dataset }), undefined,
      { timeout: 2000 }).catch(() => null);
    console.error(JSON.stringify({ error: error.message, errors, last, memory: monitor.devices }));
    throw error;
  } finally {
    monitor.stop();
    await browser?.close();
  }
}

const fd = openSync('/tmp/earth-gpu.lock', 'a');
try {
  execFileSync('flock', ['--nonblock', '3'], { stdio: ['ignore', 'ignore', 'inherit', fd] });
  await benchmark();
} finally {
  closeSync(fd);
}
