/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Box3, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { BayDynamics, KITE } from './bayDynamics';
import { isDoorPart, rigDoors } from './doorRig';
import { createBerth } from './interior/hangar';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';

async function loadModel(name: string) {
  const models = new URL('../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/', import.meta.url);
  const bytes = readFileSync(new URL(name + '.glb', models));
  // Keep the exported geometry and node transforms, skip browser texture decoding.
  const loader = new GLTFLoader().register(() => ({
    name: 'geometry-only', loadMaterial: async () => new MeshBasicMaterial(),
  }));
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

// Pitch preserves X and distance from that axis. The furthest vertex bounds
// every triangle throughout the turn, including the angles between frames.
function dockedBounds(kite: Object3D) {
  const docked = new Box3();
  let radius = 0;
  const v = new Vector3();
  kite.updateMatrixWorld();
  kite.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const position = part.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      docked.expandByPoint(v);
      radius = Math.max(radius, Math.hypot(v.y, v.z));
    }
  });
  return { docked, radius };
}

function checkClear(model: Object3D, passage: Box3, phase: string, turnRadius = 0) {
  const face = new Triangle();
  const corners = [face.a, face.b, face.c];
  const bounds = new Box3();
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const { index, attributes: { position } } = part.geometry;
    const vertex = (i: number, v: Vector3) =>
      v.fromBufferAttribute(position, index?.getX(i) ?? i).applyMatrix4(part.matrixWorld);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      vertex(i, face.a);
      vertex(i + 1, face.b);
      vertex(i + 2, face.c);
      if (!passage.intersectsTriangle(face)) continue;
      if (turnRadius) {
        // The retracted bridge sits in a corner of the box around the
        // turn. Bound the whole triangle's distance from the pitch axis.
        const { min, max } = bounds.setFromPoints(corners);
        const y = Math.max(0, min.y - KITE.centreZ, KITE.centreZ - max.y);
        const z = Math.max(0, min.z, -max.z);
        if (Math.hypot(y, z) >= turnRadius) continue;
      }
      throw new Error(part.name + ' obstructs ' + phase);
    }
  });
}

it('clears Kite’s full turn and bow-first departure through Hyperion’s exported doors', async () => {
  const arsia = await loadModel(ship.vehicleId);
  const kite = await loadModel('kite-corvette');
  arsia.updateMatrixWorld();
  const doors: Mesh[] = [];
  arsia.traverse(o => { if (o instanceof Mesh && isDoorPart(o)) doors.push(o); });
  expect(doors).toHaveLength(6);
  const movingLights = doors.find(o => o.userData.key === 'door-lights')!;
  const fixedLights = arsia.getObjectByName('apron-lights-1')!;
  const perimeter = new Box3().setFromObject(fixedLights, true);
  const lightsWidth = new Box3().setFromObject(movingLights, true).max.x;
  const slides = doors.map(rigDoors);
  const leaves = doors.find(o => o.userData.key === 'hangar-doors')!;
  const halfWidth = ship.hangar.openingWidthM / 2;
  const closed = new Box3().setFromObject(leaves, true);
  expect(KITE.centreZ).toBeCloseTo(147.5);
  expect(closed.min.y).toBeCloseTo(116);
  expect(closed.max.y).toBeCloseTo(179);

  const bay = new BayDynamics();
  for (const action of ['vent', 'open'] as const) {
    expect(bay.command(action, true)).toBeNull();
    bay.step(1000);
  }
  // In glTF +Y is bow and +Z is ventral. Probe both inward-facing seam surfaces.
  for (const fraction of [.5, 1, 0, bay.doors]) {
    for (const slide of slides) slide(fraction);
    const split = new Box3().setFromObject(movingLights, true);
    expect(split.max.x).toBeCloseTo(lightsWidth + fraction * halfWidth);
    expect(split.min.x).toBeCloseTo(-split.max.x);
    expect(new Box3().setFromObject(fixedLights, true)).toEqual(perimeter);
    for (const side of [-1, 1]) {
      const ray = new Raycaster(new Vector3(-side, KITE.centreZ, 45), new Vector3(side, 0, 0));
      expect(ray.intersectObject(leaves)[0]?.distance).toBeCloseTo(1 + fraction * halfWidth);
    }
  }

  // Even the tips of the retracted locks must be outside the 38.25 × 63 m opening.
  const halfHeight = ship.hangar.openingHeightM / 2;
  const frame = new Box3().setFromObject(arsia.getObjectByName('bay-frame-1')!, true);
  expect(frame.min.y).toBeCloseTo(114);
  expect(frame.max.y).toBeCloseTo(181);
  const aperture = new Box3(
    new Vector3(-halfWidth, KITE.centreZ - halfHeight, frame.min.z),
    new Vector3(halfWidth, KITE.centreZ + halfHeight, frame.max.z),
  );
  checkClear(arsia, aperture.expandByScalar(-.001), 'the aperture'); // Exclude contact with the jambs.

  expect(bay.command('deploy', true)).toBeNull();
  bay.step(bay.secondsToEvent);
  expect(bay.release).toBe(1);
  expect(bay.pitch).toBe(0);
  expect(bay.y).toBe(0);

  // The flight scene adds the movable berth in ship coordinates to the exported hull.
  const berth = createBerth();
  berth.root.rotation.x = -Math.PI / 2;
  berth.root.position.y = KITE.centreZ;
  berth.update(bay.release, bay.y, bay.launched);
  arsia.add(berth.root);
  arsia.updateMatrixWorld();

  const { docked, radius } = dockedBounds(kite);
  expect(docked.min.y).toBeCloseTo(-33.75);
  expect(docked.max.y).toBeCloseTo(33.75);
  expect(docked.max.y - docked.min.y).toBeCloseTo(KITE.lengthM);
  expect(docked.max.x - docked.min.x).toBeCloseTo(KITE.beamM);
  // Keep at least half a metre clear of even the retracted clamp jaws.
  const clearance = .5;
  const turn = new Box3(
    new Vector3(docked.min.x, KITE.centreZ - radius, -radius),
    new Vector3(docked.max.x, KITE.centreZ + radius, radius),
  );
  checkClear(arsia, turn.expandByScalar(clearance), 'the turn', radius + clearance);

  // +X pitch takes the bow from +Y to +Z in glTF (+Z to -Y on the ship).
  bay.step(1000);
  expect(bay.pitch).toBeCloseTo(Math.PI / 2);
  expect(bay.y).toBe(0);
  kite.rotation.x = bay.pitch;
  kite.position.y = KITE.centreZ;
  const swept = new Box3().setFromObject(kite, true);
  expect(swept.max.z - swept.min.z).toBeCloseTo(KITE.lengthM);
  expect(halfWidth - swept.max.x).toBeCloseTo(7.025);
  expect(swept.min.y - closed.min.y).toBeGreaterThan(21);
  expect(closed.max.y - swept.max.y).toBeGreaterThan(21);
  expect(bay.command('launch', true)).toBeNull();
  berth.update(bay.release, bay.y, bay.launched);
  arsia.updateMatrixWorld();
  bay.step(1000);
  // The entire stern must pass the outer frame before the doors can close.
  expect(bay.can('close', true)).toBe(true);
  expect(swept.min.z - bay.y).toBeGreaterThan(frame.max.z);
  // The trailing half stays in the checked cylinder until it crosses
  // Z = 0, since moving towards +Z only reduces its radius up to there.
  swept.min.z = 0;
  swept.max.z -= bay.y;
  checkClear(arsia, swept.expandByScalar(clearance), 'departure');
});
