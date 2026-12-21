"""Static interference audit in model coordinates (metres), independent of rendering.

    python -m shipyard.heavy_intersections --vehicle crew --state docked
    python -m shipyard.heavy_intersections --vehicle shroud --state parting
    python -m shipyard.heavy_intersections --out intersections.json

Audit each placed, connected solid, including repeats and members of S.merge.
A hollow solid retains its interior voids. Use 64-bit Boolean intersections
because facet contact is common and some parts are thin at z ≈ 300 m. AABB
overlap is only a candidate, including for one body fully inside another.

The additional edge-ray pass detects transverse self-crossings within a shell.
It does not certify coplanar or tangential self-contact. Placement checks are
for discrete states. See heavy_motion for swept paths and engine keepouts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path

import manifold3d as m
import numpy as np

from . import solids as S

VOLUME_M3 = 1e-10  # report penetration above 0.1 mm³
CONTACT_M = 1e-8  # signed volume below threshold and minimum gap ≤ 10 nm


def _digest(vertices, triangles):
    h = hashlib.blake2b(digest_size=16)
    h.update(len(vertices).to_bytes(8, "little"))
    h.update(vertices)
    h.update(triangles)
    return h.digest()


def _crossing(solid, mesh):
    # Each edge runs in opposite directions on its two incident faces.
    vertices, faces = mesh.vert_properties, mesh.tri_verts
    edges = np.concatenate((faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]))
    for a, b in vertices[edges[edges[:, 0] < edges[:, 1]]].tolist():
        for hit in solid.ray_cast(a, b):
            if 1e-7 < hit.distance < 1 - 1e-7:
                return hit.position
    return None


def _components(vertices, faces):
    if not len(faces) or not np.isfinite(vertices).all() or faces.max() >= len(vertices):
        raise ValueError("empty mesh, non-finite vertex or invalid index")
    a, b, c = vertices[faces].transpose(1, 0, 2)
    if np.any(np.all(np.cross(b - a, c - a) == 0.0, axis=1)):
        raise ValueError("collapsed triangle")
    mesh = m.Manifold(m.Mesh64(vertices, faces))
    pieces = []
    for shell in mesh.decompose():  # preserves negative inner boundaries as cavities
        volume = shell.volume()
        if not math.isfinite(volume) or volume <= 0:
            raise ValueError("non-finite or non-positive component volume")
        data = shell.to_mesh64()
        bad = _crossing(shell, data)
        if bad is not None:
            raise ValueError(f"edge passes through its own shell near local {bad}")
        pieces.append((_digest(data.vert_properties, data.tri_verts), shell))
    if not pieces:
        raise ValueError("no closed solid")
    return pieces


@dataclass
class _Body:
    key: str
    copy: int
    shell: int
    place: tuple
    digest: bytes
    solid: m.Manifold

    def bounds(self):
        x, y, z, turn = self.place
        body = self.solid.rotate((0, 0, turn)) if turn else self.solid
        return np.reshape(body.bounding_box(), (2, 3)) + (x, y, z)

    def pose(self):
        return self.key, self.copy, self.place, self.digest

    def world(self):
        x, y, z, turn = self.place
        return self.solid.rotate((0, 0, turn)).translate((x, y, z))


def _pairs(bounds):
    """Sweep the axis with fewest interval pairs, prune on the other two."""
    lower, upper = bounds[:, 0], bounds[:, 1] + CONTACT_M
    choices = []
    for axis in range(3):
        order = np.argsort(lower[:, axis])
        end = np.searchsorted(lower[order, axis], upper[order, axis], side="right")
        choices.append((end.sum(), order, end))
    _, order, end = min(choices, key=lambda row: row[0])
    lo, hi = lower[order].T, upper[order].T
    for k, i in enumerate(order):
        s = slice(k + 1, end[k])
        nearby = (
            (lo[0, s] <= hi[0, k])
            & (hi[0, s] >= lo[0, k])
            & (lo[1, s] <= hi[1, k])
            & (hi[1, s] >= lo[1, k])
            & (lo[2, s] <= hi[2, k])
            & (hi[2, s] >= lo[2, k])
        )
        for j in order[s][nearby]:
            yield (i, j) if i < j else (j, i)


def _turn(point, degrees):
    x, y, z = point
    if not degrees:
        return x, y, z
    a = math.radians(degrees)
    c, s = math.cos(a), math.sin(a)
    return c * x - s * y, s * x + c * y, z


def _relative(a, b):
    if a == b:
        return 0.0, 0.0, 0.0, 0.0
    x, y, z, turn = a
    dx, dy, dz = _turn((b[0] - x, b[1] - y, b[2] - z), -turn)
    return dx, dy, dz, (b[3] - turn) % 360


def _measure(a, b, relative):
    if relative[3]:
        b = b.rotate((0, 0, relative[3]))
    if any(relative[:3]):
        b = b.translate(relative[:3])
    overlap = a ^ b
    volume = overlap.volume()
    if not math.isfinite(volume) or volume < -VOLUME_M3:
        raise ValueError(f"invalid Boolean volume {volume}")
    if volume > VOLUME_M3:
        mesh = overlap.to_mesh64()
        v = mesh.vert_properties
        # Local origin also limits cancellation in a thin overlap's centroid.
        center = v[0] + S.centroid((v - v[0], mesh.tri_verts))
        if not np.isfinite(center).all():
            raise ValueError("invalid centroid")
        return volume, tuple(center.tolist())
    if not overlap.is_empty() or a.min_gap(b, 2 * CONTACT_M) <= CONTACT_M:
        return 0.0, None
    return None


def _vehicle(key):
    if key.startswith(("sg-crew-", "sg-freight-")):
        return key.split("-", 2)[1] + " shroud"
    prefix = key.partition("-")[0]
    return prefix if prefix in {"cr", "fr", "site", "sg"} else "carrier"


class Auditor:
    """Share validation and relative-pose Boolean results across mission states."""

    def __init__(self):
        self._parts = {}
        self._pairs = {}
        self._baseline = {}
        self._original = defaultdict(list)

    def _inherited(self, a, b, ab, bb, baseline):
        # Identical placed geometry is by far the commonest case. For recut
        # panels, welded ring courses or shortened ladders, prove that the
        # current overlap lies inside the old one, in world coordinates.
        identity = tuple(sorted((a.pose(), b.pose())))
        if not baseline and identity in self._baseline:
            return self._baseline[identity]
        pair = tuple(sorted((a.key, b.key)))
        low, high = np.maximum(ab[0], bb[0]), np.minimum(ab[1], bb[1])
        if baseline:
            self._original[pair].append((a, b, low, high))
            self._baseline[identity] = True
            return True
        remaining = None
        for x, y, lo, hi in self._original.get(pair, ()):
            if (lo >= high).any() or (hi <= low).any():
                continue
            if remaining is None:
                remaining = a.world() ^ b.world()
            remaining -= x.world() ^ y.world()
            if abs(remaining.volume()) <= VOLUME_M3:
                self._baseline[identity] = True
                return True
        self._baseline[identity] = False
        return False

    def _bodies(self, parts, invalid):
        for p in parts:
            v = np.ascontiguousarray(p.mesh[0], dtype=np.float64)
            f = np.ascontiguousarray(p.mesh[1], dtype=np.uint64)
            code = _digest(v, f)
            if code not in self._parts:
                try:
                    self._parts[code] = _components(v, f)
                except (ValueError, m.ManifoldError) as err:
                    invalid.append({"a": p.key, "error": str(err)})
                    continue
            for i, pose in enumerate(p.places):
                if len(pose) != 4 or not np.isfinite(pose).all():
                    invalid.append({"a": p.key, "copy_a": i, "error": "invalid placement"})
                    continue
                for j, (digest, shell) in enumerate(self._parts[code]):
                    yield _Body(p.key, i, j, tuple(map(float, pose)), digest, shell)

    def audit(self, parts, *, baseline=False, shroud_only=False):
        """Check every solid. Optionally restrict pair tests to those involving a shroud."""
        if baseline:
            self._baseline.clear()
            self._original.clear()
        invalid, overlaps = [], []
        parts = list(parts)
        bodies = list(self._bodies(parts, invalid))
        bounds = np.array([b.bounds() for b in bodies])
        candidates = cached = contacts = 0
        interfaces = Counter()
        for i, j in _pairs(bounds) if bodies else ():
            a, b = bodies[i], bodies[j]
            if shroud_only and not (a.key.startswith("sg-") or b.key.startswith("sg-")):
                continue
            candidates += 1
            rel = _relative(a.place, b.place)
            key = (a.digest, b.digest, rel)
            if key in self._pairs:
                cached += 1
            else:
                try:
                    self._pairs[key] = _measure(a.solid, b.solid, rel)
                except (ValueError, m.ManifoldError) as err:
                    invalid.append(
                        {
                            "a": a.key,
                            "b": b.key,
                            "copy_a": a.copy,
                            "copy_b": b.copy,
                            "shell_a": a.shell,
                            "shell_b": b.shell,
                            "error": str(err),
                        }
                    )
                    continue
            outcome = self._pairs[key]
            if outcome is None:
                continue
            volume, center = outcome
            if center is None:
                contacts += 1
                if _vehicle(a.key) != _vehicle(b.key):
                    interfaces[tuple(sorted((a.key, b.key)))] += 1
                continue
            try:
                inherited = self._inherited(a, b, bounds[i], bounds[j], baseline)
            except m.ManifoldError as err:
                inherited = False
                invalid.append({"a": a.key, "b": b.key, "error": f"baseline subtraction: {err}"})
            xyz = [x + y for x, y in zip(a.place, _turn(center, a.place[3]))]
            overlaps.append(
                {
                    "a": a.key,
                    "b": b.key,
                    "copy_a": a.copy,
                    "copy_b": b.copy,
                    "shell_a": a.shell,
                    "shell_b": b.shell,
                    "m3": volume,
                    "xyz_m": xyz,
                    "inherited": inherited,
                }
            )
        overlaps.sort(key=lambda hit: (hit["inherited"], -hit["m3"], hit["copy_a"], hit["copy_b"]))
        return {
            "parts": len(parts),
            "placements": sum(len(p.places) for p in parts),
            "shells": len(bodies),
            "candidates": candidates,
            "cached": cached,
            "contacts": contacts,
            "invalid": invalid,
            "overlaps": overlaps,
            "interface_contacts": [{"a": a, "b": b, "count": n} for (a, b), n in sorted(interfaces.items())],
            "new": sum(not hit["inherited"] for hit in overlaps),
        }


def audit(parts):
    """One-shot audit. Use an Auditor for a sequence of related scenes."""
    return Auditor().audit(parts)


def _shroud_neighborhood(parts):
    """Keep all parts whose axial span can touch either shield, including apertures.

    Every placement rotates around z. The assembly already flips the docked
    lander vertices, so z extrema require only the per-copy translations.
    """
    spans = []
    for p in parts:
        z = p.mesh[0][:, 2]
        offsets = [pose[2] for pose in p.places]
        spans.append((p, z.min() + min(offsets), z.max() + max(offsets)))
    shields = [(lo, hi) for p, lo, hi in spans if p.key.startswith("sg-")]
    if not shields:
        raise ValueError("no surrounding shield present in this state")
    lower = min(lo for lo, _ in shields) - CONTACT_M
    upper = max(hi for _, hi in shields) + CONTACT_M
    return [p for p, lo, hi in spans if lo <= upper and hi >= lower]


def _summary(auditor, parts, *, baseline=False, shroud_only=False):
    # The original includes a mutually exclusive, zero-mass stowed port pose.
    # Check all the physical parts, including parked hardware and the ground.
    references = [p.key for p in parts if not p.shown and p.mass_kg == 0.0]
    physical = [p for p in parts if p.key not in references]
    if shroud_only:
        physical = _shroud_neighborhood(physical)
    data = auditor.audit(physical, baseline=baseline, shroud_only=shroud_only)
    data["shroud_placements"] = sum(len(p.places) for p in physical if p.key.startswith("sg-"))
    current, inherited = [], {}
    for hit in data["overlaps"]:
        if not hit["inherited"]:
            current.append(hit)
            continue
        # Sorted by descending volume, so retain the largest example for each
        # key pair. Enumerating tens of thousands of unchanged joints for every
        # state would swamp the new findings. audit() retains the full detail.
        pair = tuple(sorted((hit["a"], hit["b"])))
        row = inherited.setdefault(pair, {"count": 0, "largest": hit})
        row["count"] += 1
    data.update(
        references=references,
        inherited=len(data["overlaps"]) - len(current),
        inherited_pairs=list(inherited.values()),
        overlaps=current,
    )
    return data


def _scenes(vehicle):
    from . import heavy

    if vehicle == "assembly":
        return heavy.STATES, heavy.assembly
    if vehicle == "shroud":
        return heavy.ORBIT, heavy.assembly
    if vehicle == "carrier":

        def carrier(state):
            parts, dims = heavy.assembly(state)
            return [p for p in parts if not p.key.startswith(("cr-", "fr-"))], dims

        return heavy.ORBIT, carrier
    model = getattr(heavy, vehicle)
    phases = dict.fromkeys(phase for scene in heavy.STATES.values() if (phase := getattr(scene, vehicle)))
    if vehicle == "freight":
        phases.update(dict.fromkeys(name for name, _ in model.route()))
    return phases, model.build


def report(vehicle="assembly", states=None):
    """JSON-ready report with new overlaps in full and inherited groups summarized."""
    auditor = Auditor()
    result = {
        "vehicle": vehicle,
        "volume_threshold_m3": VOLUME_M3,
        "contact_tolerance_m": CONTACT_M,
        "states": {},
        "method": "Mesh64, transverse edge rays, connected components, "
        "AABB sweep and Boolean volume. Inherited means the same pair of part keys "
        "has identical placed components or its overlap is contained within the "
        "original Drover overlap. Positions are volume centroids in model metres.",
    }
    if vehicle in ("assembly", "drover", "carrier"):
        from . import drover

        result["baseline"] = _summary(auditor, drover.ship()[0], baseline=True)
        if vehicle == "drover":
            return result
    phases, build = _scenes(vehicle)
    for state in states or phases:
        result["states"][state] = _summary(auditor, build(state)[0], shroud_only=vehicle == "shroud")
    if vehicle == "assembly" and not states:
        # Include every equipment and consumables move, even between the
        # displayed mission poses. These extra rows are freight-local.
        from . import heavy_freight

        result["freight_waypoints"] = {
            name: _summary(auditor, heavy_freight.build(name)[0]) for name, _ in heavy_freight.route()
        }
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument(
        "--vehicle",
        default="assembly",
        choices=("assembly", "drover", "carrier", "crew", "freight", "shroud"),
    )
    parser.add_argument(
        "--state",
        action="append",
        help="mission key or vehicle phase, repeatable, default all",
    )
    parser.add_argument("--out", type=Path, help="JSON destination, defaults to stdout")
    args = parser.parse_args()
    if args.state and args.vehicle == "drover":
        parser.error("Drover has only its baseline configuration")
    if args.state:
        choices, _ = _scenes(args.vehicle)
        if any(key not in choices for key in args.state):
            parser.error(f"choose a state from {', '.join(choices)}")
    data = report(args.vehicle, args.state)
    payload = json.dumps(data, indent=2, allow_nan=False)
    if args.out:
        args.out.write_text(payload + "\n", encoding="utf-8")
    else:
        print(payload)
    results = dict(data["states"])
    if "baseline" in data:
        results["baseline"] = data["baseline"]
    if route := data.get("freight_waypoints"):
        failed = {k: v for k, v in route.items() if v["invalid"] or v["new"]}
        print(
            f"Freight route  {len(route)} waypoints, {len(failed)} failing",
            file=sys.stderr,
        )
        results.update(failed)
    for name, row in results.items():
        print(
            f"{name:16} {row['shells']:6} solids {len(row['invalid']):4} invalid "
            f"{row['contacts']:6} contacts {row['inherited']:6} inherited {row['new']:4} new",
            file=sys.stderr,
        )
    return int(any(row["invalid"] or row["new"] for row in results.values()))


if __name__ == "__main__":
    sys.exit(main())
