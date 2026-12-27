import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AU_KM } from '../../../constants';
import type { OrbitalSatelliteSystem } from '../planetary/satelliteSystem';
import { driveList } from './models/assembly';
import { createImportedAsset, type ImportedAsset, type ImportedJoint } from './models/importedMesh';
import { LookChoices, PARTS_LOOK, type SpacecraftLook } from './models/spacecraftLooks';
import { createSatelliteModelLayer } from './satelliteModelLayer';

const JD = 2_461_400.5;
const ISS = 'ISS (ZARYA)';
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/** One station on a low orbit, standing still at the scene's origin: enough of the satellite system for the layer. */
function oneStation(): OrbitalSatelliteSystem {
  const scene = new Group();
  const group = new Group();
  scene.add(group);
  const elements = { epochJd: JD, aKm: 6_796, e: 0.0005, iRad: 0.9, raanRad: 1.1, argPeriapsisRad: 0.4, meanAnomalyRad: 0.2 };
  return {
    group, satellites: [{ id: '25544', name: ISS, category: 'leo', meanMotionRevDay: 15.5, ...elements }],
    currentPositionsAu: new Float32Array(3), isRetired: () => false, meanElementsAt: () => elements, setMarkerHidden: () => undefined
  } as unknown as OrbitalSatelliteSystem;
}

/** A tiny station made in code, standing in for a model file. */
function tinyStation(): ImportedAsset {
  const scene = new Group();
  const node = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
  node.name = 'STBD_ALPHA';
  scene.add(node);
  return createImportedAsset(scene);
}

function withLook(load: () => Promise<ImportedAsset>, joints: readonly ImportedJoint[] = [{ drive: 'starboard alpha joint', node: 'STBD_ALPHA', axis: 'y' }]) {
  const look: SpacecraftLook = { id: 'file', name: 'From a file', file: { load, joints } };
  return new LookChoices({ iss: 'file' }, (id) => (id === 'iss' ? [PARTS_LOOK, look] : [PARTS_LOOK]));
}

function start(looks: LookChoices, rangeM = 150) {
  const layer = createSatelliteModelLayer(oneStation(), looks);
  const camera = new PerspectiveCamera(50, 1, 1e-12, 10);
  camera.position.set(0, 0, rangeM / (AU_KM * 1_000));
  const step = (seconds: number) => layer.update(JD + seconds / 86_400, camera, 800, 0);
  const drawn = () => layer.group.children.filter((child) => child.visible).map((child) => child.name);
  return { layer, step, drawn };
}

describe('the look a station is drawn in', () => {
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('is the model built from parts unless another is chosen', () => {
    const { layer, step, drawn } = start(new LookChoices());
    step(0);
    expect(drawn()).toEqual(['spacecraft:iss']);
    expect(layer.lookShownOf(0)).toBe('as-chosen');
    layer.dispose();
  });

  it('is drawn from parts while the file loads, then from the file, and changes back at once', async () => {
    const looks = withLook(async () => tinyStation());
    const { layer, step, drawn } = start(looks);
    step(0);
    expect(drawn()).toEqual(['spacecraft:iss']);
    expect(layer.lookShownOf(0)).toBe('loading');
    await settled();
    step(1);
    expect(drawn()).toEqual(['spacecraft:iss (from file)']);
    expect(layer.lookShownOf(0)).toBe('as-chosen');
    const turned = layer.group.getObjectByName('STBD_ALPHA')!;
    const alpha = driveList(layer.modelOf(0)).findIndex(({ label }) => label === 'starboard alpha joint');
    expect(Math.abs(layer.driveStatesOf(0)![alpha])).toBeGreaterThan(0.01);
    expect(turned.quaternion.angleTo(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), layer.driveStatesOf(0)![alpha]))).toBeLessThan(1e-6);
    looks.choose('iss', 'parts');
    step(2);
    expect(drawn()).toEqual(['spacecraft:iss']);
    expect(layer.group.getObjectByName('STBD_ALPHA')).toBeUndefined();
    layer.dispose();
    looks.dispose();
  });

  it('stays on parts when the file fails, or lacks a joint it is said to have', async () => {
    for (const looks of [
      withLook(async () => { throw new Error('404'); }),
      withLook(async () => tinyStation(), [{ drive: 'starboard alpha joint', node: 'MISSING', axis: 'y' }])
    ]) {
      const { layer, step, drawn } = start(looks);
      step(0);
      await settled();
      step(1);
      step(2);
      expect(drawn()).toEqual(['spacecraft:iss']);
      expect(layer.lookShownOf(0)).toBe('failed');
      layer.dispose();
      looks.dispose();
    }
  });

  it('is drawn from parts while its arrays are part way out', async () => {
    const looks = withLook(async () => tinyStation());
    const { layer, step, drawn } = start(looks);
    step(0);
    await settled();
    layer.steering.setDeployment('25544', 0.5);
    step(1);
    expect(drawn()).toEqual(['spacecraft:iss']);
    expect(layer.lookShownOf(0)).toBe('part-deployed');
    layer.steering.setDeployment('25544', 1);
    step(2);
    expect(drawn()).toEqual(['spacecraft:iss (from file)']);
    layer.dispose();
    looks.dispose();
  });

  it('keeps the plain stand-in while the station is small on screen, and fetches nothing for it', async () => {
    const load = vi.fn(async () => tinyStation());
    const looks = withLook(load);
    const { layer, step } = start(looks, 5_000);
    step(0);
    await settled();
    expect(layer.detailOf(0)).toBe('stand-in');
    expect(layer.lookShownOf(0)).toBeNull();
    expect(load).not.toHaveBeenCalled();
    layer.dispose();
    looks.dispose();
  });

  it('changes nothing in the physics: the same attitude, momentum and joint angles to the last bit', async () => {
    const run = async (looks: LookChoices) => {
      const { layer, step } = start(looks);
      const track: unknown[] = [];
      for (let second = 0; second <= 40; second += 2) {
        step(second);
        if (second === 0) await settled();
        if (second === 4) layer.steering.knock('25544');
        const simulation = layer.steering.simulationOf('25544')!;
        track.push([[...simulation.state.q], [...simulation.state.momentumBody], simulation.mode, [...layer.driveStatesOf(0)!]]);
      }
      const shown = layer.lookShownOf(0);
      const model = layer.modelOf(0);
      layer.dispose();
      looks.dispose();
      return { track, shown, model };
    };
    const parts = await run(new LookChoices());
    const fromFile = await run(withLook(async () => tinyStation()));
    expect(fromFile.shown).toBe('as-chosen');
    expect(fromFile.model).toBe(parts.model);
    expect(fromFile.track).toEqual(parts.track);
  });
});
