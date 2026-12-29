import {
  AdditiveBlending,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three';
import { radiusAtCos, type Boundary, type Wind } from './boundary';
import { EARTH_RADIUS_KM } from './field';

export interface WindLayer {
  readonly group: Group;
  update(wind: Wind, boundary: Boundary, motionSec: number, fieldOn: boolean, simulationSeconds?: number): void;
  dispose(): void;
}

// Display limits only. Keep both ends of the stream visible at lunar distance.
const SUNWARD = 96;
const TAIL = -120;
const TRACERS_PER_DENSITY_UNIT = 96;
const MAX_TRACERS = 30 * TRACERS_PER_DENSITY_UNIT;
const STREAMS = 80;
const CLEARANCE = 0.18; // Re, covers finite stroke width and chord interpolation
const DH = 0.025;
// h = −6.25 … 3.75 brackets both limits even on the innermost tube.
const grid = Array.from({ length: 1 + 10 / DH }, (_, i) => {
  const h = -6.25 + i * DH;
  return { cosTheta: -Math.tanh(h), cosh: Math.cosh(h), sinh: Math.sinh(h), tanHalf: Math.exp(h) };
});

/**
 * Schematic, axisymmetric bulk deflection inspired by magnetosheath flow
 * (https://helio.data.nasa.gov/region/earth-magnetosheath). This steady
 * incompressible approximation omits the bow shock, turbulence and reconnection.
 *
 * Choose Stokes stream function Ψ = −U (r² − R(θ)²) sin²θ / 2. The surface
 * r = R is a streamline. A tube with upstream impact parameter b conserves
 * Ψ = −U b²/2, hence cylindrical radius ρ² = b² + (R sinθ)². Its polar
 * speed is −∂Ψ/∂r / (r sinθ) = U sinθ. Use h = log tan(θ/2) to integrate
 * U dt = r dh, resolving both stagnation near the nose and the long tail.
 */
class Streamline {
  readonly x = new Float32Array(grid.length);
  readonly rho = new Float32Array(grid.length);
  readonly travel = new Float64Array(grid.length);
  start = 0;
  end = 0;
  span = 0;
  private periodSec = 0;
  private anchorSec = 0;
  private anchorPhase = 0;

  constructor(readonly impact: number) {}

  setFlow(speedKmS: number, fieldOn: boolean, motionSec: number): void {
    // Finish the previous flow up to this instant. Keep the same fraction
    // of the journey when the boundary or the speed changes.
    if (this.periodSec) {
      this.anchorPhase = this.phaseAt(motionSec);
      this.anchorSec = motionSec;
    }
    const stop = this.impact < 1 ? Math.sqrt(1 - this.impact ** 2) : TAIL;
    this.span = fieldOn ? this.end - this.start : SUNWARD - stop;
    this.periodSec = this.span * EARTH_RADIUS_KM / speedKmS;
  }

  phaseAt(motionSec: number): number {
    // Reduce signed seconds before adding the seed phase, even on long seeks.
    const elapsed = (motionSec - this.anchorSec) % this.periodSec;
    return (this.anchorPhase + elapsed / this.periodSec) % 1;
  }

  build(surfaceRho2: Float64Array): void {
    let lastRadius = 0;
    for (let i = 0; i < grid.length; i++) {
      const rho = Math.sqrt(this.impact ** 2 + surfaceRho2[i]);
      const r = rho * grid[i].cosh;
      this.rho[i] = rho;
      this.x[i] = -rho * grid[i].sinh;
      if (i > 0) {
        const dt = (r + lastRadius) * DH / 2;
        const from = this.x[i - 1];
        const dx = from - this.x[i];
        this.travel[i] = this.travel[i - 1] + dt;
        if (from >= SUNWARD && this.x[i] < SUNWARD) {
          this.start = this.travel[i - 1] + dt * (from - SUNWARD) / dx;
        }
        if (from > TAIL && this.x[i] <= TAIL) {
          this.end = this.travel[i - 1] + dt * (from - TAIL) / dx;
        }
      }
      lastRadius = r;
    }
  }

  write(target: InstancedBufferAttribute, id: number, distance: number, y: number, z: number): void {
    const t = this.start + distance;
    let lo = 0;
    let hi = grid.length - 1;
    while (hi > lo + 1) {
      const mid = (hi + lo) >> 1;
      if (this.travel[mid] < t) lo = mid;
      else hi = mid;
    }
    const f = (t - this.travel[lo]) / (this.travel[hi] - this.travel[lo]);
    const x = this.x[lo] + f * (this.x[hi] - this.x[lo]);
    const rho = this.rho[lo] + f * (this.rho[hi] - this.rho[lo]);
    target.setXYZ(id, x, y * rho, z * rho);
  }
}

function windMaterial(): ShaderMaterial {
  // Expand each trail into one camera-facing quad. De-emphasize front/back
  // streamlines projected over the cavity, so the deflection stays legible.
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader: `
      attribute vec3 head;
      attribute vec3 tail;
      attribute vec3 style;
      varying vec2 vUv;
      varying float vLight;
      void main() {
        vec4 a = modelViewMatrix * vec4(tail, 1.0);
        vec4 b = modelViewMatrix * vec4(head, 1.0);
        vec4 p = mix(a, b, position.x);
        vec3 view = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-b.xyz);
        vec3 perp = cross(view, b.xyz - a.xyz);
        // Cap apparent widths and fade nearby streaks as the observer
        // approaches a flank or flies through it on the way to Earth.
        float unit = length(modelViewMatrix[0].xyz);
        float depth = isOrthographic ? 1.0 : max(0.0, -max(a.z, b.z));
        float height = 2.0 * depth / projectionMatrix[1][1];
        float width = min(style.x * unit, height * 0.0045);
        p.xyz += position.y * width * perp / max(1e-10, length(perp));
        gl_Position = projectionMatrix * p;

        vec3 radial = normalize(mat3(modelViewMatrix) * vec3(0.0, head.yz));
        float overlap = abs(dot(radial, view)) * smoothstep(0.0, 0.36, 1.0 - style.z / length(head.yz));
        // Match the magnetopause taper in the tail. Hide the loop across
        // both ends and let the stream disappear at interplanetary scales.
        float fade = smoothstep(${TAIL.toFixed(1)}, -32.0, head.x)
                   * (1.0 - smoothstep(56.0, ${SUNWARD.toFixed(1)}, head.x));
        float heightRe = height / unit;
        if (!isOrthographic) fade *= smoothstep(2.5, 9.0, heightRe);
        float spanRe = heightRe * min(1.0, projectionMatrix[1][1] / projectionMatrix[0][0]);
        fade *= 1.0 - smoothstep(110.0, 260.0, spanRe);
        // Nearly end-on trails would read as a cloud of flickering dots.
        fade *= smoothstep(0.02, 0.3, length(perp) / max(1e-10, length(b.xyz - a.xyz)));
        vLight = style.y * fade * (1.0 - 0.95 * smoothstep(0.25, 0.96, overlap));
        vUv = position.xy;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vLight;
      void main() {
        float t = vUv.x;
        // At lunar zoom the bright core can be narrower than one pixel.
        // Spread its light inside the existing quad to reduce shimmer.
        float spread = 1.0 + 0.85 * smoothstep(0.5, 1.6, fwidth(vUv.y));
        float w = vUv.y / ((0.55 + 0.45 * t) * spread);
        float core = exp(-10.0 * w * w);
        float glow = exp(-3.0 * w * w);
        float headGlow = exp(-130.0 * (t - 0.89) * (t - 0.89));
        float alpha = (core + 0.30 * glow) * (0.51 * t * sqrt(t) + 0.43 * headGlow)
                    * (1.0 - smoothstep(0.92, 1.0, t));
        vec3 gold = mix(vec3(1.0, 0.29, 0.036), vec3(1.0, 0.70, 0.27), t * core);
        gl_FragColor = vec4(gold, min(1.0, alpha * vLight / spread));
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createWindLayer(): WindLayer {
  const group = new Group();
  group.name = 'Solar wind';
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const head = new InstancedBufferAttribute(new Float32Array(MAX_TRACERS * 3), 3).setUsage(DynamicDrawUsage);
  const tail = new InstancedBufferAttribute(new Float32Array(MAX_TRACERS * 3), 3).setUsage(DynamicDrawUsage);
  const style = new InstancedBufferAttribute(new Float32Array(MAX_TRACERS * 3), 3);
  geometry.setAttribute('head', head);
  geometry.setAttribute('tail', tail);
  geometry.setAttribute('style', style);
  geometry.instanceCount = 0;
  const material = windMaterial();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Bulk solar wind tracers';
  mesh.frustumCulled = false;
  group.add(mesh);

  const surfaceRho2 = new Float64Array(grid.length);
  const streams = Array.from({ length: STREAMS }, (_, i) =>
    new Streamline(14.5 * Math.sqrt((i + 0.12) / STREAMS)));
  // Fixed seed and stratified cross section keep a stable subset as density changes.
  let seed = 24691;
  function random(): number {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const particles = Array.from({ length: MAX_TRACERS }, (_, i) => {
    const stream = streams[(i * 37) % STREAMS];
    const phi = random() * 2 * Math.PI;
    const b = stream.impact;
    style.setXYZ(i, 0.085 + 0.035 * random(), 0.47 + 0.51 * random(), b);
    return {
      stream,
      y: Math.cos(phi),
      z: Math.sin(phi),
      phase: random(),
      length: 2.2 + 2.6 * random(),
    };
  });

  let nose = 0;
  let alpha = 0;
  let speedKmS = 0;
  let renderedAt: number | undefined;
  let previousField: boolean | undefined;
  return {
    group,
    update(wind, boundary, motionSec, fieldOn) {
      const rebuild = fieldOn && (boundary.noseRe !== nose || boundary.alpha !== alpha);
      if (rebuild) {
        // Convert normal clearance to a radial offset on the flanks. For
        // Shue's shape, (dR/dθ)/R = α tan(θ/2). The grid is shared by all tubes.
        for (let i = 0; i < grid.length; i++) {
          const { cosTheta, tanHalf, cosh } = grid[i];
          const offset = CLEARANCE * Math.sqrt(1 + (boundary.alpha * tanHalf) ** 2);
          surfaceRho2[i] = ((radiusAtCos(boundary, cosTheta) + offset) / cosh) ** 2;
        }
        for (const stream of streams) stream.build(surfaceRho2);
        nose = boundary.noseRe;
        alpha = boundary.alpha;
      }

      // Share timing across all tracers in a tube, including those hidden
      // by a lower density or by the layer checkbox.
      const pathChanged = rebuild || fieldOn !== previousField;
      if (pathChanged || speedKmS !== wind.speedKmS) {
        speedKmS = wind.speedKmS;
        previousField = fieldOn;
        for (const stream of streams) stream.setFlow(speedKmS, fieldOn, motionSec);
      }
      if (!group.visible) {
        renderedAt = undefined;
        return;
      }
      const count = Math.round(wind.densityCm3 * TRACERS_PER_DENSITY_UNIT);
      if (!pathChanged && motionSec === renderedAt && count === geometry.instanceCount) return;
      renderedAt = motionSec;
      geometry.instanceCount = count;
      for (let i = 0; i < geometry.instanceCount; i++) {
        const { stream, phase, length, y, z } = particles[i];
        const progress = phase + stream.phaseAt(motionSec);
        const front = stream.span * (progress - Math.floor(progress));
        if (fieldOn) {
          stream.write(head, i, front, y, z);
          // Shorten near the nose where a long chord would cut through it.
          const x = head.getX(i);
          const stretch = Math.min(1, Math.max(0, (Math.abs(x) - 16) / 20));
          const back = Math.max(0, front - length * (0.38 + 0.62 * stretch));
          stream.write(tail, i, back, y, z);
        } else {
          const back = Math.max(0, front - length);
          head.setXYZ(i, SUNWARD - front, y * stream.impact, z * stream.impact);
          tail.setXYZ(i, SUNWARD - back, y * stream.impact, z * stream.impact);
        }
      }
      head.needsUpdate = tail.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      group.clear();
      group.removeFromParent();
    },
  };
}
