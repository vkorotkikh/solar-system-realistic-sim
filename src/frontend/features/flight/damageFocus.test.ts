/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { damagePresets } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { AU_M, J2000_JD } from '../../../constants';
import { loadFlightView } from './flightView';
import { MarsFlight } from './marsFlight';
import { scirocco } from './vehicles';

const carrier = () => new MarsFlight(J2000_JD, () => [
  { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 },
], scirocco);

async function inspect() {
  const url = new URL('../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb', import.meta.url);
  const model = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(url)).buffer, '');
  const camera = new PerspectiveCamera(58, 1.6, 12 / AU_M, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const view = await loadFlightView(camera, controls, scirocco).finally(() => loader.mockRestore());
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = carrier();
  flight.steer('manual'); // No prograde heading in an initially stationary test field.
  view.update(flight, mars);
  function focus(id: string) {
    const preset = damagePresets.find(p => p.partId === id)!;
    const part = flight.damage!.parts.find(p => p.id === id)!;
    view.select('damage', flight, { ...preset, focus: preset.focus! });
    return { preset, part };
  }
  return { camera, controls, flight, focus, mars, model, view };
}

it('frames the entire railgun above the flight controls on a close approach', async () => {
  const { camera, controls, flight, focus, mars, view } = await inspect();
  const { part } = focus('railgunS');
  const point = new Vector3();
  for (const aspect of [1.2, 390 / 844]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    view.update(flight, mars, true);
    controls.update();
    camera.updateMatrixWorld();
    view.root.updateMatrixWorld();
    let extent = 0, bottom = 1;
    for (const { mesh } of part.meshes) {
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld).project(camera);
        extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
        bottom = Math.min(bottom, point.y);
      }
    }
    expect(extent).toBeLessThan(.95);
    expect(bottom).toBeGreaterThan(-.46);
  }
  view.dispose();
}, 30_000);

it('tracks the zoomed impact through breakup and rebinds a launched boat on orbit reset', async () => {
  const { camera, controls, flight, focus, mars, model, view } = await inspect();
  const { preset, part: boat } = focus('dropship1');
  const surface = () => boat.meshes.reduce((sum, { mesh: { geometry: g } }) =>
    sum + Math.min(g.drawRange.count, (g.index ?? g.attributes.position).count), 0);
  const intact = surface();
  // A manual orbit and zoom should survive both the hit and the change in COM.
  camera.position.sub(controls.target).applyAxisAngle(camera.up, .2).multiplyScalar(.85).add(controls.target);
  controls.update();
  const zoom = controls.getDistance() * AU_M;
  expect(zoom).toBeLessThan(scirocco.lengthM / 3);
  let remaining = intact;
  for (let i = 0; i < 5 && boat.health > 0; i++) {
    const eye = camera.position.clone().sub(controls.target).normalize();
    expect(flight.simulateHit({ ...preset, kind: 'rail' })?.entryPartId).toBe(boat.id);
    flight.advance(.1);
    view.update(flight, mars, true);
    controls.update();
    expect(surface()).toBeLessThan(remaining);
    remaining = surface();
    const point = view.root.getObjectByName('Scirocco damage')!.localToWorld(new Vector3(...preset.focus!));
    expect(controls.target.distanceTo(point) * AU_M).toBeLessThan(.001);
    expect(controls.getDistance() * AU_M).toBeCloseTo(zoom, 3);
    expect(camera.position.clone().sub(controls.target).angleTo(eye)).toBeLessThan(.01);
  }
  expect(remaining).toBe(0);
  flight.repairDamage();
  flight.advance(120);
  view.update(flight, mars);
  expect(surface()).toBe(intact);
  expect(flight.launchDrop(0)).toBeUndefined();
  view.update(flight, mars);
  expect(model.scene.getObjectByName('Dropship_1')).toBeUndefined();
  const reset = carrier();
  view.update(reset, mars);
  expect(model.scene.getObjectByName('Dropship_1')).toBeDefined();
  expect(reset.simulateHit({ ...preset, kind: 'rail' })?.entryPartId).toBe(boat.id);
  view.dispose();
}, 30_000);
