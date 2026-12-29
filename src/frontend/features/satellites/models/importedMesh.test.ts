import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { controlHardwareFor } from '../control/controlHardware';
import { buildImportedMesh, canPose, createImportedAsset, type ImportedJoint } from './importedMesh';
import { box } from './partBuilders';
import { spacecraftModelById } from './spacecraftCatalog';
import { buildSpacecraftMesh, createSpacecraftMaterials } from './spacecraftMesh';
import type { SpacecraftModel } from './spacecraftModel';

/** A body carrying a turning truss with a turning wing on it, as a station has, and a mast that draws out. */
function model(): SpacecraftModel {
  return {
    id: 'two-joints', name: 'two joints', kind: 'generic', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3, joints: [],
    parts: [box('bus', 'gold-foil', [0, 0, 0], [1, 1, 1])],
    assemblies: [{
      label: 'alpha', originM: [0.5, 2, -1], drive: { kind: 'sun', axis: 'y', normal: 'x' },
      parts: [box('boom', 'truss', [0, 1, 0], [0.2, 2, 0.2])],
      children: [{
        label: 'beta', originM: [0, 2, 0], mount: [{ axis: 'y', deg: 90 }], drive: { kind: 'sun', axis: 'x', normal: 'z' },
        parts: [box('marker', 'solar-cell', [3, 0.7, 0.4], [0.1, 0.1, 0.1])]
      }]
    }, {
      label: 'mast', originM: [-0.5, 0, 0], drive: { kind: 'extend', axis: 'x', from: 0, to: 1 },
      parts: [box('mast', 'bare-metal', [1, 0, 0], [2, 0.1, 0.1])]
    }]
  };
}

/**
 * The same craft as a file might hold it. The truss rests a quarter turn from
 * the drive's zero, and the wing's own axis is Y, pointing the other way.
 */
function file(): Object3D {
  const lit = new MeshStandardMaterial({ color: 0x808080 });
  lit.name = 'paint';
  lit.map = new Texture();
  const scene = new Group();
  const bus = new Mesh(new BoxGeometry(1, 1, 1), lit);
  bus.name = 'BUS';
  const rails = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), lit);
  rails.name = 'RAILS';
  rails.userData.detail = 'fine';
  const alpha = new Group();
  alpha.name = 'ALPHA_ROT';
  alpha.position.set(0.5, 2, -1);
  alpha.rotation.set(0, Math.PI / 2, 0);
  const beta = new Group();
  beta.name = 'BETA_ROT';
  beta.position.set(0, 2, 0);
  // The mount turns the drive's +X to the truss's -Z, which is where this puts the node's -Y.
  beta.rotation.set(Math.PI / 2, 0, 0);
  const marker = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), lit);
  marker.name = 'MARKER';
  // The point (3, 0.7, 0.4) of the drive's frame, in the node's own.
  marker.position.set(0.4, -3, -0.7);
  beta.add(marker);
  alpha.add(beta);
  scene.add(bus, rails, alpha);
  return scene;
}

const JOINTS: readonly ImportedJoint[] = [
  { drive: 'alpha', node: 'ALPHA_ROT', axis: 'y', offsetDeg: -90 },
  { drive: 'beta', node: 'BETA_ROT', axis: 'y', sign: -1 }
];

function placeOf(root: Object3D, name: string): Vector3 {
  root.updateMatrixWorld(true);
  return root.getObjectByName(name)!.getWorldPosition(new Vector3());
}

/** A glTF binary of one triangle under a named node: the smallest file the reader takes. */
function smallestGlb(): ArrayBuffer {
  const triangle = new Uint8Array(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const json = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'IROSA.S41A pivot', children: [1], translation: [1, 2, 3] }, { name: 'panel', mesh: 0, extras: { detail: 'fine' } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: triangle.byteLength }], buffers: [{ byteLength: triangle.byteLength }]
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, ' '));
  const bytes = new Uint8Array(12 + 8 + text.length + 8 + triangle.length);
  const view = new DataView(bytes.buffer);
  [0x46546c67, 2, bytes.length, text.length, 0x4e4f534a].forEach((word, index) => view.setUint32(index * 4, word, true));
  bytes.set(text, 20);
  view.setUint32(20 + text.length, triangle.length, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  bytes.set(triangle, 28 + text.length);
  return bytes.buffer;
}

describe('a spacecraft drawn from a model file', () => {
  it('turns its joints to where the model built from parts has them, at every angle', () => {
    const materials = createSpacecraftMaterials();
    const craft = model();
    const parts = buildSpacecraftMesh(craft, materials);
    const imported = buildImportedMesh(craft, createImportedAsset(file()), JOINTS, materials);
    const wing = parts.root.getObjectByName('beta: solar-cell') as Mesh;
    for (const states of [[], [0.4, 0, 1], [0, 0.7, 1], [-1.2, 2.5, 1], [3, -0.3, 1]]) {
      parts.setDriveStates(states);
      imported.setDriveStates(states);
      parts.root.updateMatrixWorld(true);
      wing.geometry.computeBoundingBox();
      const expected = wing.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(wing.matrixWorld);
      expect(placeOf(imported.root, 'MARKER').distanceTo(expected)).toBeLessThan(1e-5);
    }
    parts.dispose();
    imported.dispose();
    materials.dispose();
  });

  it('shares shapes between spacecraft that turn on their own, and frees them with the asset', () => {
    const materials = createSpacecraftMaterials();
    const asset = createImportedAsset(file());
    const first = buildImportedMesh(model(), asset, JOINTS, materials);
    const second = buildImportedMesh(model(), asset, JOINTS, materials);
    const shape = (built: typeof first) => (built.root.getObjectByName('BUS') as Mesh).geometry;
    expect(shape(first)).toBe(shape(second));
    second.setDriveStates([1, 1, 1]);
    expect(placeOf(first.root, 'MARKER').distanceTo(placeOf(second.root, 'MARKER'))).toBeGreaterThan(0.5);
    let shapes = 0;
    let pictures = 0;
    shape(first).addEventListener('dispose', () => { shapes += 1; });
    const { map } = (first.root.getObjectByName('BUS') as Mesh).material as MeshStandardMaterial;
    map!.addEventListener('dispose', () => { pictures += 1; });
    first.dispose();
    second.dispose();
    expect([shapes, pictures]).toEqual([0, 0]);
    asset.dispose();
    asset.dispose();
    expect([shapes, pictures]).toEqual([1, 1]);
    materials.dispose();
  });

  it('dims in shadow, leaves fine nodes out at a distance and draws plumes', () => {
    const materials = createSpacecraftMaterials();
    const built = buildImportedMesh(model(), createImportedAsset(file()), JOINTS, materials);
    const bus = built.root.getObjectByName('BUS') as Mesh;
    const lit = bus.material as MeshStandardMaterial;
    built.setSunlit(false);
    const dark = bus.material as MeshBasicMaterial;
    expect(dark).toBeInstanceOf(MeshBasicMaterial);
    expect(dark.map).toBe(lit.map);
    expect(dark.color.r).toBeCloseTo(lit.color.r * 0.035, 6);
    expect((built.root.getObjectByName('MARKER') as Mesh).material).toBe(dark);
    built.setSunlit(true);
    expect(bus.material).toBe(lit);

    built.setDetail({ fine: false, open: false });
    expect(built.root.getObjectByName('RAILS')!.visible).toBe(false);
    built.setDetail({ fine: true, open: false });
    expect(built.root.getObjectByName('RAILS')!.visible).toBe(true);

    const { thrusters } = controlHardwareFor(spacecraftModelById('iss'))!;
    built.setThrusters(thrusters, thrusters.map((_, index) => (index === 2 ? 1 : 0)));
    const plumes = built.root.getObjectByName('thruster plumes')!.children;
    expect(plumes.filter((plume) => plume.visible).map((plume) => plumes.indexOf(plume))).toEqual([2]);
    built.dispose();
    materials.dispose();
  });

  it('counts what it draws', () => {
    const materials = createSpacecraftMaterials();
    const built = buildImportedMesh(model(), createImportedAsset(file()), JOINTS, materials);
    expect([built.pieceCount, built.triangleCount]).toEqual([3, 36]);
    materials.dispose();
  });

  it('refuses a joint the file or the model does not have, or has twice', () => {
    const materials = createSpacecraftMaterials();
    const asset = createImportedAsset(file());
    const build = (joints: readonly ImportedJoint[], scene = asset) => () => buildImportedMesh(model(), scene, joints, materials);
    expect(build([{ drive: 'alpha', node: 'GAMMA_ROT', axis: 'y' }])).toThrow('no single node called "GAMMA_ROT"');
    expect(build([{ drive: 'gamma', node: 'ALPHA_ROT', axis: 'y' }])).toThrow('no drive is called "gamma"');
    const twice = file();
    const again = new Group();
    again.name = 'ALPHA_ROT';
    twice.add(again);
    expect(build(JOINTS, createImportedAsset(twice))).toThrow('no single node called "ALPHA_ROT"');
    // The ISS has eight roll-out arrays of one name.
    expect(() => canPose(spacecraftModelById('iss'), [{ drive: 'roll-out array blanket', node: 'X', axis: 'x' }], []))
      .toThrow('more than one drive is called "roll-out array blanket"');
    materials.dispose();
  });

  it('cannot show a mast part way out that it has no joint for, but can a wing that only tracks the Sun', () => {
    const craft = model();
    expect(canPose(craft, JOINTS, [0.3, 0.2, 1])).toBe(true);
    expect(canPose(craft, [], [0.3, 0.2, 1])).toBe(true);
    expect(canPose(craft, JOINTS, [0.3, 0.2, 0.5])).toBe(false);
    expect(canPose(craft, JOINTS, [])).toBe(true);
  });

  it('finds the nodes of a real glTF file by the names the file gives them', async () => {
    const materials = createSpacecraftMaterials();
    const { scene } = await new GLTFLoader().parseAsync(smallestGlb(), '');
    const built = buildImportedMesh(model(), createImportedAsset(scene), [{ drive: 'alpha', node: 'IROSA.S41A pivot', axis: 'y' }], materials);
    expect([built.pieceCount, built.triangleCount]).toEqual([1, 1]);
    const panel = built.root.getObjectByName('panel')!;
    built.setDetail({ fine: false, open: false });
    expect(panel.visible).toBe(false);
    built.setDriveStates([Math.PI / 2]);
    panel.updateWorldMatrix(true, false);
    // The corner at X goes to -Z, about the node's own place.
    const corner = new Vector3(1, 0, 0).applyMatrix4(panel.matrixWorld);
    expect(corner.distanceTo(new Vector3(1, 2, 2))).toBeLessThan(1e-6);
    materials.dispose();
  });
});
