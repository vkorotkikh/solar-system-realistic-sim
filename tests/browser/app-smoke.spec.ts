import { test, expect, type Page } from '@playwright/test';
import { retireWebGlPage } from './webgl-cleanup';
// Apply the existing real-WebGL budget before browser/context fixtures start.
// test.setTimeout inside a body cannot cover software-GPU context setup.
test.describe.configure({ timeout: 90_000 });
test.afterEach(async ({ page }) => { await retireWebGlPage(page); });
test('decorative stars remain visible with close-focus clip planes and behind bodies', async ({ page }) => {
  await controlExternalRequests(page);
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, route => route.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const threeUrl = '/node_modules/three/build/three.module.js';
    const annotationUrl = '/src/frontend/app/sceneAnnotations.ts';
    const { WebGLRenderer, Scene, PerspectiveCamera, Mesh, PlaneGeometry, MeshBasicMaterial } = await import(threeUrl);
    const { createBackgroundStars } = await import(annotationUrl);
    const renderer = new WebGLRenderer({ preserveDrawingBuffer: true });
    renderer.setSize(256, 256); renderer.setPixelRatio(1);
    const scene = new Scene(); const camera = new PerspectiveCamera(58, 1, .000001, 20000);
    let seed = 42;
    const stars = createBackgroundStars(6000, () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296));
    scene.add(stars);
    const gl = renderer.getContext();
    const capture = () => {
      renderer.render(scene, camera);
      const pixels = new Uint8Array(256 * 256 * 4);
      gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0; for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 10) lit++;
      return lit;
    };
    const wide = capture(); camera.far = .45; camera.updateProjectionMatrix(); const close = capture();
    const blocker = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0 }));
    blocker.position.z = -.05; scene.add(blocker); const occluded = capture();
    stars.geometry.dispose(); stars.material.dispose(); blocker.geometry.dispose(); blocker.material.dispose(); renderer.dispose();
    return { wide, close, occluded };
  });
  expect(result.wide).toBeGreaterThan(100);
  expect(result.close).toBe(result.wide);
  expect(result.occluded).toBe(0);
  await test.info().attach('star-clip-pixel-counts', { body: JSON.stringify(result), contentType: 'application/json' });
});
test('actual app recovers a silently terminated orbital worker', async ({ page }) => {
  test.setTimeout(90_000);
  await controlExternalRequests(page);
  type WorkerProbe = {
    created: number; killed: number; retired: number; replacementTicks: number; replacementStates: number;
    atKill: { attempt: number; created: number; retired: number } | null;
  };
  await page.addInitScript(() => {
    const probe: WorkerProbe = {
      created: 0, killed: 0, retired: 0, replacementTicks: 0, replacementStates: 0, atKill: null,
    };
    Object.assign(window, { orbitalWorkerProbe: probe });
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      readonly attempt: number;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.attempt = ++probe.created;
        this.addEventListener('message', event => {
          if (probe.atKill && this.attempt === probe.atKill.attempt + 1 && event.data?.type === 'state') {
            probe.replacementStates += 1;
          }
        });
      }
      postMessage(message: unknown, options?: StructuredSerializeOptions | Transferable[]) {
        if ((message as { type?: string }).type === 'tick') {
          // A cold worker may exhaust its initialization deadline before any
          // tick. Inject once into the first ready worker, then measure only
          // the recovery caused by this silent termination.
          if (!probe.atKill) {
            probe.atKill = { attempt: this.attempt, created: probe.created, retired: probe.retired };
            probe.killed += 1; super.terminate(); return;
          }
          if (this.attempt === probe.atKill.attempt + 1) probe.replacementTicks += 1;
        }
        Reflect.apply(NativeWorker.prototype.postMessage, this, [message, options]);
      }
      terminate() { probe.retired += 1; super.terminate(); }
    };
  });
  const readProbe = () => page.evaluate(() => (window as unknown as {
    orbitalWorkerProbe: WorkerProbe;
  }).orbitalWorkerProbe);
  await page.goto('/?uiWidth=500&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —', { timeout: 60_000 });
  await expect.poll(async () => (await readProbe()).killed, { timeout: 30_000 }).toBe(1);
  const atKill = (await readProbe()).atKill!;
  await expect.poll(async () => (await readProbe()).created - atKill.created, { timeout: 15_000 }).toBe(1);
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-orbital-worker', 'ready');
  await expect.poll(async () => (await readProbe()).replacementStates, { timeout: 30_000 }).toBeGreaterThan(1);
  const probe = await readProbe();
  expect(probe.killed).toBe(1);
  expect(probe.replacementTicks).toBeGreaterThan(1);
  expect(probe.created - atKill.created).toBe(1);
  expect(probe.retired - atKill.retired).toBe(1);
  expect(probe.created).toBeLessThanOrEqual(3); // Initial worker plus two lifetime restarts.
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-orbital-worker', 'ready');
  await expect(page.locator('#renderer-unavailable')).toBeHidden();
  await test.info().attach('silent-worker-recovery', { body: JSON.stringify(probe), contentType: 'application/json' });
});
async function controlExternalRequests(page:Page){
  await page.route('**/*',route=>{const url=new URL(route.request().url());return url.origin==='http://127.0.0.1:'+(process.env.UI_TEST_PORT||'4175')?route.continue():route.fulfill({status:503,contentType:'application/json',body:'{"detail":"deterministic unavailable service"}',headers:{'Access-Control-Allow-Origin':'*'}});});
}
test('actual app composes camera, drawer, search and experiment with a nondefault backend origin',async({page})=>{
  test.setTimeout(90_000);const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));const requests:string[]=[];page.on('request',request=>requests.push(request.url()));await controlExternalRequests(page);
  // three.js reports a GLSL compile failure through console.error, not as a page error.
  const consoleProblems:string[]=[];page.on('console',message=>{const text=message.text();if((message.type()==='error'&&/THREE\.WebGLProgram|Shader Error/.test(text))||(message.type()==='warning'&&text.includes('[surface-maps] earth')))consoleProblems.push(text);});
  const earthMaps=['earth_albedo_bmng_200408_8192.jpg','earth_normal_etopo2022_8192.png','earth_water_ne10m_8192.png','earth_clouds_bmng_2048.jpg'];const loadedMaps:string[]=[];
  page.on('requestfinished',async request=>{const file=earthMaps.find(name=>request.url().endsWith(`/textures/surfaces/${name}`));if(file&&(await request.response())?.ok())loadedMaps.push(file);});
  await page.goto('/?uiWidth=500&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —',{timeout:60_000});
  const graphics = await page.locator('#space-canvas').evaluate((canvas:HTMLCanvasElement)=>{
    const gl=canvas.getContext('webgl2');
    const debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return { renderer:gl&&debug?String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)):null, userAgent:navigator.userAgent };
  });
  console.log('Actual application WebGL:', JSON.stringify(graphics));
  await test.info().attach('webgl-renderer',{body:JSON.stringify(graphics,null,2),contentType:'application/json'});
  if(process.env.UI_HARDWARE_WEBGL==='1') expect(graphics.renderer).toMatch(/D3D12.*NVIDIA GeForce RTX/i);
  else expect(graphics.renderer).toContain('SwiftShader');
  await expect(page.locator('#renderer-unavailable')).toBeHidden();await page.locator('#toggle-play').click();
  const dimensions=await page.locator('#space-canvas').evaluate((canvas:HTMLCanvasElement)=>({width:canvas.width,height:canvas.height,viewWidth:canvas.clientWidth,viewHeight:canvas.clientHeight}));expect(dimensions.viewWidth).toBe(500);expect(dimensions.viewHeight).toBe(700);expect(dimensions.width).toBe(250);expect(dimensions.height).toBe(350);
  const before=await page.locator('#status-zoom').textContent();await page.locator('#space-canvas').focus();await page.keyboard.press('+');await expect(page.locator('#status-zoom')).not.toHaveText(before!);
  await page.locator('#body-search').fill('not-a-body');await expect(page.locator('#body-info')).toBeHidden();await page.locator('#body-search').press('Escape');
  await page.locator('.panel-disclosure--danger summary').click();await page.locator('#agn-hypothesis').selectOption('h29');await expect(page.locator('#trigger-agn-shockwave')).toHaveText('Trigger H29 slipstream');await page.locator('#trigger-agn-shockwave').click();
  await page.setViewportSize({width:390,height:844});await page.locator('#panel-toggle').click();await expect(page.locator('#panel-close')).toBeFocused();await expect(page.locator('#viewport-shell')).toHaveAttribute('inert','');await page.keyboard.press('Escape');await expect(page.locator('#panel-toggle')).toBeFocused();
  expect(requests.some(url=>url.startsWith('http://127.0.0.1:9142/'))).toBe(true);expect(requests.some(url=>url.includes(':8042/'))).toBe(false);expect(errors).toEqual([]);
  // Earth's NASA, NOAA and Natural Earth maps load at startup and the Earth and cloud shaders compile.
  // The ready mark waits for every layer, the cloud shell included, which compiles on the next frame.
  await expect.poll(()=>[...new Set(loadedMaps)].sort(),{timeout:60_000}).toEqual([...earthMaps].sort());
  await expect(page.locator('#space-canvas')).toHaveAttribute('data-surface-maps','ready',{timeout:60_000});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  expect(consoleProblems).toEqual([]);
});
test('actual app: the hours switch rescales the speed slider, by keyboard and by pointer',async({page})=>{
  await controlExternalRequests(page);
  await page.goto('/?uiWidth=500&uiHeight=700&renderScale=0.5&maxPixelRatio=1');
  await expect(page.locator('#status-zoom')).not.toHaveText('Range · —',{timeout:60_000});
  const slider=page.locator('#time-scale'),unit=page.locator('#time-scale-hours'),value=page.locator('#time-scale-value'),ends=page.locator('#time-scale-context');
  await expect(slider).toHaveAttribute('max','243');await expect(value).toHaveText('+4.0 d/s');await expect(ends).toHaveText(/−120 reverse\s*0\s*\+120 forward/);
  await unit.focus();await page.keyboard.press('Space');
  await expect(unit).toBeChecked();await expect(slider).toHaveAttribute('max','49');
  await expect(value).toHaveText('+24 h/s');await expect(slider).toHaveAttribute('aria-valuetext','+24 h/s');
  await expect(page.locator('#session-label')).toHaveText('Simulation · +24 h/s');await expect(ends).toHaveText(/−24 h reverse\s*0\s*\+24 h forward/);
  await slider.focus();await page.keyboard.press('ArrowLeft');await expect(value).toHaveText('+23 h/s');
  await page.locator('label:has(#time-scale-hours)').click();
  await expect(unit).not.toBeChecked();await expect(slider).toHaveAttribute('max','243');await expect(value).toHaveText('+1.0 d/s');
});
test('no-WebGL constructor failure exposes an accessible reload path and working drawer',async({page})=>{
  await controlExternalRequests(page);await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,type:string,...args:unknown[]){if(type==='webgl'||type==='webgl2'||type==='experimental-webgl')return null;return Reflect.apply(get,this,[type,...args]);} as typeof get;});
  await page.goto('/');await expect(page.getByRole('heading',{name:'Visualization unavailable'})).toBeVisible();await expect(page.locator('#renderer-retry')).toBeFocused();await expect(page.locator('#renderer-unavailable [role="alert"]')).toContainText('WebGL');await expect(page.locator('#toggle-play')).toBeDisabled();
  await page.locator('#panel-close').click();await page.locator('#renderer-retry').click();await expect(page.locator('#renderer-unavailable')).toBeVisible();
});
test('actual WebGL context loss stops rendering and leaves keyboard recovery available',async({page})=>{
  test.setTimeout(90_000);await controlExternalRequests(page);await page.goto('/');await expect(page.locator('#status-zoom')).not.toHaveText('Range · —',{timeout:60_000});
  await page.setViewportSize({width:390,height:844});await page.locator('#panel-toggle').click();await page.locator('#body-search').focus();
  const supported=await page.locator('#space-canvas').evaluate((canvas:HTMLCanvasElement)=>{const extension=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');extension?.loseContext();return Boolean(extension);});expect(supported).toBe(true);
  await expect(page.locator('#panel-close')).toBeFocused();await expect(page.locator('#toggle-play')).toBeDisabled();await page.keyboard.press('Escape');await expect(page.locator('#renderer-unavailable')).toBeVisible();await expect(page.locator('#renderer-unavailable [role="alert"]')).toContainText('graphics connection was lost');await page.locator('#renderer-retry').focus();await expect(page.locator('#renderer-retry')).toBeFocused();
  await page.locator('#space-canvas').dispatchEvent('webglcontextrestored');await expect(page.locator('#renderer-unavailable [role="alert"]')).toContainText('Reload the visualization');
});
