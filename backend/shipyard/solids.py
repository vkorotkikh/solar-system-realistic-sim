"""Closed solids for ship models.

Every part is a watertight triangle mesh with outward winding, so its volume comes from the geometry and,
with a density, so does its mass. A wall is built at its real thickness: nothing here is a painted surface.
This follows the owner's earlier Oscar II submarine hull model; `box`, `merge` and
`volume` are taken from it.

Frame: backend/flight's body frame, +z from the aft end toward the nose, metres.
"""

from __future__ import annotations

import numpy as np

Mesh = tuple[np.ndarray, np.ndarray]


N_AROUND = 192  # sides of a hull-sized round part: 15 cm facets on a 9 m tank


def revolve(profile, n_around: int = N_AROUND) -> Mesh:
    """Solid of revolution about +z.

    `profile` is the closed cross-section as (r, z) corners, counter-clockwise with r to the right and z up
    (so the outside edge runs upward). A corner on the axis (r = 0) becomes one vertex. Radii are widened by a
    few parts in ten thousand so that each polygonal ring has its circle's area.
    """
    P = np.asarray(profile, float)
    phi = np.arange(n_around) * 2 * np.pi / n_around
    step = 2 * np.pi / n_around
    P = P * [np.sqrt(step / np.sin(step)), 1.0]  # the polygon then encloses the circle's area: volumes are exact
    V: list = []
    idx = np.zeros((len(P), n_around), int)
    for i, (r, z) in enumerate(P):
        if r <= 1e-9:
            idx[i] = len(V)
            V.append([0.0, 0.0, z])
        else:
            idx[i] = len(V) + np.arange(n_around)
            V.extend(np.stack([r * np.cos(phi), r * np.sin(phi), np.full(n_around, z)], 1))
    i1 = (np.arange(len(P)) + 1) % len(P)
    j1 = (np.arange(n_around) + 1) % n_around
    A, B, C, D = idx, idx[i1], idx[i1][:, j1], idx[:, j1]
    F = np.concatenate([np.stack([A, D, C], -1).reshape(-1, 3), np.stack([A, C, B], -1).reshape(-1, 3)])
    keep = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])  # drop the slivers at the axis
    return np.array(V), F[keep]


def wall(curve, thickness, inside: bool = True) -> list:
    """Cross-section of a wall of the given thickness along `curve`, for `revolve`.

    `curve` is one face of the wall as (r, z) points running upward. With inside=True it is the outside face
    and the wall lies toward the axis (a tank under its skin line); with inside=False it is the inside face and
    the wall lies away from the axis (a nozzle round its gas-side contour, a blanket over a tank). `thickness`
    is one number or one per point. An end of the curve on the axis stays on the axis.
    """
    O = np.asarray(curve, float)
    t = np.broadcast_to(np.asarray(thickness, float), (len(O),))
    seg = np.diff(O, axis=0)
    seg /= np.linalg.norm(seg, axis=1)[:, None]
    left = np.stack([-seg[:, 1], seg[:, 0]], 1)  # left normal of each segment: toward the axis
    a, b = np.vstack([left[:1], left]), np.vstack([left, left[-1:]])  # the segments either side of a point
    n = a + b
    n /= np.linalg.norm(n, axis=1)[:, None]
    miter = 1.0 / np.clip(np.einsum("ij,ij->i", n, a), 0.25, None)  # keeps the thickness through a corner
    for end, along in ((0, 1.0), (-1, -1.0)):
        if O[end, 0] <= 1e-9:
            n[end], miter[end] = (0.0, along), 1.0
    other = O + n * (t * miter * (1 if inside else -1))[:, None]
    other[:, 0] = np.clip(other[:, 0], 0.0, None)
    outer, inner = (O, other) if inside else (other, O)
    return [*map(tuple, outer), *map(tuple, inner[::-1])]


def eccentric_ring(r_out: float, r_hole: float, hole_xy, z0: float, z1: float, n_around: int = 64) -> Mesh:
    """A round plate centred on the origin from z0 to z1 with a round hole at `hole_xy` (anywhere inside it)."""
    step = 2 * np.pi / n_around
    phi, k = np.arange(n_around) * step, np.sqrt(step / np.sin(step))  # k: polygon area = circle area
    unit = np.stack([np.cos(phi), np.sin(phi)], 1)
    rings = [r_out * k * unit, r_hole * k * unit + np.asarray(hole_xy, float)]
    V = np.vstack([np.column_stack([xy, np.full(n_around, z)]) for z in (z0, z1) for xy in rings])
    i, j, m = np.arange(n_around), (np.arange(n_around) + 1) % n_around, n_around
    ob, hb, ot, ht = i, m + i, 2 * m + i, 3 * m + i  # outer/hole rings, bottom then top
    obj, hbj, otj, htj = j, m + j, 2 * m + j, 3 * m + j
    F = np.concatenate(
        [
            np.stack(q, 1)
            for q in (
                (ob, obj, otj),
                (ob, otj, ot),  # outer wall, facing out
                (hb, htj, hbj),
                (hb, ht, htj),  # hole wall, facing into the hole
                (ot, otj, htj),
                (ot, htj, ht),  # top face, +z
                (ob, hbj, obj),
                (ob, hb, hbj),
            )
        ]
    )  # bottom face, -z
    return V, F


def ellipse_dome(
    radius: float,
    height: float,
    z_equator: float,
    up: bool,
    n: int = 24,
    r_hole: float = 0.0,
    r_rim: float | None = None,
):
    """Outside curve of an ellipsoidal dome, listed upward: an aft dome (up=False) runs apex to equator, a
    forward dome equator to apex. `r_hole` stops it short of the apex at a hole of that radius; `r_rim` starts
    it inside the equator, at that radius."""
    a = np.linspace(np.arccos(min(1.0, (r_rim or radius) / radius)), np.arccos(min(1.0, r_hole / radius)), n + 1)
    pts = [
        (radius * np.cos(x) if abs(np.cos(x)) > 1e-12 else 0.0, z_equator + (1 if up else -1) * height * np.sin(x))
        for x in a
    ]
    return pts if up else pts[::-1]


def tube(p0, p1, r_out: float, wall_t: float | None = None, n_around: int = 16) -> Mesh:
    """A strut from p0 to p1: a hollow tube of the given wall, or a solid bar when wall_t is None."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    length = float(np.linalg.norm(p1 - p0))
    r_in = 0.0 if wall_t is None else r_out - wall_t
    return place(revolve([(r_in, 0.0), (r_out, 0.0), (r_out, length), (r_in, length)], n_around), p0, p1 - p0)


def place(mesh: Mesh, origin=(0.0, 0.0, 0.0), axis=None, turn_deg: float = 0.0) -> Mesh:
    """Turn a mesh about its own +z by `turn_deg`, swing its +z onto `axis`, then move it to `origin`."""
    V, F = mesh
    c, s = np.cos(np.radians(turn_deg)), np.sin(np.radians(turn_deg))
    V = V @ np.array([[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]]).T
    if axis is not None:
        u = np.asarray(axis, float) / np.linalg.norm(axis)
        v, cos = np.cross([0.0, 0.0, 1.0], u), float(u[2])
        if cos < -1 + 1e-9:
            R = np.diag([1.0, -1.0, -1.0])
        else:
            K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
            R = np.eye(3) + K + K @ K / (1 + cos)  # Rodrigues: a proper rotation keeps the winding outward
        V = V @ R.T
    return V + np.asarray(origin, float), F


def box(x0, x1, y0, y1, z0, z1) -> Mesh:
    """Axis-aligned box with outward winding."""
    V = np.array(
        [
            [x0, y0, z0],
            [x1, y0, z0],
            [x1, y1, z0],
            [x0, y1, z0],
            [x0, y0, z1],
            [x1, y0, z1],
            [x1, y1, z1],
            [x0, y1, z1],
        ],
        float,
    )
    F = np.array(
        [
            [0, 2, 1],
            [0, 3, 2],
            [4, 5, 6],
            [4, 6, 7],
            [0, 1, 5],
            [0, 5, 4],
            [1, 2, 6],
            [1, 6, 5],
            [2, 3, 7],
            [2, 7, 6],
            [3, 0, 4],
            [3, 4, 7],
        ]
    )
    return V, F


def hex_prisms(centres, across_flats: float, z0: float, z1: float) -> Mesh:
    """Hexagonal prisms (flat sides facing +-x) standing on z0, one per (x, y) centre, as one mesh."""
    ang = np.radians(30 + 60 * np.arange(6))
    ring = across_flats / np.sqrt(3) * np.stack([np.cos(ang), np.sin(ang)], 1)  # corner radius = flats / sqrt(3)
    k, k1 = np.arange(6), (np.arange(6) + 1) % 6
    F1 = np.concatenate(
        [
            np.stack([k, k1, 6 + k1], 1),
            np.stack([k, 6 + k1, 6 + k], 1),  # sides
            np.stack([np.full(4, 0), k[2:], k[1:5]], 1)[:4],  # bottom fan, facing -z
            np.stack([np.full(4, 6), 6 + k[1:5], 6 + k[2:]], 1)[:4],
        ]
    )  # top fan, facing +z
    parts = []
    for cx, cy in centres:
        xy = ring + [cx, cy]
        parts.append((np.vstack([np.column_stack([xy, np.full(6, z0)]), np.column_stack([xy, np.full(6, z1)])]), F1))
    return merge(parts)


def merge(parts) -> Mesh:
    """Several closed shells as one mesh (empty arrays for none)."""
    parts = list(parts)
    if not parts:
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    Vs, Fs, off = [], [], 0
    for V, F in parts:
        Vs.append(V)
        Fs.append(F + off)
        off += len(V)
    return np.vstack(Vs), np.vstack(Fs)


def volume(mesh: Mesh) -> float:
    """Volume of a closed mesh [m3]; positive when the winding is outward."""
    V, F = mesh
    return float(np.einsum("ij,ij->i", V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum() / 6)


def centroid(mesh: Mesh) -> np.ndarray:
    """Centre of volume of a closed mesh, which is the centre of mass of a part of one material."""
    V, F = mesh
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    six_v = np.einsum("ij,ij->i", a, np.cross(b, c))
    return ((a + b + c) * six_v[:, None]).sum(0) / (4 * six_v.sum())


def open_edges(mesh: Mesh) -> int:
    """How many edges are not shared by exactly two triangles with opposite directions: 0 for a closed solid."""
    _, F = mesh
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    key = e[:, 0] * (int(F.max()) + 1) + e[:, 1]
    back = e[:, 1] * (int(F.max()) + 1) + e[:, 0]
    return int((~np.isin(key, back)).sum() + len(key) - len(np.unique(key)))


def slice_radius(meshes, z: float):
    """Least and greatest distance from the z axis at which the meshes cross the plane at height z; None if they
    do not reach it. For a hull of revolution the least is its inside radius there."""
    radii = []
    for V, F in meshes:
        s = V[F, 2] - z
        crossing = (s.min(1) < 0) & (s.max(1) > 0)
        T, s = V[F[crossing]], s[crossing]
        for a, b in ((0, 1), (1, 2), (2, 0)):
            m = (s[:, a] < 0) != (s[:, b] < 0)
            u = s[m, a] / (s[m, a] - s[m, b])
            P = T[m, a] + u[:, None] * (T[m, b] - T[m, a])
            radii.append(np.hypot(P[:, 0], P[:, 1]))
    r = np.concatenate(radii) if radii else np.zeros(0)
    return (float(r.min()), float(r.max())) if r.size else None


def write_obj(path, parts: dict) -> None:
    """Wavefront OBJ with one group per part (1-based indices), for CAD or analysis tools."""
    lines, offset = ["# ship model in the body frame: +z toward the nose, metres"], 0
    for name, (V, F) in parts.items():
        lines.append(f"g {name}")
        lines += [f"v {x:.5f} {y:.5f} {z:.5f}" for x, y, z in V]
        lines += [f"f {a + 1 + offset} {b + 1 + offset} {c + 1 + offset}" for a, b, c in F]
        offset += len(V)
    with open(path, "w") as f:
        f.write("\n".join(lines) + "\n")
