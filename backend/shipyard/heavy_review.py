"""Produce traceable engineering ledgers from the same assemblies the inspector uses.

python -m shipyard.heavy_review --out /path/to/review
python -m shipyard.heavy_review --baseline --out /path/to/baseline
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import manifold3d as md
import numpy as np

from . import drover, starship
from . import solids as S
from .parts import placed


def _native(x):
    if isinstance(x, (np.ndarray, np.generic)):
        return x.tolist()
    if isinstance(x, (set, frozenset)):
        return sorted(x)
    raise TypeError(type(x).__name__)


def _json(path, data):
    path.write_text(json.dumps(data, default=_native, allow_nan=False, indent=2) + "\n", encoding="utf-8")


def _csv(path, rows):
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def _part(p):
    return {
        "key": p.key,
        "label": p.label,
        "group": p.group,
        "material": p.material,
        "basis": "allocation" if p.mass_kg is not None else "density × volume",
        "tag": p.tag,
        "copies": len(p.places),
        "shown": p.shown,
        "volume_m3": S.volume(p.mesh) * len(p.places),
        "mass_kg": p.total_kg,
        "triangles": len(p.mesh[1]) * len(p.places),
    }


def _counts(parts):
    return {
        "keys": len(parts),
        "placements": sum(len(p.places) for p in parts if p.shown),
        "placed_triangles": sum(len(p.mesh[1]) * len(p.places) for p in parts if p.shown),
        "mass_kg": sum(p.total_kg for p in parts),
    }


def _baseline(out):
    p, d = drover.ship()
    _csv(out / "parts.csv", [_part(x) for x in p])
    _json(
        out / "baseline.json",
        dict(dimensions=d, summary=drover.summary(), cutoff_m=d["z_crew"] + starship.Z_NOSE, **_counts(p)),
    )


def _cylinder_hits(parts, y, start, end, radius):
    """Conservative straight cylindrical crew envelope, circumscribed 96-gon.

    AABB filtering precedes solid intersection. Include walls enclosing the whole cylinder.
    Faces touching at a single plane have zero volume.
    """
    r = radius / np.cos(np.pi / 96)
    probe = md.Manifold.cylinder(end - start, r, quality=96).translate((0, y, start))
    hits = {}
    for p in parts:
        if not p.shown:
            continue
        for v, f in placed(p):
            if np.any(v.max(0) <= (-r, y - r, start)) or np.any(v.min(0) >= (r, y + r, end)):
                continue
            solid = md.Manifold(
                md.Mesh64(np.ascontiguousarray(v, dtype=np.float64), np.ascontiguousarray(f, dtype=np.uint64))
            )
            volume = (probe ^ solid).volume()
            if abs(volume) > 1e-9:
                hits[p.key] = hits.get(p.key, 0.0) + volume
    return hits


def approach():
    """Evaluate the continuous centered path and its reverse without sampling the translation.

    Each probe encloses its entire moving craft through the end of the open sleeve.
    Positive controls repeat the same test with the nose doors closed. The opposite
    vehicle remains installed throughout departure. Off-axis docking tolerance and capture dynamics are separate gates.
    """
    from . import heavy as h

    fixed, base = h.assembly("empty")
    z = base["port_z"]
    radii, paths = {}, {}
    for state, gate, prefix, side in (
        ("crew", "release-crew", "cr-", 1),
        ("freight", "release-freight", "fr-", -1),
        ("redocked", "recover", "cr-", 1),
    ):
        parts, _ = h.assembly(gate)
        mobile = [p for p in parts if p.key.startswith(prefix)]
        static = [p for p in parts if not p.key.startswith(prefix)]
        y = side * drover.Y_PAIR
        vertices = np.vstack([v for p in mobile if p.shown for v, _ in placed(p)])
        radii[state] = float(np.hypot(vertices[:, 0], vertices[:, 1] - y).max())
        forward = h.bounds(static)[1][2]
        path = {
            "radius_m": radii[state],
            "protected_path_m": float(forward - z),
            "blocked_path_m3": _cylinder_hits(static, y, z, forward + 1, radii[state]),
            "closed_obstructions_m3": _cylinder_hits(
                [p for p in h.assembly("both")[0] if p.key.startswith("sg-")], y, z, forward + 1, radii[state]
            ),
            "docking_gap_m": float(vertices[:, 2].min() - z),
        }
        # Bore runs from inside the carrier through the shoulder shields, pressure doors,
        # both mating collars, the lander's roof and half a metre into the passenger cabin.
        if side > 0:
            path["blocked_transfer_m3"] = _cylinder_hits(parts, y, base["stores_z"][1], z + 1.05, 0.78)
        paths[state] = path
    return {
        "paths": paths,
        "opposite_clearance_m": 2 * drover.Y_PAIR - radii["freight"] - max(radii["crew"], radii["redocked"]),
        "closed_bores_m3": {
            name: _cylinder_hits(fixed, side * drover.Y_PAIR, base["stores_z"][1], z, 0.78)
            for name, side in (("living", 1), ("working", -1))
        },
        "assumption": "Axial translation, covers locked in the commanded pose. No tilt, offset or plume credit.",
    }


def _result(out):
    from . import heavy as h
    from . import heavy_coverage, heavy_dispatch, heavy_flight, heavy_motion

    original, _ = drover.ship()
    parts, dims = h.ship()
    _csv(out / "parts.csv", [_part(p) for p in parts])
    old = {p.key: p.total_kg for p in original}
    new = {p.key: p.total_kg for p in parts}
    changes = [
        {
            "key": k,
            "original_kg": old.get(k, 0.0),
            "redesign_kg": new.get(k, 0.0),
            "change_kg": new.get(k, 0.0) - old.get(k, 0.0),
        }
        for k in sorted(old.keys() | new.keys())
    ]
    _csv(out / "mass-changes.csv", changes)
    rows = []
    for state, m in h.STATES.items():
        scene, d = h.assembly(state)
        hardware = [p for p in scene if p.group != "site"]
        lo, hi = d["bounds_m"]
        rows.append(
            dict(
                state=state,
                frame="nozzle" if m.carrier else "vehicle",
                **_counts(hardware),
                xmin=lo[0],
                xmax=hi[0],
                ymin=lo[1],
                ymax=hi[1],
                zmin=lo[2],
                zmax=hi[2],
                span_z_m=d["length"],
                com_xyz_m=h._centroid(hardware).round(6).tolist(),
            )
        )
    _csv(out / "configurations.csv", rows)
    _json(
        out / "manifest.json",
        dict(
            dimensions=dims,
            summary=h.summary(),
            states=rows,
            **h.viewer_data(),
            figures=h.FIG,
            parts=[_part(p) for p in h.viewer_parts()],
        ),
    )
    _json(out / "approach.json", approach())
    _json(out / "handling.json", h.freight.handling_report())
    for name, model in (
        ("carrier", h.carrier),
        ("flight", heavy_flight),
        ("motion", heavy_motion),
        ("coverage", heavy_coverage),
        ("dispatch", heavy_dispatch),
    ):
        _json(out / f"{name}.json", model.report())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    (_baseline if args.baseline else _result)(args.out)


if __name__ == "__main__":
    main()
