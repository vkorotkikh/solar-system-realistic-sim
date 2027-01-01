import { Box3, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { pilotHoloModel } from './pilotHoloModel';
import { arsia, ascraeus, kite, pavonis, scirocco, type FlightVehicle } from './vehicles';

// Extrema of the shipyard GLBs' POSITION vertices after node transforms,
// rotated +90° about X to put the bow along +Z and the dorsal side along +Y.
const fleet = [
  { vehicle: arsia, bowHalfBeamM: 58.88, beamM: 207.71, bottomM: -103.85, topM: 103.85 },
  { vehicle: pavonis, bowHalfBeamM: 30.27, beamM: 140.58, bottomM: -64.32, topM: 64.32 },
  { vehicle: ascraeus, bowHalfBeamM: 48, beamM: 140.58, bottomM: -64.32, topM: 64.32 },
  { vehicle: scirocco, bowHalfBeamM: 41.34, beamM: 100.64, bottomM: -52.73, topM: 43.78 },
  { vehicle: kite, bowHalfBeamM: 8.53, beamM: 24.2, bottomM: -10.18, topM: 10.18 },
];
const projectedLength = 181;

it.each(fleet)('keeps $vehicle.name in frame at shipyard proportions through every attitude', ({
  vehicle, beamM, bowHalfBeamM, bottomM, topM,
}) => {
  const model = pilotHoloModel(vehicle);
  expect(pilotHoloModel(vehicle)).toBe(model);
  const { points, faces } = model;
  const pxPerM = projectedLength / vehicle.lengthM;
  const { min, max } = new Box3().setFromPoints(points);
  expect(min.z).toBeCloseTo(-vehicle.lengthM / 2);
  expect(max.z).toBeCloseTo(vehicle.lengthM / 2);
  expect(Math.abs(max.x - min.x - beamM) * pxPerM).toBeLessThan(1);
  expect(Math.abs(min.y - bottomM) * pxPerM).toBeLessThan(1);
  expect(Math.abs(max.y - topM) * pxPerM).toBeLessThan(1);

  // Measure the forward quarter separately so the drives and wings cannot hide a missing bow.
  const bow = new Box3().setFromPoints(points.filter(p => p.z >= vehicle.lengthM / 4));
  expect(Math.abs(bow.min.x + bowHalfBeamM) * pxPerM).toBeLessThan(1);
  expect(Math.abs(bow.max.x - bowHalfBeamM) * pxPerM).toBeLessThan(1);

  // Rotation preserves radius. The unscaled 204px cache in pilotHoloSurface
  // must fit the widest stroke before the vertical fit shrinks it for the visor.
  const radius = Math.max(...points.map(point => point.length()));
  expect(radius * pxPerM + 1.1 / 2).toBeLessThan(204 / 2);
  const tones = faces.map(face => face.tone);
  expect(tones).toEqual(expect.arrayContaining(['hull', 'detail', 'armor', 'inset', 'glass']));
  expect(faces.length).toBeLessThanOrEqual(620);
});

it.each(fleet)('closes every $vehicle.name part with nondegenerate, outward-facing panels', ({ vehicle }) => {
  const { points, faces } = pilotHoloModel(vehicle);
  // Each directed edge belongs to just one panel. Its reverse must belong to the neighbour.
  const owner = new Map<string, number>();
  const panels = faces.map(({ indices }, id) => {
    expect(indices.length >= 3 && indices.every(i => i in points)).toBe(true);
    const reverse = indices.map((a, i) => {
      const b = indices[(i + 1) % indices.length];
      owner.set(`${a},${b}`, id);
      return `${b},${a}`;
    });
    const a = points[indices[0]];
    // The renderer culls and lights the whole panel using its first triangle.
    const normal = Triangle.getNormal(a, points[indices[1]], points[indices[2]], new Vector3());
    let volume6 = 0;
    for (let i = 2; i < indices.length; i++) {
      const b = points[indices[i - 1]], c = points[indices[i]];
      expect(Triangle.getNormal(a, b, c, new Vector3()).dot(normal), `panel ${id}`).toBeCloseTo(1, 8);
      volume6 += a.dot(new Vector3().crossVectors(b, c));
    }
    return { reverse, volume6 };
  });
  expect(owner.size).toBe(faces.reduce((n, face) => n + face.indices.length, 0));

  // Signed volume must be positive for each connected shell, even the smallest fittings.
  const visited = new Set<number>();
  for (const start of panels.keys()) {
    if (visited.has(start)) continue;
    let volume6 = 0;
    const part = new Set([start]);
    for (const id of part) {
      visited.add(id);
      volume6 += panels[id].volume6;
      for (const edge of panels[id].reverse) {
        const neighbour = owner.get(edge);
        if (neighbour === undefined) throw new Error(`Missing reverse edge ${edge} at panel ${id}`);
        part.add(neighbour);
      }
    }
    expect(volume6, `part starting at panel ${start}`).toBeGreaterThan(0);
  }
});

it.each(fleet)('aligns the aft-facing $vehicle.name apertures with the engine nozzles', ({ vehicle }) => {
  const { points, faces } = pilotHoloModel(vehicle);
  const exits = faces.filter(face => face.tone === 'drive').map(({ indices }) => {
    const rim = indices.map(i => points[i]);
    expect(Triangle.getNormal(rim[0], rim[1], rim[2], new Vector3()).z).toBeCloseTo(-1);
    const centre = rim.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(rim.length);
    for (const point of rim) expect(point.distanceTo(centre)).toBeCloseTo(vehicle.nozzleRadiusM);
    return centre;
  });
  expect(exits).toHaveLength(vehicle.nozzles.length);
  const z = (vehicle.nozzleStationM ?? 0) - vehicle.lengthM / 2;
  for (const [x, y] of vehicle.nozzles) {
    const centre = new Vector3(x, y, z);
    expect(Math.min(...exits.map(exit => exit.distanceTo(centre)))).toBeLessThan(1e-6);
  }
});

it('keeps Hyperion’s 70 m tower clear of the four brake shoulders', () => {
  const { points } = pilotHoloModel(arsia);
  // First two armour rings in the shipyard export, measured from the stern.
  for (const [station, flat] of [[290.125, 34], [326.125, 52]]) {
    const ring = points.filter(p => p.z + arsia.lengthM / 2 === station);
    expect(ring).toHaveLength(8);
    for (const { x, y } of ring) {
      expect(Math.max(Math.abs(x), Math.abs(y)) * 2).toBe(70);
      expect(Math.min(Math.abs(x), Math.abs(y)) * 2).toBe(flat);
    }
  }
});

it('distinguishes Acheron from Pavonis by its raised dorsal battery', () => {
  const dorsal = (vehicle: FlightVehicle) => Math.max(...pilotHoloModel(vehicle).points
    .filter(p => p.z > 0).map(p => p.y));
  // GLB dorsal heights in the forward half are 56.22 and 28.28 m.
  expect((dorsal(ascraeus) - dorsal(pavonis)) * projectedLength / ascraeus.lengthM).toBeGreaterThan(8);
});
