"""The currents around Earth, as in the browser: T89c from Kp and TS05 from the solar wind.

A line-by-line twin of src/frontend/features/geomagnetism/tsyganenko89.ts and tsyganenko05.ts,
in double precision and compiled for the CPU by Numba. The coefficients are read from those
files, so there is one copy of them. check.py compares both versions. Positions are GSM in
Earth radii of 6,371.2 km and fields are GSM in nT.
"""
import math
from pathlib import Path
import re

import numpy as np
from numba import njit, prange

SOURCE = Path(__file__).resolve().parents[2] / 'src/frontend/features/geomagnetism'
NUMBERS = re.compile(r'-?\d+(?:\.\d+)?(?:e-?\d+)?')


def _table(name):
    text = (SOURCE / 'tsyganenko05Data.ts').read_text()
    body = text.split(f'export const {name}: readonly number[] = [', 1)[1].split('];', 1)[0]
    return np.array([float(value) for value in NUMBERS.findall(body)])


FIT, DIPOLE_SHIELD, TAIL_1, TAIL_2 = map(_table, ('FIT', 'DIPOLE_SHIELD', 'TAIL_SHIELD_1', 'TAIL_SHIELD_2'))
CONE_1, CONE_2, REGION_1, REGION_2 = map(_table, ('REGION_1_CONE', 'REGION_2_CONE', 'REGION_1_SHIELD', 'REGION_2_SHIELD'))
RING, PARTIAL = map(_table, ('RING_SHIELD', 'PARTIAL_RING_SHIELD'))
T89_LEVELS = np.array([float(value) for value in NUMBERS.findall(
    (SOURCE / 'tsyganenko89.ts').read_text().split('LEVELS: readonly (readonly number[])[] = [', 1)[1].split('];\n', 1)[0])]).reshape(7, 30)
EDGE, EDGE_CENTER, EDGE_SIZE = 1.196, 3.4397, 34.586  # The magnetopause at 2 nPa


# ---------------------------------------------------------------- T89c

@njit(cache=True)
def t89(a, tilt, x, y, z):
    sin, cos = math.sin(tilt), math.cos(tilt)
    tail1, tail2 = a[0] + a[15] * tilt * tilt, a[1] + a[16] * tilt * tilt
    dx, thickness, growth, tail_growth = a[17], a[19], a[20], a[28]
    y2, xs, zs = y * y, x * cos - z * sin, x * sin + z * cos
    bend = xs + a[21]
    root = math.sqrt(bend * bend + 16)
    bent, y4 = 0.5 * sin / cos * (bend - root), y2 * y2
    side = sin / (y4 + 1e4)
    height = zs - (bent - a[22] * side * y4)
    slope = -xs * bent / root - 4e4 * a[22] * side / (y4 + 1e4) * y2 * y2
    rho2 = xs * xs + y2

    near = math.sqrt(xs * xs + 25)
    d = thickness + growth * 0.5 * (1 + xs / near)
    t = math.sqrt(height * height + d * d)
    reach = a[18] + t
    fall = (reach * reach + rho2) ** -2.5
    across = 3 * reach * fall / t
    bx, by = a[4] * across * xs * height, a[4] * across * y * height
    bz = a[4] * (fall * (2 * reach * reach - rho2) + across * (height * slope - d * growth * 12.5 / near ** 3 * xs))

    far = math.sqrt(xs * xs + 40)
    h = thickness + a[25] * y2 + tail_growth * 0.5 * (1 + xs / far)
    tt = math.sqrt(height * height + h * h)
    past = xs - a[27]
    cut = 1 / math.sqrt(past * past + 170)
    y0 = y2 / (a[24] * a[24])
    fy = 1 / (1 + y0)
    w = 0.5 * (1 - past * cut) * fy
    dw = -85 * cut ** 3 * fy * xs - 2 * w * y0 * fy
    at = a[23] + tt
    s = math.sqrt(at * at + rho2)
    f5, f7 = 1 / s, 1 / (s + at)
    f1, f3 = f5 * f7, f5 ** 3
    sheet = height * slope - 2 * a[25] * y2 * h - h * xs * tail_growth * 20 / far ** 3
    sideways = w / tt * (tail1 * f1 + tail2 * f3) * height
    bx += sideways * xs
    by += sideways * y
    bz += tail1 * (w * f5 + dw * f7 + w / tt * sheet * f1) + tail2 * (w * at * f3 + dw * f1 + w / tt * sheet * f3)
    bx, bz = bx * cos + bz * sin, bz * cos - bx * sin

    up, down, r2, width2 = z + 30, z - 30, x * x + y2, a[29] ** 2
    s_up, s_down = math.sqrt(up * up + r2), math.sqrt(down * down + r2)
    past = x - 4
    cut, fyc = 1 / math.sqrt(past * past + 50), 1 / (1 + y2 / width2)
    wc = 0.5 * (1 - past * cut) * fyc
    dwc = -25 * cut ** 3 * fyc * x - 2 * wc * fyc * y2 / width2
    north, south = 1 / (s_up + up), 1 / (s_down - down)
    upper, lower = a[2] + a[3] * sin, a[2] - a[3] * sin
    flat = upper * wc / s_up * north - lower * wc / s_down * south

    e = math.exp(x / dx)
    ec, es, z2 = e * cos, e * sin, z * z
    return (
        bx + x * flat + a[5] * ec * z + es * (a[6] + a[7] * y2 + a[8] * z2),
        by + y * flat + a[9] * ec * z * y + es * y * (a[10] + a[11] * y2 + a[12] * z2),
        bz + upper * (wc / s_up + dwc * north) + lower * (wc / s_down + dwc * south)
        + ec * (a[13] + a[14] * y2 + (-a[5] / (2 * dx) - a[9] / 2) * z2)
        + es * z * (-a[6] / dx - a[10] + (-a[7] / dx - 3 * a[11]) * y2 + (-a[8] / (3 * dx) - a[12] / 3) * z2),
    )


# ---------------------------------------------------------------- TS05

def ts05_state(pressure, dst, by, bz, w, tilt):
    """Everything that does not depend on position, as (scalars, amplitude arrays)."""
    a, scale = FIT, (pressure / 2) ** 0.152759
    ring = 0.8 * dst - 13 * math.sqrt(pressure)
    strength = max(20.0, -ring if ring <= -20 else 20.0)
    power = strength ** 0.37

    def saturating(value, limit):
        return limit * value / math.hypot(value, limit)
    shift1, shift2 = a[23] - a[24] / power, a[25] - a[26] / power
    ring_size, partial_size = a[27] * (20 / strength) ** a[28] * scale, a[29] * (20 / strength) ** a[30] * scale
    region1, region2 = a[31] * (strength / 20) ** a[32], a[33] * (strength / 20) ** a[34]
    scalars = np.array([
        scale, math.sin(tilt), math.cos(tilt), tilt, by * a[19], bz * a[19],
        shift1, shift2, a[35] * math.exp(-w[0] / a[36]) + a[68],
        a[1] + a[2] * (pressure / 2) ** a[20] + a[3] * saturating(w[0], a[38]) + a[4] * ring,
        a[5] + a[6] * (pressure / 2) ** a[21] + a[7] * saturating(w[1], a[39]) + a[8] * ring,
        a[9] + a[10] * saturating(w[2], a[40]) + a[11] * ring, a[12] + a[13] * saturating(w[3], a[41]) + a[14] * ring,
        ring_size, partial_size, math.cos(a[37]), math.sin(a[37]),
        a[15] + a[16] * saturating(w[4], a[42]), a[17] + a[18] * saturating(w[5], a[43]), region1, region2,
    ])
    sin, cos = math.sin(tilt), math.cos(tilt)
    d = DIPOLE_SHIELD
    # Rows: 18 amplitudes, then p, r, q, s and the two tilts, for the five shields built from Cartesian harmonics.
    shields = np.zeros((5, 32))
    shields[0, :9] = d[0:18:2] + d[1:18:2] * cos
    shields[0, 9:18] = (d[18:36:2] + 2 * d[19:36:2] * cos) * sin
    shields[0, 18:30], shields[0, 30:] = d[36:48], d[48:50] * tilt
    for row, (table, growth, factor) in enumerate((
            (RING, ring_size - 1, ring_size ** 3), (PARTIAL, partial_size - 1, partial_size ** 3),
            (REGION_1, region1 - 1.1, 1), (REGION_2, region2 - 1, 1)), 1):
        c = factor * (table[0:72:2] + table[1:72:2] * growth)
        shields[row, :9] = c[0:18:2] + cos * c[1:18:2]
        shields[row, 9:18] = sin * (c[18:36:2] + 2 * cos * c[19:36:2])
        shields[row, 18:30], shields[row, 30:] = table[72:84], table[84:86] * tilt
    tails = np.stack([np.concatenate([table[0:50:2] + table[1:50:2] * shift, table[50:60]])
                      for table, shift in ((TAIL_1, shift1), (TAIL_2, shift2))])
    return scalars, shields, tails


@njit(cache=True)
def sigma(x, y, z, sin_tilt, scale):
    """Position relative to the magnetopause, which is at 1.196."""
    center, size, r = EDGE_CENTER / scale, EDGE_SIZE / scale, math.sqrt(x * x + y * y + z * z)
    xs, zs = x, z
    for _ in range(50):
        hinge = 8 - 5.2 * (zs / r) ** 2
        s = sin_tilt / (1 + (r / hinge) ** 3) ** (1 / 3)
        c = math.sqrt(1 - s * s)
        next_x, next_z = x * c - z * s, x * s + z * c
        change = abs(next_x - xs) + abs(next_z - zs)
        xs, zs = next_x, next_z
        if change <= 1e-6:
            break
    along, square = max(0.0, size + xs - center) ** 2, size * size
    total = square + y * y + zs * zs + along
    return math.sqrt((total + math.sqrt(total * total - 4 * square * along)) / (2 * square))


@njit(cache=True)
def _shield(a, dipole, x, y, z):
    s1, c1, s2, c2 = math.sin(a[30]), math.cos(a[30]), math.sin(a[31]), math.cos(a[31])
    x1, z1, x2, z2 = x * c1 - z * s1, x * s1 + z * c1, x * c2 - z * s2, x * s2 + z * c2
    fx = fz = gx = gz = by = 0.0
    for i in range(3):
        # The dipole's file lists p, r, q, s and the others list p, r, q, s too, three of each.
        p, q = a[18 + i], a[24 + i]
        cyp, syp, cyq, syq = math.cos(y / p), math.sin(y / p), math.cos(y / q), math.sin(y / q)
        for k in range(3):
            r, s, n = a[21 + k], a[27 + k], 3 * i + k
            pr = math.sqrt(1 / (p * p) + 1 / (r * r))
            e, czr, szr = a[n] * math.exp(pr * x1), math.cos(z1 / r), math.sin(z1 / r)
            if dipole and k == 2:
                fx -= e * cyp * (pr * z1 * czr + szr / r * (x1 + 1 / pr))
                by += e / p * syp * (z1 * czr + x1 / r * szr / pr)
                fz -= e * cyp * (czr * (1 + x1 / (r * r) / pr) - z1 / r * szr)
            else:
                fx -= pr * e * cyp * szr
                by += e / p * syp * szr
                fz -= e * cyp / r * czr
            qs = math.sqrt(1 / (q * q) + 1 / (s * s))
            f, czs, szs = a[9 + n] * math.exp(qs * x2), math.cos(z2 / s), math.sin(z2 / s)
            gx -= qs * f * cyq * czs
            by += f / q * syq * czs
            gz += f * cyq / s * szs
    return fx * c1 + fz * s1 + gx * c2 + gz * s2, by, -fx * s1 + fz * c1 - gx * s2 + gz * c2


@njit(cache=True)
def _tail_shield(a, x, y, z):
    bx = by = bz = 0.0
    for i in range(5):
        p = 1 / a[25 + i]
        cy, sy = math.cos(y * p), math.sin(y * p)
        for k in range(5):
            r = 1 / a[30 + k]
            pr = math.sqrt(p * p + r * r)
            e, sz = a[5 * i + k] * math.exp(x * pr), math.sin(z * r)
            bx -= pr * e * cy * sz
            by += p * e * sy * sz
            bz -= r * e * cy * math.cos(z * r)
    return bx, by, bz


DISK = np.array([[-71.09346626, -1014.308601, -1272.939359, -3224.935936, -44546.86232],
                 [10.90101242, 12.68393898, 13.51791954, 14.86775017, 15.12306404],
                 [0.7954069972, 0.6716601849, 1.174866319, 2.56524992, 10.0198679]])


@njit(cache=True)
def _tail_disk(thickness, widening, x, y, z):
    rho = math.sqrt(x * x + y * y)
    rx, ry = (x / rho, y / rho) if rho else (0.0, 0.0)
    e = widening * math.exp(x / 7)
    d = thickness + 4.7 * (y / 20) ** 2 + e
    zeta = math.sqrt(z * z + d * d)
    zeta_x, zeta_y, zeta_z = d * e / 7 / zeta, d * 4.7 * y * 0.005 / zeta, z / zeta
    bx = by = bz = 0.0
    for i in range(5):
        f, b, up = DISK[0, i], DISK[1, i], zeta + DISK[2, i]
        s1, s2 = math.sqrt((rho + b) ** 2 + up * up), math.sqrt((rho - b) ** 2 + up * up)
        s1r, s2r, s1z, s2z, total = (rho + b) / s1, (rho - b) / s2, up / s1, up / s2, s1 + s2
        root = math.sqrt(total * total - 4 * b * b)
        q = root / (s1 * s2 * total * total)
        d1 = (1 / (root * s2) - q / total * (s2 * s2 + s1 * (3 * s1 + 4 * s2))) / (s1 * total)
        d2 = (1 / (root * s1) - q / total * (s1 * s1 + s2 * (3 * s2 + 4 * s1))) / (s2 * total)
        qx = d1 * (s1r * rx + s1z * zeta_x) + d2 * (s2r * rx + s2z * zeta_x)
        qy = d1 * (s1r * ry + s1z * zeta_y) + d2 * (s2r * ry + s2z * zeta_y)
        qz = (d1 * s1z + d2 * s2z) * zeta_z
        bx -= f * x * qz
        by -= f * y * qz
        bz += f * (2 * q + x * qx + y * qy)
    return bx, by, bz


@njit(cache=True)
def _bent_tail(x, y, z, state, tails):
    sin_tilt, r = state[1], math.sqrt(x * x + y * y + z * z)
    zr = z / r
    hinge = 7.5 - 5.2 * zr * zr
    d_hinge_r, d_hinge_z, ratio = 10.4 * zr * zr / r, -10.4 * zr / r, r / hinge
    f = 1 / (1 + ratio ** 3) ** (1 / 3)
    df_r = -ratio * ratio * f ** 4 / hinge
    df_hinge = -ratio * df_r
    s = sin_tilt * f
    c = math.sqrt(1 - s * s)
    xs, zs = x * c - z * s, x * s + z * c
    factor = sin_tilt / c * (df_r + df_hinge * d_hinge_r) / r
    ax, ay, az = factor * x, factor * y, factor * z + sin_tilt / c * df_hinge * d_hinge_z
    xx, xy, xz = c - zs * ax, -zs * ay, -s - zs * az
    zx, zy, zz = s + xs * ax, xs * ay, c + xs * az

    rho2 = y * y + zs * zs
    rho = math.sqrt(rho2)
    cos_phi, sin_phi, phi = (y / rho, zs / rho, math.atan2(zs, y)) if rho else (1.0, 0.0, 0.0)
    near = rho / (rho2 * rho2 + 160_000)
    angle = phi + 35 * rho2 * near * cos_phi * sin_tilt
    d_phi = 1 - 35 * rho2 * near * sin_phi * sin_tilt
    d_rho = 35 * near * near * (480_000 - rho2 * rho2) * cos_phi * sin_tilt
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    yw, zw = rho * cos_a, rho * sin_a
    bx = by = bz = 0.0
    for mode in range(2):
        alpha, offset, widening = (1.1, 6, 1) if mode == 0 else (0.25, 4, 0)
        amplitude = state[9 + mode]
        dx, dy, dz = _tail_disk(state[8] * alpha, widening, (xs - offset - state[6 + mode]) * alpha + 12 * (alpha - 1), yw * alpha, zw * alpha)
        hx, hy, hz = _tail_shield(tails[mode], xs, yw, zw)
        bx += amplitude * (dx + hx)
        by += amplitude * (dy + hy)
        bz += amplitude * (dz + hz)
    radial, around = by * cos_a + bz * sin_a, bz * cos_a - by * sin_a
    wr, wa = radial * d_phi, around - rho * radial * d_rho
    wx, wy, wz = bx * d_phi, wr * cos_phi - wa * sin_phi, wr * sin_phi + wa * cos_phi
    return (wx * zz - wz * xz + wy * (xz * zy - xy * zz), wy * (xx * zz - xz * zx), wz * xx - wx * zx + wy * (zx * xy - xx * zy))


@njit(cache=True)
def _cone_r(a, r, theta):
    rr = r * r
    return (r + a[1] / r + a[2] * r / math.sqrt(rr + a[10] ** 2) + a[3] * r / (rr + a[11] ** 2)
            + (a[4] + a[5] / r + a[6] * r / math.sqrt(rr + a[12] ** 2) + a[7] * r / (rr + a[13] ** 2)) * math.cos(theta)
            + (a[8] * r / math.sqrt(rr + a[14] ** 2) + a[9] * r / (rr + a[15] ** 2) ** 2) * math.cos(2 * theta))


@njit(cache=True)
def _cone_theta(a, r, theta):
    rr = r * r
    return (theta + (a[16] + a[17] / r + a[18] / rr + a[19] * r / math.sqrt(rr + a[26] ** 2)) * math.sin(theta)
            + (a[20] + a[21] * r / math.sqrt(rr + a[27] ** 2) + a[22] * r / (rr + a[28] ** 2)) * math.sin(2 * theta)
            + (a[23] + a[24] / r + a[25] * r / (rr + a[29] ** 2)) * math.sin(3 * theta))


@njit(cache=True)
def _cone(a, half_width, x, y, z):
    step, rho, r = 1e-6, math.sqrt(x * x + y * y), math.sqrt(x * x + y * y + z * z)
    theta, cos_phi, sin_phi = math.atan2(rho, z), x / rho, y / rho
    rs, ts = _cone_r(a, r, theta), _cone_theta(a, r, theta)
    sin_t, cos_t, sin_theta, cos_theta = math.sin(ts), math.cos(ts), rho / r, z / r
    tan, cot, center = sin_t / (1 + cos_t), sin_t / (1 - cos_t), a[30]
    if ts < center - half_width:
        t, dt = tan, 0.5 * tan * (tan + cot)
    else:
        high, low = math.tan((center + half_width) / 2), math.tan((center - half_width) / 2)
        inner = low ** 3
        if ts < center + half_width:
            t = (tan * (high - tan) + (tan * tan - inner / tan) / 3) / (high - low)
            dt = 0.5 * (1 + tan * tan) * (high - tan - (tan - inner / (tan * tan)) / 3) / (high - low)
        else:
            t = (high ** 3 - inner) / (3 * (high - low) * tan)
            dt = -0.5 * t * (tan + cot)
    b_theta, b_phi = 800 * t * cos_phi / (rs * sin_t), -800 * dt * sin_phi / rs
    rr = (_cone_r(a, r + step, theta) - _cone_r(a, r - step, theta)) / (2 * step)
    rt = (_cone_r(a, r, theta + step) - _cone_r(a, r, theta - step)) / (2 * step)
    tr = (_cone_theta(a, r + step, theta) - _cone_theta(a, r - step, theta)) / (2 * step)
    tt = (_cone_theta(a, r, theta + step) - _cone_theta(a, r, theta - step)) / (2 * step)
    ratio, spread = rs / r, sin_t / sin_theta
    br, bt, bp = -ratio / r * spread * b_theta * rt, ratio * spread * b_theta * rr, ratio * b_phi * (rr * tt - rt * tr)
    across = br * sin_theta + bt * cos_theta
    return (a[0] * (across * cos_phi - bp * sin_phi), a[0] * (across * sin_phi + bp * cos_phi), a[0] * (br * cos_theta - bt * sin_theta))


@njit(cache=True)
def _field_aligned(a, day_night, half_width, scale, tilt, x, y, z):
    xs, ys, zs = x * scale, y * scale, z * scale
    rho, r = math.sqrt(xs * xs + zs * zs), math.sqrt(xs * xs + ys * ys + zs * zs)
    phi = math.atan2(-zs, xs) if rho else 0.0
    sin_phi, cos_phi = math.sin(phi), math.cos(phi)
    push = day_night + 0.49 * (rho * rho - 1) / (49 + rho * rho)
    reach = (r - 1) / 10
    bend = 1 + reach ** 3
    turn = 0.9 * tilt * reach * reach / (10 * r * bend ** (4 / 3))
    angle = phi - push * sin_phi - 0.9 * tilt / bend ** (1 / 3)
    d_phi, d_rho, d_y = 1 - push * cos_phi, -49 * rho / (49 + rho * rho) ** 2 * sin_phi + turn * rho, turn * ys
    sin_a, cos_a = math.sin(angle), math.cos(angle)
    xc, zc = rho * cos_a, -rho * sin_a
    ax, ay, az = _cone(a, half_width, xc, ys, zc)
    cx, cy, cz = _cone(a, half_width, xc, -ys, -zc)
    bx, by, bz = ax - cx, ay + cy, az + cz
    radial, around = bx * cos_a - bz * sin_a, -bx * sin_a - bz * cos_a
    out_r, out_a = radial * d_phi * scale, (around - rho * (by * d_y + radial * d_rho)) * scale
    return out_r * cos_phi - out_a * sin_phi, by * d_phi * scale, -out_r * sin_phi - out_a * cos_phi


@njit(cache=True)
def _loop(radius, thickness, rho, z):
    k2 = 4 * radius * rho / ((radius + rho) ** 2 + z * z + thickness * thickness)
    m = 1 - k2
    log = math.log(1 / m)
    k = (1.38629436112 + m * (0.09666344259 + m * (0.03590092383 + m * (0.03742563713 + m * 0.01451196212)))
         + log * (0.5 + m * (0.12498593597 + m * (0.06880248576 + m * (0.03328355346 + m * 0.00441787012)))))
    e = (1 + m * (0.44325141463 + m * (0.0626060122 + m * (0.04757383546 + m * 0.01736506451)))
         + log * m * (0.2499836831 + m * (0.09200180037 + m * (0.04069697526 + m * 0.00526449639))))
    return ((1 - k2 / 2) * k - e) / math.sqrt(k2 * rho)


@njit(cache=True)
def _potential(partial, r, sin, cos):
    share = 1.0
    if sin < 1e-2:
        share, sin, cos = sin / 1e-2, 1e-2, 0.99994999875
    alpha, gamma = sin * sin / r, cos / (r * r)
    if partial:
        stretched = alpha * (
            1 + 0.3058309043 / (1 + ((alpha - 0.1817139853) / 0.1257532909) ** 2) ** 3.422509402 * math.exp(-(gamma / 0.04742939676) ** 2)
            - 4.800458958 * (alpha + 0.02845643596) / (1 + ((alpha + 0.02845643596) / 0.2188114228) ** 2) ** 2.545944574
            / (1 + (gamma / 0.00813272793) ** 2) ** 0.35868244
            + 103.1601001 * (alpha + 0.00764731187) ** 2 / (1 + ((alpha + 0.00764731187) / 0.1046487459) ** 2) ** 2.958863546
            / (1 + (gamma / 0.01172314188) ** 2) ** 0.4382872938)
        gamma = gamma * (
            1.0113490815
            + 14.51339943 * (alpha - 0.2647095287) * math.exp(-((alpha - 0.2647095287) / 0.07091230197) ** 2 - (gamma / 0.01512963586) ** 2)
            + 6.861329631 * (alpha - 0.1677400816) / (1 + ((alpha - 0.1677400816) / 0.04433648846) ** 2) ** 0.7665599464
            / (1 + (gamma / 0.05553741389) ** 2) ** 0.7277854652)
        a1, r1, d1, a2, r2, d2 = -80.11202281, 6.560486035, 1.930711037, 12.58246758, 3.827208119, 0.7789990504
    else:
        stretched = alpha * (
            1 - 0.2291904607 * math.exp(-((r - 3.74606474) / 1.508802177) ** 2 - (cos / 0.5873525737) ** 2)
            + 0.1556236119 * math.exp(-((r - 4.993638842) / 3.324180497) ** 2 - (cos / 0.4368407663) ** 2)
            + 0.1855957207 * math.exp(-((r - 2.969226745) / 2.243367377) ** 2))
        a1, r1, d1, a2, r2, d2 = -456.5289941, 4.27468495, 2.439528329, 375.9055332, 3.367557287, 3.146382545
    gamma2, half = gamma * gamma, stretched * stretched / 2
    root = gamma2 ** (1 / 3)
    q = (math.sqrt(64 / 27 * gamma2 + half * half) + half) ** (1 / 3)
    c = max(0.0, q - 4 * root / (3 * q))
    g = math.sqrt(c * c + 4 * root)
    rs = 4 / ((math.sqrt(2 * g - c) + math.sqrt(c)) * (g + c))
    cos_s = gamma * rs * rs
    rho = rs * math.sqrt(1 - cos_s * cos_s)
    return share * (a1 * _loop(r1, d1, rho, rs * cos_s) + a2 * _loop(r2, d2, rho, rs * cos_s))


@njit(cache=True)
def _azimuthal(partial, x, y, z):
    d, half, rho2 = 1e-4, 5e3, x * x + y * y
    r2 = rho2 + z * z
    r = math.sqrt(r2)
    sin, cos = math.sqrt(rho2) / r, z / r
    if sin < 1e-2:
        ds, dc = 1e-2, 0.99994999875
        value = _potential(partial, r, ds, dc) / ds
        slope = ((r + d) * _potential(partial, r + d, ds, dc) - (r - d) * _potential(partial, r - d, ds, dc)) * half
        across = z * (2 * value - slope) / (r * r2)
        return across * x, across * y, (2 * value * cos * cos + slope * sin * sin) / r
    theta = math.atan2(sin, cos)
    above, below = theta + d, theta - d
    br = (math.sin(above) * _potential(partial, r, math.sin(above), math.cos(above))
          - math.sin(below) * _potential(partial, r, math.sin(below), math.cos(below))) / (r * sin) * half
    bt = ((r - d) * _potential(partial, r - d, sin, cos) - (r + d) * _potential(partial, r + d, sin, cos)) / r * half
    across = (br + bt * cos / sin) / r
    return across * x, across * y, br * cos - bt * sin


@njit(cache=True)
def _step(a, at, width):
    s1, s2 = math.sqrt((a + at) ** 2 + width * width), math.sqrt((a - at) ** 2 + width * width)
    fa = 2 / (s1 + s2)
    f = fa * a
    return f, fa, 0.5 * (s1 + s2) / (s1 * s2) * (1 - f * f)


@njit(cache=True)
def _peak(a, at, width, k1, k2, k3, k4):
    q = 1 / (1 + ((a - at) / width) ** 2)
    return q * (k1 + q * (k2 + q * (k3 + q * k4)))


@njit(cache=True)
def _quadrupole_r(r, sin, cos):
    alpha, gamma, c2, r4 = sin * sin / r, cos / (r * r), cos * cos, r ** 4
    return sin * cos * (
        _step(alpha, 0.1417519429, 0.006388013110)[0] ** 2.318824273 / ((r / 5.303934488) ** 4.213397467 + 1) * (-21.2666329 + 32.24527521 * c2)
        + _step(alpha, 0.1401142771, 0.02306094179)[2] ** 0.7955534018 / ((r / 3.462235072) ** 2.56874301 + 1) * (-6.062894078 + 7.515660734 * c2)
        + alpha ** 3.477425908 * _step(alpha, 0.1485233485, 0.02319676273)[2] ** 1.92215511 / ((r / 7.830223587) ** 8.492933868 + 1)
        * (233.7341288 - 227.1195714 * c2)
        + _peak(alpha, 0.1295221828, 0.01753008801, 8.483233889, 16.80642754, -24.63534184, 9.067120578) / (1 + (gamma / 0.01125504083) ** 2)
        + _peak(alpha, 0.1811846095, 0.04841237481, -1.052686913, -12.08384538, 18.61969572, -12.71686069) / (1 + (gamma / 0.01981805097) ** 2)
        + 47017.35679 / (r4 + 6.557801891 ** 4) - 50646.71204 * c2 / (r4 + 6.348576071 ** 4) + 7746.058231 * c2 * c2 / (r4 + 5.744436687 ** 4)
        + 1.531069371 * _step(alpha, 0.2265212965, 0.1301957209)[2] / (1 + ((r - 1.2) / 0.5654023158) ** 2))


@njit(cache=True)
def _quadrupole_t(r, sin, cos):
    alpha, gamma, c2, r4 = sin * sin / r, cos / (r * r), cos * cos, r ** 4
    return (
        _step(alpha, 0.207172136, 0.05030555417)[0] ** 1.243288286 / ((r / 7.471332374) ** 3.180533613 + 1) * (12.74640393 - 7.516393516 * c2)
        + _step(alpha, 0.1568504222, 0.02092910682)[1] ** 1.376743507 / r ** 1.985148197 * (-5.476233865 + 3.212704645 * c2)
        + _step(alpha, 0.1701395257, 0.101987007)[2] ** 0.315713994 * alpha ** 1.056309517 / ((r / 6.293740981) ** 5.671824276 + 1)
        * (-59.10926169 + 46.62198189 * c2)
        + _peak(alpha, 0.1280772299, 0.02189060799, -0.01644280062, 0.1234229112, -0.08579198697, 0.01321366966) * _step(gamma, 0.0, 0.0104069608)[2]
        + _peak(alpha, 0.1648265607, 0.04701592613, 0.8970494003, 9.136186247, -38.19301215, 21.73775846) / (1 + (gamma / 0.01526400086) ** 2)
        - 410.0783424 / (r4 + 12.88384229 ** 2) - 69.9083269 * c2 / (r4 + 3.361775101 ** 2) - 848.854344 * c2 * c2 / (r4 + 23.44173897 ** 2))


@njit(cache=True)
def _quadrupole(x, y, z):
    d, rho2 = 1e-4, x * x + y * y
    rho, r = math.sqrt(rho2), math.sqrt(rho2 + z * z)
    on_axis = rho / r <= 1e-2
    sin, cos = (1e-2, math.copysign(0.99994999875, z)) if on_axis else (rho / r, z / r)
    theta = math.atan2(sin, cos)
    br, bt = _quadrupole_r(r, sin, cos), _quadrupole_t(r, sin, cos)
    slope = (r * (_quadrupole_r(r + d, sin, cos) - _quadrupole_r(r - d, sin, cos)) / (2 * d)
             + (_quadrupole_t(r, math.sin(theta + d), math.cos(theta + d)) - _quadrupole_t(r, math.sin(theta - d), math.cos(theta - d))) / (2 * d))
    if on_axis:
        square = (r * 1e-2) ** 2
        return ((br * (x * x + 2 * y * y) + slope * y * y) / square + bt * z / r, -(br + slope) * x * y / square, (br * z / r / 1e-2 - bt) * x / r)
    cos_phi, sin_phi = x / rho, y / rho
    return (sin * (br + (br + slope) * sin_phi * sin_phi) + cos * bt, -sin * sin_phi * cos_phi * (br + slope), (br * cos - bt * sin) * cos_phi)


@njit(cache=True)
def ts05(state, shields, tails, x, y, z):
    scale, sin, cos, tilt = state[0], state[1], state[2], state[3]
    at = sigma(x, y, z, sin, scale)
    bx = by = bz = 0.0
    if at < EDGE + 0.005:
        xx, yy, zz = x * scale, y * scale, z * scale
        cube = scale ** 3
        px, py, pz = _shield(shields[0], True, xx, yy, zz)
        qx, qy, qz = _bent_tail(xx, yy, zz, state, tails)
        bx, by, bz = cube * px + qx, cube * py + qy, cube * pz + qz

        xt, zt = xx * cos - zz * sin, zz * cos + xx * sin
        px, py, pz = _azimuthal(False, xt / state[13], yy / state[13], zt / state[13])
        qx, qy, qz = _shield(shields[1], False, xx, yy, zz)
        bx, by, bz = bx + state[11] * (px * cos + pz * sin + qx), by + state[11] * (py + qy), bz + state[11] * (pz * cos - px * sin + qz)

        xp, yp, zp, cp, sp = xt / state[14], yy / state[14], zt / state[14], state[15], state[16]
        px, py, pz = _azimuthal(True, xp, yp, zp)
        qx, qy, qz = _quadrupole(xp * cp - yp * sp, xp * sp + yp * cp, zp)
        px, py, pz = px + qx * cp + qy * sp, py + qy * cp - qx * sp, pz + qz
        qx, qy, qz = _shield(shields[2], False, xx, yy, zz)
        bx, by, bz = bx + state[12] * (px * cos + pz * sin + qx), by + state[12] * (py + qy), bz + state[12] * (pz * cos - px * sin + qz)

        px, py, pz = _field_aligned(CONE_1, 0.055, 0.06, state[19], tilt, xx, yy, zz)
        qx, qy, qz = _shield(shields[3], False, xx, yy, zz)
        bx, by, bz = bx + state[17] * (px + qx), by + state[17] * (py + qy), bz + state[17] * (pz + qz)
        px, py, pz = _field_aligned(CONE_2, 0.03, 0.09, state[20], tilt, xx, yy, zz)
        qx, qy, qz = _shield(shields[4], False, xx, yy, zz)
        bx, by, bz = bx + state[18] * (px + qx), by + state[18] * (py + qy) + state[4], bz + state[18] * (pz + qz) + state[5]
    if at >= EDGE - 0.005:
        share = min(1.0, 0.5 * (1 + (at - EDGE) / 0.005))
        r2 = x * x + y * y + z * z
        q, cross = 30_115 / math.sqrt(r2) ** 5, 3 * z * x
        dx = q * ((r2 - 3 * x * x) * sin - cross * cos)
        dy = -3 * y * q * (x * sin + z * cos)
        dz = q * ((r2 - 3 * z * z) * cos - cross * sin)
        bx = (bx + dx) * (1 - share) - dx
        by = (by + dy) * (1 - share) + state[4] * share - dy
        bz = (bz + dz) * (1 - share) + state[5] * share - dz
    return bx, by, bz


# ---------------------------------------------------------------- tables for the tracer

@njit(parallel=True, cache=True)
def fill_t89(level, tilt, x, y, z, out):
    for i in prange(len(x)):
        for j in range(len(y)):
            for k in range(len(z)):
                out[i, j, k, 0], out[i, j, k, 1], out[i, j, k, 2] = t89(level, tilt, x[i], y[j], z[k])


@njit(parallel=True, cache=True)
def fill_ts05(state, shields, tails, x, y, z, out):
    """Points outside the magnetopause are filled too, because a cell at the edge reads its neighbors."""
    for i in prange(len(x)):
        for j in range(len(y)):
            for k in range(len(z)):
                if x[i] or y[j] or z[k]:  # Zero at Earth's center, where the field has no value
                    out[i, j, k, 0], out[i, j, k, 1], out[i, j, k, 2] = ts05(state, shields, tails, x[i], y[j], z[k])


@njit(parallel=True, cache=True)
def fill_sigma(sin_tilt, scale, x, y, z, out):
    for i in prange(len(x)):
        for j in range(len(y)):
            for k in range(len(z)):
                out[i, j, k, 3] = sigma(x[i], y[j], z[k], sin_tilt, scale) if x[i] or y[j] or z[k] else 1.0
