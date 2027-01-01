// Run from the repo root after npm ci. Pass the generated HTML then an output directory.
// The unmodified baseline requests three.js from a CDN. Intercept those exact URLs using
// the lockfile's identical release. New offline exports must work with zero HTTP requests.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cpus } from 'node:os';

const [input, out, ...flags] = process.argv.slice(2);
if (!input || !out) throw Error('Expected HTML path and output directory');
const hardware = flags.includes('--gpu'), base = flags.includes('--baseline');
const wsl = hardware && process.env.WSL_DISTRO_NAME;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: !hardware, channel: 'chromium',
  env: wsl ? { ...process.env, GALLIUM_DRIVER: 'd3d12', MESA_D3D12_DEFAULT_ADAPTER_NAME: 'NVIDIA',
    LD_LIBRARY_PATH: '/usr/lib/wsl/lib:' + (process.env.LD_LIBRARY_PATH || '') } : process.env,
  args: [
    '--enable-precise-memory-info', '--disable-dev-shm-usage',
    ...hardware ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl']
      : ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  ],
});
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1});
  const errors = [];
  page.on('pageerror', err => {errors.push(err.message); console.warn(err)});
  page.on('console', msg => {if(msg.type()==='error') {errors.push(msg.text()); console.warn(msg.text())}});
  await page.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    const match = url.pathname.match(/^\/npm\/three@0\.182\.0\/((?:build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js)$/);
    if (base && url.hostname === 'cdn.jsdelivr.net' && match) {
      return route.fulfill({path:resolve('node_modules/three',match[1]), contentType:'application/javascript',
        headers:{'Access-Control-Allow-Origin':'*'}});
    }
    errors.push('Unexpected network request ' + url);
    return route.abort();
  });
  const client = await page.context().newCDPSession(page);
  await client.send('Performance.enable');
  const cdp = async () => Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map(m => [m.name,m.value]));
  await page.goto(pathToFileURL(resolve(input)).href, {timeout:120000});
  await page.waitForFunction(() => window.shipViewer?.renderer.info.render.frame >= 1, null, {timeout:90000});
  const meta = await page.evaluate(() => {
    const {renderer, parts} = shipViewer, gl=renderer.getContext();
    const render = renderer.render.bind(renderer);
    window.draws = [];
    renderer.render = (...args) => {
      const start=performance.now();
      render(...args);
      draws.push({start, submit:performance.now()-start, calls:renderer.info.render.calls, triangles:renderer.info.render.triangles,
        caps:parts.reduce((n,p)=>n+p.copies.filter(c=>c.cap?.visible).length,0)});
    };
    window.frames = async n => {for(let i=0;i<n;i++) await new Promise(requestAnimationFrame)};
    window.gotoView = async (key,mission) => {
      const v=DATA.views.find(v=>v.key===key);
      if(mission && mission!==shipViewer.state.mission) shipViewer.setMission(mission);
      if(!v) throw Error('No such view '+key);
      shipViewer.show(v);
      await frames(3);
    };
    return {renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      model:DATA.name, loadMs:performance.now(), views:DATA.views.map(v=>v.key)};
  });
  console.log(meta);
  if (hardware && /swiftshader|llvmpipe|software/i.test(meta.renderer)) throw Error('Hardware not available');
  if (flags.includes('--shots')) {
    if (!flags.includes('--compact')) await page.setViewportSize({width:1920,height:1080});
    await page.evaluate(()=>frames(4));
    await page.screenshot({path:join(out,'viewer.png')});
    await page.keyboard.press('p');
    const shots = base ? [['ship'],['crew-cutaway'],['comms']] : await page.evaluate(() =>
      DATA.views.filter(v=>v.missions && !['engines','reactor','tank','shield','cabins'].includes(v.key))
        .map(v=>[v.key,v.missions[0]]));
    for (const [key,mission] of shots){
      await page.evaluate(([key,mission])=>gotoView(key,mission), [key,mission]);
      await page.screenshot({path:join(out,key+'.png')});
      console.log('Captured',key,mission || '');
    }
  } else await page.keyboard.press('p');
  if (!flags.includes('--shots-only')) {
    const result = { ...meta, cpu:cpus()[0].model, browser:browser.version(), runs:[] };
    for (const width of [1280,2560]) {
      const height = width*9/16;
      await page.setViewportSize({width,height});
      for (const scenario of ['exterior','orbit','cut','slider','selection','idle']) {
        const warm= ['cut','slider','selection'].includes(scenario) ? (base?'crew-cutaway':'carrier-cutaway') : 'ship';
        await page.evaluate(async ([warm,base])=>{
          shipViewer.pick(-1);
          await gotoView(warm,base ? null : 'both');
          await frames(3);
        },[warm,base]);
        const before = await cdp();
        const run = await page.evaluate(async ([scenario,steps])=>{
          const {renderer,parts,stats,state,controls,camera} = shipViewer;
          const slider=document.getElementById('cut-at');
          const index=parts.findIndex(p=>p.key==='pair-ring'), cpu=[], times=[];
          const start=performance.now(), initial=camera.position.clone();
          draws.length=0;
          if (scenario==='idle') await new Promise(done=>setTimeout(done,1200));
          else for(let i=0; i<steps; i++){
            if(i===0 || scenario!=='slider' || !stats) await frames(1);
            const t=performance.now(), prev=stats?.sliderUpdates;
            times.push(t);
            if(scenario==='orbit') {
              // Generate a real pointer drag, including OrbitControls and damping.
              const x=550+4*i;
              const event=(type,clientX,buttons)=>renderer.domElement.dispatchEvent(new PointerEvent(type,
                {clientX,clientY:310,buttons,button:0,bubbles:true,pointerId:1,pointerType:'mouse'}));
              if(!i) event('pointerdown',x-4,1);
              event('pointermove',x,1);
              if(i===steps-1) event('pointerup',x,0);
            } else if(scenario==='slider'){
              slider.value=String(435+((i*13)%135));
              slider.dispatchEvent(new Event('input',{bubbles:true}));
            } else if(scenario==='selection') shipViewer.pick(i%2?-1:index);
            else {
              // Explicit full-quality redraw for static scenes. Idle is measured separately.
              shipViewer.invalidate?.();
            }
            const elapsed=performance.now()-t;
            if(scenario==='slider' && prev!==undefined){
              await frames(1);
              if(stats.sliderUpdates===prev) throw Error('Slider did not update');
              cpu.push(elapsed+stats.lastSliderMs);
            } else cpu.push(elapsed);
          }
          await frames(1);
          if(scenario==='orbit' && camera.position.distanceTo(initial)<0.01) throw Error('Orbit did not move');
          const quantile=(values,q=.5)=>values.length ? values.sort((a,b)=>a-b)[Math.floor(q*(values.length-1))] : null;
          const measure=(k,q)=>quantile(draws.map(d=>d[k]),q);
          const gaps=draws.slice(1).map((d,i)=>d.start-draws[i].start);
          return {scenario, elapsedMs:performance.now()-start, inputs:times.length, draws:draws.length,
            frameMs:quantile(gaps), p95FrameMs:quantile(gaps,.95), medianWorkMs:quantile(cpu), p95WorkMs:quantile(cpu,.95),
            submitMs:measure('submit'), calls:measure('calls'),triangles:measure('triangles'),caps:measure('caps'),
            geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,heapMiB:performance.memory.usedJSHeapSize/1048576,
            cut:state.cut, sliderUpdates:stats?.sliderUpdates, software:stats?.software};
        },[scenario, hardware ? 36 : 9]);
        const after = await cdp();
        Object.assign(run,{width,height,threadTaskMs:1000*(after.TaskDuration-before.TaskDuration),scriptMs:1000*(after.ScriptDuration-before.ScriptDuration)});
        console.log(width,scenario,run.draws,run.frameMs,run.medianWorkMs,run.triangles,run.caps);
        result.runs.push(run);
        await writeFile(join(out,hardware?'gpu.json':'software.json'),JSON.stringify(result,null,2)+'\n');
        if (scenario==='orbit') await page.waitForTimeout(2500);
      }
    }
  }
  if(errors.length) throw Error(errors.join('\n'));
} finally {await browser.close()}
