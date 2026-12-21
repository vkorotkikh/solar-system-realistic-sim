"""Independent freight acceptance checks. Full continuous sweeps live in test_heavy_motion."""

from math import ceil, pi, radians, tan

import numpy as np
import pytest

from shipyard import heavy_freight as F
from shipyard import solids as S
from shipyard.heavy_intersections import audit
from shipyard.parts import MATERIALS, TAGS, placed


@pytest.fixture(scope="module")
def ledger():
    return F.handling_report()


def test_docked_and_deployed_hardware_and_service_port():
    parts, d = F.build()
    assert len({p.key for p in parts}) == len(parts)
    for p in parts:
        assert p.key.startswith("fr-") and p.group in dict(F.GROUPS)
        assert p.material in MATERIALS and p.tag in TAGS
        assert S.open_edges(p.mesh) == 0 and S.volume(p.mesh) > 0
        assert all(len(c) == 4 and c[2] in TAGS for c in p.claims)
    meshes = [mesh for p in parts for mesh in placed(p)]
    assert max(np.hypot(*v[:, :2].T).max() for v, _ in meshes) <= 5.45
    assert max(v[:, 2].max() for v, _ in meshes) == d["height"]
    for z in (4.41, 4.50, 5.42):
        assert S.slice_radius(meshes, z)[0] >= 0.78
    entry, e = F.build("entry")
    assert e["wet_kg"] == pytest.approx(d["wet_kg"])
    halves = [p for p in entry if p.key in e["entry_keys"]]
    assert all(len(p.places) == 2 and p.mesh[0][:, 0].min() > -1e-8 for p in halves)
    assert e["entry_kg"] == pytest.approx(pi * 11**2 * 12 + 250)
    with pytest.raises(ValueError):
        F.build("ascent")


def test_loads_use_real_vessels_and_disjoint_payload_totals(ledger):
    p, d = F.build()
    assert d["wet_kg"] == pytest.approx(d["dry_kg"] + d["propellant_kg"] + d["useful_kg"])
    assert ledger["integrated_kg"] + ledger["allocated_kg"] == pytest.approx(d["wet_kg"])
    assert d["useful_kg"] == d["machinery_kg"] + d["rover_kg"] + d["consumables_kg"] == 20_000
    gross = sum(q.total_kg for q in p if q.group in ("fr-lift", "fr-crates", "fr-bags", "fr-rover"))
    assert d["gross_payload_kg"] == pytest.approx(gross)
    assert 16_300 < ledger["strict_cap_useful_kg"] < 16_400
    assert ledger["oxygen_m3"] < 0.95 * ledger["tank_capacity_m3"]
    assert ledger["methane_m3"] < 0.95 * ledger["tank_capacity_m3"]
    assert ledger["stock_m3_per_can"] < ledger["vessel_m3"]
    assert 1.5 * ledger["can_hoop_pa"] < 85e6
    assert 1.5 * ledger["tank_hoop_pa"] < 135e6
    for phase, fraction in (("docked", 1), ("landed", 0.08)):
        parts, state = F.build(phase)
        fuels = [q.total_kg for q in parts if q.key in state["descent"]["propellant_keys"]]
        assert sum(fuels) == pytest.approx(fraction * 22_000)
        assert fuels[0] / fuels[1] == pytest.approx(3.5)
    with pytest.raises(ValueError):
        F._fill(ledger["tank_capacity_m3"] + 1.0)


def test_ground_sequence_removes_only_parked_loads(ledger):
    states = ledger["states"]
    _, d = F.build("landed")
    assert states["clear"]["attached_kg"] == pytest.approx(d["wet_kg"] - 5000)
    assert states["unloaded"]["attached_kg"] == pytest.approx(d["wet_kg"] - d["gross_payload_kg"] + d["handling_kg"])
    assert states["landed"]["moment_nm"][1] < 0 < states["unloading"]["moment_nm"][1]
    assert states["extended"]["cg_m"][0] > states["unloading"]["cg_m"][0] > 0
    assert abs(states["bags"]["cg_m"][1]) > 0.05
    assert min(row["overturn_deg"] for row in states.values()) > 44
    assert min(row["adverse_tip_margin_m"] for row in states.values()) > 1.9
    assert min(row["low_leg_n"] for row in states.values()) > 6_000
    assert max(row["pressure_pa"] for row in states.values()) < 55_000


def test_lift_sequence_has_room_for_partial_final_trip():
    states = dict(F.route())
    assert len(states) == 66
    assert states["landed"].shutter == 0 and states["open"].shutter == 1.30
    assert states["unloading"].rover[0] == F.EDGE
    assert states["lowered"].rover[2] == F.LIFT_T and states["lowered"].release > 0
    assert all(z == 0 for x, y, z in (*states["unloaded"].racks, *states["unloaded"].crates))
    runs = [
        sum(1 for x, y, z in pos.racks if z == F.LIFT_T and x > F.EDGE)
        for name, pos in states.items()
        if name.startswith("racks-") and name.endswith("-down")
    ]
    assert runs == [3, 3, 3, 1]
    assert F.BAG_TRIPS == len(runs) == ceil(120 / 36)
    for phase in states:
        assert F.build(phase)[1]["wet_kg"] == pytest.approx(F.build("landed")[1]["wet_kg"])


def test_lift_bounds_and_rover_geometry(ledger):
    assert ledger["peak_suspended_kg"] > max(F.ROVER_KG, ledger["heaviest_crate_kg"])
    assert ledger["peak_line_n"] < ledger["slow_pickup_line_n"] < ledger["rated_line_n"]
    assert ledger["minimum_sill_lock_n"] < 15_000
    assert ledger["bound_moment_nm"] < ledger["allowable_moment_nm"]
    assert ledger["platform_slope_deg"] < 1.2 and ledger["toe_deg"] < 10
    assert 2 * F.LIFT_HALF > ledger["rover"]["wheelbase_m"] + 2 * F.heavy_rover.RADIUS
    assert ledger["rover"]["swept_radius_m"] < 5.1


@pytest.mark.parametrize("rack", [True, False])
def test_caster_supports_clear_the_wedge(rack):
    # Test wheel contact directly against the horizontal, crest, slope and terrain.
    pitch = 0.5 if rack else 0.51
    r = 0.07
    for x in np.linspace(7.2, 9.4, 101):
        h, droop = F.caster_profile(x, rack)
        assert 0 <= min(droop) <= max(droop) <= 0.09
        for side, extension in zip((-1, 1), droop):
            u = x + side * pitch - (F.OUT + F.LIFT_HALF)
            z = h - extension + r
            t = np.clip((u * F.TOE + (F.LIFT_T - z) * F.LIFT_T) / (F.TOE**2 + F.LIFT_T**2), 0.0, 1.0)
            dist = min(np.hypot(u - F.TOE * t, z - F.LIFT_T * (1 - t)), np.hypot(max(0, u), z - F.LIFT_T), z)
            assert dist == pytest.approx(r)


def test_closed_vehicle_attitude_exhaust_paths():
    parts, d = F.build()
    jets = d["rcs"]["jets"]
    assert len(jets) == 16
    plume = S.merge(
        S.place(
            S.revolve(
                [(0, 0), (0.047, 0), (0.047 + j["length"] * tan(radians(15)), j["length"]), (0, j["length"])], 20
            ),
            j["origin"],
            axis=j["axis"],
        )
        for j in jets
    )
    result = audit(parts + [F._part("screen", "plume", "pods", "spar", plume)])
    assert result["invalid"] == result["overlaps"] == []
