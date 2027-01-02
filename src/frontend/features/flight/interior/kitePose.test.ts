import { CylinderGeometry, Group, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { MarsFlight } from '../marsFlight';
import { createFlyingKite, placeKiteAtBay } from './kitePose';

function openBay() {
  const flight = new MarsFlight(2451545, () => [
    {name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500},
  ]);
  for (const action of ['vent', 'open'] as const) {
    expect(flight.operateBay(action)).toBeNull();
    flight.advance(400);
  }
  return flight;
}

it('pivots about the berth and hands off to the inertial pose without moving either tip', () => {
  const flight = openBay();
  const craft = new Group();
  placeKiteAtBay(craft, flight);
  expect(craft.position.length()).toBe(0);
  const bow = () => new Vector3(0, 0, 1).applyQuaternion(craft.quaternion);
  expect(bow().z).toBe(1);
  expect(flight.operateBay('deploy')).toBeNull();
  flight.advance(flight.bay.secondsToEvent + 20);
  placeKiteAtBay(craft, flight);
  expect(craft.position.length()).toBe(0);
  expect(bow().y).toBeCloseTo(-Math.SQRT1_2);
  expect(bow().z).toBeCloseTo(Math.SQRT1_2);
  flight.advance(20);
  placeKiteAtBay(craft, flight);
  expect(craft.position.length()).toBe(0);
  expect(bow().y).toBeCloseTo(-1);
  const before = craft.quaternion.clone();
  expect(flight.operateBay('launch')).toBeNull();
  placeKiteAtBay(craft, flight);
  expect(craft.position.length()).toBeLessThan(1e-7);
  expect(craft.quaternion.angleTo(before)).toBeLessThan(1e-7);
  flight.advance(45);
  placeKiteAtBay(craft, flight);
  expect(craft.position.y).toBeLessThan(-85);
  expect(flight.operateBay('close')).toBeNull();
  flight.advance(12);
  placeKiteAtBay(craft, flight);
  expect(flight.bay.doors).toBe(0);
  expect(craft.position.y).toBeLessThan(-105);
});

it('opposes and reverses the pitch jets, then uses only the axial ports during powered departure', () => {
  const flight = openBay();
  const { root, updateJets } = createFlyingKite();
  const pitch = root.getObjectByName('Kite pitch jets')!;
  const axial = root.getObjectByName('Kite departure jets')!;
  expect(pitch.children).toHaveLength(4);
  expect(axial.children).toHaveLength(4);
  function check(dt: number, torque: -1 | 0 | 1, powered = false) {
    flight.advance(dt);
    updateJets(flight);
    expect(pitch.visible).toBe(!!torque);
    expect(axial.visible).toBe(powered);
    if (torque) for (const jet of pitch.children) {
      const exhaust = new Vector3(0, 1, 0).applyQuaternion(jet.quaternion).multiply(pitch.scale);
      expect(Math.sign(exhaust.y * jet.position.z)).toBe(torque);
    }
  }
  check(0, 0);
  expect(flight.operateBay('deploy')).toBeNull();
  const release = flight.bay.secondsToEvent;
  check(release / 2, 0);
  check(release / 2 + 10, 1);
  check(20, -1);
  check(10, 0);
  expect(flight.operateBay('recover')).toBeNull();
  check(10, -1);
  check(20, 1);
  check(10 + release, 0);
  expect(flight.operateBay('deploy')).toBeNull();
  check(release + 40, 0);
  expect(flight.operateBay('launch')).toBeNull();
  check(15, 0, true);
  for (const jet of axial.children) {
    expect(new Vector3(0, 1, 0).applyQuaternion(jet.quaternion).z).toBeCloseTo(-1);
  }
  // The shorter phases of the pulsing jet produce a wider cone at the bell rim.
  const rim = -KITE.lengthM / 2 + KITE.nozzleStationM;
  const p = new Vector3();
  let radius = 0;
  root.updateMatrixWorld();
  root.traverseVisible(part => {
    if (!(part instanceof Mesh) || part.parent === axial) return;
    const vertices = part.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld);
      if (Math.abs(p.z - rim) < .001) radius = Math.max(radius, Math.hypot(p.x, p.y));
    }
  });
  expect(radius).toBeGreaterThan(5);
  for (let frame = 0; frame < 30; frame++) {
    check(1 / 30, 0, true);
    for (const jet of axial.children) {
      const { radiusTop, radiusBottom, height } = (jet as Mesh<CylinderGeometry>).geometry.parameters;
      const t = (jet.position.z - rim) / (height * jet.scale.y);
      const width = radiusBottom + (radiusTop - radiusBottom) * t;
      expect(Math.hypot(jet.position.x, jet.position.y) - width).toBeGreaterThan(radius);
    }
  }
  updateJets(); // Reset the offline preview mid-burn.
  expect(axial.visible).toBe(false);
  check(16, 0);
  check(30, 0);
});
