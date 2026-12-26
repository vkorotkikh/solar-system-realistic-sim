"""Follow protons backward from a satellite until they leave the magnetosphere or hit the air.

A proton that arrives going down leaves the way it came: launch it upward with its charge
reversed and see where it goes. If it gets out, protons of that rigidity can get in.

    dv/ds = -k v x B,   k = 0.29979 B[nT] / R[GV] per 10^9 m,   |v| = 1

Everything here runs in single precision on an NVIDIA card or on the CPU. Positions are
Earth-fixed (x through Greenwich, z north) in Earth radii of 6,371.2 km.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import warp as wp

import storm_field as sf

EARTH_KM = 6371.2
CURVATURE = 0.299792458e-9 * EARTH_KM * 1e3  # Turn in radians per Earth radius, for 1 nT and 1 GV
DEGREE = 13
PROTON_GEV = 0.93827208943
RUNNING, ESCAPED, STOPPED, TRAPPED = 0, 1, 2, 3


def rigidity(kinetic_gev):
    """Momentum per charge of a proton, in GV."""
    return np.sqrt(kinetic_gev * (kinetic_gev + 2 * PROTON_GEV))


# ---------------------------------------------------------------- Earth's own field

def igrf(year):
    """IGRF-14 as (n, m) rows of g, h and the two recursion factors, linear in time between its columns."""
    lines = [line.split() for line in (sf.SOURCE / 'igrf14.shc').read_text().splitlines()
             if line.strip() and not line.startswith('#')]
    years = np.array(lines[1], float)
    if not years[0] <= year <= years[-1]:
        raise ValueError(f'IGRF-14 covers {years[0]:.0f} to {years[-1]:.0f}')
    rows = np.zeros(((DEGREE + 1) * (DEGREE + 2) // 2, 4), np.float32)
    for n, m, *values in lines[2:]:
        n, m = int(n), int(m)
        rows[n * (n + 1) // 2 + abs(m), int(m < 0)] = np.interp(year, years, np.array(values, float))
    for n in range(1, DEGREE + 1):
        for m in range(n):
            scale = (n * n - m * m) ** 0.5
            rows[n * (n + 1) // 2 + m, 2:] = (2 * n - 1) / scale, ((n - 1) ** 2 - m * m) ** 0.5 / scale
        rows[n * (n + 1) // 2 + n, 2] = 1 if n == 1 else (1 - 1 / (2 * n)) ** 0.5
    return rows


def solar_axes(time):
    """GSM axes as rows, in Earth-fixed axes, and the dipole's tilt toward the Sun. Twin of solarFrame.ts."""
    d = (time - datetime(2000, 1, 1, 12, tzinfo=timezone.utc)).total_seconds() / 86_400
    anomaly = np.radians(357.529 + 0.98560028 * d)
    longitude = np.radians(280.459 + 0.98564736 * d + 1.915 * np.sin(anomaly) + 0.02 * np.sin(2 * anomaly))
    obliquity, turn = np.radians(23.439 - 0.00000036 * d), np.radians(280.46061837 + 360.98564736629 * d)
    x, y, z = np.cos(longitude), np.cos(obliquity) * np.sin(longitude), np.sin(obliquity) * np.sin(longitude)
    sun = np.array([x * np.cos(turn) + y * np.sin(turn), y * np.cos(turn) - x * np.sin(turn), z])
    rows = igrf(decimal_year(time))
    north = -np.array([rows[2, 0], rows[2, 1], rows[1, 0]], float)
    north /= np.linalg.norm(north)
    dusk = np.cross(north, sun)
    dusk /= np.linalg.norm(dusk)
    return np.stack([sun, dusk, np.cross(sun, dusk)]), float(np.arcsin(sun @ north))


def decimal_year(time):
    start, end = (datetime(time.year + i, 1, 1, tzinfo=timezone.utc) for i in (0, 1))
    return time.year + (time - start) / (end - start)


@wp.func
def main_field(gh: wp.array(dtype=wp.vec4), p: wp.vec3) -> wp.vec3:
    """The same sum as igrf.ts, order by order, stopping where a term adds less than 0.01% of the field."""
    r = wp.length(p)
    d = p / r
    u = d[2]
    degree = wp.clamp(int(wp.ceil(1.0 + 4.0 / (0.3 + wp.log10(r)))), 1, 13)
    flat = wp.vec3(0.0, 0.0, 0.0)
    radial = float(0.0)
    c, s, c1, s1 = float(1.0), float(0.0), float(0.0), float(0.0)
    corner = float(1.0)
    start = float(1.0) / (r * r)
    for m in range(degree + 1):
        if m > 0:
            c1 = wp.copy(c)  # A plain assignment would make both names one variable.
            s1 = wp.copy(s)
            c = d[0] * c1 - d[1] * s1
            s = d[0] * s1 + d[1] * c1
            corner = corner * gh[m * (m + 1) // 2 + m][2]
            start = start / r
        q = wp.copy(corner)
        scale = wp.copy(start)
        q1, slope, slope1 = float(0.0), float(0.0), float(0.0)
        fm = float(m)
        for n in range(m, degree + 1):
            a = gh[n * (n + 1) // 2 + m]
            if n > m:
                q2 = wp.copy(q1)
                slope2 = wp.copy(slope1)
                q1 = wp.copy(q)
                slope1 = wp.copy(slope)
                q = a[2] * u * q1 - a[3] * q2
                slope = a[2] * (q1 + u * slope1) - a[3] * slope2
                scale = scale / r
            if n > 0:
                wave = a[0] * c + a[1] * s
                flat = flat + scale * wp.vec3(fm * (a[0] * c1 + a[1] * s1) * q, fm * (a[1] * c1 - a[0] * s1) * q, wave * slope)
                radial = radial + scale * wave * ((float(n) + fm + 1.0) * q + u * slope)
    return radial * d - flat


# ---------------------------------------------------------------- the currents around it, from a table

@dataclass
class Table:
    """External field and boundary on an even GSM grid. A fluid simulation can fill one as well as TS05 can."""
    values: np.ndarray  # [x, y, z, (Bx, By, Bz in nT, sigma)]
    origin: tuple
    spacing: float

    @classmethod
    def of(cls, tilt, drivers=None, kp=None, spacing=0.5, reach=26.0):
        x = np.arange(-reach, (14 if drivers else reach) + spacing / 2, spacing)
        y = np.arange(-reach, reach + spacing / 2, spacing)
        values = np.zeros((len(x), len(y), len(y), 4), np.float32)
        if drivers:
            field = np.zeros((len(x), len(y), len(y), 3), np.float32)
            state = sf.ts05_state(drivers['pressure'], drivers['dst'], drivers['by'], drivers['bz'], drivers['w'], tilt)
            sf.fill_ts05(*state, x, y, y, field)
            sf.fill_sigma(np.sin(tilt), state[0][0], x, y, y, values)
            values[..., :3] = field
        elif kp is not None:
            # T89c has no magnetopause of its own, so take the usual one, at 2 nPa.
            field = np.zeros((len(x), len(y), len(y), 3), np.float32)
            sf.fill_t89(sf.T89_LEVELS[min(6, max(0, round(kp)))], tilt, x, y, y, field)
            sf.fill_sigma(np.sin(tilt), 1.0, x, y, y, values)
            values[..., :3] = field
        return cls(values, (x[0], y[0], y[0]), spacing)


@wp.struct
class World:
    gh: wp.array(dtype=wp.vec4)
    table: wp.array3d(dtype=wp.vec4)
    origin: wp.vec3
    spacing: float
    solar: wp.mat33  # Rows are the GSM axes in Earth-fixed axes
    turn: float      # Largest turn a step may take, in radians
    stride: float    # Longest step, as a share of the distance from Earth's center
    floor_km: float
    reach: float
    longest: float
    inner: float     # A proton that has gone `patience` without passing this distance never leaves
    patience: float


@wp.func
def outer_field(world: World, p: wp.vec3) -> wp.vec4:
    q = (world.solar @ p - world.origin) / world.spacing
    i = wp.clamp(int(wp.floor(q[0])), 0, world.table.shape[0] - 2)
    j = wp.clamp(int(wp.floor(q[1])), 0, world.table.shape[1] - 2)
    k = wp.clamp(int(wp.floor(q[2])), 0, world.table.shape[2] - 2)
    f = wp.vec3(wp.clamp(q[0] - float(i), 0.0, 1.0), wp.clamp(q[1] - float(j), 0.0, 1.0), wp.clamp(q[2] - float(k), 0.0, 1.0))
    low = wp.lerp(wp.lerp(world.table[i, j, k], world.table[i + 1, j, k], f[0]),
                  wp.lerp(world.table[i, j + 1, k], world.table[i + 1, j + 1, k], f[0]), f[1])
    high = wp.lerp(wp.lerp(world.table[i, j, k + 1], world.table[i + 1, j, k + 1], f[0]),
                   wp.lerp(world.table[i, j + 1, k + 1], world.table[i + 1, j + 1, k + 1], f[0]), f[1])
    b = wp.lerp(low, high, f[2])
    back = wp.transpose(world.solar) @ wp.vec3(b[0], b[1], b[2])
    return wp.vec4(back[0], back[1], back[2], b[3])


@wp.func
def height_km(p: wp.vec3) -> float:
    """Above the WGS84 ellipsoid, to 0.1 km."""
    r = wp.length(p)
    s = p[2] / r
    return r * 6371.2 - (6378.137 - 21.385 * s * s)


@wp.kernel
def advance(world: World, active: wp.array(dtype=int), rigidity: wp.array(dtype=float), steps: int,
            position: wp.array(dtype=wp.vec3), direction: wp.array(dtype=wp.vec3), path: wp.array(dtype=float),
            farthest: wp.array(dtype=float), size: wp.array(dtype=float), status: wp.array(dtype=int)):
    """Half a step, a turn about the field found there, and half a step. The speed cannot drift."""
    i = active[wp.tid()]
    p = wp.vec3(position[i])
    v = wp.vec3(direction[i])
    s = float(path[i])
    far = float(farthest[i])
    h = float(size[i])
    end = int(0)
    bend = 0.299792458e-9 * 6371.2e3 / rigidity[i]
    for _ in range(steps):
        middle = p + 0.5 * h * v
        outer = outer_field(world, middle)
        b = main_field(world.gh, middle) + wp.vec3(outer[0], outer[1], outer[2])
        strength = wp.length(b)
        axis = b / wp.max(strength, 1e-6)
        angle = bend * strength * h
        sin = wp.sin(angle)
        cos = wp.cos(angle)
        # dv/ds = -k v x B turns v by +angle about the field for the reversed charge.
        v = wp.normalize(cos * v + sin * wp.cross(axis, v) + (1.0 - cos) * wp.dot(axis, v) * axis)
        p = middle + 0.5 * h * v
        s = s + h
        r = wp.length(p)
        far = wp.max(far, r)
        h = wp.min(world.turn / wp.max(bend * strength, 1e-9), world.stride * r)
        if height_km(p) < world.floor_km:
            end = 2
        elif r > world.reach or outer[3] > 1.196:
            end = 1
        elif s > world.longest or (s > world.patience and far < world.inner):
            end = 3
        if end != 0:
            break
    position[i] = p
    direction[i] = v
    path[i] = s
    farthest[i] = far
    size[i] = h
    status[i] = end


@wp.kernel
def running(active: wp.array(dtype=int), status: wp.array(dtype=int), keep: wp.array(dtype=int)):
    keep[wp.tid()] = wp.where(status[active[wp.tid()]] == 0, 1, 0)


@wp.kernel
def compact(active: wp.array(dtype=int), keep: wp.array(dtype=int), place: wp.array(dtype=int), out: wp.array(dtype=int)):
    i = wp.tid()
    if keep[i] == 1:
        out[place[i]] = active[i]


class Tracer:
    """One field at one moment on one device.

    `longest` is how far to follow a proton, in Earth radii. One of 10 MeV covers 600 in 90 seconds,
    which is less than the time over which the storm field is held still. Most of the work would go
    into protons that only bounce between the hemispheres deep inside, so one that has covered
    `patience` without getting `inner` radii out counts as trapped. Zero follows them all.
    """

    def __init__(self, year, solar_axes, table, device=None, turn=0.12, stride=0.03, floor_km=20.0, reach=25.0, longest=600.0,
                 inner=0.0, patience=60.0):
        self.device = wp.get_device(device)
        world = World()
        world.gh = wp.array(igrf(year), dtype=wp.vec4, device=self.device)
        world.table = wp.array(table.values, dtype=wp.vec4, device=self.device)
        world.origin, world.spacing = wp.vec3(*table.origin), table.spacing
        world.solar = wp.mat33(np.asarray(solar_axes, np.float32))
        world.turn, world.stride, world.floor_km, world.reach, world.longest = turn, stride, floor_km, reach, longest
        world.inner, world.patience = inner, patience
        self.world, self.steps = world, 0

    def vertical_limit(self, positions):
        """Lowest vertical rigidity that a centered dipole lets in, in GV (Stormer, 1955)."""
        g = self.world.gh.numpy()
        dipole = -np.array([g[2, 0], g[2, 1], g[1, 0]], float)
        r = np.linalg.norm(positions, axis=1)
        cos2 = 1 - (positions @ dipole / np.linalg.norm(dipole) / r) ** 2
        return CURVATURE * np.linalg.norm(dipole) / 4 * cos2 ** 2 / r ** 2

    def trace(self, positions, directions, rigidities, chunk=256):
        """Follow every particle to its end. Returns its fate, last position and last direction."""
        n, on = len(rigidities), {'device': self.device}
        position = wp.array(positions, dtype=wp.vec3, **on)
        direction = wp.array(directions, dtype=wp.vec3, **on)
        gv = wp.array(rigidities, dtype=float, **on)
        path, farthest = wp.zeros(n, dtype=float, **on), wp.zeros(n, dtype=float, **on)
        size, status = wp.full(n, 1e-5, dtype=float, **on), wp.zeros(n, dtype=int, **on)
        active, spare = wp.array(np.arange(n), dtype=int, **on), wp.zeros(n, dtype=int, **on)
        keep, place, count = wp.zeros(n, dtype=int, **on), wp.zeros(n, dtype=int, **on), n
        while count:
            # Short launches keep a card that also drives a screen responsive.
            wp.launch(advance, count, [self.world, active, gv, chunk, position, direction, path, farthest, size, status], **on)
            wp.launch(running, count, [active, status, keep], **on)
            wp.utils.array_scan(keep[:count], place[:count], inclusive=False)
            wp.launch(compact, count, [active, keep, place, spare], **on)
            self.steps += count * chunk
            count = int(place[count - 1:count].numpy()[0] + keep[count - 1:count].numpy()[0])
            active, spare = spare, active
        return status.numpy(), position.numpy(), direction.numpy()


# ---------------------------------------------------------------- places and directions

def place(latitude, longitude, height):
    """Geodetic degrees and km to Earth radii, with the local vertical."""
    lat, lon = np.radians(latitude), np.radians(longitude)
    up = np.stack(np.broadcast_arrays(np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)), -1)
    normal = 6378.137 / np.sqrt(1 - 0.00669437999014 * np.sin(lat) ** 2)
    scale = np.stack(np.broadcast_arrays(normal + height, normal + height, normal * (1 - 0.00669437999014) + height), -1)
    return up * scale / EARTH_KM, up


def sphere(count):
    """Directions spread evenly over a sphere, by the golden angle."""
    z = 1 - (2 * np.arange(count) + 1) / count
    angle = np.arange(count) * np.pi * (3 - 5 ** 0.5)
    return np.stack([np.sqrt(1 - z * z) * np.cos(angle), np.sqrt(1 - z * z) * np.sin(angle), z], -1)


def vertical_cutoffs(tracer, latitudes, longitudes, height, top, step):
    """Effective cutoff of protons from straight above, in GV (Cooke et al., 1991): the highest forbidden
    rigidity, less every allowed one below it."""
    start, up = place(np.asarray(latitudes, float), np.asarray(longitudes, float), height)
    gv = np.arange(step, top + step / 2, step)
    fate, _, _ = tracer.trace(np.repeat(start, len(gv), 0), np.repeat(up, len(gv), 0), np.tile(gv, len(start)))
    allowed = (fate == ESCAPED).reshape(len(start), len(gv))
    highest = np.where(~allowed, np.arange(1, len(gv) + 1), 0).max(1)
    return np.array([step * (last - row[:last].sum()) for row, last in zip(allowed, highest)])
