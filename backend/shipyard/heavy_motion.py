"""Swept clearances on the as-built Drover Heavy landers, in local metres.

Run `python -m shipyard.heavy_motion` for the numeric ledger. These are rigid
geometric envelopes. Contact at running surfaces is permitted. In particular
a clear gas path does not qualify plume heating, backflow or ejecta, and space
for shield extraction does not guarantee separation under aerodynamic loads.
See heavy_dispatch for release dynamics and heavy_intersections for static fits.
"""

from __future__ import annotations

import json
from dataclasses import replace
from math import cos, hypot, radians, sin, tan

import manifold3d as m
import numpy as np

from . import heavy_crew as crew
from . import heavy_freight as freight
from . import heavy_rover as rover
from . import heavy_terrain as terrain
from . import solids as S
from .parts import placed

PLUME_DEG = 15.0  # assumed free jet spread beyond the gas-side lip, not a flow solution
EPS = 1e-8  # normalise roundoff at intentional contact


def _meshes(parts):
    return {(p.key, i): mesh for p in parts for i, mesh in enumerate(placed(p))}


def _radius(xyz):
    return np.hypot(xyz[..., 0], xyz[..., 1])


def _near(tri, xy=(0.0, 0.0)):
    """Exact distance from the axis to each projected *triangle*, including interiors."""
    a = tri[:, :, :2] - xy
    d = np.roll(a, -1, 1) - a
    cross = d[:, :, 0] * a[:, :, 1] - d[:, :, 1] * a[:, :, 0]
    inside = (cross > 0).all(1) | (cross < 0).all(1)
    u = -(a * d).sum(2) / np.maximum((d * d).sum(2), 1e-30)
    edge = a + np.clip(u, 0, 1)[:, :, None] * d
    return np.where(inside, 0.0, _radius(edge).min(1))


def _triangles(meshes, ceiling=np.inf):
    return np.vstack([v[f] for v, f in meshes if v[:, 2].min() < ceiling])


def _engine(parts, stage, bell):
    """Bound any tilt through the specified cone. A stuck motor can point
    anywhere in this same envelope, independently of every other engine.

    A vertex distance d below the pivot at radius r has maximum lateral
    excursion r cos(t) + d sin(t), capped when the rotated arm is horizontal.
    The minimum z similarly saturates as the arm goes vertical. Extrema of
    each linear projection on a whole triangle lie at its vertices.
    """
    p = next(p for p in parts if p.key == bell)
    engines = np.array(stage["engines"])
    tilt = radians(stage["gimbal_deg"])
    copies = placed(p)
    if len(copies) != len(engines):
        raise ValueError("bell count differs from thrust model")
    lo, hi, radius = np.inf, -np.inf, 0.0
    throats, lips = [], []
    for (v, f), (x, y, z) in zip(copies, engines):
        r, d = _radius(v - (x, y, z)), z - v[:, 2]
        if d.min() < 0 or abs(v[:, 2].min() - stage["exit_z"]) > EPS:
            raise ValueError("bell outside pivot/exit interval")
        throats.append(_near(v[f], (x, y)).min())
        lips.append(r[v[:, 2] <= stage["exit_z"] + EPS].max())
        hi = max(hi, np.max(z - d * cos(tilt) + r * sin(tilt)))
        arm = np.hypot(r, d)
        lo = min(lo, np.min(z - arm * np.cos(np.maximum(0, np.arctan2(r, d) - tilt))))
        radius = max(
            radius, np.max(arm * np.cos(np.maximum(0, np.arctan2(d, r) - tilt)))
        )

    # A fixed flat plate above a bell can become an obstruction on gimbal.
    # A bounding cylinder for the bell also encloses the entire open bore.
    fixed = _meshes(q for q in parts if q.key != bell)
    faces = _triangles(fixed.values(), hi + 0.25)
    low, high = faces[:, :, 2].min(1), faces[:, :, 2].max(1)
    motion, plume = np.inf, np.inf
    axes = engines[:, :2]
    pitch = min(hypot(*(a - b)) for i, a in enumerate(axes) for b in axes[i + 1 :])
    lip = max(max(lips), stage["exit_r"])
    spread = tan(tilt + radians(PLUME_DEG))
    # The outer ray starts at the most tilted lip and continues downwards.
    # At smaller tilts its radius at each common z is smaller. Rotating
    # that ray through 360 degrees bounds every permissible gimbal azimuth.
    arm = engines[:, 2].max() - stage["exit_z"]
    top_r = arm * sin(tilt) + lip * cos(tilt)
    top_z = engines[:, 2].max() - arm * cos(tilt) + lip * sin(tilt)
    for axis in axes:
        rho = _near(faces, axis)
        gap = np.maximum(rho - radius, np.maximum(low - hi, lo - high))
        motion = min(motion, gap.min())
        plume = min(
            plume, np.maximum(low - top_z, rho - top_r - (top_z - low) * spread).min()
        )
    return {
        "engines": len(engines),
        "gimbal_deg": stage["gimbal_deg"],
        "throat_diameter_m": 2 * min(throats),
        "nominal_throat_diameter_m": 2 * stage["throat_r"],
        "lip_radius_m": lip,
        "bell_bottom_m": lo,
        "bell_top_m": hi,
        "tilt_radius_m": radius,
        "bell_clearance_bound_m": min(motion, pitch - 2 * radius),
        "plume_ground_radius_m": top_r + spread * top_z,
        "plume_separation_slack_m": min(
            plume, pitch - radius - top_r - spread * (top_z - lo)
        ),
    }


def _separation(parts, dims, motor, rise):
    """Bound the whole upward stroke from the retracted, doors-shut launch pose."""
    moving = _meshes(p for p in parts if p.key in dims["ascent"]["keys"])
    base = _meshes(p for p in parts if p.key in dims["descent"]["keys"])
    joint = base["cr-down-well", 0][0][:, 2].max()
    below = _triangles(moving.values(), joint - EPS)
    core = _radius(below[below[:, :, 2].min(1) < joint - EPS]).max()
    static = _triangles(base.values())
    upper = static[static[:, :, 2].max(1) > joint + EPS]
    # Keep rising parts west of the lift or inside the seam covers.
    # A cabin detail already higher than a fixed piece cannot strike
    # it on ascent. Include the full triangles crossing each height.
    moving_faces = _triangles(moving.values())
    z0 = moving_faces[:, :, 2].min(1)
    order = z0.argsort()
    last = np.searchsorted(z0[order], upper[:, :, 2].max(1), side="right") - 1
    east = np.maximum.accumulate(moving_faces[order, :, 0].max(1))[last]
    canopy = np.maximum.accumulate(_radius(moving_faces[order]).max(1))[last]
    shoulders = np.maximum(_near(upper) - canopy, upper[:, :, 0].min(1) - east)
    engines = np.asarray(dims["ascent"]["engines"])
    axis_r = _radius(engines).max()
    core = max(core, axis_r + motor["tilt_radius_m"])
    well = _near(static[static[:, :, 2].max(1) >= motor["bell_bottom_m"]]).min()
    plume = {}
    for angle in (0.0, motor["gimbal_deg"]):
        tilt = radians(angle)
        spread = tan(tilt + radians(PLUME_DEG))
        lip = motor["lip_radius_m"]
        arm = engines[0, 2] - dims["ascent"]["exit_z"]
        top_z = engines[0, 2] - arm * cos(tilt) + lip * sin(tilt)
        top_r = arm * sin(tilt) + lip * cos(tilt)
        # Invert the cone at each face. The nearest projected point and
        # lowest point need not coincide, giving a conservative lower bound.
        # The first vertex reached gives an upper bound on the same event.
        z = static[:, :, 2]
        first, by = np.inf, np.inf
        for x, y, _ in engines:
            nearest = _near(static, (x, y))
            first = min(
                first,
                (z.min(1) - top_z + np.maximum(0, nearest - top_r) / spread).min(),
            )
            r = _radius(static - (x, y, 0))
            by = min(by, (z - top_z + np.maximum(0, r - top_r) / spread).min())
        plume[f"{angle:g}deg"] = {
            "first_possible_m": first,
            "reaches_vertex_m": by,
            "reaches_base_at_rise": bool(rise >= by),
        }
    return {
        "rise_m": rise,
        "core_radius_m": core,
        "well_radius_m": well,
        "radial_margin_m": well - core,
        "lift_margin_m": shoulders.min(),
        "plume": plume,
    }


def _annular_top(tri, inner, outer):
    """Upper bound on z in [inner, outer]. Reject faces entirely in the
    inner disk. For each remaining facet clip to the half-plane tangent to
    the outer disk towards its farthest vertex. This encloses the circular
    clip and handles a long sloped membrane without sampling its slope.
    """
    r = _radius(tri)
    use = r.max(1) >= inner
    if not use.any():
        return -np.inf
    tri, r = tri[use], r[use]
    tip = tri[np.arange(len(tri)), r.argmax(1), :2]
    q = (tri[:, :, :2] * tip[:, None, :]).sum(2) / np.maximum(r.max(1)[:, None], EPS)
    z = tri[:, :, 2]
    maxima = np.where(q <= outer, z, -np.inf).max()
    q2, z2 = np.roll(q, -1, 1), np.roll(z, -1, 1)
    cut = (q <= outer) & (q2 > outer) | (q > outer) & (q2 <= outer)
    if cut.any():
        t = (outer - q[cut]) / (q2[cut] - q[cut])
        maxima = max(maxima, (z[cut] + t * (z2[cut] - z[cut])).max())
    return maxima


def _shield(parts, dims, drop):
    """Clearance along -z is monotone. Then move split halves outward.
    The packed and inflated checks bracket deployment. A folding pattern,
    fabric deformation and correlated stroke dynamics remain unverified.
    """
    meshes = _meshes(parts)
    shell = {k: v for k, v in meshes.items() if k[0] in dims["entry_keys"]}
    skin = _triangles(shell.values())
    high = skin[:, :, 2].max()
    margin, reach = np.inf, 0.0
    contacts = []
    for key, (v, f) in meshes.items():
        if key in shell:
            continue
        reach = max(reach, abs(v[:, 0]).max())
        if v[:, 2].min() > high + EPS:  # wholly above shield
            continue
        above = _annular_top(skin, _near(v[f]).min(), _radius(v).max())
        gap = v[:, 2].min() - above
        if abs(gap) <= EPS:
            contacts.append(key[0])
        else:
            margin = min(margin, gap)
    return {
        "clearance_bound_m": margin,
        "contact_faces": contacts,
        "shield_top_m": high,
        "axial_drop_m": drop,
        "split_z_margin_m": drop - high,
        "split_x_margin_m": 6.0 - reach,
        "split_modelled": all(
            v[:, 0].min() >= -EPS or v[:, 0].max() <= EPS for v, _ in shell.values()
        ),
    }


def _flat(xy, radius):
    """Measure relief of all upward terrain facets meeting a swept disk."""
    ((v, f),) = placed(terrain.build()[0])
    tri = v[f]
    normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    return abs(tri[(normal[:, 2] > 0) & (_near(tri, xy) <= radius), :, 2]).max()


def _touchdown(parts, dims, pad, y):
    # A vertical translation to the lowest pose only increases clearance
    # at earlier instants. Foot centres are measured on the actual soles.
    contacts, clearance, radius = [], np.inf, 0.0
    for (key, _), (v, _) in _meshes(parts).items():
        radius = max(radius, _radius(v).max())
        if key != pad:
            clearance = min(clearance, v[:, 2].min())
            continue
        bottom = v[v[:, 2] <= EPS]
        if not len(bottom) or v[:, 2].min() < -EPS:
            raise ValueError(f"off-plane sole: {key}")
        contacts.append(bottom[:, :2].mean(0))
    feet = np.array(dims["feet"])[:, :2]
    if len(feet) != len(contacts) or not np.allclose(
        contacts, feet, rtol=0.0, atol=EPS
    ):
        raise ValueError(f"sole and stability coordinates disagree: {pad}")
    return {
        "feet": len(feet),
        "nonpad_m": clearance,
        "terrain_relief_m": _flat((0, y), radius),
    }


def _sweep(before, after, runout=False):
    """Check every relative translation. A moving solid at intermediate
    times lies in the coordinate box enclosing both endpoint meshes. Test
    that whole box against the actual obstacle. Repeated disconnected
    parts get their own boxes when the joint box is too pessimistic.

    Cables lengthen linearly during a vertical stroke. Use the other body's
    translating frame so one endpoint of each cable follows its anchor.
    """
    if before.keys() != after.keys():
        raise ValueError("hardware changed during a sweep")
    keys = list(before)
    a = [before[k][0] for k in keys]
    b = [after[k][0] for k in keys]
    lo = np.array([v.min(0) for v in a])
    hi = np.array([v.max(0) for v in a])
    delta = np.array([v[0] - u[0] for u, v in zip(a, b)])
    changing = [i for i, (v, w) in enumerate(zip(a, b)) if not np.array_equal(v, w)]
    elastic = {i for i in changing if abs(a[i] + delta[i] - b[i]).max() > EPS}
    hits = []
    for i in changing:
        # A box in each potential obstacle's translating frame. This
        # encloses a nonlinear ramp crossing too (all axles monotone).
        start = np.minimum(lo[i], b[i].min(0) - delta)
        end = np.maximum(hi[i], b[i].max(0) - delta)
        overlap = ((end - lo > EPS) & (hi - start > EPS)).all(1)
        drift = abs(delta[i] - delta).max(1) > EPS
        for j in np.flatnonzero(overlap & (drift | (i in elastic))):
            if j == i or (
                j in changing and i not in elastic and (j in elastic or i > j)
            ):
                continue
            moving, fixed = keys[i], keys[j]
            if (
                runout
                and moving[0] in ("fr-rover-tire", "fr-caster", "fr-bogie")
                and fixed[0] in ("fr-lift-floor", "fr-toe")
            ):
                continue  # rolling contact evaluated by support profile
            if j in elastic:
                raise ValueError(f"overlapping variable-length lines {moving}, {fixed}")
            v, f = before[fixed]
            solid = m.Manifold(
                m.Mesh64(
                    np.ascontiguousarray(v), np.ascontiguousarray(f, dtype=np.uint64)
                )
            )
            box = m.Manifold.cube(end[j] - start[j]).translate(start[j])
            if (box ^ solid).volume() <= 1e-10:
                continue
            # Refine S.merge parts (e.g. two handrails or four cables).
            from scipy.sparse import csr_matrix
            from scipy.sparse.csgraph import connected_components

            f = before[moving][1]
            graph = csr_matrix(
                (np.ones(f.size), (f.ravel(), np.roll(f, 1, 1).ravel())),
                shape=(len(a[i]),) * 2,
            )
            count, ids = connected_components(graph, directed=False)
            for n in range(count):
                points = np.vstack((a[i][ids == n], b[i][ids == n] - delta[j]))
                # Linear strokes lie in the convex hull, including a
                # growing cable through a close-fitting circular swage.
                swept = (
                    m.Manifold.cube(np.ptp(points, axis=0)).translate(points.min(0))
                    if runout
                    else m.Manifold.hull_points(points)
                )
                if (swept ^ solid).volume() > 1e-10:
                    hits.append([moving[0], fixed[0]])
                    break
    return hits


def _crew_access():
    """Build intermediate interlocked states missing from the viewer."""
    parts, _ = crew.build("landed")
    cabin = _meshes(p for p in parts if p.group != "cr-lift")
    entry, _ = crew.build("entry")
    lifts = _meshes(p for p in entry if p.group == "cr-lift")
    cabin.update(_meshes(p for p in entry if p.key.startswith("cr-outer")))
    stowed = cabin | lifts
    docked = stowed | _meshes(p for p in crew.build("docked")[0] if p.key == "cr-slide")
    extended = []
    crew._lift(extended, 1.0, 0.0)
    high = cabin | _meshes(extended)
    closed = cabin | _meshes(p for p in parts if p.group == "cr-lift")
    open_air = _meshes(parts)
    bottom = _meshes(crew.build("unloaded")[0])
    inside = _meshes(crew.build("transfer")[0])
    sealed = inside | _meshes(p for p in parts if p.key.startswith("cr-inner"))
    entering = sealed | _meshes(p for p in parts if p.key.startswith("cr-outer"))
    aisle = inside.copy()
    for name in ("cr-litter", "cr-undercarriage", "cr-retention"):
        v, f = inside[name, 0]
        aisle[name, 0] = (v - (2.35, 0, 0), f)
    # Rectangular medical load above the highest part of the litter.
    for pose in (bottom, open_air, entering, sealed, inside, aisle):
        v = pose["cr-litter", 0][0]
        x = (v[:, 0].min() + v[:, 0].max()) / 2
        z = v[:, 2].max()
        pose["patient", 0] = S.box(x - 0.95, x + 0.95, -0.4, 0.4, z, z + 0.70)
    stages = {
        "roof": (docked, stowed),
        "extend": (stowed, high),
        "sill": (high, closed),
        "outer": (closed, _meshes(parts)),
        "raise": (bottom, open_air),
        "enter": (open_air, entering),
        "seal": (entering, sealed),
        "inner": (sealed, inside),
        "aisle": (inside, aisle),
    }
    hits = {k: h for k, pair in stages.items() if (h := _sweep(*pair))}
    return {
        "strokes": len(stages),
        "conflicts": hits,
        "patient_box_m": [1.9, 0.8, 0.7],
        "closed_outer_blocks_patient": ["patient", "cr-outer-left"]
        in _sweep(open_air | cabin, entering | cabin),
    }


def _cargo_pose(parts):
    # The reels change topology as lines pay out. Use the *whole* travelling
    # hoist envelope here. heavy_rigging verifies individual drum clearances.
    anchors = ("fr-rig-sockets", "fr-rig-swages", "fr-rig-flags")
    rig = [
        p
        for p in parts
        if p.group == "fr-lift" and p.key.startswith("fr-rig-") and p.key not in anchors
    ]
    keys = {p.key for p in rig}
    meshes = _meshes(p for p in parts if p.key not in keys)
    v = np.vstack([v for v, _ in _meshes(rig).values()])
    meshes["hoist", 0] = S.box(*np.stack([v.min(0), v.max(0)], 1).ravel())
    return meshes


def _rover(clear, pose, y):
    """Bound the complete steering manoeuvre around its instantaneous
    centre on the cleared site *before* the crates and racks disembark.
    """
    data = rover.mobility()
    turn = data["min_turn_radius_m"]
    x, _, _ = pose.rover
    radius = data["swept_radius_m"]
    nearest = min(
        _near(v[f], (x, turn)).min()
        for (key, _), (v, f) in clear.items()
        if not key.startswith("fr-rover-")
    )
    toe = clear["fr-toe", 0][0]
    lift = clear["fr-lift-floor", 0][0]
    tire = clear["fr-rover-tire", 0][0]
    stop = min(
        abs(v[:, 1]).min() for (key, _), (v, f) in clear.items() if key == "fr-stops"
    )
    # The circular support envelope follows the upper deck, rolls around
    # its edge, follows the tangent to the toe and transfers to terrain.
    # Each wheel centre falls monotonically by at most the platform height.
    dz = toe[:, 2].max()
    dx = np.ptp(toe[:, 0])
    axle_distance = abs(tire[:, :1] - x - rover.STATIONS).min(1)
    return {
        "deck_to_toe_m": toe[:, 0].min() - lift[:, 0].max(),
        "toe_height_m": dz,
        "toe_run_m": dx,
        "tire_radius_m": np.hypot(axle_distance, tire[:, 2] - rover.RADIUS).max(),
        "droop_margin_m": data["stroke_m"] - dz,
        "toe_side_m": abs(toe[:, 1]).max() - abs(tire[:, 1]).max(),
        "stop_side_m": stop - abs(tire[:, 1]).max(),
        "full_turn_m": radius,
        "turn_margin_m": nearest - radius,
        "terrain_relief_m": _flat((x, y + turn), radius),
    }


def _wheel_path(before, after):
    """Bound each crossing continuously. The support elevation required
    by a wheel is the max over its contact envelope of surface height
    less local tread z. The deck, wedge and ground form a continuous,
    nonincreasing graph. Each wheel elevation therefore remains between
    the endpoint elevations. Independent droop up to one deck thickness
    permits a level vehicle. Actuation and traction remain assumptions.
    """
    deck = before["fr-lift-floor", 0][0]
    toe = before["fr-toe", 0][0]
    high = deck[:, 2].max()
    if (
        abs(deck[:, 0].max() - toe[:, 0].min()) > EPS
        or abs(toe[:, 2].max() - high) > EPS
        or abs(toe[:, 2].min()) > EPS
        or np.any(abs(toe[toe[:, 2] > EPS, 0] - toe[:, 0].min()) > EPS)
    ):
        raise ValueError("discontinuous platform transition")
    wheels = [
        k
        for k in before
        if k[0] in ("fr-caster", "fr-bogie", "fr-rover-tire")
        and not np.array_equal(before[k][0], after[k][0])
    ]
    (wheel,) = wheels
    a, b = before[wheel][0], after[wheel][0]
    if (
        abs(a[:, 2].min() - high) > EPS
        or abs(b[:, 2].min()) > EPS
        or abs(a[:, 1] - b[:, 1]).max() > EPS
    ):
        raise ValueError("runout must start supported and end on terrain")
    return min(
        a[:, 0].min() - deck[:, 0].min(),
        deck[:, 0].max() - a[:, 0].max(),
        min(deck[:, 1].max(), toe[:, 1].max()) - a[:, 1].max(),
        a[:, 1].min() - max(deck[:, 1].min(), toe[:, 1].min()),
        b[:, 0].min() - toe[:, 0].max(),
    )


def _freight_access(y):
    hits, metrics = {}, {}
    previous = None
    strokes = 0
    runouts = {}
    for stage, pose in freight.route():
        parts, _ = freight.configuration(pose)
        current = _cargo_pose(parts)
        if stage == "clear":
            metrics["rover"] = _rover(current, pose, y)
        if stage == "landed":
            shut = {k: mesh for k, mesh in current.items() if k[0] == "fr-shutter"}
        if stage == "unloading":
            blocked = _sweep(previous | shut, current | shut)
            metrics["closed_shutter_blocks_lift"] = [
                "fr-lift-floor",
                "fr-shutter",
            ] in blocked
        if previous is not None:
            runout = stage == "clear" or stage.endswith("-off")
            if runout:
                runouts[stage] = _wheel_path(previous, current)
            if conflict := _sweep(previous, current, runout):
                hits[stage] = conflict
            strokes += 1
        previous = current
    return dict(
        strokes=strokes,
        conflicts=hits,
        wheel_crossings=len(runouts),
        runout_margin_m=min(runouts.values()),
        **metrics,
    )


def report():
    """JSON ledger for both landers. Preserve negative bounds as findings."""
    from .heavy import SURFACE_Y

    out = {
        "plume_half_angle_deg": PLUME_DEG,
        "limits": [
            "First contact with the disposable base is a hazard, even after hard-body clearance.",
            "Ejection thrust, aerodynamic recontact and folding dynamics are separate gates.",
            "Prepared terrain, rigid supports and coordinated independent wheel travel assumed.",
            "Medical envelope covers a single litter transfer within the existing crew count.",
        ],
    }
    for vehicle, builder, y, drop, pad, bell in (
        ("crew", crew, SURFACE_Y, 2.20, "cr-pad", "cr-down-bell"),
        ("freight", freight, -SURFACE_Y, 1.80, "fr-shoes", "fr-bell"),
    ):
        entry, dims = builder.build("entry")
        bare = [p for p in entry if p.key not in dims["entry_keys"]]
        landed, ground = builder.build("landed")
        out[vehicle] = {
            "packed_clearance_m": _shield(*builder.build("docked"), drop)[
                "clearance_bound_m"
            ],
            "release": _shield(entry, dims, drop),
            "descent": _engine(bare, dims["descent"], bell),
            "touchdown": _touchdown(landed, ground, pad, y),
            "access": _crew_access() if vehicle == "crew" else _freight_access(y),
        }
    # Start from the actual ascent scene and undo only the display rise.
    parts, dims = crew.build("ascent")
    stage = dims["ascent"]
    low = min(z for p in parts if p.key == "cr-up-bell" for _, _, z, _ in p.places)
    launch = [
        replace(p, places=[(x, y, z - low, a) for x, y, z, a in p.places])
        if p.key in stage["keys"]
        else p
        for p in parts
    ]
    motor = _engine(launch, stage, "cr-up-bell")
    out["crew"].update(ascent=motor, separation=_separation(launch, dims, motor, low))
    return out


if __name__ == "__main__":
    print(json.dumps(report(), allow_nan=False, indent=2))
