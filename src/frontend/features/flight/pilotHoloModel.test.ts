import { Box3, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { pilotHoloModel } from './pilotHoloModel';
import { arsia, ascraeus, kite, pavonis, scirocco, type FlightVehicle } from './vehicles';

// Maximum beam across the exterior GLB vertices, including wings and mounts.
const fleet = [
  { vehicle: arsia, beamM: 207.71 },
  { vehicle: pavonis, beamM: 140.58 },
  { vehicle: ascraeus, beamM: 140.58 },
  { vehicle: scirocco, beamM: 100.64 },
  { vehicle: kite, beamM: 24.2 },
];

it.each(fleet)('keeps $vehicle.name in frame at shipyard proportions through every attitude', ({ vehicle, beamM }) => {
  const model = pilotHoloModel(vehicle);
  expect(pilotHoloModel(vehicle)).toBe(model);
  const { points, faces } = model;
  const pxPerM = 136 / vehicle.lengthM;
  const { min, max } = new Box3().setFromPoints(points);
  expect(min.z).toBeCloseTo(-vehicle.lengthM / 2);
  expect(max.z).toBeCloseTo(vehicle.lengthM / 2);
  expect(Math.abs(max.x - min.x - beamM) * pxPerM).toBeLessThan(1);

  // Rotation preserves radius. Vertical framing can only reduce the projected beam.
  const radius = Math.max(...points.map(point => point.length()));
  expect(radius * pxPerM).toBeLessThan(92);
  expect(faces.some(face => face.tone === 'hull')).toBe(true);
  for (const { indices } of faces) {
    const [a, b, c] = indices;
    expect(indices.length >= 3 && indices.every(i => i in points)).toBe(true);
    expect(new Triangle(points[a], points[b], points[c]).getArea()).toBeGreaterThan(0);
  }
});

it.each(fleet)('aligns the aft-facing $vehicle.name apertures with the engine nozzles', ({ vehicle }) => {
  const { points, faces } = pilotHoloModel(vehicle);
  const exits = faces.filter(face => face.tone === 'drive').map(({ indices }) => {
    const rim = indices.map(i => points[i]);
    expect(Triangle.getNormal(rim[0], rim[1], rim[2], new Vector3()).z).toBeCloseTo(-1);
    const centre = rim.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(rim.length);
    expect(rim[0].distanceTo(centre)).toBeCloseTo(vehicle.nozzleRadiusM);
    return centre;
  });
  expect(exits).toHaveLength(vehicle.nozzles.length);
  const z = (vehicle.nozzleStationM ?? 0) - vehicle.lengthM / 2;
  for (const [x, y] of vehicle.nozzles) {
    const centre = new Vector3(x, y, z);
    expect(Math.min(...exits.map(exit => exit.distanceTo(centre)))).toBeLessThan(1e-6);
  }
});

it('distinguishes Acheron from its sister ship Pavonis by its raised dorsal battery', () => {
  const dorsal = (vehicle: FlightVehicle) => Math.max(...pilotHoloModel(vehicle).points
    .filter(p => p.z > 0).map(p => p.y));
  expect((dorsal(ascraeus) - dorsal(pavonis)) * 136 / ascraeus.lengthM).toBeGreaterThan(1);
});
