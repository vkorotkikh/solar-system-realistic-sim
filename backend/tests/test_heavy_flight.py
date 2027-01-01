"""Closure, counterexamples and numerical convergence for the Heavy flight review."""

import json
from math import exp, log, pi, sqrt

import numpy as np
import pytest

from shipyard import drover, heavy_crew, heavy_freight
from shipyard import heavy_flight as flight
from shipyard import solids as S
from shipyard.parts import Part


@pytest.fixture(scope="module")
def ledger():
    return flight.report()


def test_loaded_carrier_charges_actual_changes_and_missing_systems_once(ledger):
    base, crew, freight = (ledger[k] for k in ("baseline", "crew", "freight"))
    main = sum(p.total_kg for p in drover.ship()[0])
    assert base["main_kg"] == pytest.approx(main)
    assert main == pytest.approx(1251791.56737, abs=0.01)
    assert base["carrier_kg"] == pytest.approx(main + base["added_kg"] - base["removed_kg"])
    assert base["retained_budget_kg"] == pytest.approx(main + sum(base["gaps_kg"].values()))
    assert base["gaps_kg"]["tanks"] > 43e3
    assert sum(base["omitted_kg"].values()) > 30e3
    assert crew["payload_kg"] + base["residents_kg"] == drover.CREW * heavy_crew.SUITED
    model = base["carrier_kg"] + crew["wet_kg"] + freight["wet_kg"]
    wet = model + base["residents_kg"] + sum(base["gaps_kg"].values()) + sum(base["omitted_kg"].values())
    selected = ledger["carrier"]["500"]
    assert selected["both"]["wet_kg"] == pytest.approx(wet)
    assert selected["crew"]["wet_kg"] == pytest.approx(wet - freight["wet_kg"])
    assert selected["depot"]["wet_kg"] == pytest.approx(wet - freight["wet_kg"] - heavy_crew.FILL_UP)
    assert ledger["dispatch"]["growth_kg"] == pytest.approx(wet - main)


def test_affine_mass_properties_and_partial_liquid_free_surface():
    # Exact box moments about its centre. Translate and quarter-turn to exercise cross terms.
    box = flight._solid(S.box(-2, 2, -1, 1, -0.5, 0.5), 120)
    turned = flight._copies(box, [(4, -5, 6, 90)])
    props = flight._props(turned)
    assert props["first_kg_m"] == pytest.approx([480, -600, 720])
    assert np.allclose(props["inertia_kg_m2"], np.diag([170, 50, 200]))
    pair = flight._props(box + turned)
    assert pair["inertia_kg_m2"][0][1] == pytest.approx(1200)
    cylinder = S.revolve([(0, 0), (1, 0), (1, 4), (0, 4)], 32)
    tank = Part("test", "Test", "tank", "", cylinder, "assumed", [], mass_kg=240)
    quarter = flight._props(flight._settled(tank, 0.25))
    assert quarter["mass_kg"] == pytest.approx(60)
    assert quarter["center_m"] == pytest.approx([0, 0, 0.5], abs=1e-9)
    assert np.allclose(flight._settled(tank, 1), flight._solid(cylinder, 240), atol=1e-8)
    with pytest.raises(ValueError):
        flight._settled(tank, 1.001)


@pytest.mark.parametrize("h", ["200", "500"])
def test_finite_burn_energy_and_mass_flow_match_target_orbits(ledger, h):
    table = ledger["carrier"][h]
    for name in ("both", "crew", "crew_fault", "freight_fault", "assisted_fault", "boost800_fault"):
        case = table[name]
        radius = flight.RM + int(h) * 1000
        dep, capture = case["departure"], case["insertion"]
        assert dep["lowest_m"] >= 399e3 and capture["lowest_m"] >= int(h) * 1000 - 1
        assert capture["ideal_ms"] == pytest.approx(
            sqrt(2 * flight.MARS / radius + capture["vinf_ms"] ** 2) - sqrt(flight.MARS / radius)
        )
        assert dep["vinf_ms"] == pytest.approx(2945, abs=4)
        assert capture["vinf_ms"] == pytest.approx(2649, abs=4)
        assert len(dep["burns_s"]) == 19 and len(capture["burns_s"]) == 11
        assert min(dep["coasts_s"] + capture["coasts_s"]) > 0
        assert case["duration_days"] > flight.TRANSFER_DAYS
        prop = case["burn_s"] * case["thrust_n"] / flight.VE
        assert case["wet_kg"] - case["final_kg"] == pytest.approx(prop, abs=0.02)
        assert case["hydrogen_kg"] == pytest.approx(drover.HYDROGEN_KG - prop, abs=0.02)
        assert case["finite_loss_ms"] > 200
        assert case["ideal_hydrogen_kg"] > case["hydrogen_kg"]
        assert dep["mass_kg"] == pytest.approx(capture["mass_kg"], abs=0.01)
    assert table["both"]["margin_kg"] < 0 < table["assisted"]["margin_kg"]
    assert table["both"]["margin_kg"] < table["crew"]["margin_kg"] < table["freight"]["margin_kg"]
    assert table["crew_fault"]["margin_kg"] < 0
    assert table["both"]["wet_kg"] - 20000 > table["max_wet_kg"]  # removing all useful goods is insufficient
    assert flight._transfer(table["max_wet_kg"], int(h))["margin_kg"] == pytest.approx(0, abs=0.02)


def test_external_tug_is_a_separate_finite_burn_and_step_convergence(ledger):
    case = ledger["carrier"]["500"]["assisted_fault"]
    tug = case["departure"]["tug"]
    assert tug["thrust_n"] * tug["burn_s"] == pytest.approx(tug["propellant_kg"] * flight.G0 * tug["isp_s"])
    assert tug["propellant_kg"] > 220e3
    assert flight.G0 * tug["isp_s"] * log(1 + tug["propellant_kg"] / (tug["dry_kg"] + case["wet_kg"])) == pytest.approx(
        600
    )
    stronger = ledger["carrier"]["500"]["boost800_fault"]
    assert stronger["departure"]["tug"]["propellant_kg"] > tug["propellant_kg"]
    assert stronger["margin_kg"] > case["margin_kg"]
    assert case["margin_kg"] < 0 < stronger["margin_kg"]
    assert ledger["carrier"]["500"]["freight_fault"]["margin_kg"] > 0
    fine = flight._transfer(case["wet_kg"], 500, 2, dt=5.0, assist_ms=600)
    assert case["hydrogen_kg"] == pytest.approx(fine["hydrogen_kg"], abs=0.1)
    assert ledger["carrier"]["500"]["both"]["departure"]["tug"] is None
    for power in ledger["allowance"].values():
        assert 0 < power["battery_floor_kwh"] < power["battery_kwh"]
        assert power["minimum_kg"] >= sum(power["reserve_kg"].values())


@pytest.mark.parametrize("name,model", [("crew", heavy_crew), ("freight", heavy_freight)])
def test_mars_entry_and_retropropulsion_with_late_failure_counterexample(ledger, name, model):
    case = ledger[name]
    _, d = model.build()
    stage, jettison = d["descent"], d["entry_kg"]
    for h in ("200", "500"):
        t = case[h]
        normal, fault = t["descent"], t["descent_fault"]
        assert normal["feasible"] and fault["feasible"]
        assert 1 < normal["peak_g"] < 3 and normal["heat_j_m2"] > 1e7
        assert 35000 < normal["peak_flux_w_m2"] < 90000
        assert normal["release_m"] > normal["ignition_m"] > 0
        assert fault["release_m"] > normal["release_m"]
        assert fault["engines"] == len(stage["engines"]) - 2
        assert normal["late_failure_thrust_ratio"] > 1
        assert fault["thrust_ratio"] <= 1
        for burn in (normal, fault):
            ve = stage["isp_s"] * flight.G0
            braking = case["wet_kg"] * exp(-burn["deorbit_ms"] / ve) - jettison
            assert burn["braking_kg"] == pytest.approx(braking)
            assert burn["touchdown_kg"] == pytest.approx(braking * exp(-burn["dv_ms"] / ve))
            assert burn["remaining_kg"] > burn["reserve_kg"] >= 0.08 * stage["propellant_kg"]
            assert burn["beta_kg_m2"] == pytest.approx(burn["entry_kg"] / (1.5 * pi * (d["entry_diameter_m"] / 2) ** 2))
    assert case["500"]["descent"]["deorbit_ms"] > case["200"]["descent"]["deorbit_ms"]
    assert case["atmosphere"]["0.01"]["fault"]["margin_kg"] < case["500"]["descent_fault"]["margin_kg"]


def test_ascent_carries_occupied_return_and_real_residual(ledger):
    crew = ledger["crew"]
    parts, d = heavy_crew.build()
    stage = d["ascent"]
    mass = sum(p.total_kg for p in parts if p.key in stage["keys"])
    assert mass == pytest.approx(crew["ascent_kg"])
    assert crew["redocked_kg"] == pytest.approx(mass - (1 - flight.TRAPPED) * stage["propellant_kg"])
    assert not crew["atmosphere"]["0.01"]["fault"]["feasible"]
    for h in ("200", "500"):
        for tag in ("ascent", "ascent_fault"):
            shot = crew[h][tag]
            assert shot["feasible"]
            assert shot["powered_ms"] > 3500 and shot["losses_ms"] > shot["drag_ms"] > 0
            assert shot["cutoff_m"] >= 85e3 and shot["cutoff_w_ms"] > 0
            assert shot["phase_gain_deg"] > 3 and shot["phasing_ms"] > 0
            dv = sum(shot[k] for k in ("powered_ms", "circularize_ms", "phasing_ms", "diversion_ms"))
            final = mass * exp(-(dv / stage["isp_s"] + shot["docking_ms"] / shot["docking_isp_s"]) / flight.G0)
            assert shot["margin_kg"] == pytest.approx(final - crew["redocked_kg"])
    larger = flight._ascent(mass, {**stage, "ascent_diameter_m": 10.8}, 500)
    assert larger["drag_ms"] > crew["500"]["ascent"]["drag_ms"]
    dry = flight._ascent(mass, {**stage, "propellant_kg": 1000}, 500)
    assert not dry["feasible"]


def _assert_trim(row, minimum):
    assert np.all(np.linalg.eigvalsh(row["inertia_kg_m2"]) > 0)
    assert row["worst_drift_deg"] > 0
    for choice in ("nominal", "fault"):
        case = row[choice]
        assert case["feasible"] and case["gimbal_margin_deg"] > 0
        assert min(case["throttles"]) >= minimum - 1e-10 and max(case["throttles"]) <= 1 + 1e-10
        arm = np.subtract(case["pivot_m"], row["center_m"])
        assert np.linalg.norm(np.cross(arm, case["thrust_vector_n"])) < 1e-6
        assert min(case["reserve_nm"]) > 0


def test_three_axis_properties_reaction_loads_and_drain(ledger):
    controls = ledger["controls"]
    assert ledger["baseline"]["gimbal_clearance_m"] > 0.004
    for levels in controls.values():
        full, dry = levels["771800"], levels["0"]
        assert full["mass_kg"] - dry["mass_kg"] == pytest.approx(drover.HYDROGEN_KG)
        assert full["center_m"][2] < dry["center_m"][2]
        for row in levels.values():
            _assert_trim(row, 1)
            assert row["fault_cases"] == 3
            for k, mount in row["mounts"].items():
                attached = ledger["crew"]["redocked_kg"] if k == "redocked" else ledger[k]["wet_kg"]
                assert np.linalg.norm(mount["force_n"]) == pytest.approx(attached * row["acceleration_ms2"])
                assert np.linalg.norm(mount["fault_force_n"]) < np.linalg.norm(mount["force_n"])
                assert abs(mount["spine_nm"][0]) > 5 * mount["force_n"][2]
    for level, row in controls["both"].items():
        assert row["mass_kg"] - controls["crew"][level]["mass_kg"] == pytest.approx(ledger["freight"]["wet_kg"])
        assert row["mass_kg"] - controls["freight"][level]["mass_kg"] == pytest.approx(ledger["crew"]["wet_kg"])
    assert controls["crew"]["43540"]["center_m"][1] > 0 > controls["freight"]["43540"]["center_m"][1]


@pytest.mark.parametrize("name,model", [("crew", heavy_crew), ("freight", heavy_freight)])
def test_lander_trim_hover_and_static_stability(ledger, name, model):
    dims = model.build()[1]
    for key, stages in ledger[name]["controls"].items():
        assert stages["start"]["mass_kg"] > stages["halfway"]["mass_kg"] > stages["reserve"]["mass_kg"]
        for row in stages.values():
            _assert_trim(row, dims[key]["min_throttle"])
            if "ground" in row:
                assert len(row["nominal"]["engines"]) == 4
                assert row["nominal"]["thrust_n"] == pytest.approx(row["mass_kg"] * flight.GM)
    for row in ledger[name]["surface"].values():
        assert row["ground"]["arm_5deg_m"] > 1
        assert row["ground"]["restoring_nm"] > 0
    if name == "freight":
        surface = ledger["freight"]["surface"]
        assert (
            surface["extended"]["center_m"][0] > surface["unloading"]["center_m"][0] > surface["landed"]["center_m"][0]
        )
        assert surface["extended"]["mass_kg"] - surface["clear"]["mass_kg"] == pytest.approx(dims["rover_kg"], abs=1)
        assert surface["landed"]["mass_kg"] - surface["unloaded"]["mass_kg"] == pytest.approx(
            dims["useful_kg"] + dims["containers_kg"], abs=1
        )


def test_json_and_dispatch_explicitly_fail_closed(ledger):
    dispatch = json.loads(json.dumps(ledger, allow_nan=False))["dispatch"]
    assert dispatch["seats"] == 16 and dispatch["useful_kg"] == 20000
    assert dispatch["blockers"] and not dispatch["crew_available"] and not dispatch["freight_available"]
    assert dispatch["return_count"] == dispatch["delivered_kg"] == 0
    assert dispatch["orbit_km"] == 500
    assert "Dispatch blocked" in " ".join(flight.findings())


def test_retained_shields_and_door_motion_match_physical_assemblies(ledger):
    from shipyard import heavy, heavy_carrier, heavy_shroud

    base = ledger["baseline"]
    _, unshielded = heavy_carrier.build()
    skins = heavy_shroud.build(unshielded["port_z"])
    hardware = sum(p.total_kg for p in skins)
    assert hardware > 0
    assert base["shroud_kg"] == pytest.approx(hardware)
    assert base["shroud_wiring_kg"] == pytest.approx(0.025 * hardware)
    for key in ("carrier_kg", "added_kg"):
        assert base[key] == pytest.approx(unshielded[key] + hardware)
        assert base[key] == pytest.approx(heavy.ship()[1][key])
    assert set(heavy.ORBIT) == set(ledger["controls"])
    cases = {mode: levels["43540"] for mode, levels in ledger["controls"].items()}
    for mode, row in cases.items():
        mission = heavy.STATES[mode]
        assert row["doors_closed"] == (not any(mission.doors))
        assert flight.ATTACHMENTS[mode][1:] == mission.doors
        assert sum(x["kg_incl_wiring"] for x in row["enclosures"].values()) == pytest.approx(1.025 * hardware)
        if mission.departing:
            assert mission.departing not in row["mounts"]
    for state in ("parting", "exposed", "release-crew", "release-freight"):
        assert cases[state]["mass_kg"] == pytest.approx(cases["both"]["mass_kg"])
    roll = {key: row["inertia_kg_m2"][2][2] for key, row in cases.items()}
    assert roll["both"] < roll["parting"] < roll["exposed"]
    assert roll["sealed"] < roll["empty"]
    assert roll["redocked"] < roll["recover"]
    for released, retained in (("crew", "freight"), ("freight", "crew")):
        assert cases["depart-" + released]["mass_kg"] == pytest.approx(cases[retained]["mass_kg"])
        assert cases["release-" + released]["mass_kg"] - cases["depart-" + released]["mass_kg"] == pytest.approx(
            ledger[released]["wet_kg"]
        )
