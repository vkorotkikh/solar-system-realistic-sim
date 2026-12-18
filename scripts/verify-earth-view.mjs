// Local, opt-in acceptance run. See docs/earth-validation.md for methodology and budgets.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  baseline: { type: 'string' }, runs: { type: 'string' }, seconds: { type: 'string' },
  strict: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`Usage: node scripts/verify-earth-view.mjs URL [--baseline URL] [--runs N] [--seconds N] [--strict]

Supply the Solar System root of a local dev or preview server with TERRAIN_DIR.
Requires hardware Chromium, Mesa D3D12 and flock. Acquires /tmp/earth-gpu.lock itself.
  --baseline URL  Pair each run with the terrain-free simulator on a local server.
  --runs N        Fresh Chromium launches per URL (default 1, paired 5).
  --seconds N     Duration of each far-view and warm pan sample (default 30).
  --strict        Fail on budget misses too. Requires five or more 30 s pairs.
Writes one JSON record per launch and a summary to stdout. See docs/earth-validation.md.`);
  process.exit(0);
}

function localURL(value) {
  const url = new URL(value);
  assert(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && /^https?:$/.test(url.protocol)
    && !url.username && !url.password, 'Use a loopback HTTP(S) URL without credentials');
  assert(!url.searchParams.has('tab'), 'Start in the default Solar System view');
  return url.href;
}
assert.equal(positionals.length, 1, 'Provide one simulator URL. See --help');
const target = localURL(positionals[0]);
const baseline = values.baseline === undefined ? undefined : localURL(values.baseline);
const runs = Number(values.runs ?? (baseline ? 5 : 1));
const seconds = Number(values.seconds ?? 30);
const workspace = new URL(target).searchParams.get('earthWorkspace') !== 'off';
assert(Number.isSafeInteger(runs) && runs >= 1 && Number.isSafeInteger(seconds) && seconds >= 1,
  'Runs and seconds must be positive integers');
assert(!values.strict || (baseline && runs >= 5 && seconds >= 30), '--strict needs at least five 30 s pairs');
assert(!values.strict || workspace, '--strict needs the shared Earth workspace');

const earthMaps = ['earth_albedo_bmng_200408_8192.jpg', 'earth_normal_etopo2022_8192.png',
  'earth_water_ne10m_8192.png', 'earth_clouds_bmng_2048.jpg'];
const env = { ...process.env, UI_HARDWARE_WEBGL: '1', GALLIUM_DRIVER: 'd3d12' };
delete env.DISPLAY;
delete env.WAYLAND_DISPLAY;

// Sample device-wide memory outside the render loop. Never treat missing telemetry as free VRAM.
function monitorMemory() {
  const samples = {};
  const child = spawn('nvidia-smi', ['--query-gpu=index,name,memory.used,memory.free',
    '--format=csv,noheader,nounits', '--loop=1'], { stdio: ['ignore', 'pipe', 'ignore'] });
  child.on('error', () => {}); // Optional except in strict mode.
  createInterface({ input: child.stdout }).on('line', line => {
    const [index, name, used, free] = line.split(/,\s*/);
    if (!Number.isFinite(Number(used)) || !Number.isFinite(Number(free))) return;
    const row = samples[index] ??= { name, samples: 0, peakUsedMiB: 0, minFreeMiB: Infinity };
    row.samples++;
    row.peakUsedMiB = Math.max(row.peakUsedMiB, Number(used));
    row.minFreeMiB = Math.min(row.minFreeMiB, Number(free));
  });
  return { samples, stop: () => child.kill() };
}

// Runs before app code. Watch the existing context only. Don't request a second canvas
// or call readPixels, finish, getError or shader status checks while measuring frames.
function observeApp() {
  const marks = {}, live = {}, peak = {}, errors = [], frames = [];
  const report = window.earthProbe = { marks, live, peak, errors, frames, contexts: 0, draws: 0, fences: 0 };
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const gl = original.call(this, type, ...args);
    if (this.id !== 'space-canvas' || type !== 'webgl2' || !gl || report.gl === gl) return gl;
    report.contexts++;
    report.gl = gl;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    report.renderer = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    report.extensions = gl.getSupportedExtensions();
    this.addEventListener('webglcontextlost', () => errors.push('Context lost'));

    function watch(method, callback) {
      const raw = gl[method];
      gl[method] = function (...params) {
        const result = raw.apply(this, params);
        callback(result, ...params);
        return result;
      };
    }
    // Count visible instanced draws using the production displacement shader. Loaded
    // arrays alone cannot show whether a draw ever used that material.
    const heightShaders = new WeakSet(), heightPrograms = new WeakSet();
    let toScreen = true, terrain = false;
    report.groundDraws = 0;
    watch('shaderSource', (_, shader, source) => {
      if (source.includes('aTileRect') && source.includes('#define TERRAIN_HEIGHTS')
        && source.includes('#define PLANET_EARTH_HEIGHTS')) heightShaders.add(shader);
    });
    watch('attachShader', (_, program, shader) => {
      if (heightShaders.has(shader)) heightPrograms.add(program);
    });
    watch('useProgram', (_, program) => { terrain = heightPrograms.has(program); });
    watch('bindFramebuffer', (_, target, buffer) => {
      if (target !== gl.READ_FRAMEBUFFER) toScreen = !buffer;
    });
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      watch(name, (_, ...params) => {
        if (!toScreen) return;
        marks.firstDraw ??= performance.now();
        report.draws++;
        if (terrain && name.endsWith('Instanced') && params.at(-1) > 0
          && gl.canvas.dataset.earthCamera === 'ground') report.groundDraws++;
      });
    }
    for (const type of ['Texture', 'Buffer', 'Program', 'Sync']) {
      // Only programs need enumeration for post-run link checks. Don't keep
      // abandoned texture or buffer wrappers alive just to count explicit deletes.
      const active = type === 'Program' ? new Set() : new WeakSet();
      live[type] = peak[type] = 0;
      watch(type === 'Sync' ? 'fenceSync' : 'create' + type, handle => {
        if (!handle) return;
        active.add(handle);
        peak[type] = Math.max(peak[type], ++live[type]);
      });
      watch('delete' + type, (_, handle) => {
        if (active.delete(handle)) live[type]--;
      });
      if (type === 'Program') report.checkPrograms = () => {
        for (const program of active) {
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) errors.push(gl.getProgramInfoLog(program) || 'Link failed');
        }
        gl.getError();
      };
    }
    watch('getError', code => { if (code && errors.length < 8) errors.push('GL error ' + code); });
    watch('clientWaitSync', status => {
      if (status === gl.WAIT_FAILED) errors.push('Fence wait failed');
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) report.fences++;
    });
    return gl;
  };

  let previous, draws = 0;
  function sample(t) {
    requestAnimationFrame(sample);
    const d = report.gl?.canvas.dataset;
    if (!d || draws === report.draws) return;
    if (previous !== undefined) frames.push([t, t - previous, report.draws - draws]);
    previous = t;
    draws = report.draws;
    const record = (key, ready) => { if (ready) marks[key] ??= t; };
    record('maps', d.surfaceMaps === 'ready');
    record('usable', d.terrainAttached === 'true' && ['usable', 'faces', 'sharp'].includes(d.terrain));
    record('faces', d.terrainMips === '0,0,0,0,0,0');
    record('sharp', d.terrain === 'sharp' && d.terrainLayers === '96');
    record('static', d.heights === 'ready');
    record('colour', d.colour === 'ready' && d.colourFaces === '6');
    record('quality', d.terrainQuality === 'ready');
    record('lights', d.atmosphere === 'ready' && d.nightLights === 'ready');
    record('complete', marks.maps && marks.usable && marks.faces && marks.sharp && marks.static
      && marks.colour && marks.quality && marks.lights && d.terrainFinished === 'true' && !live.Sync);
    if (d.earthDepth === 'fallback' || d.earthCap === 'true') {
      if (!errors.length) errors.push('Depth fallback or terrain patch cap');
    }
    if (report.direct && (d.workspace === 'earth' || location.href !== report.direct
      || (d.earthCamera === 'ground' && !(+d.earthClearanceKm >= +d.earthFloorKm - 0.01)))) {
      if (!errors.length) errors.push('Changed workspace, URL, or crossed the ground clearance floor');
    }
  }
  requestAnimationFrame(sample);
}

function stats(frames, start, end) {
  const window = frames.filter(([time]) => time > start && time <= end);
  assert(window.length >= 2, 'Insufficient rendered frames for timing window');
  const sorted = window.map(([, dt]) => dt).sort((a, b) => a - b);
  const percentile = p => sorted[Math.ceil(sorted.length * p) - 1];
  return { frames: window.length, durationMs: end - start, maxDraws: Math.max(...window.map(row => row[2])),
    p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: sorted.at(-1),
    over33: sorted.filter(dt => dt > 33).length, over90: sorted.filter(dt => dt > 90).length };
}

const nextDraw = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(resolve))));
const snapshot = page => page.locator('#space-canvas').evaluate(c => ({ ...c.dataset }));
const handles = async page => ({ ...await page.evaluate(() => window.earthProbe.live), workers: page.workers().length });

async function approach(page, row) {
  const canvas = page.locator('#space-canvas');
  const box = await canvas.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const origin = page.url();
  if (workspace) assert.equal((await snapshot(page)).workspace, 'solar');
  else assert.equal(await page.locator('#earth-tab').count(), 0, 'Workspace override was ignored');
  await page.evaluate(() => { window.earthProbe.direct = location.href; });
  await page.locator('#body-list').selectOption('earth');
  await page.locator('#follow-body').click();
  await nextDraw(page);
  row.orbit = await snapshot(page);
  assert.equal(row.orbit.earthCamera, 'orbit');
  assert.equal(row.orbit.earthDepth, 'orbital');
  assert(+row.orbit.earthHeightKm > 120000 && +row.orbit.earthHeightKm < 122000, 'Expected 20R Earth Follow');
  await page.mouse.move(x, y);
  async function zoom(delta, reached) {
    for (let i = 0; i < 24; i++) {
      await page.mouse.wheel(0, delta);
      await nextDraw(page);
      const d = await snapshot(page);
      if (reached(d)) return d;
    }
    throw new Error('Wheel failed to reach ' + (delta < 0 ? 'ground' : 'orbit'));
  }
  row.ground = await zoom(-1000, d => d.earthCamera === 'ground'
    && +d.earthClearanceKm <= +d.earthFloorKm + 1 && +d.earthFloorKm <= 30);
  assert.equal(row.ground.earthDepth, 'log');
  assert(+row.ground.earthSpacingKm > 0 && +row.ground.earthSpacingKm <= 0.46, 'Unexpected ground resolution');
  assert(+row.ground.earthLevel >= 9 && +row.ground.earthPatches > 0, 'Fine geometry was not selected');
  await page.waitForTimeout(1000);
  await page.mouse.down();
  await page.evaluate(() => {
    window.earthProbe.groundDraws = 0;
    window.earthProbe.marks.panStart = performance.now();
  });
  const start = performance.now();
  let changed = false;
  while (performance.now() - start < seconds * 1000) {
    const offset = 100 * Math.sin((performance.now() - start) / 700);
    await page.mouse.move(x + offset, y + offset / 2);
    if (!changed && Math.abs(offset) > 50) {
      const d = await snapshot(page);
      changed = d.earthLongitudeDeg !== row.ground.earthLongitudeDeg || d.earthLatitudeDeg !== row.ground.earthLatitudeDeg;
    }
  }
  row.groundDraws = await page.evaluate(() => {
    window.earthProbe.marks.panEnd = performance.now();
    return window.earthProbe.groundDraws;
  });
  await page.mouse.up();
  assert(row.groundDraws > 0, 'No displaced Earth draw submitted during the ground pan');
  assert(changed, 'The warm pan never moved the geographic anchor');
  assert.equal((await snapshot(page)).earthCamera, 'ground');
  await page.mouse.move(x, y);
  row.ascent = await zoom(1000, d => d.earthCamera === 'orbit' && d.earthDepth === 'orbital' && +d.earthHeightKm >= 10000);
  assert.equal(page.url(), origin);
  assert.equal(await page.locator('#body-list').inputValue(), 'earth');
  assert.equal(await page.locator('#toggle-play').getAttribute('data-paused'), 'true');
  await page.evaluate(() => { delete window.earthProbe.direct; });
}

async function switches(page, row) {
  // Warm both views before comparing live handles at the same Solar pose.
  for (let round = 0; round <= 10; round++) {
    for (const workspace of ['earth', 'solar']) {
      await page.locator('#' + workspace + '-tab').click();
      await nextDraw(page);
      const d = await snapshot(page);
      assert.equal(d.workspace, workspace);
      assert.equal(d.terrainPack, row.ground.terrainPack);
      assert.equal(d.terrain, 'sharp');
    }
    if (!round) row.warm = await handles(page);
  }
  row.after20Switches = await handles(page);
  for (const [type, count] of Object.entries(row.warm)) {
    if (row.after20Switches[type] > count) row.misses.push(type + ' grew across 20 switches');
  }
}

async function measure(page, row) {
  const { terrain, url, errors } = row;
  const images = new Set();
  row.terrainBytes = 0;
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.ok() && path.includes('/textures/surfaces/')) images.add(path.split('/').at(-1));
    if (response.request().method() === 'GET' && /\/terrain\/(?:base|colour|static|tiles)\//.test(path)) {
      row.terrainBytes += Number(response.headers()['content-length'] || 0);
    }
  });
  page.on('pageerror', error => errors.push(error.message.slice(0, 500)));
  page.on('console', message => {
    if (/THREE\.WebGLProgram|Shader Error|\[surface-maps\] earth|WebGL: (?:INVALID|OUT_OF_MEMORY)|\[visualization\]/i.test(message.text()))
      errors.push(message.text().slice(0, 500));
  });
  await page.addInitScript(observeApp);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !!window.earthProbe?.gl, undefined, { timeout: 60000 });
  const { renderer, extensions } = await page.evaluate(() => {
    const { renderer, extensions } = window.earthProbe;
    return { renderer, extensions };
  });
  Object.assign(row, { renderer, extensions });
  assert(renderer && /NVIDIA|Radeon|Intel|AMD/i.test(renderer)
    && !/swiftshader|llvmpipe|softpipe|software|warp|basic render/i.test(renderer), 'Hardware WebGL required: ' + renderer);
  if (terrain) for (const ext of ['EXT_texture_norm16', 'WEBGL_compressed_texture_s3tc']) {
    assert(extensions.includes(ext), 'Missing ' + ext);
  }
  await page.waitForFunction(full => {
    const { marks, gl, errors } = window.earthProbe;
    const d = gl.canvas.dataset;
    if (errors.length) throw new Error(errors[0]);
    if (!full) return marks.maps;
    // 'busy' can also occur briefly while acquiring an uncontested Web Lock.
    if (['none', 'error'].includes(d.terrain) || d.earthModel === 'legacy'
      || ['unavailable', 'partial', 'unsupported', 'not-installed'].includes(d.colour)
      || d.terrainQuality === 'unavailable' || d.heights === 'missing'
      || [d.heights, d.colour, d.atmosphere, d.nightLights].includes('error')) {
      throw new Error('Full terrain unavailable');
    }
    return marks.complete;
  }, terrain, { timeout: Math.max(1, 180000 - await page.evaluate(() => performance.now())) });
  for (const image of earthMaps) assert(images.has(image), 'Missing Earth map ' + image);
  row.ready = await snapshot(page);
  if (terrain) {
    assert.equal(row.ready.earthModel, 'wgs84');
    assert.match(row.ready.terrainPack, /^[a-f0-9]{64}$/);
    assert.equal(row.ready.terrain, 'sharp');
    assert.equal(row.ready.terrainAttached, 'true');
  } else {
    assert(!row.ready.terrainAttached || row.ready.terrainAttached === 'false', 'Baseline loaded terrain');
  }
  const toggle = page.locator('#toggle-play');
  if (await toggle.getAttribute('data-paused') !== 'true') await toggle.click();
  // Match scene time after different load durations. Change only the wall time
  // read by Jump to now, leaving the animation clock and performance.now intact.
  await page.locator('#now-time').evaluate(button => {
    const now = Date.now;
    Date.now = () => Date.parse('2026-06-21T17:30:00Z');
    try { button.click(); } finally { Date.now = now; }
  });
  await nextDraw(page);
  row.date = await page.locator('#time-date').getAttribute('datetime');
  assert.equal(row.date, '2026-06-21');
  await page.evaluate(() => { window.earthProbe.marks.farStart = performance.now(); });
  await page.waitForTimeout(seconds * 1000);
  await page.evaluate(() => { window.earthProbe.marks.farEnd = performance.now(); });
  if (terrain) {
    await approach(page, row);
    if (workspace) await switches(page, row);
    assert.equal(await page.locator('#time-date').getAttribute('datetime'), row.date);
  } else {
    assert.equal(row.terrainBytes, 0, 'Baseline requested terrain bytes');
  }
  const { frames, marks, peak, fences, contexts, problems } = await page.evaluate(() => {
    const probe = window.earthProbe;
    probe.checkPrograms();
    const { frames, marks, peak, fences, contexts, errors: problems } = probe;
    return { frames, marks, peak, fences, contexts, problems };
  });
  errors.push(...problems);
  Object.assign(row, { marks, peak, fences, contexts });
  assert.equal(contexts, 1, 'Expected one WebGL2 context');
  row.far = stats(frames, marks.farStart, marks.farEnd);
  if (terrain) {
    assert(fences > 0, 'No completed GPU upload fences observed');
    row.loading = stats(frames, marks.maps, marks.sharp);
    row.pan = stats(frames, marks.panStart, marks.panEnd);
    for (const [key, limit] of Object.entries({ usable: 15000, faces: 21000, sharp: 75000 })) {
      if (marks[key] > limit) row.misses.push(key + ' later than ' + limit + ' ms');
    }
    if (row.loading.over33 > 5 || row.loading.over90) row.misses.push('maps-to-sharp long frames');
    if (row.pan.p99 > 16.7) row.misses.push('warm pan p99 above 16.7 ms');
  }
  await page.evaluate(() => window.dispatchEvent(new Event('beforeunload')));
  row.afterUnload = await handles(page);
  if (row.afterUnload.Sync > 0) row.misses.push('undeleted syncs at teardown');
  assert.equal(errors.length, 0, 'Runtime, material or WebGL failure');
}

async function launch(url, terrain, run) {
  const memory = monitorMemory();
  const row = { run, url, terrain, seconds, errors: [], misses: [], memory: memory.samples };
  let browser, page;
  try {
    browser = await chromium.launch({ channel: 'chromium', headless: true, env,
      args: ['--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl-egl'] });
    row.chromium = browser.version();
    page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(30000);
    await measure(page, row);
    const gpu = Object.values(row.memory).filter(device => row.renderer.includes(device.name));
    if (gpu.length !== 1) row.misses.push('GPU memory unavailable or ambiguous');
    else if (gpu[0].minFreeMiB < 4096) row.misses.push('Less than 4 GiB free GPU memory');
    return row;
  } catch (error) {
    row.errors.push(error.message);
    if (page && !page.isClosed()) {
      row.last = await page.evaluate(() => ({
        canvas: { ...document.querySelector('#space-canvas')?.dataset },
        marks: window.earthProbe?.marks, errors: window.earthProbe?.errors,
        status: document.querySelector('#earth-terrain-status')?.textContent,
      })).catch(() => null);
    }
    throw error;
  } finally {
    memory.stop();
    console.log(JSON.stringify(row));
    await browser?.close();
  }
}

function median(values) {
  const sorted = values.sort((a, b) => a - b);
  const i = sorted.length >> 1;
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

async function runProbe() {
  const rows = [];
  for (let i = 1; i <= runs; i++) {
    // Alternate the order to spread file-cache and temperature effects across profiles.
    if (baseline && i % 2) rows.push(await launch(baseline, false, i));
    rows.push(await launch(target, true, i));
    if (baseline && !(i % 2)) rows.push(await launch(baseline, false, i));
  }
  const misses = rows.flatMap(row => row.misses.map(reason => ({ run: row.run, terrain: row.terrain, reason })));
  const on = rows.filter(row => row.terrain), off = rows.filter(row => !row.terrain);
  assert.equal(new Set(rows.map(r => r.renderer)).size, 1, 'Renderer changed during comparison');
  assert.equal(new Set(on.map(r => r.ready.terrainPack)).size, 1, 'Pack changed during comparison');
  const summary = { runs, paired: !!baseline, strict: !!values.strict, misses };
  if (baseline) {
    for (const [name, select] of Object.entries({
      firstDraw: row => row.marks.firstDraw, farP95: row => row.far.p95,
    })) {
      const terrainMs = median(on.map(select)), baselineMs = median(off.map(select));
      summary[name] = { terrainMs, baselineMs, changePct: 100 * (terrainMs / baselineMs - 1) };
      if (terrainMs > 1.1 * baselineMs) misses.push({ reason: name + ' regressed >10%' });
    }
  }
  console.log(JSON.stringify({ summary }));
  if (values.strict && misses.length) process.exitCode = 1;
}

// Linux flock applies to the shared open file description. Keep the parent descriptor
// open across browser restarts so that another probe cannot slip between paired runs.
const fd = openSync('/tmp/earth-gpu.lock', 'a');
try {
  execFileSync('flock', ['--nonblock', '3'], { stdio: ['ignore', 'ignore', 'inherit', fd] });
  await runProbe();
} finally {
  closeSync(fd);
}
