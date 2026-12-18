import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage,
  Group, Points, ShaderMaterial, Sphere, Vector3, Vector4,
} from 'three';
import type { Boundary } from './boundary';

export interface BeltLayer {
  group: Group;
  update(north: Vector3, boundary: Boundary, timeSec: number): void;
  dispose(): void;
}

// Typical L-shell maxima and depleted slot near L = 2.5. Gaussian widths,
// populations and emissivities are illustrative, without flux or dose units.
// https://doi.org/10.1029/2005JA011355
const INNER = { peak: 1.5, sigma: 0.22, min: 1.08, max: 2.2, cloud: 3072, tracers: 48 };
const OUTER = { peak: 4.5, sigma: 0.62, min: 2.7, max: 6.5, cloud: 8192, tracers: 144 };
const NORTH = new Vector3(0, 0, 1);
const TAU = 2 * Math.PI;

// B/B_eq = sqrt(1 + 3 sin² λ) / cos⁶ λ along r = L cos² λ. Logarithms
// preserve the small difference between B and B_m for near-equatorial bounces.
function logFieldRatio(latitude: number): number {
  const sin2 = Math.sin(latitude) ** 2;
  return 0.5 * Math.log1p(3 * sin2) - 3 * Math.log1p(-sin2);
}

/**
 * Tabulate one quarter bounce from equator to mirror in units of L Re / v.
 * Constant speed and magnetic moment give v_parallel/v = sqrt(1 - B/B_m).
 * Use λ = λ_m sin u to remove the endpoint singularity in dt = ds/v_parallel.
 * Spjeldvik & Rothwell, §5.1.2, https://www.ngdc.noaa.gov/stp/space-weather/online-publications/miscellaneous/afrl_publications/handbook_1985/Chptr05.pdf
 */
export function createDipoleBounce(mirrorRad: number) {
  if (!(mirrorRad > 0 && mirrorRad < Math.PI / 2)) {
    throw new RangeError('Expected a magnetic mirror latitude between 0 and π/2');
  }
  const steps = 96;
  const du = Math.PI / (2 * steps);
  const logMirrorField = logFieldRatio(mirrorRad);
  const time = new Float64Array(steps + 1);
  for (let i = 1; i <= steps; i++) {
    const u = (i - 0.5) * du;
    const latitude = mirrorRad * Math.sin(u);
    const ds = Math.cos(latitude) * Math.sqrt(1 + 3 * Math.sin(latitude) ** 2);
    const parallel = Math.sqrt(-Math.expm1(logFieldRatio(latitude) - logMirrorField));
    if (!(parallel > 0)) throw new RangeError('Unresolvable mirror latitude');
    time[i] = time[i - 1] + ds * mirrorRad * Math.cos(u) * du / parallel;
  }

  return {
    mirrorRad, period: 4 * time[steps],
    latitudeAt(cycles: number): number {
      const phase = 4 * (cycles - Math.floor(cycles));
      const target = time[steps] * (1 - Math.abs((phase % 2) - 1));
      let lo = 0, hi = steps;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (time[mid] < target) lo = mid;
        else hi = mid;
      }
      const u = du * (lo + (target - time[lo]) / (time[hi] - time[lo]));
      return (phase < 2 ? 1 : -1) * mirrorRad * Math.sin(u);
    },
  };
}

// Deterministic Halton samples spread the cloud evenly without a visible grid.
function sample(index: number, base: number): number {
  let value = 0;
  for (let scale = 1 / base; index > 0; scale /= base) {
    value += (index % base) * scale;
    index = Math.floor(index / base);
  }
  return value;
}

function setPosition(
  positions: BufferAttribute, index: number, shell: number, longitude: number, latitude: number,
): void {
  const cos = Math.cos(latitude);
  const r = shell * cos * cos;
  positions.setXYZ(index,
    r * cos * Math.cos(longitude), r * cos * Math.sin(longitude), r * Math.sin(latitude));
}

const vertexShader = `
  attribute float shell;
  uniform float tracerCount, noseRe, viewportHeight, pixelRatio;
  varying float opacity, outer, tracer;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * eye;
    outer = step(2.5, shell);
    tracer = 1.0 - step(tracerCount, float(gl_VertexID));

    float re = length(modelViewMatrix[0].xyz);
    float pixels = 0.5 * viewportHeight * projectionMatrix[1][1] * re / gl_Position.w;
    float hazeSize = mix(0.175, 0.42, outer) * pixels;
    float dotSize = max(6.5 * pixelRatio, 0.135 * pixels);
    gl_PointSize = mix(clamp(hazeSize, 2.0, 72.0), dotSize, tracer);

    // Keep foreground emission off Earth's disk while depth testing the back.
    vec3 ray = isOrthographic ? vec3(0., 0., -1.) : normalize(eye.xyz);
    float impact = length(cross(ray, eye.xyz - modelViewMatrix[3].xyz)) / re;
    float visibility = smoothstep(0.97, 1.22, impact);
    // Retain complete drift shells inside the minimum magnetopause radius.
    visibility *= smoothstep(0.0, 0.24, noseRe - shell);
    // Soften the near/far sides of the outer cloud so an edge-on view still
    // shows the slot between its bright limbs and the inner belt.
    vec3 radial = normalize(mat3(modelViewMatrix) * vec3(position.xy, 0.0));
    float faceOn = smoothstep(0.52, 0.94, abs(dot(ray, radial)));
    visibility *= 1.0 - 0.72 * faceOn * outer;
    float coverage = hazeSize / gl_PointSize;
    float haze = mix(0.107, 0.068, outer) * min(2.0, coverage * coverage);
    opacity = visibility * mix(haze, 0.90, tracer);
  }`;

const fragmentShader = `
  varying float opacity, outer, tracer;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float radius2 = dot(uv, uv);
    float halo = exp(-5.0 * radius2);
    float core = exp(-32.0 * radius2);
    vec3 color = mix(vec3(1.0, 0.35, 0.026), vec3(0.34, 0.115, 1.0), outer);
    color = mix(color, vec3(1.0), 0.65 * core * tracer);
    float light = mix(halo, 0.34 * halo + 0.66 * core, tracer);
    gl_FragColor = vec4(color, opacity * light);
    #include <colorspace_fragment>
  }`;

/** Trapped populations are independent of the incident proton trajectories. */
export function createBeltLayer(): BeltLayer {
  const group = new Group();
  const tracerCount = INNER.tracers + OUTER.tracers;
  const count = tracerCount + INNER.cloud + OUTER.cloud;
  const positions = new BufferAttribute(new Float32Array(3 * count), 3).setUsage(DynamicDrawUsage);
  const shells = new Float32Array(count);
  const bounces = [10, 14, 18, 22, 26, 30, 34].map(deg => createDipoleBounce(deg * Math.PI / 180));
  const tracers: Array<{
    longitude: number; phase: number; rate: number; bounce: ReturnType<typeof createDipoleBounce>;
  }> = [];

  let staticIndex = tracerCount;
  for (const belt of [INNER, OUTER]) {
    let accepted = 0;
    for (let seed = 1; accepted < belt.tracers + belt.cloud; seed++) {
      // Box-Muller pair for the L and magnetic latitude envelopes.
      const radius = Math.sqrt(-2 * Math.log(sample(seed, 2)));
      const angle = TAU * sample(seed, 3);
      const shell = belt.peak + belt.sigma * radius * Math.cos(angle);
      const latitude = 0.24 * radius * Math.sin(angle);
      if (shell < belt.min || shell > belt.max || Math.abs(latitude) > 0.65) continue;
      const longitude = TAU * sample(seed, 5);
      if (accepted < belt.tracers) {
        const bounce = bounces[seed % bounces.length];
        if (shell * Math.cos(bounce.mirrorRad) ** 2 < 1.05) continue;
        shells[tracers.length] = shell;
        // Display speeds in Re/s. Only relative timing along a bounce is physical.
        const rate = (belt === INNER ? 2 : 3) / (shell * bounce.period);
        const phase = sample(seed, 11);
        setPosition(positions, tracers.length, shells[tracers.length], longitude, bounce.latitudeAt(phase));
        tracers.push({ longitude, phase, rate, bounce });
      } else {
        if (shell * Math.cos(latitude) ** 2 < 1.05) continue;
        shells[staticIndex] = shell;
        setPosition(positions, staticIndex++, shell, longitude, latitude);
      }
      accepted++;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('shell', new BufferAttribute(shells, 1));
  geometry.boundingSphere = new Sphere(new Vector3(), OUTER.max + 0.25);
  const uniforms = {
    noseRe: { value: OUTER.max + 1 }, tracerCount: { value: tracerCount },
    viewportHeight: { value: 1 }, pixelRatio: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
  const points = new Points(geometry, material);
  const viewport = new Vector4();
  points.onBeforeRender = renderer => {
    uniforms.viewportHeight.value = renderer.getCurrentViewport(viewport).w;
    uniforms.pixelRatio.value = renderer.getPixelRatio();
  };
  group.add(points);

  let previousTime = 0;
  return {
    group,
    update(north, boundary, timeSec) {
      group.quaternion.setFromUnitVectors(NORTH, north);
      uniforms.noseRe.value = boundary.noseRe;
      if (previousTime === timeSec) return;
      previousTime = timeSec;
      for (let i = 0; i < tracerCount; i++) {
        const { longitude, phase, rate, bounce } = tracers[i];
        setPosition(positions, i, shells[i], longitude, bounce.latitudeAt(phase + timeSec * rate));
      }
      positions.clearUpdateRanges();
      positions.addUpdateRange(0, 3 * tracerCount);
      positions.needsUpdate = true;
    },
    dispose() {
      group.remove(points);
      geometry.dispose();
      material.dispose();
    },
  };
}
