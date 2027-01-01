import { Euler, Quaternion, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { plumeLength } from './pilotHoloEmitter';
import { pilotHoloModel } from './pilotHoloModel';
import { makeHull } from './pilotHoloSurface';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

afterEach(() => { vi.unstubAllGlobals(); });

it('reuses the painted hull until the camera sees a different attitude', () => {
  const noop = () => {};
  const layer = {
    setTransform: noop, clearRect: vi.fn(), save: noop, restore: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, closePath: noop, fill: noop, stroke: noop,
  };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => layer }) });
  const hull = makeHull(arsia, 3);
  const pose = new Quaternion().setFromEuler(new Euler(.2, .35, -.2));
  const fit = hull.project(pose);
  expect(hull.project(pose.clone())).toBe(fit);
  expect(hull.project(new Quaternion(-pose.x, -pose.y, -pose.z, -pose.w))).toBe(fit);
  expect(layer.clearRect).toHaveBeenCalledOnce();
  pose.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  expect(hull.project(pose)).toBeLessThan(fit);
  expect(layer.clearRect).toHaveBeenCalledTimes(2);
});

it.each([arsia, pavonis, ascraeus, scirocco, kite])('keeps the $name stern legible at a constant zoom while rolling', vehicle => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const hull = makeHull(vehicle, 4);
  const { points } = pilotHoloModel(vehicle);
  const aft = new Quaternion(0, 1, 0, 0);
  const zoom = hull.project(aft);
  const radius = Math.max(...points.map(p => Math.hypot(p.x, p.y))) * zoom * hull.scale;
  expect(radius).toBeGreaterThan(48);
  expect(radius).toBeLessThan(57);
  for (const angle of [.33, Math.PI / 4, Math.PI / 2]) {
    const rolled = aft.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle));
    expect(hull.project(rolled)).toBeCloseTo(zoom, 8);
  }
});

it.each([arsia, pavonis, ascraeus, scirocco, kite])('fits full $name plumes through a rolled flip', vehicle => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const hull = makeHull(vehicle, 3);
  const aftZ = ((vehicle.nozzleStationM ?? 0) - vehicle.lengthM / 2) * hull.scale - plumeLength(1);
  let xMax = 0, yMax = 0;
  for (let step = 0; step < 72; step++) {
    const angle = step * Math.PI / 36;
    const pose = new Quaternion().setFromEuler(new Euler(angle, 2 * angle, .5 * angle));
    const fit = hull.project(pose);
    for (const [x, y] of vehicle.nozzles) {
      const tip = new Vector3(x * hull.scale, y * hull.scale, aftZ).applyQuaternion(pose).multiplyScalar(fit);
      xMax = Math.max(xMax, Math.abs(tip.x));
      yMax = Math.max(yMax, Math.abs(tip.y));
    }
  }
  // Allow five pixels for the luminous plume and keep clear of the projector.
  expect(xMax + 5).toBeLessThan(129);
  expect(yMax + 5).toBeLessThan(67);
});
