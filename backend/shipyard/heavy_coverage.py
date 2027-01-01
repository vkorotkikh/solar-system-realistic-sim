"""Independent line-of-sight and opening checks for the two retained shrouds.

Run `python -m shipyard.heavy_coverage`. In berth coordinates the lander's feet
face +z. Cast backwards from points on physical meshes towards the incoming
direction, ignoring intervening vehicle structure. Only protective sheets
on the *same* berth count. This is a geometric sample of coverage. No ballistic
limit, environmental probability or tolerance to damaged seams is inferred.
"""

from __future__ import annotations

import json
from functools import cache

import manifold3d as md
import numpy as np

from . import drover
from . import heavy_motion as motion
from . import solids as S
from .parts import placed

ANGLES = (15, 30, 45, 60, 75, 85, 89.9, 90)
AZIMUTHS = 24
CLEAR_RADIUS = 5.50
EPS = 1e-8


def _solid(meshes):
    v, f = S.merge(meshes)
    body = md.Manifold(md.Mesh64(np.ascontiguousarray(v), np.ascontiguousarray(f, dtype=np.uint64)))
    if body.num_tri() == 0 or body.volume() <= 0:
        raise ValueError("Empty or invalid protection mesh")
    return body


def _rays(armor, points, offsets):
    """A grazing point alone is insufficient. Require a material chord.
    Distances are fractions of the ray segment, crossings +1 in and -1 out.
    Keep a small witness list in berth coordinates for reproducible misses.
    """
    count = missed = 0
    witnesses = []
    starts = points.tolist()
    minimum = np.inf
    for delta in offsets:
        length = float(np.linalg.norm(delta))
        count += len(points)
        for a, b in zip(starts, (points + delta).tolist()):
            hits = armor.ray_cast(a, b)
            chord = -length * sum(hit.crossing * hit.distance for hit in hits)
            if chord <= EPS:
                missed += 1
                if len(witnesses) < 5:
                    witnesses.append({"from_m": a, "offset_m": delta.tolist()})
            minimum = min(minimum, chord)
    return {"rays": count, "missed": missed, "examples": witnesses, "min_chord_m": max(0.0, minimum)}


def _directions():
    az = np.arange(AZIMUTHS) * 2 * np.pi / AZIMUTHS
    tilt = np.radians(ANGLES)[:, None]
    x = np.sin(tilt) * np.cos(az)
    y = np.sin(tilt) * np.sin(az)
    z = np.broadcast_to(np.cos(tilt), x.shape)
    return 25 * np.column_stack((x.ravel(), y.ravel(), z.ravel()))


def _seams(closed):
    """Probe exact centre seams and either side at a 1 µm offset.
    Shoot down the diameter and directly through the door perimeter.
    """
    stops = {k: round(float(v[:, 0].max()), 9) for (k, _), (v, _) in closed.items() if "-door-left-" in k}
    edges = sorted(set(stops.values()))
    if len({x for k, x in stops.items() if k.endswith(("-outer", "-cloth", "-inner"))}) != 3:
        raise ValueError("Door seams are no longer staggered")
    seam = [(x + dx, y, 0.01) for x in edges for dx in (-1.0e-6, 0.0, 1.0e-6) for y in np.linspace(-5.4, 5.4, 65)]
    a = np.arange(512) * 2 * np.pi / 512
    return np.vstack(
        [seam, np.column_stack((CLEAR_RADIUS * np.cos(a), CLEAR_RADIUS * np.sin(a), np.full_like(a, 0.01)))]
    )


def _corner(closed, vertices):
    """Aim from a real forward extremity to either side of the sleeve lip.
    A grazing hit may bypass the bumper and cloth yet still hit the liner.
    Count material types independently to make this visible in the ledger.
    """
    layers = {
        name: _solid([m for (k, _), m in closed.items() if k.endswith("-" + name)])
        for name in ("inner", "cloth", "outer")
    }
    v = next(v for (key, _), (v, f) in closed.items() if key.endswith("-side-inner"))
    start = vertices[vertices[:, 2].argmax()]
    z, inner = v[:, 2].max(), motion._radius(v).min()
    webs = _solid([m for (k, _), m in closed.items() if k.endswith("-rim")])
    count = missed = web_crossings = 0
    single = {name: 0 for name in layers}
    examples = []
    for r in (inner - 0.003, inner, inner + 0.003):
        for dz in (-0.001, 0.001):
            for angle in np.arange(256) * np.pi / 128:
                aim = np.array([r * np.cos(angle), r * np.sin(angle), z + dz])
                end = start + (aim - start) * 25.0 / np.linalg.norm(aim - start)
                paths = [
                    name
                    for name, panel in layers.items()
                    if -sum(h.crossing * h.distance for h in panel.ray_cast(start, end)) > EPS
                ]
                count += 1
                missed += int(not paths)
                if len(paths) == 1:
                    single[paths[0]] += 1
                    if -sum(h.crossing * h.distance for h in webs.ray_cast(start, end)) > EPS:
                        web_crossings += 1
                        paths.append("rim")
                if len(paths) <= 1 or "rim" in paths:
                    examples.append({"from_m": start.tolist(), "through_m": aim.tolist(), "layers": paths})
    return {
        "rays": count,
        "missed": missed,
        "single_sheet_before_webs": single,
        "also_crossing_rim": web_crossings,
        "single_sheet_after_webs": sum(single.values()) - web_crossings,
        "examples": sorted(examples, key=lambda ex: len(ex["layers"]))[:2],
        "limit": "Grazing paths at the sleeve lip can bypass both bumper and cloth. Full stack protection is unproven.",
    }


def _coverage(closed, targets, aft):
    layers = ("outer", "cloth", "inner")
    panels = [mesh for (key, _), mesh in closed.items() if key.endswith(layers)]
    armor = _solid(panels)
    vertices = np.vstack(targets)
    # Keep actual, possibly eccentric, landing feet, antennae and clevises.
    # For each placement use its foremost vertex and its widest vertex.
    samples = np.vstack([v[[v[:, 2].argmax(), motion._radius(v).argmax()]] for v in targets])
    axial = np.array([[0.0, 0.0, 25.0]])
    # Rear annulus straddles the joint between the original carrier face
    # and the new skirt. The central transfer passage is internal to the
    # pressure vessel and deliberately omitted from this outward-facing test.
    r, a = np.meshgrid(np.linspace(1.05, CLEAR_RADIUS, 49), np.arange(256) * 2 * np.pi / 256)
    back = np.column_stack(((r * np.cos(a)).ravel(), (r * np.sin(a)).ravel(), np.full(r.size, 0.01)))
    return {
        "placements": len(targets),
        "head_on": _rays(armor, vertices, axial),
        "oblique_and_side": _rays(armor, samples, _directions()),
        "seams_and_rim": _rays(armor, _seams(closed), axial),
        "corner": _corner(closed, vertices),
        "aft_annulus": _rays(_solid(panels + aft), back, -axial),
    }


def _berth(parts, name, offset):
    out = {}
    for p in parts:
        if p.key.startswith("sg-" + name + "-"):
            for i, (v, f) in enumerate(placed(p)):
                out[p.key, i] = v - offset, f
    if not out:
        raise ValueError(f"No shroud for {name}")
    return out


def _opening(closed, half, opened, other, own, targets):
    """Establish the commanded relative trajectories and bound *all* poses.

    Each leaf translates in x only. Its y extent cannot intersect the other
    berth at any combination of strokes. Its axial distance to the lander
    is constant. The remaining swept checks include runners and rails.
    """
    if not all(p.keys() == closed.keys() for p in (half, opened, other, own)):
        raise ValueError("Part set changed while opening")
    strokes = []
    moving_low = np.inf
    for k, (v, f) in closed.items():
        delta = opened[k][0][0] - v[0]
        if np.max(abs(delta[1:])) > EPS:
            raise ValueError(f"Off-axis door {k}")
        for position, t in ((opened, 1.0), (half, 0.5), (other, 0.0), (own, 1.0)):
            w, g = position[k]
            if not np.array_equal(f, g) or np.max(abs(w - v - t * delta)) > EPS:
                raise ValueError(f"Coupled or non-translating panel {k}")
        if abs(delta[0]) > EPS:
            strokes.append(round(float(delta[0]), 9))
            moving_low = min(moving_low, v[:, 2].min())
    if not strokes:
        raise ValueError("All doors fixed")
    # Faces entering z>0 define the radius available throughout extraction.
    # Measure to triangle interiors, including chords between polygon vertices.
    tri = motion._triangles(opened.values())
    available = motion._near(tri[tri[:, :, 2].max(1) > EPS]).min()
    radius = max(motion._radius(v).max() for v in targets)
    rails = next(v for (k, _), (v, _) in opened.items() if k.endswith("-rails"))
    drives = next(v for (k, _), (v, _) in opened.items() if k.endswith("-drives"))
    shoe_extent = max(abs(v[:, 0]).max() for (k, _), (v, _) in opened.items() if k.endswith("-bogies"))
    # The channels have the same section along their full travel.
    if np.ptp(abs(rails[:, 0])) > EPS:
        raise ValueError("Expected continuous rail extrusion")

    return {
        "stroke_m": sorted(set(strokes)),
        "moving_placements": len(strokes),
        "rail_overrun_margin_m": abs(rails[:, 0]).min() - shoe_extent,
        "drive_stop_margin_m": abs(drives[:, 0]).min() - shoe_extent,
        "swept_conflicts": motion._sweep(closed, opened),
        "centre_plane_gap_m": drover.Y_PAIR - abs(tri[:, :, 1]).max(),
        "forward_gap_m": moving_low - max(v[:, 2].max() for v in targets),
        "open_radius_m": available,
        "vehicle_radius_m": radius,
        "axial_path_margin_m": available - radius,
        "corridor_margin_m": available - CLEAR_RADIUS,
    }


@cache
def report():
    """Geometry from the docked assembly, including its actual vehicle rotations."""
    from .heavy import assembly

    parts, dims = assembly("both")
    z = dims["port_z"]
    poses = [assembly(state)[0] for state in ("both", "parting", "exposed", "release-crew", "release-freight")]
    out = {
        "polar_deg": ANGLES,
        "azimuth_count": AZIMUTHS,
        "required_radius_m": CLEAR_RADIUS,
        "rays": 0,
        "missed": 0,
        "limit": "Sampled geometric interception only. No ballistic, joint tolerance or impact rating.",
    }
    for name, prefix, side in (("crew", "cr-", 1), ("freight", "fr-", -1)):
        offset = np.array([0.0, side * drover.Y_PAIR, z])
        targets = [v - offset for p in parts if p.key.startswith(prefix) for v, _ in placed(p)]
        aft = [
            (v - offset, f)
            for p in parts
            if p.key in ("ca-bumper", "ca-backing", "ca-cloth", "ca-poly")
            for v, f in placed(p)
            if v[:, 1].mean() * side > 0
        ]
        closed, half, opened, crew, freight = [_berth(p, name, offset) for p in poses]
        other, own = (freight, crew) if side == 1 else (crew, freight)
        data = _coverage(closed, targets, aft)
        for group in ("head_on", "oblique_and_side", "seams_and_rim", "aft_annulus", "corner"):
            for metric in ("rays", "missed"):
                out[metric] += data[group][metric]
        data["opening"] = _opening(closed, half, opened, other, own, targets)
        out[name] = data
    return out


if __name__ == "__main__":
    print(json.dumps(report(), allow_nan=False, indent=2))
