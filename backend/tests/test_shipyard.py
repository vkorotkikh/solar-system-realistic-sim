"""Ship solids: the builders against hand sums, and Drover against its sources and the fleet's figures."""

import json
import math

import numpy as np

from shipyard import drover, sizing, viewer
from shipyard import solids as S


def test_revolve_gives_a_tube_its_exact_volume():
    tube = S.revolve([(4.0, 0.0), (4.5, 0.0), (4.5, 10.0), (4.0, 10.0)])
    assert math.isclose(S.volume(tube), math.pi * (4.5**2 - 4.0**2) * 10.0, rel_tol=1e-12)
    assert S.open_edges(tube) == 0
    assert np.allclose(S.centroid(tube), [0.0, 0.0, 5.0], atol=1e-9)


def test_wall_has_its_thickness_on_either_side_of_the_curve():
    curve = [(2.0, 0.0), (2.0, 5.0)]
    for inside, radii in ((True, (1.99, 2.0)), (False, (2.0, 2.01))):
        solid = S.revolve(S.wall(curve, 0.01, inside))
        assert math.isclose(S.volume(solid), math.pi * (radii[1] ** 2 - radii[0] ** 2) * 5.0, rel_tol=1e-9)


def test_plate_with_an_off_centre_hole_and_struts_are_exact():
    plate = S.eccentric_ring(0.9, 0.13, (0.2, 0.0), 0.0, 0.1)
    assert math.isclose(S.volume(plate), math.pi * (0.9**2 - 0.13**2) * 0.1, rel_tol=1e-12)
    strut = S.tube((1.0, 2.0, 3.0), (4.0, 6.0, 3.0), 0.1, 0.005)
    assert math.isclose(S.volume(strut), math.pi * (0.1**2 - 0.095**2) * 5.0, rel_tol=1e-12)
    assert np.allclose(S.centroid(strut), [2.5, 4.0, 3.0], atol=1e-9)
    assert S.open_edges(plate) == S.open_edges(strut) == 0


def test_every_drover_part_is_a_closed_solid_facing_outward():
    parts, _ = drover.ship()
    assert len({p.key for p in parts}) == len(parts)
    for p in parts:
        assert S.open_edges(p.mesh) == 0, p.key
        assert S.volume(p.mesh) > 0, p.key
        assert p.material in drover.MATERIALS, p.key
        assert p.tag in ("sourced", "summary", "derived", "assumed", "illustrative"), p.key
        assert all(
            len(c) == 4 and c[2] in ("sourced", "summary", "derived", "assumed", "illustrative") for c in p.claims
        ), p.key


def test_nozzle_sum_gives_the_papers_small_engine_its_stated_exit():
    # Borowski et al. 2015, page 12: 7.52 klbf at 565 psia and 300:1 has a 132.3 cm exit
    throat = sizing.throat_area_m2(7.52e3 * drover.LBF, 565 * drover.PSI, drover.THRUST_COEFF)
    assert abs(2 * math.sqrt(300 * throat / math.pi) - 1.323) < 0.005
    _, e = drover.engine()
    assert 2.15 < 2 * e["exit_r"] < 2.27  # the 16.7 klbf engine's exit, by the same sum
    assert e["z_vessel_top"] < drover.ENGINE_LEN  # the reactor fits under the paper's engine length


def test_engine_parts_nest_and_the_core_has_the_papers_counts():
    _, e = drover.engine()
    assert e["core_r"] < e["refl"][0] < e["refl"][1] < drover.VESSEL_R - e["t_vessel"]
    assert math.isclose(e["refl"][1] - e["refl"][0], 0.147)
    fuel, tie = drover.core_cells()
    assert (len(fuel), len(tie)) == (564, 241)
    d = drover.ELEMENT_FLATS
    gaps = np.linalg.norm(tie[:, None] - fuel[None], axis=2)
    assert ((gaps < 1.01 * d).sum(1) == 6).all()  # every tie tube carries six fuel elements


def test_tank_holds_its_load_behind_the_sized_wall():
    parts, t = drover.tank()
    load = drover.HYDROGEN_KG / drover.N_TANKS
    assert math.isclose(t["capacity_m3"], load / drover.LH2_DENSITY * 1.03, rel_tol=1e-6)
    assert math.isclose(t["t_barrel"], 40 * drover.PSI * 4.5 * 1.4 / (80e3 * drover.PSI))  # p r f / strength = 3.15 mm
    V = parts[0].mesh[0]
    rim = np.hypot(V[:, 0], V[:, 1])[abs(V[:, 2] - t["h"]) < 0.01]  # the wall's two faces where the barrel starts
    step = 2 * math.pi / S.N_AROUND
    assert math.isclose((rim.max() - rim.min()) / math.sqrt(step / math.sin(step)), t["t_barrel"], rel_tol=1e-6)


def test_shield_weighs_the_fleet_figure_and_shades_the_whole_ship():
    parts, d = drover.ship()
    shield = [p for p in parts if p.group == "shield"]
    assert math.isclose(sum(p.total_kg for p in shield), drover.SHIELD_KG, rel_tol=1e-9)
    sh, (x, y, _, _) = d["shield"], d["mounts"][0]
    centre = np.array([x, y]) * (1 - sh["shift"] / drover.ENGINE_CIRCLE)
    z_core, z_ship = sum(d["z_core"]) / 2, d["z_tank"][0] + d["tank"]["h"]
    k = (sh["z"] - z_core) / (z_ship - z_core)
    ang = np.linspace(0, 2 * np.pi, 73)
    unit = np.stack([np.cos(ang), np.sin(ang)], 1)
    core = np.array([x, y]) + d["core_r"] * unit  # the rim of the core
    ship = (drover.R_HULL + drover.BUMPER_GAP) * unit  # the rim of the ship
    crossing = core[:, None] + k * (ship[None] - core[:, None])  # where each sight line crosses the plate
    assert np.linalg.norm(crossing - centre, axis=2).max() <= sh["r"] + 1e-9


def test_solids_against_the_fleet_designs_masses():
    s = drover.summary()
    rows = {r["group"]: r for r in s["rows"]}
    for g in ("engines", "shield", "tanks", "propellant"):
        assert rows[g]["solids_kg"] <= rows[g]["budget_kg"] * (1 + 1e-9), g
    assert math.isclose(s["total_budget_kg"], 1000e3, rel_tol=2e-3)  # the fleet's 1,000 t ship
    assert s["length_m"] > s["fleet_length_m"]  # real domes, the service section and the Starships make it longer
    # the Starship pair outweighs the fleet's 100 t crew module, and the findings say what that costs
    assert rows["crew"]["solids_kg"] > rows["crew"]["budget_kg"]
    assert any("must be rerun" in f for f in s["findings"])


def test_page_holds_every_part_and_every_view(tmp_path):
    out = tmp_path / "drover.html"
    viewer.build(viewer.ship_data(drover), out)
    html = out.read_text(encoding="utf-8")
    assert "/*__DATA__*/" not in html and "__TITLE__" not in html
    data = json.loads(html.split("window.DATA = ", 1)[1].split(";</script>", 1)[0].replace("<\\/", "</"))
    parts, _ = drover.ship()
    assert [p["key"] for p in data["parts"]] == [p.key for p in parts]
    for p in data["parts"]:
        assert len(p["v"]) % 3 == 0 and len(p["f"]) % 3 == 0 and max(p["f"]) < len(p["v"]) // 3, p["key"]
        assert p["material"] in data["materials"] and p["tag"] in data["tags"], p["key"]
    assert {"ship", "reactor", "tank-wall", "crew-cutaway", "bridge", "service", "docking", "haven", "crew-tubes"} <= {
        v["key"] for v in data["views"]
    }
    assert all(v["cut"] is None or v["cut"][0] in ("lengthwise", "across") for v in data["views"])


def test_arrays_share_the_owners_area_clear_of_the_docking_ports():
    parts, d = drover.ship()
    a = d["arrays"]
    assert drover.POWER_NEED_W == 32 * 5e3 + 20e3  # DRA 5.0: ~30 kWe of life support for six, ~10 coolers, ~10 comms
    blankets = next(p for p in parts if p.key == "array-blankets")
    assert len(blankets.places) == 8
    assert math.isclose(8 * S.volume(blankets.mesh) / drover.BLANKET_T, 4500.0, rel_tol=1e-9)  # the owner's area
    assert math.isclose(a["power"][drover.MARS_AU], 450e3, rel_tol=1e-9)  # DRA 5.0: 10 m2 per kWe at Mars
    # two rings, after tanks 3 and 4, every wing's forward edge well aft of the docking ports' rings
    for z, after in zip(a["z"], (3, 4)):
        assert math.isclose(z, d["z_tank"][after - 1] + d["tank"]["length"] + drover.DOME_GAP / 2)
    corners = np.vstack([m[0] for p in parts if p.group == "power" for m in drover.placed(p)])
    assert corners[:, 2].max() < d["dock"]["z"] - drover.FRAME_X - 50
    # this far aft the deployed tips leave the shield's shadow; rolled up for a burn, the wings are inside it
    assert drover.shadow_clearance_m(corners, d) < 0 < a["stowed_clearance"]


def test_service_section_carries_a_years_supplies_and_batteries_for_the_longest_burn():
    parts, d = drover.ship()
    svc = d["svc"]
    assert math.isclose(svc["supplies_kg"], 32 * 5370 / 6, rel_tol=1e-9)  # a year at DRA 5.0's 5.37 t per six
    assert svc["rack_kg"] >= svc["supplies_kg"]  # the racks hold it at the assumed packing density
    assert svc["n_batt"] * drover.BATTERY_KWH * drover.BATTERY_DOD >= 180 * 349 / 60  # 180 kW through 349 min
    # it sits between the last tank and the Starships
    assert math.isclose(d["z_svc"], d["z_tank"][-1] + d["tank"]["length"] + drover.DOCK_SKIRT)
    assert math.isclose(d["z_crew"], d["z_svc"] + svc["length"] + drover.MOUNT_LEN)
    assert 8 * sum(k == "sleep" for k, _ in d["crew"]["rooms"]["living"]) == 32  # a cabin each


def test_crew_pair_is_two_emptied_starships_fitted_inside_their_hulls():
    parts, d = drover.ship()
    keys = {p.key for p in parts}
    assert {"pair-ring", "pair-nose", "pair-aft-dome", "pair-thrusters"} <= keys
    assert not {k for k in keys if k.startswith("pair-")} & {
        "pair-raptor-3",
        "pair-tiles",
        "pair-lox-main",
        "pair-flap-aft-1",
    }
    ring = next(p for p in parts if p.key == "pair-ring")
    assert len(ring.places) == 2 * 21
    assert {round(y, 6) for _, y, _, _ in ring.places} == {round(drover.Y_PAIR, 6), round(-drover.Y_PAIR, 6)}

    ss_parts, _ = drover.SS.ship()
    hull = [m for p in ss_parts if p.group == "hull" for m in drover.placed(p)]
    inside = {}

    def wall(z):
        z = round(float(z), 2)
        if z not in inside:
            cut = S.slice_radius(hull, z) or S.slice_radius(hull, z + 1e-4)
            inside[z] = cut[0] if cut else 0.0
        return inside[z]

    # every deck, and every block of furniture, sits inside the hull at its own height (windows and hatches sit on it)
    decks = next(p for p in parts if p.key == "pair-decks").mesh
    for z in d["crew"]["floors"]:
        assert S.slice_radius([decks], z - drover.DECK_T / 2)[1] < wall(z - drover.DECK_T / 2)
    for p in parts:
        if p.group == "interior" and not p.key.endswith(("windows", "hatch")):
            V = p.mesh[0]
            assert all(np.hypot(x, y) < wall(z) + 1e-6 for x, y, z in V[:: max(1, len(V) // 4000)]), p.key

    # the pair sits inside every engine's shield shadow
    pair = np.vstack([m[0][::7] for p in parts if p.key in ("pair-ring", "pair-nose") for m in drover.placed(p)])
    assert drover.shadow_clearance_m(pair, d) > 0


def _along(part, n=12):
    """Points along every edge of a part's placed meshes: a strut's mesh has vertices only at its ends."""
    out = []
    for V, F in drover.placed(part):
        e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        s = np.linspace(0, 1, n)[None, :, None]
        out.append((V[e[:, 0]][:, None] * (1 - s) + V[e[:, 1]][:, None] * s).reshape(-1, 3))
    return np.vstack(out)


def test_docking_module_sits_behind_the_pair_in_a_frame_that_clears_it_and_the_tunnels():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    dock = d["dock"]
    front = d["z_svc"] + d["svc"]["length"]
    assert front < dock["z0"] < dock["z1"] < d["z_crew"]  # between the service section and the Starships' skirts
    ports = by_key["dock-ports"].mesh[0]
    assert math.isclose(ports[:, 1].max(), dock["y_port"]) and math.isclose(ports[:, 1].min(), -dock["y_port"])
    assert dock["y_port"] > drover.Y_PAIR + drover.R_HULL  # the ports stand out past both ships
    assert dock["y_port"] > drover.DOCK_STATIONS[-1] + 0.5  # and past the frame's end, so a craft can reach them
    # nothing else stands in a 4 m corridor along the ports' axis, out past each port
    for p in parts:
        if p.group == "docking":
            continue
        for V, _ in drover.placed(p):
            near = np.hypot(V[:, 0], V[:, 2] - dock["z"]) < 4.0
            assert not (near & (np.abs(V[:, 1]) > dock["y_port"] - 0.01)).any(), p.key
    # the frame and the mount struts clear the module, the tunnel from the service section and those to the ships
    r_dock = drover.DOCK_R + drover.SHELL_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T
    r_tube = drover.TUBE_R + drover.SHELL_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T
    for key in ("dock-frame", "pair-mount"):
        Q = _along(by_key[key])
        beside = Q[np.abs(Q[:, 1]) < drover.DOCK_HALF]
        assert np.hypot(beside[:, 0], beside[:, 2] - dock["z"]).min() > r_dock + drover.STRUT_R, key
        ahead = Q[(Q[:, 2] > dock["z"] + drover.DOCK_R) & (Q[:, 2] < d["z_crew"] + 0.4)]
        for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
            assert np.hypot(ahead[:, 0], ahead[:, 1] - y_s).min() > r_tube + drover.STRUT_R, key
        behind = Q[(Q[:, 2] < dock["z"] - drover.DOCK_R) & (Q[:, 2] > front - 1.0)]
        assert np.hypot(behind[:, 0], behind[:, 1]).min() > r_tube + drover.STRUT_R, key


def test_safe_haven_fits_between_the_hulls_holds_the_crew_and_both_ships_open_into_it():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    hv = d["haven"]
    assert hv["area"] >= drover.CREW * drover.SHELTER_AREA  # room for everyone
    assert math.isclose(drover.SHELTER_WATER * 1000.0, 200.0)  # 20 g/cm2 of water
    water = by_key["haven-water"]
    assert math.isclose(S.volume(water.mesh) * 1000.0, hv["water_kg"]) and hv["water_kg"] > 20e3
    assert "living-water" not in by_key  # the shelter in the living ship is gone
    # its solids stay clear of both hulls; only the collars and the cage's ties reach them
    for key in ("haven-shell", "haven-water", "haven-tank", "haven-blanket", "haven-bumper"):
        Q = _along(by_key[key], 4)
        for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
            assert np.hypot(Q[:, 0], Q[:, 1] - y_s).min() > drover.R_HULL + 0.1, key
    collars = by_key["haven-collars"].mesh[0]
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
        assert np.hypot(collars[:, 0], collars[:, 1] - y_s).min() < drover.R_HULL  # each ship has collars into it
    # it lies between the two wide tubes, clear of their cages, and aft of the noses
    cw = drover.BETWEEN_R + drover.SHELL_T + drover.HDPE_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T + 0.4
    tubes = [d["z_crew"] + d["crew"]["floors"][i] + drover.TUBE_DZ for i in drover.TUNNEL_DECKS]
    assert tubes[0] + cw < hv["z"][0] - drover.HAVEN_DOME and hv["z"][1] + drover.HAVEN_DOME < tubes[1] - cw
    assert tubes[1] + cw < d["z_crew"] + drover.SS.Z_NOSE
    # the wall round each collar is clear of furniture, in each ship's own frame
    for key, _, y_s, turn in drover.PAIR:
        door = (math.degrees(math.atan2(-y_s, hv["x"])) - turn) % 360.0
        for p in parts:
            if p.group == "interior" and p.key.startswith(key) and not p.key.endswith(("windows", "people")):
                V = p.mesh[0]
                for deck in (drover.HAVEN_DECKS[0], drover.HAVEN_DECKS[-1]):
                    floor = d["crew"]["floors"][deck]
                    on = (V[:, 2] > floor + 0.01) & (V[:, 2] < floor + 2.4) & (np.hypot(V[:, 0], V[:, 1]) > 2.5)
                    bearing = np.degrees(np.arctan2(V[on, 1], V[on, 0])) % 360.0
                    assert not (np.abs((bearing - door + 180.0) % 360.0 - 180.0) < 8.0).any(), (p.key, deck)
    # the tubes between the ships: wider, with polyethylene, each in a cage
    keys = set(by_key)
    assert {
        "tubes-between-polyethylene",
        "tubes-between-shield-blanket",
        "tubes-between-aluminium-6061",
        "tube-cages",
    } <= keys
    assert drover.BETWEEN_R > drover.TUBE_R and "tubes-polyethylene" not in keys
