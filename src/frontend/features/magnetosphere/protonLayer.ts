import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineSegments,
  Points, ShaderMaterial, Vector3,
} from 'three';
import type { Boundary } from './boundary';
import { EARTH_RADIUS_KM } from './field';
import { BEAM_COUNT, protonLaunch, type ProtonEnergy } from './protonSpectrum';
import { ESCAPE_RE, LAUNCH_RE, MAX_SEGMENTS, protonSpeedReSec, traceProton, type ProtonTrace } from './protons';

export interface ProtonLayer {
  readonly group: Group;
  readonly counts: Readonly<{ total: number; atmosphere: number; escaped: number; limit: number }>;
  readonly speedKmS: Readonly<{ min: number; max: number }>;
  update(
    north: Vector3, boundary: Boundary, motionSec: number, fieldOn: boolean,
    energy: ProtonEnergy, launchClockSec?: number,
  ): void;
  dispose(): void;
}

const SLOT_SECONDS = 4 * 3600;
const MARKER_SPACING_RE = 32;
// Allow two full ballistic chords plus all of the solver's ≤ 0.01 r steps.
const MAX_MARKERS_PER_RAY = Math.ceil((4 + 0.01 * MAX_SEGMENTS) * ESCAPE_RE / MARKER_SPACING_RE);
const EXTRA_SEGMENTS_PER_RAY = 512;

function protonMaterial(bead: boolean, visibility: Float32Array): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    uniforms: { pixelRatio: { value: 1 }, visibility: { value: visibility } },
    defines: bead ? { BEAD: 1 } : {},
    vertexShader: `
      uniform float pixelRatio;
      uniform float visibility[${BEAM_COUNT}];
      attribute float rayIndex;
      varying vec3 localRe;
      varying float intensity;
      void main() {
        localRe = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float depth = isOrthographic ? 1.0 : length(modelViewMatrix[3].xyz);
        float heightRe = 2.0 * depth / (projectionMatrix[1][1] * length(modelViewMatrix[0].xyz));
        float spanRe = heightRe * min(1.0, projectionMatrix[1][1] / projectionMatrix[0][0]);
        intensity = visibility[int(rayIndex)] * (1.0 - smoothstep(180.0, 450.0, spanRe));
        #ifdef BEAD
          gl_PointSize = mix(16.0, 9.0, smoothstep(30.0, 120.0, heightRe)) * pixelRatio;
        #endif
      }
    `,
    fragmentShader: `
      varying vec3 localRe;
      varying float intensity;
      void main() {
        // Fade in local Earth radii, independently of the observer's angle.
        float rRe = length(localRe);
        float fade = intensity * (1.0 - smoothstep(52.0, ${LAUNCH_RE.toFixed(1)}, rRe));
        vec3 coral = vec3(1.0, 0.059, 0.19);
        #ifdef BEAD
          float r = length(gl_PointCoord * 2.0 - 1.0);
          float core = 1.0 - smoothstep(0.08, 0.28, r);
          float glow = 0.72 * exp(-5.5 * r * r);
          gl_FragColor = vec4(mix(coral, vec3(1.0, 0.77, 0.68), core), fade * min(1.0, glow + core));
        #else
          float strength = mix(0.62, 0.32, smoothstep(15.0, 65.0, rRe));
          gl_FragColor = vec4(coral, strength * fade);
        #endif
        #include <colorspace_fragment>
      }
    `,
  });
}

// The solver takes shorter steps in strong fields. Interpolate in flight time
// to keep marker speed independent of the local density of samples.
function sample(trace: ProtonTrace, ageSec: number, out: Vector3): Vector3 {
  const { points, timesSec } = trace;
  let lo = 0;
  let hi = timesSec.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (timesSec[mid] > ageSec) hi = mid;
    else lo = mid;
  }
  const t = (ageSec - timesSec[lo]) / (timesSec[hi] - timesSec[lo]);
  return out.lerpVectors(points[lo], points[hi], t);
}

function allocateBatch(geometry: BufferGeometry, capacity: number) {
  const positions = new BufferAttribute(new Float32Array(3 * capacity), 3).setUsage(DynamicDrawUsage);
  const rayIndices = new BufferAttribute(new Uint8Array(capacity), 1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('rayIndex', rayIndices);
  geometry.setDrawRange(0, 0);
  return {
    positions,
    rayIndices,
    upload(count: number) {
      geometry.setDrawRange(0, count);
      for (const attribute of [positions, rayIndices]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    },
  };
}

export function createProtonLayer(): ProtonLayer {
  const group = new Group();
  group.name = 'energetic-protons';
  const counts = { total: BEAM_COUNT, atmosphere: 0, escaped: 0, limit: 0 };
  const speedKmS = { min: 0, max: 0 };
  const visibility = new Float32Array(BEAM_COUNT);
  const paths = new LineSegments(new BufferGeometry(), protonMaterial(false, visibility));
  const beads = new Points(new BufferGeometry(), protonMaterial(true, visibility));
  const vertices = allocateBatch(paths.geometry, 2 * (MAX_SEGMENTS + EXTRA_SEGMENTS_PER_RAY) * BEAM_COUNT);
  const markers = allocateBatch(beads.geometry, MAX_MARKERS_PER_RAY * BEAM_COUNT);
  paths.name = 'Proton paths';
  beads.name = 'Proton markers';
  beads.onBeforeRender = renderer => { beads.material.uniforms.pixelRatio.value = renderer.getPixelRatio(); };
  // Both batches follow Earth. Avoid stale culling bounds when changing the field.
  paths.frustumCulled = beads.frustumCulled = false;
  group.add(paths, beads);

  const rays: { launchSec: number; trace: ProtonTrace; speed: number }[] = [];
  const position = new Vector3();
  const lastNorth = new Vector3();
  let lastNose = 0;
  let lastAlpha = 0;
  let lastEnergy: ProtonEnergy | undefined;
  let lastField = false;
  let lastMotion = 0;
  let lastLaunchClock = 0;

  return {
    group,
    counts,
    speedKmS,
    update(north, boundary, motionSec, fieldOn, energy, launchClockSec = 0) {
      const retrace = lastField !== fieldOn || lastEnergy !== energy || (fieldOn && (
        lastNose !== boundary.noseRe || lastAlpha !== boundary.alpha || !lastNorth.equals(north)
      ));
      if (!retrace && motionSec === lastMotion && launchClockSec === lastLaunchClock) return;

      // A ray's incident conditions remain fixed for one staggered slot. Fade
      // through zero at replacement, so even a different outcome never draws
      // a fictitious interpolated orbit. Use the signed launch clock for reverse and seeks.
      let changed = false;
      for (let i = 0; i < BEAM_COUNT; i++) {
        const offset = (i + 0.5) / BEAM_COUNT;
        const cycle = launchClockSec / SLOT_SECONDS + offset;
        const slot = Math.floor(cycle);
        const phase = cycle - slot;
        const f = Math.min(1, 8 * Math.min(phase, 1 - phase));
        visibility[i] = f * f * (3 - 2 * f);
        const launchSec = (slot - offset) * SLOT_SECONDS;
        if (!retrace && rays[i].launchSec === launchSec) continue;
        const launch = protonLaunch(i, energy, launchSec);
        const trace = traceProton({ ...launch, north, boundary, fieldOn });
        rays[i] = { launchSec, trace, speed: protonSpeedReSec(launch.energyMeV) };
        changed = true;
      }
      lastLaunchClock = launchClockSec;

      if (changed) {
        counts.atmosphere = counts.escaped = counts.limit = 0;
        speedKmS.min = Infinity;
        speedKmS.max = 0;
        let n = 0;
        for (let i = 0; i < rays.length; i++) {
          const { trace, speed } = rays[i];
          counts[trace.outcome]++;
          const kmS = speed * EARTH_RADIUS_KM;
          speedKmS.min = Math.min(speedKmS.min, kmS);
          speedKmS.max = Math.max(speedKmS.max, kmS);
          // A single long drift can extend behind the camera and vanish
          // entirely on some WebGL drivers. Split collinear spans at ~1 Re.
          // Bounding the splits by total flight time also covers long turns.
          const { points, timesSec } = trace;
          const step = Math.max(1 / speed, timesSec[timesSec.length - 1] / EXTRA_SEGMENTS_PER_RAY);
          const first = n;
          for (let j = 1; j < points.length; j++) {
            const pieces = Math.ceil((timesSec[j] - timesSec[j - 1]) / step);
            points[j - 1].toArray(vertices.positions.array, 3 * n++);
            for (let k = 1; k < pieces; k++) {
              position.lerpVectors(points[j - 1], points[j], k / pieces);
              position.toArray(vertices.positions.array, 3 * n++);
              position.toArray(vertices.positions.array, 3 * n++);
            }
            points[j].toArray(vertices.positions.array, 3 * n++);
          }
          vertices.rayIndices.array.fill(i, first, n);
        }
        vertices.upload(n);
        lastNorth.copy(north);
        lastNose = boundary.noseRe;
        lastAlpha = boundary.alpha;
        lastField = fieldOn;
        lastEnergy = energy;
      }

      if (!changed && motionSec === lastMotion) return;
      // Repeat time-of-flight markers along each ray for visibility at belt
      // scale. A common spatial interval keeps incident motion continuous
      // when the magnetic exit point moves.
      let count = 0;
      for (let i = 0; i < rays.length; i++) {
        const { trace, speed } = rays[i];
        const duration = trace.timesSec[trace.timesSec.length - 1];
        const interval = MARKER_SPACING_RE / speed;
        // Wrap signed flight seconds before adding the stagger at distant epochs.
        const cycle = (motionSec % interval) / interval + ((i * 7) % BEAM_COUNT + 0.5) / BEAM_COUNT;
        const phase = cycle - Math.floor(cycle);
        for (let j = 0; j < MAX_MARKERS_PER_RAY; j++) {
          const age = (j + phase) * interval;
          if (age >= duration) break;
          sample(trace, age, position).toArray(markers.positions.array, 3 * count);
          markers.rayIndices.setX(count++, i);
        }
      }
      lastMotion = motionSec;
      markers.upload(count);
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      paths.geometry.dispose();
      paths.material.dispose();
      beads.geometry.dispose();
      beads.material.dispose();
      rays.length = 0;
    },
  };
}
