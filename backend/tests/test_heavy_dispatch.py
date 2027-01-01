"""Cross-check actual lander flight cases and force failure of each depot gate."""

import json
from dataclasses import replace
from math import log1p

import pytest

from shipyard import heavy_crew as crew
from shipyard import heavy_dispatch as d
from shipyard import heavy_flight as flight

FILL = {"lox": 34435.0, "methane": 9565.0}


def station(name):
    def supply(stock):
        return d.Supply(
            measured_kg=stock + 100, uncertainty_kg=100.0, reserved_kg=stock, withdrawable_kg=stock, flow_kg_s=5.0
        )

    return d.Station(
        tanks=name,
        power=name,
        transfer=name,
        verified=True,
        age_h=0.5,
        route_m=230.0,
        reach_m=250.0,
        setup_h=0.5,
        lox=supply(40000.0),
        methane=supply(11100.0),
    )


def test_depot_requires_two_independent_current_and_complete_reservations():
    p, b = station("A"), station("B")
    result = d.depot_check(FILL, p, b)
    assert result["ready"]
    assert result["combined_stock_kg"] == pytest.approx(2 * 44000 * 1.10 / 0.95)
    assert result["hours_including_backup"] == pytest.approx(1 + result["combined_stock_kg"] / 5 / 3600)
    assert not d.depot_check(FILL, p)["ready"]
    assert not d.depot_check(FILL, None, b)["ready"]
    for key in ("tanks", "power", "transfer"):
        assert f"shared {key}" in d.depot_check(FILL, p, replace(b, **{key: "A"}))["blockers"]
    # Simultaneous pumping would fit. Sequential pumping and a late primary failure exceed eight hours.
    slow = replace(b, lox=replace(b.lox, flow_kg_s=2.0))
    assert "late switchover" in d.depot_check(FILL, p, slow)["blockers"][0]


@pytest.mark.parametrize(
    "changes",
    [
        {"verified": False},
        {"age_h": 6.01},
        {"age_h": -1.0},
        {"route_m": 251.0},
        {"reach_m": float("inf")},
        {"setup_h": float("nan")},
        {"transfer": ""},
    ],
)
def test_depot_unverified_stale_unreachable_or_invalid_is_unavailable(changes):
    assert not d.depot_check(FILL, replace(station("A"), **changes), station("B"))["ready"]


@pytest.mark.parametrize("species", d.FLUIDS)
def test_surplus_of_other_propellant_cannot_cover_a_shortfall(species):
    p, b = station("A"), station("B")
    minimum = d.depot_check(FILL)["min_per_station_kg"][species]
    for key in ("measured_kg", "reserved_kg", "withdrawable_kg"):
        short = replace(getattr(b, species), **{key: minimum - 1})
        result = d.depot_check(FILL, p, replace(b, **{species: short}))
        assert result["blockers"] == [f"backup {species} short"]
        assert result["margin_kg"]["backup"][species] < 0
    for changes in ({"uncertainty_kg": 500}, {"flow_kg_s": 0}, {"measured_kg": float("nan")}):
        bad = replace(p, **{species: replace(getattr(p, species), **changes)})
        assert not d.depot_check(FILL, bad, b)["ready"]
    with pytest.raises(ValueError):
        d.depot_check({species: 1}, p, b)


@pytest.fixture(scope="module")
def audit():
    return d.report()


def test_manifest_is_carried_on_one_flight_and_depot_default_denied(audit):
    assert audit["seats"] == 16
    assert audit["carried_kg"] == pytest.approx(crew.FILL_UP)
    depot = audit["depot"]
    assert not depot["ready"]
    assert depot["blockers"] == ["primary missing", "backup missing"]
    assert depot["hours_including_backup"] is None
    fill = depot["tank_fill_kg"]
    assert fill["lox"] / fill["methane"] == pytest.approx(crew.OF)
    assert depot["minimum_fluid_only_sorties"] == 6
    assert audit["cruise_loss"]["retained_kg"] < audit["carried_kg"]
    json.dumps(audit, allow_nan=False)


def test_recover_orbit_and_rocket_equation_from_cutoff_state(audit):
    ledger = flight.report()["crew"]
    assert audit["ascent_kg"] == pytest.approx(ledger["ascent_kg"])
    for orbit in ("200", "500"):
        cases = audit["returns"][orbit]
        for key in ("ascent", "ascent_fault"):
            row = cases[key]
            assert row["apsis_m"] == pytest.approx(int(orbit) * 1000 - 30000, abs=150)
            assert row["margin_kg"] == pytest.approx(ledger[orbit][key]["margin_kg"], abs=0.01)
            assert row["required_load_fixed_profile_kg"] < audit["carried_kg"]
            assert 0 < row["coast_s"] < row["wait_s"]
            assert 0 < row["total_with_wait_h"] <= crew.HOURS
            assert 0 < cases["common_window_s"] < row["window_s"] < 120


def test_terminal_nitrogen_is_balanced_and_separate_from_main_propellant(audit):
    ledger = flight.report()["crew"]
    for k, row in audit["terminal"].items():
        remaining = ledger[str(audit["orbit_km"])][k]["remaining_kg"]
        assert row["approach_kg"] == pytest.approx(ledger["ascent_kg"] - crew.FILL_UP + remaining)
        assert ledger["redocked_kg"] < row["approach_kg"]
        assert 0 < row["needed_n2_kg"] < row["available_n2_kg"]
        assert 1 < row["axial_only_ms"] < 3 and 0 < row["firing_s"] < d.PROXIMITY_S
        assert min(row["balanced_thrust_n"]) > 0
        assert row["feasible"] and not row["plume_qualified"]


@pytest.mark.parametrize("name", ["crew", "freight"])
def test_axial_recontact_and_split_alternative(audit, name):
    original = flight.report()[name]
    assert audit[name]["wet_kg"] == pytest.approx(original["wet_kg"])
    assert audit[name]["area_scaled_kg"] > audit[name]["shield_kg"]
    for orbit in ("200", "500"):
        for key in ("descent", "descent_fault"):
            r = audit[name][orbit][key]["release"]
            v = original[orbit][key]["release_ms"]
            k = r["free_deceleration_ms2"] / v**2
            required = r["intact_min_axial_ms"]
            assert log1p(k * (v + required) * d.RELEASE_S) / k == pytest.approx(v * d.RELEASE_S)
            assert 0 < r["drop_s"] < r["clear_s"] < d.RELEASE_S
            assert r["final_gap_m"] >= r["axial_clearance_m"]
            kick = r["equal_kicks_ms"]
            assert not d._peel(v, k, r["axial_clearance_m"], 0.99 * kick)
            assert kick < required and not r["qualified"]


def test_freight_trade_never_discounts_hardware_or_authorizes_dispatch(audit):
    empty, *_, loaded = audit["cargo_fault_trials"]
    data = flight.report()
    assert empty["useful_kg"] == 0
    assert loaded["useful_kg"] == data["freight"]["useful_kg"] == 20000
    assert empty["carrier_growth_left_kg"] < 0
    assert empty["carrier_growth_left_kg"] - loaded["carrier_growth_left_kg"] == pytest.approx(20000)
    trial = audit["reduced_fill_option"]
    carrier = data["carrier"][str(audit["orbit_km"])]
    assert trial["gross_kg"] + trial["saved_kg"] == pytest.approx(carrier["both"]["wet_kg"])
    assert trial["crew_hover_n"] < trial["four_motor_min_n"]
    assert trial["three_motor_choices_after_worst_failure"] > 0
    assert trial["fault_hydrogen_margin_kg"] < 0 and not trial["qualified"]
    assert data["dispatch"]["delivered_kg"] == data["dispatch"]["return_count"] == 0


def test_enclosures_remain_on_carrier_and_cost_hydrogen_in_transit(audit):
    data = flight.report()
    screen = audit["enclosures"]
    base = data["baseline"]
    assert screen["retained_kg"] == pytest.approx(base["shroud_kg"] + base["shroud_wiring_kg"])
    assert 0 < screen["extra_hydrogen_kg"] < screen["retained_kg"]
    for state in data["controls"].values():
        shields = state[str(int(flight.ALLOWANCE))]["enclosures"]
        assert sum(v["kg_incl_wiring"] for v in shields.values()) == pytest.approx(screen["retained_kg"])
    assert audit["reduced_fill_option"]["hydrogen_margin_kg"] < 0


@pytest.mark.parametrize("name", ["crew", "freight"])
def test_separation_requires_active_alignment_and_thruster_lockout(audit, name):
    row = audit["enclosures"][name]
    data = flight.report()
    other = data["controls"]["depart-" + name][str(int(flight.ALLOWANCE))]["mass_kg"]
    assert row["impulse_ns"] * (1 / other + 1 / data[name]["wet_kg"]) == pytest.approx(0.1)
    assert 0 < row["radial_margin_m"] < 0.3
    assert row["lateral_drift_budget_ms"] * row["ideal_coast_s"] == pytest.approx(row["radial_margin_m"])
    assert row["transverse_tide_45deg_m"] > 0
    assert not row["qualified"]
    if name == "freight":
        assert 1.20 < row["shortest_jet_to_wall_m"] < 1.21
        assert row["transverse_hits_within_1_5m"] == 8
        assert row["cg_offset_m"] > 0.15
        assert row["centered_push_deg_s"] > 0.15
