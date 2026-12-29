import { BufferAttribute, Group, InterleavedBufferAttribute, type LineSegments, type Mesh, Vector3 } from 'three';
import type { Line2 } from 'three/addons/lines/Line2.js';
import { assert, expect, it } from 'vitest';
import { AU_M, J2000_JD } from '../../../constants';
import { createCourseMap } from './courseMap';
import type { CourseForecast } from './courseTypes';
import { MarsFlight } from './marsFlight';

function setup() {
  const centre = new Vector3(4 * AU_M, -2 * AU_M, 0);
  const velocity = new Vector3(24_000, 0, 0);
  const reference = { name: 'Moon', centre, velocity, radius: 1e6 };
  const f = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), radius: 3389500, mu: 4.28e13 },
    { ...reference, centre: centre.clone(), mu: 4.9e12 },
  ]);
  f.position.copy(centre).add(new Vector3(0, 2e6, 0));
  const first = { position: f.position.clone(), time: 0, referenceCentre: centre };
  const second = {
    time: 2, position: first.position.clone().add(new Vector3(48_004, 3, 12)),
    referenceCentre: centre.clone().add(new Vector3(48_004, 0, 0)),
  };
  const report: CourseForecast = {
    elapsed: 0, horizon: 2, mode: 'coast', reference, path: [first, second],
  };
  const root = new Group();
  const map = createCourseMap(root);
  const group = root.children[0];
  const [line, alternate] = group.children as Line2[];
  const band = group.getObjectByName('Predicted clearance') as Mesh;
  const ticks = group.getObjectByName('Altitude intervals') as LineSegments;
  const end = () => new Vector3().fromBufferAttribute(line.geometry.getAttribute('instanceEnd'), 0).multiplyScalar(AU_M);
  return { f, report, map, group, line, alternate, end, band, ticks };
}

it('retains small local offsets at several AU and follows a moving Orbit centre without reuploading vertices', () => {
  const { f, map, report, group, line, end } = setup();
  f.startNavigation('Moon');
  map.update(f, report);
  expect(end().distanceTo(new Vector3(0, 3, 12))).toBeLessThan(.001);
  expect(group.position.distanceTo(f.position.clone().divideScalar(AU_M))).toBeLessThan(1e-14);
  const positions = line.geometry.getAttribute('instanceStart');
  assert(positions instanceof InterleavedBufferAttribute);
  const version = positions.data.version;
  f.pilot!.target.centre.x += 1000;
  map.update(f, report);
  expect(line.geometry.getAttribute('instanceStart')).toBe(positions);
  expect(positions.data.version).toBe(version);
  expect(group.position.x * AU_M - f.position.x).toBeCloseTo(1000, 2);
  map.update(f, { ...report, reference: { ...report.reference, name: 'Other' } });
  expect(end().distanceTo(new Vector3(4, 3, 12))).toBeLessThan(.001);
  const path = report.path.map(p => ({ ...p, mapCentre: p.referenceCentre, referenceCentre: new Vector3() }));
  map.update(f, { ...report, path, reference: { ...report.reference, name: 'Other', centre: new Vector3() } });
  expect(end().distanceTo(new Vector3(0, 3, 12))).toBeLessThan(.001);
});

it('preserves the Mars frame on warnings and hides the dashed suggestion when the conflict clears', () => {
  const { f, map, report, group, line, alternate, end } = setup();
  expect(group.visible).toBe(false);
  const diversion = [report.path[0], { time: 2, position: f.position.clone().add(new Vector3(0, 0, 250)) }];
  map.update(f, {
    ...report,
    hazard: { kind: 'impact', body: report.reference, time: 2, clearance: 0 },
    alternative: { path: diversion, action: 'Coast', clearance: 50, direction: null },
  });
  expect(group.visible).toBe(true);
  expect(end().distanceTo(new Vector3(48_004, 3, 12))).toBeLessThan(.01);
  expect(line.material.color.getHex()).toBe(0xff7869);
  expect(alternate.visible).toBe(true);
  expect(alternate.material.dashed).toBe(true);
  expect(alternate.material.linewidth).toBeGreaterThanOrEqual(3);
  expect(alternate.geometry.getAttribute('instanceDistanceEnd').getX(0) * AU_M).toBeCloseTo(250, 3);
  map.update(f, report);
  expect(line.material.color.getHex()).toBe(0x69f3e2);
  expect(alternate.visible).toBe(false);
  map.update(f, null);
  expect(group.visible).toBe(false);
  f.impact = 'Mars';
  map.update(f, report);
  expect(group.visible).toBe(false);
});

it('reuses the paths across full and impact-shortened reports without drawing the old tail', () => {
  const { f, map, report, line } = setup();
  const path = Array.from({ length: 121 }, (_, i) => ({
    time: i * 5, position: f.position.clone().add(new Vector3(0, i * 100, 0)),
  }));
  map.update(f, { ...report, horizon: 600, path });
  const buffer = line.geometry.getAttribute('instanceStart');
  expect(line.geometry.instanceCount).toBe(120);
  map.update(f, report);
  expect(line.geometry.getAttribute('instanceStart')).toBe(buffer);
  expect(line.geometry.instanceCount).toBe(1);
});

it('drops from the plotted course to the moving map body even on a different warning reference', () => {
  const { f, map, report, end, band, ticks } = setup();
  f.startNavigation('Moon');
  const path = report.path.map(p => ({ ...p, mapCentre: p.referenceCentre, referenceCentre: new Vector3() }));
  const other = { ...report, path, reference: { ...report.reference, name: 'Other', centre: new Vector3(), radius: 10 } };
  map.update(f, other);
  expect(band.visible && ticks.visible).toBe(true);
  const points = band.geometry.getAttribute('position');
  assert(points instanceof BufferAttribute);
  expect(ticks.geometry.getAttribute('position')).toBe(points);
  const local = (i: number) => new Vector3().fromBufferAttribute(points, i).multiplyScalar(AU_M);
  expect(local(2)).toEqual(end());
  const origin = f.position.clone().sub(report.reference.centre);
  expect(local(3).add(origin).distanceTo(local(2).add(origin).setLength(report.reference.radius))).toBeLessThan(.1);
  const version = points.version;
  f.pilot!.target.centre.y += 5000;
  map.update(f, other);
  expect(points.version).toBe(version);
});

it('uses two-minute altitude lines, collapses radial overlap and clears the old tail on a shortened path', () => {
  const { f, map, report, band, ticks } = setup();
  const path = Array.from({ length: 121 }, (_, i) => ({
    time: 5 * i, position: new Vector3(Math.cos(i / 180), 0, Math.sin(i / 180)).multiplyScalar(f.marsRadius + 400_000),
  }));
  map.update(f, { ...report, path });
  const points = band.geometry.getAttribute('position');
  expect(band.geometry.drawRange.count).toBe(6 * 120);
  expect(ticks.geometry.drawRange.count).toBe(12);
  expect(ticks.geometry.index!.getX(2)).toBe(2 * 24);
  const descent = [0, 120, 180].map(time => ({ time, position: new Vector3(f.marsRadius + (180 - time) * 500, 0, 0) }));
  map.update(f, { ...report, path: descent });
  expect(band.geometry.getAttribute('position')).toBe(points);
  expect(band.geometry.drawRange.count).toBe(12);
  expect(ticks.geometry.drawRange.count).toBe(2);
  map.update(f, { ...report, path: [...descent.slice(0, 2), report.path[1]] });
  expect(ticks.visible || band.visible).toBe(false);
  map.update(f, report);
  expect(ticks.visible || band.visible).toBe(false);
});
