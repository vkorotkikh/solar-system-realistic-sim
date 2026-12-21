"""Physical interfaces of the autonomous rover with its lift and the terrain."""

from dataclasses import replace
from math import atan, atan2, cos, pi, sin, tan

import numpy as np
import pytest

from shipyard import heavy_freight as freight
from shipyard import heavy_rover as rover
from shipyard import solids as S
from shipyard.heavy_intersections import audit
from shipyard.parts import MATERIALS, TAGS, placed


def test_manifest_and_shells_fit_the_rover_cradle():
    parts = rover.parts()
    assert len({p.key for p in parts}) == len(parts)
    assert sum(p.total_kg for p in parts) == freight.ROVER_KG == 5000
    for p in parts:
        assert p.key.startswith("fr-rover-") and p.group == "fr-rover"
        assert p.places == [(0.0, 0.0, 0.0, 0.0)]
        assert p.material in MATERIALS and p.mass_kg > 0
        assert p.tag == "assumed" and p.claims and all(c[2] in TAGS for c in p.claims)
        assert S.open_edges(p.mesh) == 0 and S.volume(p.mesh) > 0
    v = np.vstack([p.mesh[0] for p in parts])
    assert (abs(v) <= (1.86, 1.0, 2.04)).all() and v[:, 2].min() == 0.0
    assert abs(v[v[:, 2] > 0.72, 1]).max() <= 0.64
    checks = audit(parts)
    assert not checks["invalid"] and not checks["overlaps"]


def test_wheel_centres_stop_clearance_and_static_support():
    parts = rover.parts()
    tire = next(p.mesh[0] for p in parts if p.key == "fr-rover-tire")
    data = rover.mobility()
    support = []
    for x in (-1.41, 0.0, 1.41):
        for s in (-1, 1):
            v = tire[(abs(tire[:, 0] - x) < 0.7) & (tire[:, 1] * s > 0)]
            assert np.hypot(v[:, 0] - x, v[:, 2] - 0.36).max() == pytest.approx(0.36)
            patch = v[v[:, 2] == 0, :2]
            support.append((patch.min(0) + patch.max(0)) / 2)
            assert np.allclose(support[-1], [x, s * 0.845])
    assert np.ptp(support, axis=0) == pytest.approx(
        [data["wheelbase_m"], data["track_m"]]
    )
    assert 0.69 < abs(tire[:, 1]).min() < abs(tire[:, 1]).max() < 1.0
    # Stops move laterally away from the tyre planes before rolling begins.
    release = dict(freight.route())["lowered"]
    stops = next(p for p in freight.configuration(release)[0] if p.key == "fr-stops")
    side = min(abs(v[:, 1]).min() for v, _ in placed(stops))
    assert side - abs(tire[:, 1]).max() >= 0.0129
    cg = sum(S.centroid(p.mesh) * p.total_kg for p in parts) / freight.ROVER_KG
    assert data["cg"] == pytest.approx(cg)
    assert abs(cg[0]) < 0.08 and abs(cg[1]) < 1e-8 and 0.68 < cg[2] < 0.72
    assert data["static_roll_deg"] > 50 and data["static_pitch_deg"] > 62


def _pose(radius, drop, spin):
    """Exercise the actually modelled shells with independent steering and stroke."""
    for p in rover.parts():
        key = p.key.removeprefix("fr-rover-")
        if key not in {
            "tire",
            "rim",
            "motors",
            "beads",
            "caps",
            "key",
            "steer",
            "rods",
        }:
            yield p
            continue
        v, f = p.mesh
        x, y, z = v.T
        i = np.rint(x / rover.AXLE).astype(int)
        axle = i * rover.AXLE
        pin = np.sign(y) * rover.PIN
        if key not in {"steer", "rods"}:
            dx, dz = x - axle, z - rover.RADIUS
            x = axle + dx * cos(spin) + dz * sin(spin)
            z = rover.RADIUS - dx * sin(spin) + dz * cos(spin)
        yaw = 0.0 if key == "rods" else np.arctan(axle / (radius - pin))
        dx, dy = x - axle, y - pin
        points = np.column_stack(
            [
                axle + dx * np.cos(yaw) - dy * np.sin(yaw),
                pin + dx * np.sin(yaw) + dy * np.cos(yaw),
                z - np.take(drop, i + 1),
            ]
        )
        yield replace(p, mesh=(points, f))


def test_steering_envelope_and_full_lock_both_directions():
    m = rover.mobility()
    radius = m["min_turn_radius_m"]
    assert 3.70 < radius < 3.71
    assert m["outside_lock_deg"] == pytest.approx(
        np.degrees(atan2(1.41, radius + 0.54))
    )
    assert m["wheel_body_gap_m"] > 0.033
    assert m["wheel_jack_gap_m"] > 0.084
    assert m["knuckle_gap_m"] > 0.011
    assert m["wheel_pair_gap_m"] > 0.26
    for r, drop in [(radius, [0.0] * 3), (-radius, [0.0, 0.07, rover.STROKE])]:
        parts = list(_pose(r, drop, pi / 7))
        v = np.vstack([p.mesh[0] for p in parts])
        assert np.hypot(v[:, 0], v[:, 1] - r).max() < m["swept_radius_m"] < 5.05
        result = audit(parts)
        assert not result["invalid"] and not result["overlaps"]


def test_all_axles_follow_the_toe_without_grounding_or_running_out_of_travel():
    rise, run = freight.LIFT_T, freight.TOE
    # Independent point-to-segment check including all three transition points.
    profile = np.array([[-2 * freight.LIFT_HALF, rise], [0, rise], [run, 0], [5.0, 0]])
    starts, edges = profile[:-1], np.diff(profile, axis=0)
    angle = atan(rise / run)
    events = [0.0, rover.RADIUS * sin(angle), run + rover.RADIUS * tan(angle / 2)]
    samples = [u - station for u in events for station in rover.STATIONS]
    samples.extend(np.linspace(-freight.LIFT_HALF, freight.LIFT_HALF + run, 501))
    peak = 0.0
    for x in samples:
        z, extensions = rover.toe_profile(x, rise, run)
        peak = max(peak, *extensions)
        assert 0.0 <= min(extensions) <= max(extensions) <= rover.STROKE
        for axle, e in zip(rover.STATIONS, extensions):
            centre = [x + axle, z + rover.RADIUS - e]
            t = ((centre - starts) * edges).sum(1) / (edges**2).sum(1)
            closest = starts + edges * np.clip(t, 0.0, 1.0)[:, None]
            assert np.linalg.norm(centre - closest, axis=1).min() == pytest.approx(
                rover.RADIUS
            )
    # Rolling-circle bound. Every cleat includes one tip at the nominal radius.
    polygon_error = rover.RADIUS * (1 - cos(pi / rover.FACES))
    assert peak == pytest.approx(rise)
    assert rover.STROKE - peak - polygon_error > 0.018
    assert rover.mobility()["ground_clearance_m"] - rover.STROKE > rise
    with pytest.raises(ValueError):
        rover.toe_profile(0.0, rover.STROKE + 0.001, run)
    with pytest.raises(ValueError):
        rover.toe_profile(0.0, rise, 0.0)
