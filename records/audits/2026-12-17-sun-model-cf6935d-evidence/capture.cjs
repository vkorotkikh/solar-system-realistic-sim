// Capture the controlled comparisons from either revision's Vite server.
// From repository root: node <path>/capture.cjs http://127.0.0.1:5173 /tmp/output main
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');
const [origin, out, label] = process.argv.slice(2);

async function capture() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.route('**/solar-probe', route => route.fulfill({
      contentType: 'text/html', body: '<!doctype html><body></body>'
    }));
    await page.goto(origin + '/solar-probe');
    for (const view of ['wide', 'disc', 'close', 'arc']) {
      const png = await page.evaluate(async view => {
        const modulePath = '/src/frontend/features/solar/sunVisuals.ts';
        const moduleText = await (await fetch(modulePath)).text();
        const T = await import(moduleText.match(/from "([^"]*three\.js[^"]*)"/)[1]);
        const V = await import(modulePath);
        const { SOLAR_RADIUS_AU: r } = await import('/src/frontend/features/solar/solarDisplayScale.ts');
        const { SolarFlareManager } = await import('/src/frontend/features/solar/solarFlares.ts');
        const { solarFlareParamsInSurfaceFrame } = await import('/src/frontend/features/solar/solarGeometryContract.ts');
        const { generatePlanetTexture } = await import('/src/textures.ts');
        const renderer = new T.WebGLRenderer({ antialias: true });
        renderer.setSize(940, 740);
        const texture = new T.CanvasTexture(generatePlanetTexture('sun'));
        texture.colorSpace = T.SRGBColorSpace;
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 4;
        const scene = new T.Scene(), spin = new T.Group(), fixed = new T.Group();
        const geo = new T.SphereGeometry(1, 128, 96);
        scene.background = new T.Color('#050811');
        scene.add(spin, fixed);
        const camera = new T.PerspectiveCamera(58, 940 / 740, r * 0.00035, r * 20000);
        const material = V.createSunSurfaceMaterial(texture);
        const sun = new T.Mesh(geo, material);
        sun.scale.setScalar(r);
        spin.add(sun);
        const manager = new SolarFlareManager(fixed, spin);
        const timeSec = 8, activity = 0.8;
        const random = Math.random;
        let seed = 142;
        Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        const corona = V.createSunCoronaShell(geo);
        corona.scale.setScalar(r * 4);
        const chromo = V.createChromosphereLayer(r);
        V.updateChromosphereLayer(chromo, timeSec, activity, {});
        const transition = V.createTransitionRegionShell(geo, r);
        V.updateTransitionRegionShell(transition, timeSec, activity);
        scene.add(V.createSunGlow(r), corona, transition, chromo);
        Math.random = random;
        V.updateSunMaterialUniforms({ sunSurfaceMaterial: material, sunCoronaMaterial: corona.material,
          timeSec, activity, sunDisplayRadius: r });
        V.updateSunspotUniforms(material, activity, timeSec);
        if (view === 'arc') {
          const base = new T.Vector3(0.855, -0.065, 0.518).normalize();
          const sink = new T.Vector3(0.855, 0.09, 0.518).normalize();
          manager.spawnFeatureFlare({ id: 'flare-1', base_dir: base.toArray(), paired_dir: sink.toArray(),
            brightness: 0.85, emergence: 0.88, peak_extent_solar_radii: 3.2, expansion_speed_kms: 1800 },
            r, activity, 0.82);
          if (manager.events.length !== 1) throw new Error('Missing controlled event');
          manager.events[0].update(timeSec);
          V.updateSunFlaresUniforms(material, solarFlareParamsInSurfaceFrame(manager.getActiveFlaresParams()));
          const target = new T.Vector3(0.855, 0.012, 0.518).normalize().multiplyScalar(r * 1.09);
          camera.position.copy(target).addScaledVector(new T.Vector3(-0.518, 0, 0.855), r * 0.35);
          camera.lookAt(target);
        } else {
          material.uniforms.sunspotSeeds.value[0].set(Math.PI / 2 - 0.014, 0.006, 0.042, 0.95);
          material.uniforms.sunspotPatternSeeds.value[0] = 0.375;
          camera.position.set(0, 0, r * ({ wide: 10.5, disc: 2.52, close: 1.10 })[view]);
          camera.lookAt(0, 0, 0);
        }
        renderer.render(scene, camera);
        const png = renderer.domElement.toDataURL('image/png');
        if (renderer.getContext().getError()) throw new Error('WebGL error');
        manager.dispose();
        texture.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        return png.split(',')[1];
      }, view);
      if (errors.length) throw new Error(errors.join('\n'));
      fs.writeFileSync(path.join(out, label + '-' + view + '.png'), Buffer.from(png, 'base64'));
    }
  } finally {
    await browser.close();
  }
}
capture().catch(error => { console.error(error); process.exitCode = 1; });
