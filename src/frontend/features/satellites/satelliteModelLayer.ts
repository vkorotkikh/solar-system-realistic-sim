import { Group, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { AU_KM } from '../../../constants';
import type { OrbitalSatelliteSystem } from '../planetary/satelliteSystem';
import { spacecraftModelFor } from './models/spacecraftCatalog';
import { buildSpacecraftMesh, createSpacecraftMaterials, type SpacecraftMesh } from './models/spacecraftMesh';
import { boundingRadiusM, type SpacecraftModel } from './models/spacecraftModel';
import { SatelliteSteering } from './satelliteSteering';
import { createSpacecraftPose, pickModelsToShow, spacecraftPose, type ModelCandidate } from './spacecraftPose';

/** A model is drawn once the sphere around it is at least this many pixels in radius. */
const MIN_RADIUS_PX = 4;
/** Models drawn at once. Each is a dozen or more draw calls. */
const MAX_MODELS = 24;
/** Built models kept for reuse while out of view. */
const MAX_CACHED = 48;

interface Shown {
  id: string;
  mesh: SpacecraftMesh;
}

interface Described {
  model: SpacecraftModel;
  radiusM: number;
  seed: number;
}

export interface SatelliteModelLayer {
  readonly group: Group;
  /** Distance from the eye to the nearest surface of a drawn model, AU; Infinity when none is drawn. */
  readonly nearestForegroundAu: number;
  /** Models drawn in the last update. */
  readonly shownCount: number;
  /** How many times larger than life the models are drawn. One is true size. */
  sizeFactor: number;
  /**
   * The attitude of every model drawn, flown by its own wheels, gyros and
   * thrusters, and how far each has deployed. A satellite drawn as a dot
   * keeps to its steering law.
   */
  readonly steering: SatelliteSteering;
  /** The spacecraft model that stands for a record of the system. */
  modelOf(index: number): SpacecraftModel;
  /** Radius, in the layer's AU, of the sphere that bounds a record's model as drawn. */
  displayRadiusAu(index: number): number;
  /** Place, turn and light the models near the eye. Call after the system's own update. */
  update(jd: number, camera: PerspectiveCamera, viewportHeight: number, followedIndex: number): void;
  dispose(): void;
}

/**
 * Close-up 3D models for the satellites of a system. A satellite is a dot
 * until its model would cover a few pixels; then the dot is hidden and the
 * model drawn in its place at its real size, turned by its steering law, its
 * arrays tracking the Sun, and dimmed while it is in Earth's shadow.
 *
 * Each model drawn is turned by its own control hardware: a rigid body under
 * the gravity gradient, held on its steering law by its momentum store and
 * thrusters (satelliteSteering.ts). A plume is drawn at each thruster that
 * fires.
 */
export function createSatelliteModelLayer(system: OrbitalSatelliteSystem): SatelliteModelLayer {
  const group = new Group();
  group.name = 'satellite-models';
  system.group.parent?.add(group);

  const materials = createSpacecraftMaterials();
  const steering = new SatelliteSteering(MAX_MODELS);
  const flownNow = new Set<string>();
  const described = new Map<string, Described>();
  const built = new Map<number, Shown>();
  const pose = createSpacecraftPose();
  const basis = new Matrix4();
  const eye = new Vector3();
  const worldScale = new Vector3();
  const x = new Vector3();
  const y = new Vector3();
  const z = new Vector3();
  let visibleNow = new Set<number>();
  let nearestForegroundAu = Infinity;
  let sizeFactor = 1;

  function describe(index: number): Described {
    const record = system.satellites[index];
    let entry = described.get(record.id);
    if (!entry) {
      const model = spacecraftModelFor(record);
      // The catalogue number makes each dead body tumble its own way, the same on every visit.
      const digits = /(\d+)\D*$/.exec(record.id)?.[1];
      entry = { model, radiusM: boundingRadiusM(model), seed: digits ? Number(digits) : index };
      described.set(record.id, entry);
    }
    return entry;
  }

  function metresToAu(): number {
    return sizeFactor / ((system.displayScale?.kmPerAu ?? AU_KM) * 1_000);
  }

  function hide(index: number): void {
    const shown = built.get(index);
    if (shown) shown.mesh.root.visible = false;
    system.setMarkerHidden(index, false);
  }

  function discard(index: number): void {
    const shown = built.get(index);
    if (!shown) return;
    shown.mesh.dispose();
    built.delete(index);
  }

  function meshFor(index: number): SpacecraftMesh {
    const record = system.satellites[index];
    let shown = built.get(index);
    if (shown && shown.id !== record.id) {
      discard(index);
      shown = undefined;
    }
    if (!shown) {
      shown = { id: record.id, mesh: buildSpacecraftMesh(describe(index).model, materials) };
      group.add(shown.mesh.root);
      built.set(index, shown);
    }
    return shown.mesh;
  }

  function hideAll(): void {
    for (const index of visibleNow) hide(index);
    visibleNow = new Set();
    nearestForegroundAu = Infinity;
    flownNow.clear();
    steering.release(flownNow);
  }

  return {
    group,
    get nearestForegroundAu() { return nearestForegroundAu; },
    get shownCount() { return visibleNow.size; },
    get sizeFactor() { return sizeFactor; },
    set sizeFactor(value: number) {
      if (!(value >= 1) || !Number.isFinite(value)) throw new RangeError('Model size factor must be one or more');
      sizeFactor = value;
    },
    steering,
    modelOf: (index) => describe(index).model,
    displayRadiusAu: (index) => describe(index).radiusM * metresToAu(),

    update(jd, camera, viewportHeight, followedIndex) {
      if (system.group.parent && group.parent !== system.group.parent) system.group.parent.add(group);
      group.visible = system.group.visible;
      const count = system.satellites.length;
      if (!group.visible || !count || !(viewportHeight > 0)) {
        hideAll();
        return;
      }
      group.updateWorldMatrix(true, false);
      group.worldToLocal(eye.copy(camera.position));
      const unitsToAu = group.getWorldScale(worldScale).x;
      const focalPx = (viewportHeight * (camera.zoom || 1)) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      const toAu = metresToAu();
      const positions = system.currentPositionsAu;

      const candidates: ModelCandidate[] = [];
      for (let index = 0; index < count; index += 1) {
        if (system.isRetired(index)) continue;
        const base = index * 3;
        const distance = Math.hypot(positions[base] - eye.x, positions[base + 1] - eye.y, positions[base + 2] - eye.z);
        const apparentRadiusPx = (describe(index).radiusM * toAu * focalPx) / Math.max(distance, 1e-30);
        if (apparentRadiusPx >= MIN_RADIUS_PX || index === followedIndex) candidates.push({ index, apparentRadiusPx });
      }
      const followable = followedIndex >= 0 && followedIndex < count && !system.isRetired(followedIndex);
      const chosen = pickModelsToShow(candidates, followable ? followedIndex : -1, MAX_MODELS, MIN_RADIUS_PX);

      const next = new Set(chosen);
      for (const index of visibleNow) if (!next.has(index)) hide(index);
      nearestForegroundAu = Infinity;
      flownNow.clear();
      for (const index of chosen) {
        const { model, radiusM, seed } = describe(index);
        const mesh = meshFor(index);
        const base = index * 3;
        const { id } = system.satellites[index];
        spacecraftPose(pose, model, system.meanElementsAt(index, jd), jd, seed, steering.deployment(id, jd));
        // Its own hardware turns it from here; a clock moving too fast to follow leaves it on the steering law.
        const flown = steering.fly(id, model, seed, pose, jd);
        flownNow.add(id);
        mesh.root.visible = true;
        mesh.root.position.set(positions[base], positions[base + 1], positions[base + 2]);
        mesh.root.scale.setScalar(toAu);
        basis.makeBasis(x.fromArray(pose.xEcliptic), y.fromArray(pose.yEcliptic), z.fromArray(pose.zEcliptic));
        mesh.root.quaternion.setFromRotationMatrix(basis);
        mesh.setDriveStates(pose.driveStates);
        mesh.setSunlit(pose.illumination >= 0.5);
        mesh.setThrusters(flown ? flown.thrusters : null, flown?.thrusterDuty);
        system.setMarkerHidden(index, true);

        const radiusAu = radiusM * toAu;
        const range = mesh.root.position.distanceTo(eye);
        nearestForegroundAu = Math.min(nearestForegroundAu, Math.max(range - radiusAu, radiusAu * 0.05) * unitsToAu);
      }
      visibleNow = next;
      // A model that is no longer drawn goes back to its steering law.
      steering.release(flownNow);

      // Keep the cache bounded: drop built models that are out of view, oldest first.
      if (built.size > MAX_CACHED) {
        for (const index of built.keys()) {
          if (built.size <= MAX_CACHED) break;
          if (!visibleNow.has(index)) discard(index);
        }
      }
    },

    dispose() {
      hideAll();
      steering.clear();
      for (const index of [...built.keys()]) discard(index);
      materials.dispose();
      group.parent?.remove(group);
    }
  };
}
