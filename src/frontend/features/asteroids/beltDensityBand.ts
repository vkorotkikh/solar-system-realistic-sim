import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type Vector3,
} from 'three';
import type { KeplerOrbit } from '../../../sim/orbitMath';

const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;

export interface BandGrid { readonly innerAu: number; readonly outerAu: number; readonly radial: number; readonly azimuthal: number }
export interface BandStyle {
  readonly grid: BandGrid; readonly sparseColor: string; readonly denseColor: string; readonly name: string;
  /** The edge is averaged over this many azimuth columns on each side. */
  readonly outlineSmoothingColumns: number;
  readonly samplesPerOrbit: number;
}

/** The catalog's orbit-averaged density falls below 1% of its peak at 1.60 and 4.05 AU. */
export const BELT_BAND_GRID: BandGrid = Object.freeze({ innerAu: 1.55, outerAu: 4.15, radial: 52, azimuthal: 180 });
export const ASTEROID_BAND_STYLE: BandStyle = Object.freeze({
  grid: BELT_BAND_GRID, sparseColor: '#6e5a3c', denseColor: '#e3cb98', name: 'asteroid-density-band', outlineSmoothingColumns: 3, samplesPerOrbit: 24,
});
/**
 * The generated Kuiper population's core: perihelia start at 28 AU and half the aphelia lie inside 51 AU.
 * The scattered tail beyond 60 AU is too thin to shade.
 */
export const KUIPER_BAND_STYLE: BandStyle = Object.freeze({
  grid: Object.freeze({ innerAu: 28, outerAu: 60, radial: 64, azimuthal: 180 }),
  sparseColor: '#3a4a60', denseColor: '#a8c8ec', name: 'kuiper-density-band',
  // 5,000 orbits (against 100,000 asteroids) leave the steep inner edge noisy: at ±20 columns the edge's
  // largest step between neighbours is 0.24 AU (2.0 AU at ±3), and wider turns it into a circle.
  outlineSmoothingColumns: 20, samplesPerOrbit: 120,
});

const MAX_ALPHA = 0.36;
const OUTLINE_ALPHA = 0.4;
/** The drawn edge is the iso-density contour at this fraction of the peak. */
const OUTLINE_LEVEL = 0.2;

type BandOrbit = Pick<KeplerOrbit, 'aAu' | 'e' | 'iDeg' | 'ascendingNodeDeg' | 'argPeriapsisDeg'>;

/**
 * Surface density, in asteroids per AU², on a polar grid in the ecliptic plane.
 *
 * Each orbit is spread along its ellipse by time spent (uniform in mean anomaly),
 * not placed at its current position. Catalogued asteroids are bunched in orbital
 * phase, so a snapshot's azimuthal pattern wanders from 2% to 28% over a few years;
 * this average is what that pattern settles to once the phases mix. Kirkwood gaps
 * are gaps in semi-major axis and correctly do not appear: eccentricity fills them
 * in position space.
 */
export function beltSurfaceDensity(
  orbits: readonly BandOrbit[], samplesPerOrbit = ASTEROID_BAND_STYLE.samplesPerOrbit, grid: BandGrid = BELT_BAND_GRID,
): Float64Array {
  const { innerAu, outerAu, radial, azimuthal } = grid;
  const radialStepAu = (outerAu - innerAu) / radial;
  const cells = new Float64Array(radial * azimuthal);
  const cosE = new Float64Array(samplesPerOrbit);
  const sinE = new Float64Array(samplesPerOrbit);
  for (let k = 0; k < samplesPerOrbit; k++) {
    const eccentricAnomaly = (TWO_PI * (k + 0.5)) / samplesPerOrbit;
    cosE[k] = Math.cos(eccentricAnomaly);
    sinE[k] = Math.sin(eccentricAnomaly);
  }

  for (const orbit of orbits) {
    const e = orbit.e ?? 0;
    const inclination = (orbit.iDeg ?? 0) * DEG;
    const node = (orbit.ascendingNodeDeg ?? 0) * DEG;
    const periapsis = (orbit.argPeriapsisDeg ?? 0) * DEG;
    const cosNode = Math.cos(node), sinNode = Math.sin(node);
    const cosPeri = Math.cos(periapsis), sinPeri = Math.sin(periapsis);
    const cosInc = Math.cos(inclination);
    const px = cosNode * cosPeri - sinNode * sinPeri * cosInc;
    const py = sinNode * cosPeri + cosNode * sinPeri * cosInc;
    const qx = -cosNode * sinPeri - sinNode * cosPeri * cosInc;
    const qy = -sinNode * sinPeri + cosNode * cosPeri * cosInc;
    const semiMinor = orbit.aAu * Math.sqrt(1 - e * e);

    for (let k = 0; k < samplesPerOrbit; k++) {
      const alongMajor = orbit.aAu * (cosE[k] - e);
      const alongMinor = semiMinor * sinE[k];
      const x = px * alongMajor + qx * alongMinor;
      const y = py * alongMajor + qy * alongMinor;
      const ring = Math.floor((Math.hypot(x, y) - innerAu) / radialStepAu);
      if (ring < 0 || ring >= radial) continue;
      const azimuth = Math.atan2(y, x);
      const column = Math.floor(((azimuth < 0 ? azimuth + TWO_PI : azimuth) / TWO_PI) * azimuthal);
      // dt/dE ∝ 1 - e cos E, so these weights sum to exactly one per orbit.
      cells[ring * azimuthal + Math.min(azimuthal - 1, column)] += (1 - e * cosE[k]) / samplesPerOrbit;
    }
  }

  for (let ring = 0; ring < radial; ring++) {
    const areaAu2 = (TWO_PI / azimuthal) * (innerAu + (ring + 0.5) * radialStepAu) * radialStepAu;
    for (let column = 0; column < azimuthal; column++) cells[ring * azimuthal + column] /= areaAu2;
  }
  return cells;
}

/** Density at the ring's vertices (peak = 1): the mean of the cells around each, zero on the rim. */
function normalizedVertexDensity(cells: Float64Array, { radial, azimuthal }: BandGrid): Float64Array {
  const vertices = new Float64Array((radial + 1) * azimuthal);
  let peak = 0;
  for (let ring = 1; ring < radial; ring++) {
    for (let column = 0; column < azimuthal; column++) {
      const previous = (column + azimuthal - 1) % azimuthal;
      const value = (cells[(ring - 1) * azimuthal + previous] + cells[(ring - 1) * azimuthal + column]
        + cells[ring * azimuthal + previous] + cells[ring * azimuthal + column]) / 4;
      vertices[ring * azimuthal + column] = value;
      if (value > peak) peak = value;
    }
  }
  if (peak > 0) for (let i = 0; i < vertices.length; i++) vertices[i] /= peak;
  return vertices;
}

function contourRadiusAu(profile: Float64Array, fromInside: boolean, { innerAu, outerAu, radial }: BandGrid): number | null {
  const radialStepAu = (outerAu - innerAu) / radial;
  const step = fromInside ? 1 : -1;
  for (let ring = fromInside ? 0 : radial; ring >= 0 && ring + step >= 0 && ring + step <= radial; ring += step) {
    const here = profile[ring];
    const next = profile[ring + step];
    if (here < OUTLINE_LEVEL && next >= OUTLINE_LEVEL) {
      return innerAu + (ring + step * ((OUTLINE_LEVEL - here) / (next - here))) * radialStepAu;
    }
  }
  return null;
}

function outlineLoop(density: Float64Array, fromInside: boolean, material: LineBasicMaterial, grid: BandGrid, smoothing: number): LineLoop {
  const { innerAu, outerAu, radial, azimuthal } = grid;
  const profile = new Float64Array(radial + 1);
  const positions = new Float32Array(azimuthal * 3);
  let lastRadiusAu: number = fromInside ? innerAu : outerAu;
  for (let column = 0; column < azimuthal; column++) {
    profile.fill(0);
    for (let offset = -smoothing; offset <= smoothing; offset++) {
      const source = (column + offset + azimuthal) % azimuthal;
      for (let ring = 0; ring <= radial; ring++) profile[ring] += density[ring * azimuthal + source];
    }
    for (let ring = 0; ring <= radial; ring++) profile[ring] /= smoothing * 2 + 1;
    lastRadiusAu = contourRadiusAu(profile, fromInside, grid) ?? lastRadiusAu;
    const azimuth = (column / azimuthal) * TWO_PI;
    positions[column * 3] = lastRadiusAu * Math.cos(azimuth);
    positions[column * 3 + 1] = lastRadiusAu * Math.sin(azimuth);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  const line = new LineLoop(geometry, material);
  line.renderOrder = -4;
  return line;
}

/** A flat band in the ecliptic whose shading and edges both come from the measured density. */
export function createBeltDensityBand(cells: Float64Array, style: BandStyle = ASTEROID_BAND_STYLE) {
  const { grid } = style;
  const { innerAu, outerAu, radial, azimuthal } = grid;
  const sparseColor = new Color(style.sparseColor);
  const denseColor = new Color(style.denseColor);
  const density = normalizedVertexDensity(cells, grid);
  const geometry = new RingGeometry(innerAu, outerAu, azimuthal, radial);
  const colors = new Float32Array((radial + 1) * (azimuthal + 1) * 4);
  const color = new Color();
  for (let ring = 0; ring <= radial; ring++) {
    for (let column = 0; column <= azimuthal; column++) {
      const value = density[ring * azimuthal + (column % azimuthal)];
      color.copy(sparseColor).lerp(denseColor, value);
      const offset = (ring * (azimuthal + 1) + column) * 4;
      colors[offset] = color.r;
      colors[offset + 1] = color.g;
      colors[offset + 2] = color.b;
      colors[offset + 3] = MAX_ALPHA * value ** 0.75;
    }
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));

  const surfaceMaterial = new MeshBasicMaterial({
    vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false,
  });
  const surface = new Mesh(geometry, surfaceMaterial);
  surface.renderOrder = -5;

  const outlineMaterial = new LineBasicMaterial({
    color: denseColor, transparent: true, opacity: OUTLINE_ALPHA, depthWrite: false,
  });
  const smoothing = style.outlineSmoothingColumns;
  const outlines = [
    outlineLoop(density, true, outlineMaterial, grid, smoothing), outlineLoop(density, false, outlineMaterial, grid, smoothing),
  ] as const;

  const group = new Group();
  group.name = style.name;
  group.add(surface, ...outlines);
  const widthAu = outerAu - innerAu;
  return {
    group,
    surface,
    outlines,
    /** Omit the focus range for a free camera with no local body to frame. */
    updateView(eyeAu: Vector3, focusRangeAu = Infinity) {
      // This flat map can fill the sky inside the annulus. Even a distant map
      // can leak through the far plane at the tiny near distances of moon views.
      const radiusAu = Math.hypot(eyeAu.x, eyeAu.y);
      const radialGapAu = Math.max(innerAu - radiusAu, radiusAu - outerAu, 0);
      const distanceAu = Math.hypot(radialGapAu, eyeAu.z);
      const fade = MathUtils.smoothstep(Math.min(distanceAu, focusRangeAu), widthAu / 8, widthAu / 4);
      surfaceMaterial.opacity = fade;
      outlineMaterial.opacity = OUTLINE_ALPHA * fade;
      // The layer switch and scale mode own group.visible independently.
      surface.visible = fade > 0;
      for (const outline of outlines) outline.visible = surface.visible;
    },
    dispose() {
      geometry.dispose();
      surfaceMaterial.dispose();
      outlineMaterial.dispose();
      for (const outline of outlines) outline.geometry.dispose();
    },
  };
}
