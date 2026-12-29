import { Group, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { AU_KM } from '../../../constants';
import type { OrbitalSatelliteSystem } from '../planetary/satelliteSystem';
import { buildImportedMesh, canPose } from './models/importedMesh';
import { spacecraftModelFor } from './models/spacecraftCatalog';
import type { LookChoices, SpacecraftLook } from './models/spacecraftLooks';
import { buildSpacecraftMesh, createSpacecraftMaterials, type SpacecraftMesh } from './models/spacecraftMesh';
import { boundingRadiusM, type SpacecraftModel } from './models/spacecraftModel';
import { SatelliteSteering } from './satelliteSteering';
import { createSpacecraftPose, driveStatesFor, pickModelsToShow, spacecraftPose, type ModelCandidate } from './spacecraftPose';

/** A model is drawn once the sphere around it is at least this many pixels in radius. */
const MIN_RADIUS_PX = 4;
/** Models drawn at once. Each is a dozen or more draw calls. */
const MAX_MODELS = 24;
/** Built models kept for reuse while out of view. */
const MAX_CACHED = 48;
/**
 * Three levels of detail, by the radius on screen of the sphere round the
 * spacecraft, pixels. A model that has a plain stand-in is drawn as the
 * stand-in while it is small, and as itself from `FULL_FROM_PX`; its fine
 * parts are added from `FINE_FROM_PX`. Each step back happens a little
 * lower than the step up, so a model on the line does not flicker.
 */
const FULL_FROM_PX = 80;
const STAND_IN_BELOW_PX = 60;
const FINE_FROM_PX = 320;
const FINE_BELOW_PX = 260;

/** How a spacecraft is being drawn. */
export type DrawnDetail = 'stand-in' | 'model' | 'fine';

/**
 * Whether a spacecraft is drawn in the look chosen for it, and if not why it
 * is drawn from its parts: its file is still on the way or could not be used,
 * or its arrays are part way out, which a file without joints for them cannot
 * show.
 */
export type LookShown = 'as-chosen' | 'loading' | 'failed' | 'part-deployed';

interface Shown {
  id: string;
  /** The model itself, built the first time it is wanted. */
  mesh: SpacecraftMesh | null;
  /** Its plain stand-in, for a model that has one. */
  standIn: SpacecraftMesh | null;
  /** It as drawn from a model file, and the look that file belongs to. */
  fromFile: { look: SpacecraftLook; mesh: SpacecraftMesh } | null;
  detail: DrawnDetail;
  lookShown: LookShown;
  /** The drive states it was last drawn with, in the full model's drive order. */
  driveStates: number[];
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
  /** The record whose hull is drawn open, its outer skin left off to show what is inside; -1 for none. */
  openIndex: number;
  /** The spacecraft model that stands for a record of the system. */
  modelOf(index: number): SpacecraftModel;
  /** How a record is drawn now, or null while it is a dot. */
  detailOf(index: number): DrawnDetail | null;
  /** Whether a record is drawn in the look chosen for its model, or null while it is a dot or its plain stand-in. */
  lookShownOf(index: number): LookShown | null;
  /** The drive states a record's model was last drawn with, or null while it is a dot. */
  driveStatesOf(index: number): readonly number[] | null;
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
 *
 * `looks` says what each model is drawn from, its parts or a model file. It
 * changes the drawing alone: the pose, the steering and the drive states are
 * worked out from the `SpacecraftModel` before a mesh is picked. It stays
 * owned by the caller.
 */
export function createSatelliteModelLayer(system: OrbitalSatelliteSystem, looks: LookChoices): SatelliteModelLayer {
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
  let openIndex = -1;
  const standInStates: number[] = [];
  const apparent = new Map<number, number>();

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
    if (shown) showOnly(shown, null);
    system.setMarkerHidden(index, false);
  }

  /** Of the meshes built for a spacecraft, leave one visible, or none. */
  function showOnly(shown: Shown, mesh: SpacecraftMesh | null): void {
    for (const each of [shown.mesh, shown.standIn, shown.fromFile?.mesh]) if (each) each.root.visible = each === mesh;
  }

  function discard(index: number): void {
    const shown = built.get(index);
    if (!shown) return;
    shown.mesh?.dispose();
    shown.standIn?.dispose();
    shown.fromFile?.mesh.dispose();
    built.delete(index);
  }

  function shownFor(index: number): Shown {
    const record = system.satellites[index];
    let shown = built.get(index);
    if (shown && shown.id !== record.id) {
      discard(index);
      shown = undefined;
    }
    if (!shown) {
      shown = { id: record.id, mesh: null, standIn: null, fromFile: null, detail: 'model', lookShown: 'as-chosen', driveStates: [] };
      built.set(index, shown);
    }
    return shown;
  }

  /** The mesh from the model file of the look chosen, or null when there is none to draw now; `lookShown` says why. */
  function fileMeshFor(shown: Shown, model: SpacecraftModel, driveStates: readonly number[]): SpacecraftMesh | null {
    const look = looks.lookOf(model.id);
    if (shown.fromFile && shown.fromFile.look !== look) {
      shown.fromFile.mesh.dispose();
      shown.fromFile = null;
    }
    shown.lookShown = 'as-chosen';
    if (!look.file) return null;
    const asset = looks.asset(look);
    if (!asset) {
      shown.lookShown = looks.fileState(look) === 'failed' ? 'failed' : 'loading';
      return null;
    }
    try {
      if (!canPose(model, look.file.joints, driveStates)) {
        shown.lookShown = 'part-deployed';
        return null;
      }
      if (!shown.fromFile) {
        shown.fromFile = { look, mesh: buildImportedMesh(model, asset, look.file.joints, materials) };
        group.add(shown.fromFile.mesh.root);
      }
    } catch (error) {
      looks.reject(look, error);
      shown.lookShown = 'failed';
      return null;
    }
    return shown.fromFile.mesh;
  }

  /**
   * Pick the level of detail for a radius on screen, and return the mesh to
   * draw, building it if this is its first use. Every look has the same plain
   * stand-in.
   */
  function meshAt(
    shown: Shown, model: SpacecraftModel, radiusPx: number, first: boolean, driveStates: readonly number[]
  ): SpacecraftMesh {
    const wasStandIn = shown.detail === 'stand-in';
    const standIn = Boolean(model.distant) && radiusPx < (first || wasStandIn ? FULL_FROM_PX : STAND_IN_BELOW_PX);
    const fine = !standIn && radiusPx >= (shown.detail === 'fine' ? FINE_BELOW_PX : FINE_FROM_PX);
    shown.detail = standIn ? 'stand-in' : fine ? 'fine' : 'model';
    if (standIn) {
      if (!shown.standIn) {
        shown.standIn = buildSpacecraftMesh(model.distant as SpacecraftModel, materials);
        group.add(shown.standIn.root);
      }
      return shown.standIn;
    }
    const fromFile = fileMeshFor(shown, model, driveStates);
    if (fromFile) return fromFile;
    if (!shown.mesh) {
      shown.mesh = buildSpacecraftMesh(model, materials);
      group.add(shown.mesh.root);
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
    get openIndex() { return openIndex; },
    set openIndex(value: number) { openIndex = value; },
    modelOf: (index) => describe(index).model,
    detailOf: (index) => (visibleNow.has(index) ? built.get(index)?.detail ?? null : null),
    lookShownOf: (index) => {
      const shown = visibleNow.has(index) ? built.get(index) : undefined;
      return shown && shown.detail !== 'stand-in' ? shown.lookShown : null;
    },
    driveStatesOf: (index) => (visibleNow.has(index) ? built.get(index)?.driveStates ?? null : null),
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
      apparent.clear();
      for (let index = 0; index < count; index += 1) {
        if (system.isRetired(index)) continue;
        const base = index * 3;
        const distance = Math.hypot(positions[base] - eye.x, positions[base + 1] - eye.y, positions[base + 2] - eye.z);
        const apparentRadiusPx = (describe(index).radiusM * toAu * focalPx) / Math.max(distance, 1e-30);
        if (apparentRadiusPx >= MIN_RADIUS_PX || index === followedIndex) {
          candidates.push({ index, apparentRadiusPx });
          apparent.set(index, apparentRadiusPx);
        }
      }
      const followable = followedIndex >= 0 && followedIndex < count && !system.isRetired(followedIndex);
      const chosen = pickModelsToShow(candidates, followable ? followedIndex : -1, MAX_MODELS, MIN_RADIUS_PX);

      const next = new Set(chosen);
      for (const index of visibleNow) if (!next.has(index)) hide(index);
      nearestForegroundAu = Infinity;
      flownNow.clear();
      for (const index of chosen) {
        const { model, radiusM, seed } = describe(index);
        const shown = shownFor(index);
        const base = index * 3;
        const { id } = system.satellites[index];
        const deployment = steering.deployment(id, jd);
        spacecraftPose(pose, model, system.meanElementsAt(index, jd), jd, seed, deployment);
        // Its own hardware turns it from here; a clock moving too fast to follow leaves it on the steering law.
        const flown = steering.fly(id, model, seed, pose, jd);
        flownNow.add(id);
        const mesh = meshAt(shown, model, apparent.get(index) ?? 0, !visibleNow.has(index), pose.driveStates);
        showOnly(shown, mesh);
        mesh.root.position.set(positions[base], positions[base + 1], positions[base + 2]);
        mesh.root.scale.setScalar(toAu);
        basis.makeBasis(x.fromArray(pose.xEcliptic), y.fromArray(pose.yEcliptic), z.fromArray(pose.zEcliptic));
        mesh.root.quaternion.setFromRotationMatrix(basis);
        shown.driveStates.length = 0;
        for (const state of pose.driveStates) shown.driveStates.push(state);
        mesh.setDriveStates(shown.detail === 'stand-in'
          ? driveStatesFor(standInStates, pose, model.distant as SpacecraftModel, deployment) : pose.driveStates);
        mesh.setDetail({ fine: shown.detail === 'fine', open: index === openIndex });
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
