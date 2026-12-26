import type { ExternalField } from './tsyganenko05';

/**
 * Thirty fitted parameters for each of seven levels of activity: Kp 0, 1, 2, 3, 4, 5 and 6 or more.
 * Copied unchanged from Sheng Tian's geopack, MIT License, copyright 2018 Sheng Tian. See NOTICE.md.
 */
const LEVELS: readonly (readonly number[])[] = [
  [-116.53, -10719, 42.375, 59.753, -11363, 1.7844, 30.268, -0.035372, -0.066832, 0.016456, -1.3024, 0.0016529,
    0.0020293, 20.289, -0.025203, 224.91, -9234.8, 22.788, 7.8813, 1.8362, -0.27228, 8.8184, 2.8714, 14.468,
    32.177, 0.01, 0, 7.0459, 4, 20],
  [-55.553, -13198, 60.647, 61.072, -16064, 2.2534, 34.407, -0.038887, -0.094571, 0.027154, -1.3901, 0.001346,
    0.0013238, 23.005, -0.030565, 55.047, -3875.7, 20.178, 7.9693, 1.4575, 0.89471, 9.4039, 3.5215, 14.474, 36.555,
    0.01, 0, 7.0787, 4, 20],
  [-101.34, -13480, 111.35, 12.386, -24699, 2.6459, 38.948, -0.03408, -0.12404, 0.029702, -1.4052, 0.0012103,
    0.0016381, 24.49, -0.037705, -298.32, 4400.9, 18.692, 7.9064, 1.3047, 2.4541, 9.7012, 7.1624, 14.288, 33.822,
    0.01, 0, 6.7442, 4, 20],
  [-181.69, -12320, 173.79, -96.664, -39051, 3.2633, 44.968, -0.046377, -0.16686, 0.048298, -1.5473, 0.0010277,
    0.0031632, 27.341, -0.050655, -514.1, 12482, 16.257, 8.5834, 1.0194, 3.6148, 8.6042, 5.5057, 13.778, 32.373,
    0.01, 0, 7.3195, 4, 20],
  [-436.54, -9001, 323.66, -410.08, -50340, 3.9932, 58.524, -0.038519, -0.26822, 0.074528, -1.4268, -0.0010985,
    0.0096613, 27.557, -0.056522, -867.03, 20652, 14.101, 8.3501, 0.72996, 3.8149, 9.2908, 6.4674, 13.729, 28.353,
    0.01, 0, 7.4237, 4, 20],
  [-707.77, -4471.9, 432.81, -435.51, -60400, 4.6229, 68.178, -0.088245, -0.21002, 0.11846, -2.6711, 0.0022305,
    0.01091, 27.547, -0.05408, -424.23, 1100.2, 13.954, 7.5337, 0.89714, 3.7813, 8.2945, 5.174, 14.213, 25.237,
    0.01, 0, 7.0037, 4, 20],
  [-1190.4, 2749.9, 742.56, -1110.3, -77193, 7.6727, 102.05, -0.096015, -0.74507, 0.11214, -1.3614, 0.0015157,
    0.022283, 23.164, -0.074146, -2219.1, 48253, 12.714, 7.6777, 0.57138, 2.9633, 9.3909, 9.7263, 11.123, 21.558,
    0.01, 0, 4.4518, 4, 20],
];

/** The level for a Kp in thirds. The last one covers every storm from Kp 6− up. */
export const t89Level = (kp: number) => Math.min(6, Math.max(0, Math.round(kp)));

/**
 * The field of Tsyganenko (1989), doi 10.1016/0032-0633(89)90066-4, in its 1992 revision T89c.
 * It needs only Kp, so it works on any day of the storm record. It has no magnetopause and
 * was fitted to spacecraft data out to 70 Earth radii.
 */
export function t89(kp: number, tilt: number): ExternalField {
  const a = LEVELS[t89Level(kp)];
  const sin = Math.sin(tilt), cos = Math.cos(tilt), tilt2 = tilt * tilt;
  const [tail1, tail2, closure, closureTilt, ring] = a;
  const [dx, ringRadius, thickness, ringGrowth, hinge, warp, tailRadius, width, widening] = a.slice(17);
  const edge = a[27], tailGrowth = a[28], closureWidth2 = a[29] ** 2;
  const tail1Now = tail1 + a[15] * tilt2, tail2Now = tail2 + a[16] * tilt2;
  // div B = 0 fixes these from the fitted amplitudes of the magnetopause field.
  const z1 = -a[5] / (2 * dx) - a[9] / 2, z2 = -a[6] / dx - a[10];
  const z3 = -a[7] / dx - 3 * a[11], z4 = -a[8] / (3 * dx) - a[12] / 3;

  return (x, y, z, out) => {
    const y2 = y * y, xs = x * cos - z * sin, zs = x * sin + z * cos; // Solar magnetic axes

    // Height of the current sheet, bent at the hinge and warped across the tail.
    const bend = xs + hinge, root = Math.sqrt(bend * bend + 16);
    const bent = 0.5 * sin / cos * (bend - root), y4 = y2 * y2, side = sin / (y4 + 1e4);
    const sheetX = -bent / root, sheetY = -4e4 * warp * side / (y4 + 1e4) * y2 * y;
    const height = zs - (bent - warp * side * y4), slope = xs * sheetX + y * sheetY, rho2 = xs * xs + y2;

    // Ring current.
    const near = Math.sqrt(xs * xs + 25);
    const d = thickness + ringGrowth * 0.5 * (1 + xs / near), t = Math.sqrt(height * height + d * d), reach = ringRadius + t;
    const fall = (reach * reach + rho2) ** -2.5, across = 3 * reach * fall / t;
    let bx = ring * across * xs * height, by = ring * across * y * height;
    let bz = ring * (fall * (2 * reach * reach - rho2) + across * (height * slope - d * ringGrowth * 12.5 / near ** 3 * xs));

    // Tail current sheet.
    const far = Math.sqrt(xs * xs + 40);
    const h = thickness + widening * y2 + tailGrowth * 0.5 * (1 + xs / far), tt = Math.sqrt(height * height + h * h);
    const thicken = -h * xs * tailGrowth * 20 / far ** 3;
    const past = xs - edge, cut = 1 / Math.sqrt(past * past + 170);
    const y0 = y2 / (width * width), fy = 1 / (1 + y0);
    const w = 0.5 * (1 - past * cut) * fy, dw = -85 * cut ** 3 * fy * xs - 2 * w * y0 * fy;
    const at = tailRadius + tt, s = Math.sqrt(at * at + rho2), f5 = 1 / s, f7 = 1 / (s + at), f1 = f5 * f7, f3 = f5 ** 3;
    const sheet = height * slope - 2 * widening * y2 * h + thicken;
    const sideways = w / tt * (tail1Now * f1 + tail2Now * f3) * height;
    bx += sideways * xs;
    by += sideways * y;
    bz += tail1Now * (w * f5 + dw * f7 + w / tt * sheet * f1) + tail2Now * (w * at * f3 + dw * f1 + w / tt * sheet * f3);
    const bxGsm = bx * cos + bz * sin, bzGsm = bz * cos - bx * sin;

    // Currents that close the tail 30 radii above and below it.
    const up = z + 30, down = z - 30, r2 = x * x + y2;
    const sUp = Math.sqrt(up * up + r2), sDown = Math.sqrt(down * down + r2);
    const pastC = x - 4, cutC = 1 / Math.sqrt(pastC * pastC + 50), fyc = 1 / (1 + y2 / closureWidth2);
    const wc = 0.5 * (1 - pastC * cutC) * fyc, dwc = -25 * cutC ** 3 * fyc * x - 2 * wc * fyc * y2 / closureWidth2;
    const north = 1 / (sUp + up), south = 1 / (sDown - down);
    const upper = closure + closureTilt * sin, lower = closure - closureTilt * sin;
    const flat = upper * wc / sUp * north - lower * wc / sDown * south;

    // Magnetopause and field-aligned currents.
    const e = Math.exp(x / dx), ec = e * cos, es = e * sin;
    out[0] = bxGsm + x * flat + a[5] * ec * z + es * (a[6] + a[7] * y2 + a[8] * z * z);
    out[1] = by + y * flat + a[9] * ec * z * y + es * y * (a[10] + a[11] * y2 + a[12] * z * z);
    out[2] = bzGsm + upper * (wc / sUp + dwc * north) + lower * (wc / sDown + dwc * south)
      + ec * (a[13] + a[14] * y2 + z1 * z * z) + es * z * (z2 + z3 * y2 + z4 * z * z);
  };
}
