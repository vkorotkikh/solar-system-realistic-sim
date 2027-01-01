import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import type { Mesh, SphereGeometry, Sprite, WebGLRenderer } from 'three';
import {
  compatible, healthy, observeLabelServices, openLabelScene, screenUp, type LabelDraw, type LabelProbe, type XYZ,
} from './fixtures/label-probe';

// FE-LABEL-SCALE: observe the first completed render after each trusted scale change.
// No product hook, source rewriting, matrix update, camera/object/control or RAF mutation.
interface Draw extends LabelDraw {
  bodyRadiusAu: number; geometryRadius: number; meshScale: number[]; bodyMeshId: string;
  realistic: boolean; scaleSerial: number; gapPixels: number;
}
interface Probe extends LabelProbe<Draw> {
  scaleChanges: { checked: boolean; atDraw: number }[];
  firstScaleDraws: Record<string, Draw>;
}
interface ProbeWindow extends Window { __labelProbe: Probe; __THREE_DEVTOOLS__: EventTarget }

async function routeAndObserve(page: Page, baseURL: string) {
  const errors = await observeLabelServices(page, baseURL);
  await page.addInitScript(() => {
    const owned = window as unknown as ProbeWindow;
    const probe: Probe = owned.__labelProbe = { rendererCount: 0, draws: 0, first: null, latest: null,
      errors: [], scaleChanges: [], firstScaleDraws: {} };
    document.addEventListener('change', event => {
      const target = event.target;
      if (event.isTrusted && target instanceof HTMLInputElement && target.id === 'toggle-realistic-scale') {
        probe.scaleChanges.push({ checked: target.checked, atDraw: probe.draws });
      }
    }, { capture: true, passive: true });
    // Column-major scalar projection of cloned existing matrices. No scene update.
    function transformed(m: number[], p: XYZ): XYZ {
      const [x, y, z] = p;
      const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      return [(m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w,
        (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w,
        (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!) / w];
    }
    const hook = new EventTarget(); owned.__THREE_DEVTOOLS__ = hook;
    hook.addEventListener('observe', event => {
      const renderer = (event as CustomEvent<WebGLRenderer & { isWebGLRenderer: boolean }>).detail;
      if (!renderer?.isWebGLRenderer) return;
      probe.rendererCount++;
      const render = renderer.render;
      renderer.render = function (this: WebGLRenderer, ...args: Parameters<WebGLRenderer['render']>) {
        const result = Reflect.apply(render, this, args); // Original render FIRST; same this, arguments and return.
        probe.draws++;
        try {
          const [scene, camera] = args;
          const sun = scene.getObjectByName('Sun');
          if (!sun) throw new Error('actual scene has no named Sun body');
          const candidates = sun.children.filter(child => {
            const sprite = child as Sprite, image = sprite.material?.map?.image as HTMLCanvasElement | undefined;
            return sprite.isSprite && image instanceof HTMLCanvasElement && image.width === 256 && image.height === 64;
          });
          if (candidates.length !== 1) throw new Error(`expected one direct Sun label sprite, found ${candidates.length}`);
          const surfaces: Mesh<SphereGeometry>[] = [];
          sun.traverse(child => {
            const mesh = child as Mesh<SphereGeometry>;
            if (mesh.isMesh && child.userData.bodyId === 'sun') surfaces.push(mesh);
          });
          if (surfaces.length !== 1) throw new Error(`expected one actual Sun body mesh, found ${surfaces.length}`);
          const surface = surfaces[0]!, geometryRadius = surface.geometry.parameters.radius;
          const toggle = document.getElementById('toggle-realistic-scale');
          if (!(toggle instanceof HTMLInputElement)) throw new Error('actual scale checkbox missing');
          const sprite = candidates[0] as Sprite, map = sprite.material.map!;
          const bodyMatrix = sun.matrixWorld.elements.slice(), labelMatrix = sprite.matrixWorld.elements.slice();
          const view = camera.matrixWorldInverse.elements.slice(), projection = camera.projectionMatrix.elements.slice();
          const bodyWorld: XYZ = [bodyMatrix[12]!, bodyMatrix[13]!, bodyMatrix[14]!];
          const labelWorld: XYZ = [labelMatrix[12]!, labelMatrix[13]!, labelMatrix[14]!];
          const bodyView = transformed(view, bodyWorld), labelView = transformed(view, labelWorld);
          const viewDelta: XYZ = [labelView[0] - bodyView[0], labelView[1] - bodyView[1], labelView[2] - bodyView[2]];
          // Measure the rendered billboard edges through the camera projection.
          // CSS height, not the scaled WebGL drawing buffer, is the label contract.
          const viewportHeight = renderer.domElement.clientHeight;
          const top = transformed(projection, [labelView[0], labelView[1] + sprite.scale.y / 2, labelView[2]]);
          const bottom = transformed(projection, [labelView[0], labelView[1] - sprite.scale.y / 2, labelView[2]]);
          const pixelHeight = (top[1] - bottom[1]) * viewportHeight / 2;
          // The gap is measured from the sphere's limb, d*tan(asin(r/d)) in the centre's depth plane, not from r.
          const bodyDepth = -bodyView[2], limbRadius = bodyDepth * Math.tan(Math.asin(geometryRadius * surface.scale.x / bodyDepth));
          const bodyTop = transformed(projection, [bodyView[0], bodyView[1] + limbRadius, bodyView[2]]);
          const gapPixels = (bottom[1] - bodyTop[1]) * viewportHeight / 2;
          const image = map.image as HTMLCanvasElement;
          const draw: Draw = { pixelHeight, gapPixels, index: probe.draws, sunName: sun.name, candidates: candidates.length,
            bodyRadiusAu: geometryRadius * surface.scale.x, geometryRadius, meshScale: surface.scale.toArray(), bodyMeshId: surface.uuid,
            realistic: toggle.checked, scaleSerial: probe.scaleChanges.length,
            cameraQuaternion: camera.quaternion.toArray(), bodyWorld, labelWorld, bodyView, labelView,
            bodyNdc: transformed(projection, bodyView), labelNdc: transformed(projection, labelView), viewDelta,
            worldMagnitude: Math.hypot(...labelWorld.map((v, i) => v - bodyWorld[i]!)),
            localMagnitude: sprite.position.length(), scale: sprite.scale.toArray(), visible: sprite.visible,
            parentVisible: sun.visible, materialId: sprite.material.uuid, mapId: map.uuid, imageSize: [image.width, image.height] };
          probe.first ??= draw; probe.latest = draw;
          if (draw.scaleSerial > 0) probe.firstScaleDraws[String(draw.scaleSerial)] ??= draw;
        } catch (error) { if (probe.errors.length < 8) probe.errors.push(String(error)); }
        return result;
      };
    });
  });
  return errors;
}

async function snapshot(page: Page) { return page.evaluate(() => (window as unknown as ProbeWindow).__labelProbe); }
async function retain(page: Page, testInfo: TestInfo, errors: Awaited<ReturnType<typeof routeAndObserve>>) {
  const body = Buffer.from(JSON.stringify({ fixtureScope: 'FE-LABEL-SCALE passive actual-render radius/offset; synthetic services; projected geometry only; no raster/science/font claim',
    probe: await snapshot(page), ...errors }, null, 2));
  await writeFile(testInfo.outputPath('label-observations.json'), body);
  await testInfo.attach('label-observations.json', { body, contentType: 'application/json' });
}

test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'native actual-render camera control probe'); });
test.setTimeout(90_000);

function sameRadiusPolicy(draw: Draw) {
  expect(Number.isFinite(draw.bodyRadiusAu)).toBe(true);
  expect(draw.bodyRadiusAu).toBeGreaterThan(0);
  expect(draw.geometryRadius).toBe(1);
  expect(draw.meshScale).toEqual([draw.meshScale[0], draw.meshScale[0], draw.meshScale[0]]);
  expect(draw.gapPixels, `draw ${draw.index}: CSS-pixel gap outside the current body limb`).toBeCloseTo(8, 6);
  expect(draw.worldMagnitude).toBeGreaterThan(draw.bodyRadiusAu);
  screenUp(draw);
}

test('supported scale toggle preserves Sun label pixel size and clearance through a real roundtrip', async ({ page, baseURL }, testInfo) => {
  const errors = await routeAndObserve(page, baseURL!);
  try {
    await openLabelScene(page);
    const before = await snapshot(page); healthy(before, errors);
    compatible(before.first!, before.first!); compatible(before.latest!, before.first!);
    expect(before.scaleChanges).toEqual([]);
    expect(before.first!.realistic).toBe(false); sameRadiusPolicy(before.first!); sameRadiusPolicy(before.latest!);
    await page.locator('summary[aria-controls="display-controls"]').click();
    await expect(page.locator('#display-controls')).toBeVisible();
    const toggle = page.locator('#toggle-realistic-scale');
    await expect(toggle).toHaveCount(1); await expect(toggle).not.toBeChecked();
    const label = page.locator('label.switch-control').filter({ has: toggle });
    await label.click(); await expect(toggle).toBeChecked();
    await expect.poll(async () => (await snapshot(page)).firstScaleDraws['1']?.index ?? 0, { timeout: 15_000 }).toBeGreaterThan(before.latest!.index);
    const real = await snapshot(page); healthy(real, errors);
    expect(real.scaleChanges.map(event => event.checked)).toEqual([true]);
    const realDraw = real.firstScaleDraws['1']!;
    expect(realDraw.index).toBeGreaterThan(real.scaleChanges[0]!.atDraw);
    expect(realDraw.realistic).toBe(true); expect(realDraw.bodyMeshId).toBe(before.first!.bodyMeshId);
    expect(realDraw.bodyRadiusAu).toBeLessThan(before.first!.bodyRadiusAu);
    compatible(realDraw, before.first!); sameRadiusPolicy(realDraw);
    await label.click(); await expect(toggle).not.toBeChecked();
    await expect.poll(async () => (await snapshot(page)).firstScaleDraws['2']?.index ?? 0, { timeout: 15_000 }).toBeGreaterThan(realDraw.index);
    const returned = await snapshot(page); healthy(returned, errors);
    expect(returned.scaleChanges.map(event => event.checked)).toEqual([true, false]);
    const back = returned.firstScaleDraws['2']!;
    expect(back.index).toBeGreaterThan(returned.scaleChanges[1]!.atDraw);
    expect(back.realistic).toBe(false); expect(back.bodyMeshId).toBe(before.first!.bodyMeshId);
    expect(Math.abs(back.bodyRadiusAu - before.first!.bodyRadiusAu)).toBeLessThan(1e-12);
    compatible(back, before.first!); sameRadiusPolicy(back);
    expect(returned.first).toEqual(before.first);
  } finally { await retain(page, testInfo, errors); }
});
