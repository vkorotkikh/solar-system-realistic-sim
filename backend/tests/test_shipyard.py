"""Ship solids: the builders against hand sums, and Drover against its sources and the fleet's figures."""

import json
import math
import re

import numpy as np
from scipy.spatial import cKDTree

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
    assert {
        "ship",
        "reactor",
        "tank-wall",
        "crew-cutaway",
        "bridge",
        "service",
        "haven",
        "haven-inside",
        "docking-node",
        "docking-tube",
        "crew-tubes",
        "power-module",
        "equipment",
        "comms",
    } <= {v["key"] for v in data["views"]}
    assert all(v["cut"] is None or v["cut"][0] in ("lengthwise", "across") for v in data["views"])


def test_arrays_share_the_owners_area_clear_of_the_docking_ports():
    parts, d = drover.ship()
    a = d["arrays"]
    assert drover.POWER_NEED_W == 32 * 5e3 + 20e3  # DRA 5.0: ~30 kWe of life support for six, ~10 coolers, ~10 comms
    blankets = next(p for p in parts if p.key == "array-blankets")
    assert len(blankets.places) == 8
    assert math.isclose(8 * S.volume(blankets.mesh) / drover.BLANKET_T, 4500.0, rel_tol=1e-9)  # the owner's area
    assert math.isclose(a["power"][drover.MARS_AU], 450e3, rel_tol=1e-9)  # DRA 5.0: 10 m2 per kWe at Mars
    # both rings on the power module's wide frame, the forward wings short of the haven's frame
    assert d["array_rings"] == [d["z_pwr"] + drover.PWR_LEN / 4, d["z_pwr"] + 3 * drover.PWR_LEN / 4]
    assert sorted(a["z"]) == sorted(d["array_rings"])
    lo, hi = d["z_pwr"], d["z_pwr"] + drover.PWR_LEN
    assert all(lo < z - drover.WING_W / 2 and z + drover.WING_W / 2 < hi for z in a["z"])
    truss = next(p for p in parts if p.key == "pwr-truss").mesh[0]
    assert np.hypot(truss[:, 0], truss[:, 1]).max() > drover.R_HULL + 1.0  # wider than the hull
    assert math.isclose(d["array_mount_r"], np.hypot(truss[:, 0], truss[:, 1]).max(), abs_tol=0.02)
    corners = np.vstack([m[0] for p in parts if p.group == "power" and p.key != "pwr-truss" for m in drover.placed(p)])
    assert corners[:, 2].max() < d["haven"]["z0"]
    # this far aft the deployed tips leave the shield's shadow; rolled up for a burn, the wings are inside it
    assert drover.shadow_clearance_m(corners, d) < 0 < a["stowed_clearance"]


def test_service_section_carries_a_years_supplies_and_batteries_for_the_longest_burn():
    parts, d = drover.ship()
    svc = d["svc"]
    assert math.isclose(svc["supplies_kg"], 32 * 5370 / 6, rel_tol=1e-9)  # a year at DRA 5.0's 5.37 t per six
    assert svc["rack_kg"] >= svc["supplies_kg"]  # the racks hold it at the assumed packing density
    assert svc["n_batt"] * drover.BATTERY_KWH * drover.BATTERY_DOD >= 180 * 349 / 60  # 180 kW through 349 min
    assert svc["n_bcdu"] * drover.BCDU_W >= drover.POWER_NEED_W  # the charge units carry the whole load
    # the power module follows the last tank, and the compartment rides inside its frame
    assert math.isclose(d["z_pwr"], d["z_tank"][-1] + d["tank"]["length"] + drover.DOCK_SKIRT)
    assert math.isclose(d["z_crew"], d["z_pwr"] + drover.PWR_LEN + drover.MOUNT_LEN)
    assert not any(p.key == "svc-truss" for p in parts)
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


def _corridor_clear(parts, groups, inside):
    """No vertex of any part outside `groups` lies where `inside(V)` says a visiting craft flies in."""
    for p in parts:
        if p.group in groups:
            continue
        for V, _ in drover.placed(p):
            assert not inside(V).any(), p.key


def test_safe_haven_lies_behind_the_pair_holds_the_crew_water_and_supplies_and_docks_at_both_ends():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    hv = d["haven"]
    front = d["z_pwr"] + drover.PWR_LEN
    assert front < hv["z0"] < hv["z1"] < d["z_crew"]  # between the power module and the Starships' skirts
    assert hv["shelter_m2"] >= drover.CREW * drover.SHELTER_AREA  # room for everyone inside the water walls
    assert math.isclose(S.volume(by_key["haven-water"].mesh) * 1000.0, hv["water_kg"]) and hv["water_kg"] > 30e3
    assert math.isclose(hv["supplies_kg"], drover.CREW * 5370 / 6 * drover.HAVEN_RESERVE_DAYS / 365)
    assert hv["rack_kg"] >= hv["supplies_kg"]  # its racks hold the reserve
    assert drover.HAVEN_R > 1.5  # wider than the docking gallery it replaced
    # its ports stand past both ships and past the frame, with nothing else in a 4 m corridor out from each
    ports = by_key["haven-ports"].mesh[0]
    assert math.isclose(ports[:, 1].max(), hv["y_port"]) and math.isclose(ports[:, 1].min(), -hv["y_port"])
    assert hv["y_port"] > drover.Y_PAIR + drover.R_HULL and hv["y_port"] > drover.FRAME_STATIONS[-1] + 0.5
    _corridor_clear(
        parts,
        ("haven",),
        lambda V: (np.hypot(V[:, 0], V[:, 2] - hv["z"]) < 4.0) & (np.abs(V[:, 1]) > hv["y_port"] - 0.01),
    )
    # the frame and the mount struts clear the haven, the tunnel from the service section and those to the ships
    r_haven = drover.HAVEN_R + drover.SHELL_T + drover.SHELTER_WATER + drover.HAVEN_TANK_T + drover.TUBE_STANDOFF
    r_tube = drover.TUBE_R + drover.SHELL_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T
    for key in ("haven-frame", "pair-mount"):
        Q = _along(by_key[key])
        beside = Q[np.abs(Q[:, 1]) < drover.HAVEN_HALF]
        assert np.hypot(beside[:, 0], beside[:, 2] - hv["z"]).min() > r_haven + drover.STRUT_R, key
        ahead = Q[(Q[:, 2] > hv["z"] + drover.HAVEN_R) & (Q[:, 2] < d["z_crew"] + 0.4)]
        for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
            assert np.hypot(ahead[:, 0], ahead[:, 1] - y_s).min() > r_tube + drover.STRUT_R, key
        behind = Q[(Q[:, 2] < hv["z"] - drover.HAVEN_R) & (Q[:, 2] > front - 1.0)]
        assert np.hypot(behind[:, 0], behind[:, 1]).min() > r_tube + drover.STRUT_R, key
    # the shelter in the living ship is gone; the haven is the shelter now
    assert "living-water" not in by_key


def test_docking_node_fits_between_the_hulls_both_ships_open_into_it_and_its_port_is_clear():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    nd = d["node"]
    for key in ("node-shell", "node-blanket", "node-bumper"):
        Q = _along(by_key[key], 4)
        for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
            assert np.hypot(Q[:, 0], Q[:, 1] - y_s).min() > drover.R_HULL + 0.1, key
    collars = by_key["node-collars"].mesh[0]
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
        assert np.hypot(collars[:, 0], collars[:, 1] - y_s).min() < drover.R_HULL  # each ship has collars into it
    # a node in each valley; each port faces outboard at the end of its tube, with nothing else in a 4 m corridor
    port = by_key["node-port"].mesh[0]
    assert math.isclose(port[:, 0].min(), nd["port_x"]) and math.isclose(port[:, 0].max(), -nd["port_x"])
    assert nd["port_x"] < nd["stowed_x"] < nd["x"] - nd["r_out"] - 0.5  # the tube reaches out, and pulls back in
    stowed = by_key["node-port-stowed"]
    assert by_key["node-port"].shown and not stowed.shown and stowed.total_kg == 0.0  # one tube, two states
    assert math.isclose(stowed.mesh[0][:, 0].min(), nd["stowed_x"])
    _corridor_clear(
        parts,
        ("docking",),
        lambda V: (np.hypot(V[:, 1], V[:, 2] - nd["port_z"]) < 4.0) & (np.abs(V[:, 0]) > -nd["port_x"] - 0.01),
    )
    # the tube's sections nest: each is narrower than the one before, and still overlaps it when extended
    assert all(a - drover.TELE_WALL > b for a, b in zip(drover.TELE_SEGS, drover.TELE_SEGS[1:]))
    frame = _along(by_key["node-frame"], 6)
    beyond = frame[np.abs(frame[:, 0]) > -nd["x"]]
    assert np.hypot(beyond[:, 1], beyond[:, 2] - nd["port_z"]).min() > drover.TELE_SEGS[0] + 0.07 + drover.STRUT_R
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):  # its ties end on the hulls, and nothing of it goes further in
        assert np.hypot(frame[:, 0], frame[:, 1] - y_s).min() > drover.R_HULL - drover.STRUT_R
    # it lies between the two wide tubes, clear of their cages, and aft of the noses
    cw = drover.BETWEEN_R + drover.SHELL_T + drover.HDPE_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T + 0.4
    tubes = [d["z_crew"] + d["crew"]["floors"][i] + drover.TUBE_DZ for i in drover.TUNNEL_DECKS]
    assert tubes[0] + cw < nd["z"][0] - drover.DNODE_DOME and nd["z"][1] + drover.DNODE_DOME < tubes[1] - cw
    assert tubes[1] + cw < d["z_crew"] + drover.SS.Z_NOSE
    # the wall round each collar is clear of furniture, in each ship's own frame
    for (key, _, y_s, turn), sx in ((k, sx) for k in drover.PAIR for sx in (1, -1)):
        door = (math.degrees(math.atan2(-y_s, sx * nd["x"])) - turn) % 360.0
        for p in parts:
            if p.group == "interior" and p.key.startswith(key) and not p.key.endswith(("windows", "people")):
                V = p.mesh[0]
                for deck in drover.DNODE_DOORS:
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


def test_comms_and_sensors_stand_on_the_noses_and_every_port_has_two_rendezvous_sensors():
    parts, d = drover.ship()
    comms = [p for p in parts if p.group == "comms"]
    assert {"comm-masts", "comm-dishes", "comm-lasers", "sensor-trackers", "comm-lga", "sensor-rendezvous"} <= {
        p.key for p in comms
    }
    dishes = next(p for p in comms if p.key == "comm-dishes").mesh[0]
    tip = d["z_crew"] + drover.SS.LENGTH
    assert dishes[:, 2].min() > tip  # above the noses, where nothing stands ahead of them
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):  # one on each ship, 3 m across
        V = dishes[np.sign(dishes[:, 1]) == np.sign(y_s)]
        assert math.isclose(np.ptp(V[:, 0]), drover.HGA_D, rel_tol=0.02)
    assert d["comms"]["n_rdv"] == 2 * 4  # two at each of the haven's two ports and the nodes' two
    every = np.vstack([m[0][::3] for p in comms for m in drover.placed(p)])
    assert drover.shadow_clearance_m(every, d) > 0  # all in the shields' shadow


def test_service_compartment_and_equipment_ride_inside_the_power_modules_frame_clear_of_its_tubes_and_the_tunnel():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    z0, z1 = d["z_pwr"], d["z_pwr"] + drover.PWR_LEN
    inner = drover.PWR_R * math.cos(math.radians(22.5)) - drover.STRUT_R  # the frame's faces, less its tubes
    frame = np.vstack([_along(by_key[k], 24) for k in ("pwr-truss", "pwr-adapters")])
    tunnel = drover.TUBE_R + drover.SHELL_T + drover.TUBE_STANDOFF + drover.TUBE_BUMPER_T
    service = [p for p in parts if p.group == "service"]
    assert {"svc-compartment", "svc-batteries", "svc-bcdus", "equip-decks", "equip-gyros", "equip-oxygen"} <= {
        p.key for p in service
    }
    brackets = by_key["equip-brackets"].mesh[0]  # these reach out to the longerons on purpose
    assert math.isclose(np.hypot(brackets[:, 0], brackets[:, 1]).max(), drover.PWR_R - drover.STRUT_R, abs_tol=0.01)
    for p in service:
        if p.key == "equip-brackets":
            continue
        V = np.vstack([m[0] for m in drover.placed(p)])
        r = np.hypot(V[:, 0], V[:, 1])
        assert z0 < V[:, 2].min() and V[:, 2].max() < z1 and r.max() < inner, p.key
        near = frame[(frame[:, 2] > V[:, 2].min() - 0.5) & (frame[:, 2] < V[:, 2].max() + 0.5)]
        if len(near):  # no vertex inside one of the frame's tubes
            gap = cKDTree(near).query(V)[0].min()  # every vertex against every frame point, without an all-pairs array
            assert gap > drover.STRUT_R, p.key
        if p.key.startswith("equip-"):  # the decks' gear leaves the crew tunnel clear
            assert r.min() > tunnel + 0.2, p.key
    assert d["equip"]["o2_kg"] == drover.CREW * drover.O2_KG_DAY * drover.O2_DAYS
    assert d["equip"]["momentum"] == 4 * 4760.0  # the station's four gyroscopes
    zs = lambda *keys: np.vstack([m[0] for k in keys for m in drover.placed(by_key[k])])[:, 2]  # noqa: E731
    aft_gear = zs("equip-gyros", "equip-pump", "equip-ammonia", "equip-spares")
    fwd_gear = zs("equip-oxygen", "equip-nitrogen")
    svc = zs("svc-compartment", "svc-batteries", "svc-bcdus", "svc-rails", "svc-supplies")
    assert aft_gear.max() < zs("svc-batteries", "svc-bcdus").min() and svc.max() < fwd_gear.min()  # a deck each end
    assert aft_gear.min() - z0 < drover.PWR_BAY + 0.1 and z1 - fwd_gear.max() < drover.PWR_BAY  # at the frame's ends
    assert drover.SERVICE_LEN == 1.5 * 18.0  # the owner's ask: half as long again
    assert d["length"] < 300.0  # the compartment rides in the power module, with no truss of its own


def test_every_crew_tube_opens_through_the_walls_it_meets_and_the_haven_reaches_aft():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    holes = d["holes"]
    assert {
        k: len(v) for k, v in holes.items() if k in ("pair-ring", "pair-aft-dome", "haven-shell", "haven-floor")
    } == {
        "pair-ring": 4 + 8,  # both ends of the two tubes between the ships, and the node collars
        "pair-aft-dome": 2,
        "haven-shell": 3,  # the tube up from the service compartment, and one up into each ship
        "haven-floor": 1,
    }
    assert d["n_hatches"] == 4 + 8 + 2 + 2 + 1
    for x0, y0, z0, x1, y1, z1, r in holes["pair-ring"]:  # each cut sits on a hull, across it
        mid = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
        axis = min((np.array([0.0, s * drover.Y_PAIR]) for s in (1, -1)), key=lambda a: np.linalg.norm(mid - a))
        assert math.isclose(np.linalg.norm(mid - axis), drover.R_HULL, abs_tol=0.01) and r == drover.HATCH_R
    (x0, y0, z0, x1, y1, z1, r) = holes["haven-floor"][0]
    assert x0 == x1 == y0 == y1 == 0.0 and z0 < d["haven_floor_z"] < z1  # right over the tube from aft
    # the way aft: the compartment's ladder, up the tube and trunk through the floor; and up from the floor into each ship
    ladders = [m[0] for m in drover.placed(by_key["crew-ladders"])][0]
    near = lambda y: ladders[np.abs(ladders[:, 1] - y) < 0.1]  # noqa: E731
    floor, apex = d["haven_floor_z"], d["z_crew"] + drover.PAIR_AFT_APEX
    aft = near(0.0)
    assert (
        aft[:, 2].min() <= d["z_pwr"] + d["svc"]["apex_fwd"] - drover.NODE_END_H + 0.01
        and aft[:, 2].max() > floor + 0.9
    )
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
        up = near(y_s)
        assert up[:, 2].min() <= floor + 0.01 and up[:, 2].max() >= apex
    ship_ladders = np.vstack([m[0] for m in drover.placed(by_key["pair-ladders"])])
    assert ship_ladders[:, 2].min() <= apex + 0.11  # each ship's own ladder starts at its aft dome's hatch


def test_each_docking_node_carries_an_armored_sensor_bay_clear_of_the_hulls_and_the_valley_thrusters():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    nd = d["node"]
    top = nd["z"][1] + drover.DNODE_DOME  # the node's forward end
    cap = np.array(nd["cap"])
    edges = np.roll(cap, -1, axis=0) - cap
    inside = lambda q: all(e[0] * (q - c)[1] - e[1] * (q - c)[0] >= -1e-9 for c, e in zip(cap, edges))  # noqa: E731
    # the plates cover the node's forward end, out to 1.8 m from the ships' centre plane where the tube between them runs
    for a in np.linspace(0.0, 2 * math.pi, 72, endpoint=False):
        q = np.array([nd["x"] + nd["r_out"] * math.cos(a), nd["r_out"] * math.sin(a)])
        if q[0] <= -1.85:
            assert inside(q), q
    assert top < nd["z_deck"] < nd["z_ridge"] < nd["z_armor"]  # node, sensor deck, the frame's ridge, the armor's
    assert nd["z_ridge"] - d["z_crew"] <= drover.NODE_NOSE_TOP  # under the valley thrusters
    armor = np.vstack([m[0] for m in drover.placed(by_key["node-armor"])])
    # the armor is a V: all of it lies on two faces that fall away at the armor's slope from a ridge over the node's axis
    fall = np.abs(np.abs(armor[:, 0]) + nd["x"]) * math.tan(math.radians(drover.ARMOR_SLOPE))
    assert np.abs(nd["z_armor"] - fall - armor[:, 2]).max() < 0.06  # a plate's thickness and the cap along the ridge
    ridge = armor[armor[:, 2] > nd["z_armor"] - 0.03]
    assert (
        np.abs(np.abs(ridge[:, 0]) + nd["x"]).max() < 0.06 and np.ptp(ridge[:, 1]) > 2 * nd["r_out"]
    )  # across the valley
    low = armor[armor[:, 2] < top]  # only the outboard face's eave reaches back past the node's end, outboard of it
    assert len(low) and (np.abs(low[:, 0]) > -nd["x"] + nd["r_out"]).all()
    assert len(d["holes"]["node-armor"]) == 8  # four ports in each node's armor
    keys = ("node-frame", "node-armor", "node-armor-blanket", "node-sensor-deck", "node-sensors", "node-radome")
    V = np.vstack([_along(by_key[k], 8) for k in keys])  # along every edge: a plate's corners alone say too little
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):  # nothing goes into a hull further than a tie's end
        assert np.hypot(V[:, 0], V[:, 1] - y_s).min() > drover.R_HULL - drover.STRUT_R
    # nor into the 20 degree cone of either thruster that fires across each valley
    pods = [m[0].mean(axis=0) for m in drover.placed(by_key["pair-thrusters"])]
    for c in (c for c in pods if abs(c[1]) < drover.Y_PAIR):
        axis = np.array([c[0], c[1] - math.copysign(drover.Y_PAIR, c[1]), 0.0])
        axis /= np.linalg.norm(axis)
        w = V - c
        along = w @ axis
        off = np.linalg.norm(w - along[:, None] * axis, axis=1)
        assert not ((along > 0) & (off < math.tan(math.radians(20.0)) * along + 0.3)).any(), c


def test_each_docking_node_frame_is_joined_by_hubs_strutted_to_rings_on_the_node_and_padded_onto_the_hulls():
    parts, d = drover.ship()
    by_key = {p.key: p for p in parts}
    nd = d["node"]
    fit = cKDTree(np.vstack([m[0] for m in drover.placed(by_key["node-fittings"])]))
    frame = cKDTree(_along(by_key["node-frame"], 6))
    both = lambda q: [np.array(q), np.array(q) * [-1.0, 1.0, 1.0]]  # noqa: E731  on the node on -x, and on its twin
    # a hub at every joint, and tubes running into it
    assert len(nd["joints"]) > 30
    for q in (m for j in nd["joints"] for m in both(j)):
        assert fit.query(q)[0] < drover.HUB_R + 0.01 and frame.query(q)[0] < drover.STRUT_R + 0.01
    # every tie ends on a hull, on a pad; half go to each Starship
    ties = np.array(nd["hull_ties"])
    for y_s in (drover.Y_PAIR, -drover.Y_PAIR):
        mine = ties[np.sign(ties[:, 1]) == np.sign(y_s)]
        assert len(mine) == len(ties) // 2
        assert np.allclose(np.hypot(mine[:, 0], mine[:, 1] - y_s), drover.R_HULL)
    for q in (m for b in ties for m in both(b)):
        assert fit.query(q)[0] < 0.05 and frame.query(q)[0] < drover.STRUT_R + 0.01  # a tube's wall round its end
    # a ring round the node's barrel at each station along it, with a strut from each of the four longerons
    assert len(nd["ring_z"]) >= 3 and all(nd["z"][0] < z < nd["z"][1] for z in nd["ring_z"])
    assert nd["r_out"] < nd["ring_r"] < nd["r_out"] + drover.DNODE_CLEAR  # outside the bumper, clear of the hulls
    for z in nd["ring_z"]:
        for a in np.radians(np.arange(0.0, 360.0, 30.0)):
            for q in both((nd["x"] + nd["ring_r"] * math.cos(a), nd["ring_r"] * math.sin(a), z)):
                assert fit.query(q)[0] < 0.13, z  # the ring goes all the way round (its mesh has a vertex every 0.2 m)
        ends = frame.query_ball_point([nd["x"], 0.0, z], nd["ring_r"] + 0.3)
        feet = frame.data[ends]
        feet = feet[np.abs(feet[:, 2] - z) < 0.07]  # the struts' feet, just outside the ring
        bearings = np.degrees(np.arctan2(feet[:, 1], feet[:, 0] - nd["x"])) % 360.0
        assert len(set(np.round(bearings / 20.0))) == 4, z


def test_every_drover_skin_names_a_part_and_a_kind_the_viewer_draws_and_the_node_skins_follow_its_geometry():
    parts, d = drover.ship()
    keys = {p.key for p in parts}
    template = viewer.TEMPLATE.read_text(encoding="utf-8")
    kinds = set(re.findall(r"'?([a-z-]+)'?: \d", template.split("const SKIN_KINDS = {", 1)[1].split("}", 1)[0]))
    assert {"armor", "panels", "frame", "solar"} <= kinds
    for key, spec in drover.SURFACES.items():
        assert key in keys and spec["kind"] in kinds, (key, spec)
    assert set(drover.FRAME_KEYS) <= keys and all(drover.SURFACES[k]["kind"] == "frame" for k in drover.FRAME_KEYS)
    nd = d["node"]
    armor = drover.SURFACES["node-armor"]
    for name in re.findall(
        r"'(\w+)'", template.split("7: [[", 1)[1].split("\n", 1)[0]
    ):  # every number its shader reads
        assert math.isfinite(armor[name]), name
    assert armor["ridge"] == -nd["x"] and armor["tan"] == math.tan(
        math.radians(drover.ARMOR_SLOPE)
    )  # the V it is drawn on
    assert armor["x_in"] < armor["ridge"] < armor["cut"] < armor["x_out"]
    for nx, ny in ((armor["n1x"], armor["n1y"]), (armor["n2x"], armor["n2y"])):
        assert math.isclose(math.hypot(nx, ny), 1.0) and ny > 0
    hull = drover.SURFACES["node-bumper"]
    assert hull == drover.SURFACES["node-shell"] and hull["axis_x"] == -nd["x"] and hull["z0"] == nd["z"][0]
    assert math.isclose(hull["row"] * 10, nd["z"][1] - nd["z"][0])  # whole rows of panels along the barrel
