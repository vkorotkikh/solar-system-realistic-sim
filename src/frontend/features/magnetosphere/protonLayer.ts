import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineSegments,
  Points, ShaderMaterial, Vector3,
} from 'three';
import type { Boundary } from './boundary';
import { MAX_SEGMENTS, traceProton, type ProtonTrace } from './protons';

export interface ProtonLayer {
  readonly group: Group;
  readonly counts: Readonly<{ total: number; atmosphere: number; escaped: number; limit: number }>;
  update(north: Vector3, boundary: Boundary, timeSec: number, fieldOn: boolean, energyMeV: number): void;
  dispose(): void;
}

// Fixed impact parameters (y,z) in Re. Five rays intersect the atmosphere in the
// straight-line control. These are illustrative examples, not a flux sample.
const STARTS = [
  [1.3, -4.1], [-0.9, -2.65], [0.45, -1.55],
  [-0.28, -0.83], [0.54, -0.41], [0, 0], [-0.5, 0.42], [0.34, 0.84],
  [-0.7, 1.55], [1.1, 2.65], [-1.35, 4.1],
].map(([y, z]) => new Vector3(20, y, z));
const INCIDENT = new Vector3(-1, 0, 0);
const SLOWDOWN = 4;
const RETRACE_ANGLE_RAD = 0.1 * Math.PI / 180;

function protonMaterial(bead: boolean): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { pixelRatio: { value: 1 } },
    defines: bead ? { BEAD: 1 } : {},
    vertexShader: `
      uniform float pixelRatio;
      varying vec3 localRe;
      void main() {
        localRe = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #ifdef BEAD
          gl_PointSize = 16.0 * pixelRatio;
        #endif
      }
    `,
    fragmentShader: `
      varying vec3 localRe;
      void main() {
        float fade = 1.0 - smoothstep(15.0, 21.0, length(localRe));
        vec3 coral = vec3(1.0, 0.085, 0.19);
        #ifdef BEAD
          float r = length(gl_PointCoord * 2.0 - 1.0);
          float core = 1.0 - smoothstep(0.08, 0.28, r);
          float glow = 0.72 * exp(-5.5 * r * r);
          gl_FragColor = vec4(mix(coral, vec3(1.0, 0.77, 0.68), core), fade * min(1.0, glow + core));
        #else
          gl_FragColor = vec4(coral, 0.64 * fade);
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

export function createProtonLayer(): ProtonLayer {
  const group = new Group();
  group.name = 'energetic-protons';
  const counts = { total: STARTS.length, atmosphere: 0, escaped: 0, limit: 0 };
  const paths = new LineSegments(new BufferGeometry(), protonMaterial(false));
  const beads = new Points(new BufferGeometry(), protonMaterial(true));
  const vertices = new BufferAttribute(new Float32Array(6 * MAX_SEGMENTS * STARTS.length), 3);
  const markers = new BufferAttribute(new Float32Array(3 * STARTS.length), 3);
  paths.name = 'Proton paths';
  beads.name = 'Proton markers';
  paths.geometry.setAttribute('position', vertices.setUsage(DynamicDrawUsage));
  paths.geometry.setDrawRange(0, 0);
  beads.geometry.setAttribute('position', markers.setUsage(DynamicDrawUsage));
  beads.geometry.setDrawRange(0, 0);
  beads.onBeforeRender = renderer => { beads.material.uniforms.pixelRatio.value = renderer.getPixelRatio(); };
  // Both batches follow Earth. Avoid stale culling bounds when changing the field.
  paths.frustumCulled = beads.frustumCulled = false;
  group.add(paths, beads);

  const traces: ProtonTrace[] = [];
  const ages = new Float64Array(STARTS.length);
  const position = new Vector3();
  const lastNorth = new Vector3();
  let lastNose = 0;
  let lastAlpha = 0;
  let lastEnergy = NaN;
  let lastField = false;
  let lastTime = 0;

  return {
    group,
    counts,
    update(north, boundary, timeSec, fieldOn, energyMeV) {
      const reset = lastField !== fieldOn || lastEnergy !== energyMeV;
      const retrace = reset || (fieldOn && (
        lastNose !== boundary.noseRe || lastAlpha !== boundary.alpha
        || lastNorth.distanceToSquared(north) >= RETRACE_ANGLE_RAD ** 2
      ));
      if (!retrace && timeSec === lastTime) return;

      if (retrace) {
        counts.atmosphere = counts.escaped = counts.limit = 0;
        let n = 0;
        for (let i = 0; i < STARTS.length; i++) {
          const trace = traceProton({ startRe: STARTS[i], direction: INCIDENT, energyMeV, north, boundary, fieldOn });
          traces[i] = trace;
          counts[trace.outcome]++;
          for (let j = 1; j < trace.points.length; j++) {
            trace.points[j - 1].toArray(vertices.array, 3 * n++);
            trace.points[j].toArray(vertices.array, 3 * n++);
          }
        }
        paths.geometry.setDrawRange(0, n);
        vertices.clearUpdateRanges();
        vertices.addUpdateRange(0, n * 3);
        vertices.needsUpdate = true;
        lastNorth.copy(north);
        lastNose = boundary.noseRe;
        lastAlpha = boundary.alpha;
        lastField = fieldOn;
        lastEnergy = energyMeV;
      }

      // Keep elapsed flight time across retraces. Using absolute time modulo
      // a changing duration would make the markers jump as Earth rotates.
      const dt = (timeSec - lastTime) / SLOWDOWN;
      for (let i = 0; i < traces.length; i++) {
        const trace = traces[i];
        const duration = trace.timesSec[trace.timesSec.length - 1];
        if (reset) {
          // Stagger neighboring paths across the bright part of their first pass.
          const phase = ((i * 7) % STARTS.length + 0.5) / STARTS.length;
          ages[i] = duration * (0.1 + 0.65 * phase);
        }
        ages[i] = (ages[i] + dt) % duration;
        if (ages[i] < 0) ages[i] += duration;
        sample(trace, ages[i], position).toArray(markers.array, 3 * i);
      }
      lastTime = timeSec;
      beads.geometry.setDrawRange(0, traces.length);
      markers.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      group.clear();
      paths.geometry.dispose();
      paths.material.dispose();
      beads.geometry.dispose();
      beads.material.dispose();
      traces.length = 0;
    },
  };
}
