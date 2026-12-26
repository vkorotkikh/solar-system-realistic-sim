import type { StormField } from './stormField';

/** Points kept along each line, evenly spaced. */
export const LINE_POINTS = 96;
const HOURS = [0, 3, 6, 9, 12, 15, 18, 21];
const LATITUDES = [55, 61, 65, 68, 71, 74, 78, 83];
/** Beyond this the models are extrapolating, and a line that gets here is drawn as open. */
const REACH_RE = 25;
const TOLERANCE_RE = 2e-3;

export interface FieldLines {
  /** GSM coordinates in Earth radii, LINE_POINTS a line. */
  readonly positions: Float32Array;
  /** 1 for a line that leaves toward the solar wind and 0 for one that returns to Earth. */
  readonly open: Uint8Array;
}

export interface FieldLine { readonly points: number[][]; readonly open: boolean }

/** Follows the field from a point until it returns to Earth or leaves. Bogacki and Shampine's 3(2) pair. */
export function traceLine({ solar, inside }: StormField, start: readonly number[], along: 1 | -1): FieldLine {
  const slope = (p: readonly number[]) => {
    const b = [0, 0, 0];
    solar(p[0], p[1], p[2], b);
    const scale = along / Math.sqrt(b[0] * b[0] + b[1] * b[1] + b[2] * b[2]);
    return [b[0] * scale, b[1] * scale, b[2] * scale];
  };
  const points = [[...start]];
  let p = [...start], k1 = slope(p), h = 0.05;
  for (let step = 0; step < 2_000; step++) {
    const k2 = slope(p.map((v, i) => v + h / 2 * k1[i])), k3 = slope(p.map((v, i) => v + 0.75 * h * k2[i]));
    const next = p.map((v, i) => v + h / 9 * (2 * k1[i] + 3 * k2[i] + 4 * k3[i]));
    const k4 = slope(next);
    const error = Math.hypot(...p.map((_, i) => h * (-5 / 72 * k1[i] + k2[i] / 12 + k3[i] / 9 - k4[i] / 8)));
    const r = Math.hypot(...next);
    if (error <= TOLERANCE_RE || h < 1e-3) {
      if (r < 1 && points.length > 1) {
        const from = Math.hypot(...p), share = (from - 1) / (from - r);
        points.push(p.map((v, i) => v + share * (next[i] - v)));
        return { points, open: false };
      }
      points.push(next);
      if (r > REACH_RE || !inside(next[0], next[1], next[2])) return { points, open: true };
      p = next; k1 = k4;
    }
    // Long steps would cut the corner where a stretched line crosses the tail.
    h = Math.min(0.15 + 0.12 * r, h * Math.min(3, Math.max(0.3, 0.8 * Math.cbrt(TOLERANCE_RE / Math.max(error, 1e-9)))));
  }
  return { points, open: true };
}

/** Lines from both hemispheres at eight magnetic local times. A closed line is drawn once, from the north. */
export function traceFieldLines(field: StormField): FieldLines {
  const lines: FieldLine[] = [];
  const { tilt } = field.frame, cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);
  for (const side of [1, -1] as const) {
    for (const hour of HOURS) {
      for (const latitude of LATITUDES) {
        const angle = (hour - 12) * Math.PI / 12, c = Math.cos(latitude * Math.PI / 180);
        const x = c * Math.cos(angle), z = side * Math.sin(latitude * Math.PI / 180);
        // Magnetic to solar magnetospheric axes: a turn by the tilt. Field points down in the north.
        const line = traceLine(field, [x * cosTilt + z * sinTilt, c * Math.sin(angle), z * cosTilt - x * sinTilt], side > 0 ? -1 : 1);
        if (side > 0 || line.open) lines.push(line);
      }
    }
  }
  const positions = new Float32Array(lines.length * LINE_POINTS * 3);
  lines.forEach(({ points }, line) => spaceEvenly(points, positions, line * LINE_POINTS * 3));
  return { positions, open: Uint8Array.from(lines, ({ open }) => Number(open)) };
}

/** Resamples a polyline at even distances. */
function spaceEvenly(points: readonly number[][], out: Float32Array, at: number) {
  const length = [0];
  for (let i = 1; i < points.length; i++) length.push(length[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const total = length[length.length - 1];
  for (let i = 0, segment = 1; i < LINE_POINTS; i++) {
    const wanted = total * i / (LINE_POINTS - 1);
    while (segment < points.length - 1 && length[segment] < wanted) segment++;
    const share = Math.min(1, Math.max(0, (wanted - length[segment - 1]) / (length[segment] - length[segment - 1])));
    for (let k = 0; k < 3; k++) out[at + 3 * i + k] = points[segment - 1][k] + share * (points[segment][k] - points[segment - 1][k]);
  }
}
