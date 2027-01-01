import { Vector3, type BufferAttribute, type Line, type Object3D, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AU_KM } from '../../../constants';
import type { CatalogBody, SolarCatalog } from '../../../sim/catalog';
import type { SimulationState } from '../../app/stateStore';
import { moonRadiusAu, moonRangeAu } from '../planetary/moonScale';
import { planetViewDistances } from '../planetary/planetView';
import {
  EARTH_RADIUS_KM, earthBodyRadiusAu, earthMoonRadiusAu, earthOrbitRadiusAu,
  earthScaleAtAu, earthScaleAtKm, type EarthBlocker, type EarthScale,
} from './earthScale';

interface EarthApproachOptions {
  cameraOwned?(): boolean;
  camera: Pick<PerspectiveCamera, 'position'>;
  controls: Pick<OrbitControls, 'target' | 'minDistance'>;
  tree: { setRadius(radiusAu: number): void };
  bodyNodes: ReadonlyMap<string, Object3D>;
  bodyMeshes: ReadonlyMap<string, Object3D>;
  catalog: Pick<SolarCatalog, 'bodies'>;
  bodyBaseRadiusAu(body: CatalogBody): number;
  orbitLineByBodyId: ReadonlyMap<string, Line>;
  simState: Pick<SimulationState, 'focusedBodyId' | 'followBodyId'>;
  terrainNavigation?: boolean;
  onScaleChange?(): void;
}

interface Moon {
  body: CatalogBody;
  parent: CatalogBody;
  node: Object3D;
  raw: Vector3;
  line?: Line;
  lineVersion?: number;
}

const ORBIT_MINIMUM_AU = 1.1 * EARTH_RADIUS_KM / AU_KM;
const CAMERA_EPSILON_AU = 1e-12;

/**
 * All coordinates in this adapter belong to the scene. Preserve the raw, event-displaced
 * moon positions separately so a second camera pass never scales already shifted orbits.
 */
export function createEarthApproach(options: EarthApproachOptions) {
  const { camera, controls, bodyNodes, bodyMeshes, bodyBaseRadiusAu, simState } = options;
  const bodies = options.catalog.bodies;
  const byId = new Map(bodies.map(body => [body.id, body]));
  const earth = byId.get('earth')!;
  const earthNode = bodyNodes.get('earth')!;
  const moons = new Map<string, Moon>();
  for (const body of bodies) {
    const node = bodyNodes.get(body.id);
    const parent = body.parentId && byId.get(body.parentId);
    if (body.type === 'moon' && node && parent) {
      moons.set(body.id, {
        body, node, parent, raw: node.position.clone(), line: options.orbitLineByBodyId.get(body.id),
      });
    }
  }
  const lunar = [...moons.values()].find(moon => moon.parent === earth);
  const centre = new Vector3();
  let scale: EarthScale | undefined;
  let heldMinimum: { previous: number; applied: number } | undefined;

  function radiusAu(body: CatalogBody, frame = scale): number {
    if (!frame) return bodyBaseRadiusAu(body);
    if (body === earth) return frame.radiusAu;
    if (body === lunar?.body) return earthMoonRadiusAu(frame, body.displayRadiusAu);
    const moon = body.type === 'moon' && moons.get(body.id);
    if (moon) return moonRadiusAu(body, moon.parent, radiusAu(moon.parent, frame));
    return earthBodyRadiusAu(frame, body.displayRadiusAu, body.realRadiusAu ?? body.estimatedRadiusAu);
  }

  function rangeAu(moon: Moon, rawAu: number, frame: EarthScale | undefined): number {
    if (moon === lunar && frame) return earthOrbitRadiusAu(frame, rawAu, radiusAu(moon.body, frame));
    return moonRangeAu(rawAu, moon.parent, radiusAu(moon.parent, frame));
  }

  function drawOrbit(moon: Moon, changed: boolean) {
    const line = moon.line;
    if (!line) return;
    const attribute = line.geometry.getAttribute('position') as BufferAttribute;
    if (!changed && moon.lineVersion === attribute.version) return;
    // The host resamples this array on a precession refresh. Its subsequent attribute
    // write also invalidates the version check, even when the camera has not moved.
    const loop: Float32Array = line.userData.trueLoop ??= Float32Array.from(attribute.array);
    for (let i = 0; i < attribute.count; i++) {
      const x = loop[3 * i], y = loop[3 * i + 1], z = loop[3 * i + 2];
      const raw = Math.hypot(x, y, z);
      const ratio = raw > 0 ? rangeAu(moon, raw, scale) / raw : 1;
      attribute.setXYZ(i, x * ratio, y * ratio, z * ratio);
    }
    attribute.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    moon.lineVersion = attribute.version;
  }

  // A Moon-centred view has a fixed AU offset from a centre that itself depends on
  // distance to Earth. Find a consistent pose before publishing either transform.
  function resolveLunarPose(moon: Moon, base: number): void {
    const offset = camera.position.clone().sub(controls.target);
    const direction = moon.raw.clone().normalize();
    const raw = moon.raw.length();
    const candidate = new Vector3();
    const residual = (km: number) => {
      const frame = earthScaleAtKm(km, base);
      candidate.copy(direction).multiplyScalar(rangeAu(moon, raw, frame));
      return candidate.clone().add(offset).length() * frame.kmPerAu - km;
    };
    let low = 2.5 * EARTH_RADIUS_KM, high = 12 * EARTH_RADIUS_KM;
    if (residual(low) > 0 && residual(high) < 0) {
      for (let i = 0; i < 50; i++) {
        const mid = (low + high) / 2;
        if (residual(mid) > 0) low = mid;
        else high = mid;
      }
    }
    controls.target.copy(centre).add(candidate);
    camera.position.copy(controls.target).add(offset);
  }

  function updateMinimum() {
    if (options.cameraOwned?.()) {
      heldMinimum = undefined;
      return;
    }
    // Another target or a low lunar preset can install its own limit at any time.
    if (heldMinimum && controls.minDistance !== heldMinimum.applied) heldMinimum = undefined;
    const target = simState.followBodyId ?? simState.focusedBodyId;
    const local = scale && (scale.distanceKm <= 12 * EARTH_RADIUS_KM ||
      (target === earth.id && scale.distanceKm <= 20.01 * EARTH_RADIUS_KM));
    if (local && target !== lunar?.body.id) {
      const minimum = options.terrainNavigation ? CAMERA_EPSILON_AU : ORBIT_MINIMUM_AU;
      heldMinimum ??= { previous: controls.minDistance, applied: minimum };
      controls.minDistance = minimum;
    } else if (heldMinimum) {
      controls.minDistance = target === earth.id
        ? planetViewDistances(bodyBaseRadiusAu(earth)).minimum : heldMinimum.previous;
      heldMinimum = undefined;
    }
  }

  /**
   * Pass true immediately after metric display restores the unscaled positions. Run again
   * without it after camera motion and orbit refresh, before patch selection and picking.
   */
  function apply(reset = false): EarthScale | undefined {
    if (reset) {
      for (const moon of moons.values()) moon.raw.copy(moon.node.position);
    }
    earthNode.getWorldPosition(centre);
    const previous = scale;
    const base = bodyBaseRadiusAu(earth);
    const distance = camera.position.distanceTo(centre);
    if (!earthNode.visible || !Number.isFinite(distance)) {
      scale = undefined;
    } else {
      if (lunar?.node.visible && lunar.raw.lengthSq() > 0 && (
        simState.followBodyId === lunar.body.id ||
        (!reset && simState.focusedBodyId === lunar.body.id &&
          controls.target.distanceTo(lunar.node.getWorldPosition(new Vector3())) < CAMERA_EPSILON_AU)
      )) resolveLunarPose(lunar, base);

      // Metric display runs just before Follow. Avoid a provisional zoom-out on a
      // fast time step where the tracked Earth has moved but the eye has not yet.
      const anchor = reset && simState.followBodyId === earth.id ? controls.target : centre;
      scale = earthScaleAtAu(camera.position.distanceTo(anchor), base);
    }

    const changed = previous?.kmPerAu !== scale?.kmPerAu || previous?.baseKmPerAu !== scale?.baseKmPerAu;
    if (changed) {
      for (const body of bodies) {
        const mesh = bodyMeshes.get(body.id);
        const radius = radiusAu(body);
        if (body === earth) options.tree.setRadius(radius);
        else if (mesh?.userData.quadtree) mesh.userData.quadtree.setRadius(radius);
        else mesh?.scale.setScalar(radius);
      }
      options.onScaleChange?.();
    }
    for (const moon of moons.values()) {
      if (reset || changed) {
        moon.node.position.copy(moon.raw).setLength(rangeAu(moon, moon.raw.length(), scale));
      }
      drawOrbit(moon, changed);
    }
    updateMinimum();
    return scale;
  }

  /** The same event-displaced bearings and corrected ranges used for the visible draw. */
  function blockers(frame: EarthScale): EarthBlocker[] {
    const result: EarthBlocker[] = [];
    for (const body of bodies) {
      const node = bodyNodes.get(body.id);
      if (body === earth || !node?.visible) continue;
      const moon = moons.get(body.id);
      const centreAu = node.getWorldPosition(new Vector3());
      if (moon && node.parent) {
        node.parent.getWorldPosition(centreAu);
        const raw = moon.raw.length();
        if (raw > 0) centreAu.addScaledVector(moon.raw, rangeAu(moon, raw, frame) / raw);
      }
      // The Moon's highest measured point is 10.8 km above its reference sphere.
      const radius = radiusAu(body, frame) * (moon === lunar && lunar ? 1 + 11 / 1_737.4 : 1);
      if (Number.isFinite(centreAu.lengthSq())) result.push({ name: body.name, centreAu, radiusAu: radius });
    }
    return result;
  }

  function nearestForegroundAu() {
    let nearest = Infinity;
    if (scale) {
      for (const body of blockers(scale)) {
        nearest = Math.min(nearest, camera.position.distanceTo(body.centreAu) - body.radiusAu);
      }
    }
    return Math.max(0, nearest);
  }

  return { apply, radiusAu, blockers, nearestForegroundAu, get scale() { return scale; } };
}
