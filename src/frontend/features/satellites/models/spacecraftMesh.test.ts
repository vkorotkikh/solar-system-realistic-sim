import { Box3, Mesh, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { controlHardwareFor } from '../control/controlHardware';
import { plumeLengthM } from '../control/plumes';
import { articulate } from './assembly';
import { drawPlan, posedTriangles } from './drawPlan';
import { box, cylinder, heading, sphere, truss } from './partBuilders';
import { allSpacecraftModels, spacecraftModelById } from './spacecraftCatalog';
import { buildSpacecraftMesh, createSpacecraftMaterials, type SpacecraftMesh } from './spacecraftMesh';
import type { SpacecraftModel } from './spacecraftModel';

/** A craft with a hinged panel carrying a tracking wing, and a mast drawn out along -X with a load on its tip. */
function deployingCraft(): SpacecraftModel {
  return {
    id: 'deploying', name: 'deploying craft', kind: 'generic', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3,
    parts: [box('bus', 'gold-foil', [0, 0, 0], [1, 1, 1])],
    joints: [],
    assemblies: [{
      label: 'panel', originM: [0.5, 0, 0], drive: { kind: 'hinge', axis: 'y', stowedDeg: -90, from: 0.2, to: 0.6 },
      parts: [box('panel', 'solar-cell', [1, 0, 0], [2, 1, 0.04])],
      children: [{
        label: 'bracket', originM: [2, 0, 0], mount: [{ axis: 'z', deg: 30 }],
        parts: [box('bracket', 'bare-metal', [0.1, 0, 0], [0.2, 0.2, 0.2])],
        children: [{
          label: 'outer wing', originM: [0.2, 0, 0], drive: { kind: 'sun', axis: 'x', normal: 'z' },
          parts: [box('outer wing', 'solar-cell', [1.5, 0, 0], [3, 1, 0.04])]
        }]
      }]
    }, {
      label: 'mast', originM: [-0.5, 0, 0], mount: heading('-x'), drive: { kind: 'extend', axis: 'x', from: 0.5, to: 1 },
      parts: [
        truss('mast', 'x', [5, 0, 0], 10, [0.3, 0.3], 1),
        box('blanket', 'solar-cell', [5, 1, 0], [10, 1.6, 0.02]),
        sphere('tip mass', 'dark', [10, 0, 0], 0.1),
        cylinder('cross beam', 'bare-metal', 'y', [10, 0, 0], 2, 0.05)
      ],
      children: [{ label: 'root fitting', originM: [0, 0, 0.3], parts: [box('root fitting', 'bare-metal', [0, 0, 0], [0.2, 0.2, 0.2])] }]
    }]
  };
}

function meshesOf(built: SpacecraftMesh): Mesh[] {
  const meshes: Mesh[] = [];
  built.root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

/** The box round the triangles as three.js places them, from every corner. */
function drawnBox(built: SpacecraftMesh): number[] {
  built.root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(built.root, true);
  return [...box.min.toArray(), ...box.max.toArray()];
}

/** The same box from the plan's own arithmetic. */
function plannedBox(model: SpacecraftModel, state: readonly number[]): number[] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const piece of posedTriangles(drawPlan(model), state)) {
    for (let i = 0; i < piece.positions.length; i += 1) {
      min[i % 3] = Math.min(min[i % 3], piece.positions[i]);
      max[i % 3] = Math.max(max[i % 3], piece.positions[i]);
    }
  }
  return [...min, ...max];
}

/** Every model of the catalogue and the deploying test craft under their ids, for the test that takes one model each. */
const EVERY_MODEL = [...allSpacecraftModels(), deployingCraft()].map((model) => [model.id, model] as const);

describe('spacecraft meshes', () => {
  it('builds one mesh for each piece of the plan, with all its triangles', () => {
    const materials = createSpacecraftMaterials();
    for (const model of allSpacecraftModels()) {
      const built = buildSpacecraftMesh(model, materials);
      const meshes = meshesOf(built);
      const plan = drawPlan(model);
      expect(`${model.id}: ${meshes.length}`).toBe(`${model.id}: ${plan.pieceCount}`);
      const triangles = meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count / 3, 0);
      expect(`${model.id}: ${triangles}`).toBe(`${model.id}: ${plan.triangleCount}`);
      expect(built.pieceCount).toBe(plan.pieceCount);
      expect(built.triangleCount).toBe(plan.triangleCount);
      built.dispose();
    }
    materials.dispose();
  });

  // One model to a test: together they are more triangles than one test's time limit allows on a busy machine.
  it.each(EVERY_MODEL)('places every piece where the plan says, deployed, tracking the Sun, feathered and part deployed: %s', (_id, model) => {
    const materials = createSpacecraftMaterials();
    const built = buildSpacecraftMesh(model, materials);
    const states = [
      [],
      articulate([], model, { sunBody: [0.3, -0.5, -0.81] }),
      articulate([], model, { sunBody: [-0.45, 0.8, 0.25], flowBody: [7.6, 0.1, 0], feathered: true }),
      articulate([], model, { sunBody: [0.2, 0.6, -0.77], deployment: 0.3 }),
      articulate([], model, { sunBody: [0.2, 0.6, -0.77], deployment: 0 })
    ];
    for (const state of states) {
      built.setDriveStates(state);
      const drawn = drawnBox(built);
      const planned = plannedBox(model, state);
      for (let k = 0; k < 6; k += 1) expect(`${model.id} ${k}: ${drawn[k].toFixed(2)}`).toBe(`${model.id} ${k}: ${planned[k].toFixed(2)}`);
    }
    // Back to no state: everything deployed again.
    built.setDriveStates([]);
    const deployed = plannedBox(model, []);
    drawnBox(built).forEach((value, k) => expect(Math.abs(value - deployed[k])).toBeLessThan(1e-3));
    built.dispose();
    materials.dispose();
  });

  it('holds the triangles of a design once, however many spacecraft of it are drawn', () => {
    const materials = createSpacecraftMaterials();
    const model = spacecraftModelById('starlink-v2-mini');
    const first = buildSpacecraftMesh(model, materials);
    const second = buildSpacecraftMesh(model, materials);
    const firstGeometries = meshesOf(first).map((mesh) => mesh.geometry as BufferGeometry);
    expect(meshesOf(second).map((mesh) => mesh.geometry)).toEqual(firstGeometries);
    let freed = 0;
    for (const geometry of new Set(firstGeometries)) geometry.addEventListener('dispose', () => { freed += 1; });
    // Each turns its own drives.
    first.setDriveStates([0.5]);
    second.setDriveStates([-0.25]);
    expect(drawnBox(first)).not.toEqual(drawnBox(second));
    first.dispose();
    first.dispose();
    expect(freed).toBe(0);
    second.dispose();
    expect(freed).toBe(new Set(firstGeometries).size);
    // Built again after the last one went, it starts afresh.
    const third = buildSpacecraftMesh(model, materials);
    expect(meshesOf(third)[0].geometry).not.toBe(firstGeometries[0]);
    third.dispose();
    materials.dispose();
  });

  it('leaves out fine detail and the outer skin when told to, and shows them again', () => {
    const materials = createSpacecraftMaterials();
    const model: SpacecraftModel = {
      id: 'layered', name: 'layered craft', kind: 'generic', massKg: 100, massBasis: 'representative', sources: [],
      assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3, joints: [],
      parts: [
        box('frame', 'bare-metal', [0, 0, 0], [1, 1, 1]),
        box('panel', 'white-paint', [0.55, 0, 0], [0.1, 1, 1], { skin: true }),
        box('bolt', 'dark', [0, 0.55, 0], [0.1, 0.1, 0.1], { fine: true })
      ]
    };
    const built = buildSpacecraftMesh(model, materials);
    const shown = () => meshesOf(built).filter((mesh) => mesh.visible).map((mesh) => mesh.name).sort();
    expect(shown()).toEqual(['body: bare-metal', 'body: dark', 'body: white-paint']);
    built.setDetail({ fine: false, open: false });
    expect(shown()).toEqual(['body: bare-metal', 'body: white-paint']);
    built.setDetail({ fine: true, open: true });
    expect(shown()).toEqual(['body: bare-metal', 'body: dark']);
    built.setDetail({ fine: true, open: false });
    expect(shown()).toEqual(['body: bare-metal', 'body: dark', 'body: white-paint']);
    built.dispose();
    materials.dispose();
  });

  it('swaps every piece to its shadow material and back', () => {
    const materials = createSpacecraftMaterials();
    const built = buildSpacecraftMesh(spacecraftModelById('hubble'), materials);
    const lit = meshesOf(built).map((mesh) => mesh.material);
    built.setSunlit(false);
    const dark = meshesOf(built).map((mesh) => mesh.material);
    dark.forEach((material, index) => expect(material).not.toBe(lit[index]));
    built.setSunlit(true);
    expect(meshesOf(built).map((mesh) => mesh.material)).toEqual(lit);
    built.dispose();
    materials.dispose();
  });

  it('draws a plume at each thruster that fires, from the nozzle along the jet, and none at the others', () => {
    const materials = createSpacecraftMaterials();
    const model = spacecraftModelById('iss');
    const built = buildSpacecraftMesh(model, materials);
    const pieces = meshesOf(built).length;
    const { thrusters } = controlHardwareFor(model)!;
    const levels = thrusters.map(() => 0);
    levels[3] = 1;
    levels[5] = 0.5;
    levels[7] = 0.001;
    built.setThrusters(thrusters, levels);
    const plumes = meshesOf(built).filter((mesh) => mesh.name.startsWith('plume: '));
    expect(plumes).toHaveLength(thrusters.length);
    expect(meshesOf(built)).toHaveLength(pieces + thrusters.length);
    expect(plumes.filter((mesh) => mesh.visible).map((mesh) => plumes.indexOf(mesh))).toEqual([3, 5]);
    expect(plumes[3].material).toBe(materials.plume());

    // The cone's tip is at the nozzle and its far end a plume's length down the jet.
    built.root.updateMatrixWorld(true);
    const tip = new Vector3(0, 0, 0).applyMatrix4(plumes[3].matrixWorld);
    const end = new Vector3(0, 0, 1).applyMatrix4(plumes[3].matrixWorld);
    const thruster = thrusters[3];
    const length = plumeLengthM(thruster.thrustN);
    for (let k = 0; k < 3; k += 1) {
      expect(tip.getComponent(k)).toBeCloseTo(thruster.positionM[k], 5);
      expect(end.getComponent(k)).toBeCloseTo(thruster.positionM[k] - thruster.direction[k] * length, 5);
    }
    // Half throttle draws a shorter cone.
    const shorter = new Vector3(0, 0, 1).applyMatrix4(plumes[5].matrixWorld).distanceTo(new Vector3(0, 0, 0).applyMatrix4(plumes[5].matrixWorld));
    expect(shorter / plumeLengthM(thrusters[5].thrustN)).toBeCloseTo(0.7, 5);

    // The same list again moves the plumes without building new ones; no list hides them all.
    built.setThrusters(thrusters, thrusters.map(() => 0));
    expect(meshesOf(built).filter((mesh) => mesh.name.startsWith('plume: '))[0]).toBe(plumes[0]);
    expect(plumes.some((mesh) => mesh.visible)).toBe(false);
    built.setThrusters(thrusters, levels);
    built.setThrusters(null);
    expect(plumes.some((mesh) => mesh.visible)).toBe(false);

    // Lighting the craft for shadow leaves the plumes' own material alone.
    built.setSunlit(false);
    expect(plumes[3].material).toBe(materials.plume());
    built.dispose();
    materials.dispose();
  });
});
