import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage,
  Group, Points, ShaderMaterial, Sphere, Vector2, Vector3, Vector4,
} from 'three';
import type { Boundary } from './boundary';
import { EARTH_RADIUS_KM, EQUATORIAL_FIELD_NT } from './field';

export interface BeltSeconds {
  innerBounce: number;
  innerDrift: number;
  outerBounce: number;
  outerDrift: number;
}

export interface BeltLayer {
  group: Group;
  update(north: Vector3, boundary: Boundary, motion: BeltSeconds): void;
  dispose(): void;
}

// Typical L-shell maxima and depleted slot near L = 2.5. Gaussian widths,
// populations and emissivities are illustrative, without flux or dose units.
// https://doi.org/10.1029/2005JA011355
export const BELT_BANDS = {
  inner: { min: 1.08, max: 2.2 },
  outer: { min: 2.7, max: 6.5 },
} as const;
export const BELT_MAX_LATITUDE_RAD = 0.65;
export const BELT_MIN_RADIUS_RE = 1.05;
const NORTH = new Vector3(0, 0, 1);
const TAU = 2 * Math.PI;

// Representative inner protons and outer electrons, independent of the SEP controls.
// https://doi.org/10.1002/2014JA020188 and https://doi.org/10.1029/2021JA029957
// Rest energies in MeV, CODATA 2022, https://physics.nist.gov/cuu/pdf/all.pdf
const INNER = {
  ...BELT_BANDS.inner, peak: 1.5, sigma: 0.22, cloud: 3072, tracers: 48,
  ...particleMotion(10, 938.27208943, 1),
};
const OUTER = {
  ...BELT_BANDS.outer, peak: 4.5, sigma: 0.62, cloud: 8192, tracers: 144,
  ...particleMotion(2.6, 0.51099895069, -1),
};

/** Speed in Earth radii per second and signed drift coefficient in radians per second. */
function particleMotion(kineticMeV: number, restMeV: number, charge: 1 | -1) {
  const gamma = 1 + kineticMeV / restMeV;
  const speed = 299792.458 / EARTH_RADIUS_KM * Math.sqrt(1 - 1 / gamma ** 2);
  // Dipole angular drift = -3 γ m v² L (Γ/Φ) / (q B₀ R_E²). Positive is
  // east about magnetic north. γ m v² / |q| = K (1 + 1/γ) in volts.
  // For the opposite ion and electron drift directions inferred from
  // dispersed injections, see https://doi.org/10.3389/fspas.2022.1033546 §3.3.2.
  const volts = kineticMeV * 1e6 * (1 + 1 / gamma);
  const flux = EQUATORIAL_FIELD_NT * 1e-9 * (EARTH_RADIUS_KM * 1e3) ** 2;
  return { speed, driftScale: -3 * volts / (charge * flux) };
}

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
  let drift = 0;
  for (let i = 1; i <= steps; i++) {
    const u = (i - 0.5) * du;
    const latitude = mirrorRad * Math.sin(u);
    const sin2 = Math.sin(latitude) ** 2;
    const ds = Math.cos(latitude) * Math.sqrt(1 + 3 * sin2);
    const parallel = Math.sqrt(-Math.expm1(logFieldRatio(latitude) - logMirrorField));
    if (!(parallel > 0)) throw new RangeError('Unresolvable mirror latitude');
    const dt = ds * mirrorRad * Math.cos(u) * du / parallel;
    time[i] = time[i - 1] + dt;
    // Integrate the gradient + curvature drift over the same quarter-bounce.
    // Γ/Φ in Guio et al., eqs. 11–22, simplified for a curl-free dipole.
    // https://doi.org/10.1029/2020JA027827
    drift += dt * 0.5 * (1 + parallel ** 2) * (1 - sin2 ** 2) / (1 + 3 * sin2) ** 2;
  }

  return {
    mirrorRad, period: 4 * time[steps], driftFactor: drift / time[steps],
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
  uniform vec2 cloudDrift;
  varying float opacity, outer, tracer;
  void main() {
    outer = step(2.5, shell);
    tracer = 1.0 - step(tracerCount, float(gl_VertexID));
    // Drift the diffuse samples about magnetic north without uploading them
    // every frame. The bright tracers have individual drift and bounce rates.
    float angle = (1.0 - tracer) * mix(cloudDrift.x, cloudDrift.y, outer);
    float c = cos(angle), s = sin(angle);
    vec2 xy = mat2(c, s, -s, c) * position.xy;
    vec4 eye = modelViewMatrix * vec4(xy, position.z, 1.0);
    gl_Position = projectionMatrix * eye;

    float re = length(modelViewMatrix[0].xyz);
    float screenHeightRe = 2.0 * max(0.0, gl_Position.w) / (projectionMatrix[1][1] * re);
    float pixels = viewportHeight / max(screenHeightRe, 0.001);
    float hazeSize = mix(0.175, 0.42, outer) * pixels;
    float dotSize = min(max(6.5 * pixelRatio, 0.135 * pixels), clamp(0.7 * pixels, 1.0, 48.0));
    gl_PointSize = mix(clamp(hazeSize, 2.0, 72.0), dotSize, tracer);

    // Keep foreground emission off Earth's disk while depth testing the back.
    vec3 ray = isOrthographic ? vec3(0., 0., -1.) : normalize(eye.xyz);
    float impact = length(cross(ray, eye.xyz - modelViewMatrix[3].xyz)) / re;
    float visibility = smoothstep(0.97, 1.22, impact);
    float spanRe = screenHeightRe * min(1.0, projectionMatrix[1][1] / projectionMatrix[0][0]);
    visibility *= 1.0 - smoothstep(180.0, 450.0, spanRe);
    // Illustrative shadowing. Fade over the outer third of the guaranteed
    // closed region. The nose is only a geometric bound on dipole shells,
    // not a model of the actual last closed drift shell or loss history.
    // https://doi.org/10.1002/2017JA024487
    visibility *= smoothstep(0.0, noseRe / 3.0, noseRe - shell);
    // Soften the near/far sides of the outer cloud so an edge-on view still
    // shows the slot between its bright limbs and the inner belt.
    vec3 radial = normalize(mat3(modelViewMatrix) * vec3(xy, 0.0));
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
  // Rotate each haze at its peak L and median example mirror latitude (22°).
  const cloudDriftFactor = bounces[3].driftFactor;
  const tracers: Array<{
    longitude: number; phase: number; rate: number; drift: number;
    bounce: ReturnType<typeof createDipoleBounce>;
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
      if (shell < belt.min || shell > belt.max || Math.abs(latitude) > BELT_MAX_LATITUDE_RAD) continue;
      const longitude = TAU * sample(seed, 5);
      if (accepted < belt.tracers) {
        const bounce = bounces[seed % bounces.length];
        if (shell * Math.cos(bounce.mirrorRad) ** 2 < BELT_MIN_RADIUS_RE) continue;
        shells[tracers.length] = shell;
        const rate = belt.speed / (shell * bounce.period);
        const drift = belt.driftScale * shell * bounce.driftFactor;
        const phase = sample(seed, 11);
        setPosition(positions, tracers.length, shells[tracers.length], longitude, bounce.latitudeAt(phase));
        tracers.push({ longitude, phase, rate, drift, bounce });
      } else {
        if (shell * Math.cos(latitude) ** 2 < BELT_MIN_RADIUS_RE) continue;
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
    cloudDrift: { value: new Vector2() },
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

  let previousInnerBounce = 0, previousInnerDrift = 0;
  let previousOuterBounce = 0, previousOuterDrift = 0;
  return {
    group,
    update(north, boundary, { innerBounce, innerDrift, outerBounce, outerDrift }) {
      // The epoch still controls north and the wind boundary while reduced
      // motion freezes particle motion in both belts.
      group.quaternion.setFromUnitVectors(NORTH, north);
      uniforms.noseRe.value = boundary.noseRe;
      if (previousInnerBounce === innerBounce && previousInnerDrift === innerDrift
        && previousOuterBounce === outerBounce && previousOuterDrift === outerDrift) return;
      previousInnerBounce = innerBounce;
      previousInnerDrift = innerDrift;
      previousOuterBounce = outerBounce;
      previousOuterDrift = outerDrift;
      uniforms.cloudDrift.value.set(
        innerDrift * INNER.driftScale * INNER.peak * cloudDriftFactor % TAU,
        outerDrift * OUTER.driftScale * OUTER.peak * cloudDriftFactor % TAU,
      );
      for (let i = 0; i < tracerCount; i++) {
        const { longitude, phase, rate, drift, bounce } = tracers[i];
        const bounceSec = i < INNER.tracers ? innerBounce : outerBounce;
        const driftSec = i < INNER.tracers ? innerDrift : outerDrift;
        setPosition(positions, i, shells[i], longitude + driftSec * drift, bounce.latitudeAt(phase + bounceSec * rate));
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
