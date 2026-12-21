"""Reproducible hardware and failure-case checks for the permanent carrier."""

import json
import math

import manifold3d as md
import numpy as np
import pytest

from shipyard import drover as D
from shipyard import heavy_carrier as c
from shipyard import solids as S
from shipyard import starship as SS
from shipyard.parts import placed


@pytest.fixture(scope="module")
def dock():
    parts, data = c.build(False, False)
    return {p.key: p for p in parts}, data


def _hull(vertices, displacement):
    """Contains every intermediate position of a rigid straight stroke."""
    return md.Manifold.hull_points(np.vstack([vertices, vertices + displacement]))


def _empty(volume, objects):
    limits = np.array(volume.bounding_box()).reshape(2, 3)
    for key, o in objects.items():
        lo, hi = np.array(o.bounding_box()).reshape(2, 3)
        if np.any(lo >= limits[1] - 1e-9) or np.any(hi <= limits[0] + 1e-9):
            continue
        result = volume ^ o
        assert result.status() == md.Error.NoError, key
        assert abs(result.volume()) < 1e-10, (key, result.volume())


def test_machined_inherited_openings_including_armored_nodes(dock):
    by_key, data = dock
    assert not c.HOLES and not data["holes"]
    assert set(c.SURFACES) <= by_key.keys()
    assert data["cutoff_z"] == pytest.approx(data["z_crew"] + SS.Z_NOSE)
    assert data["crew"]["floors"][-3:] == pytest.approx([35.09, 37.59, 40.09])
    assert ("bridge", c.WATCH) in data["crew"]["rooms"]["living"]
    assert ("hygiene", c.WATCH) in data["crew"]["rooms"]["living"]
    assert ("observation", c.WATCH) in data["crew"]["rooms"]["working"]
    assert data["crew"]["cabins"] == D.CREW
    assert not set(by_key).intersection(c.TIP_ITEMS | {"pair-nose"})
    assert "pair-nose" in D.SURFACES
    assert not ({"pair-nose"} | c.TIP_ITEMS).intersection(c.SURFACES)
    assert data["comms"]["n_rdv"] == 12
    count = 0
    for key, holes in D.HOLES.items():
        # Test the physical meshes after placement, including the rotated lower copy.
        bodies = dict(enumerate(c._solid(m) for m in placed(by_key[key])))
        for hole in holes:
            probe = c._solid(S.tube(hole[:3], hole[3:6], hole[-1] - 0.002, n_around=48))
            _empty(probe, bodies)
            count += 1
    assert count == c.report()["sightlines"]["inherited_mesh_apertures"] == 72


def test_mass_closure_and_depleted_supplies(dock):
    parts, d = dock
    original = {p.key: p.total_kg for p in D.ship()[0]}
    assert sum(original.values()) == pytest.approx(d["main_kg"])
    assert d["removed_kg"] == pytest.approx(
        sum(kg - (parts[key].total_kg if key in parts else 0.0) for key, kg in original.items())
    )
    assert d["added_kg"] == pytest.approx(sum(p.total_kg for k, p in parts.items() if k not in original))
    assert d["carrier_kg"] == pytest.approx(sum(p.total_kg for p in parts.values()))
    assert d["carrier_kg"] == pytest.approx(d["main_kg"] - d["removed_kg"] + d["added_kg"])
    assert all(p.total_kg == 0 for p in parts.values() if p.material in ("ca-waste", "person"))
    assert d["goods_m3"] == pytest.approx(2 * S.volume(parts["ca-goods"].mesh))
    assert d["waste_m3"] == pytest.approx(2 * len(c.DIRTY) * c.ROWS * S.volume(c._pack_row()))
    assert d["goods_m3"] >= 253.92 and d["waste_m3"] >= 89.78
    assert d["goods_kg"] == pytest.approx(d["goods_m3"] * 40)
    assert d["waste_capacity_kg"] == pytest.approx(d["waste_m3"] * 90)
    assert c.stores_at(0)["waste_kg"] == 0
    start = d["goods_kg"] + d["svc"]["supplies_kg"]
    for day in (0, 90, 180, 270, 365):
        state = c.stores_at(day)
        assert state["covered"]
        assert state["reserve_kg"] == pytest.approx(d["haven"]["supplies_kg"])
        assert state["waste_kg"] == pytest.approx(day / 365 * (d["goods_kg"] * 0.50 + d["svc"]["supplies_kg"] * 0.09))
        assert state["soft_kg"] + state["service_kg"] + state["waste_kg"] + state["other_retained_kg"] == pytest.approx(
            start
        )
    assert c.stores_at(365)["spare_m3"] == pytest.approx(1.799, abs=0.001)
    assert c.stores_at(365, soft_yield=0.6)["spare_m3"] < -10
    assert c.stores_at(730, crew=16)["covered"]
    assert not c.stores_at(540)["covered"]
    for invalid in (
        {"day": -1},
        {"day": 1, "crew": 33},
        {"day": 30, "soft_yield": 1.2},
    ):
        with pytest.raises(ValueError):
            c.stores_at(**invalid)


def test_independent_armor_and_pressure_gate_sweeps(dock):
    keys, d = dock
    moving = {k for k in keys if k.startswith("ca-cover-") or k == "ca-gates"}
    # Local geometry is identical on the two barrels. Each closure is
    # compared to every fixed obstruction. Independent actuators cannot
    # strike one another because the three axial intervals are disjoint.
    fixed = {k: c._solid(p.mesh) for k, p in keys.items() if k.startswith("ca-") and k not in moving}
    gate_a, gate_b = sorted(c._solid(keys["ca-gates"].mesh).decompose(), key=lambda g: g.bounding_box()[2])
    assert gate_b.bounding_box()[2] - gate_a.bounding_box()[5] >= 2.35
    assert gate_b.bounding_box()[5] < min(keys[k].mesh[0][:, 2].min() for k in moving - {"ca-gates"})
    for k in moving:
        _empty(_hull(keys[k].mesh[0], (c.TRAVEL, 0, 0)), fixed)
    for upper in (True, False):
        for lower in (True, False):
            parts, data = c.build(upper, lower)
            assert {p.key for p in parts} == set(keys)
            assert data["carrier_kg"] == d["carrier_kg"]
            for p in parts:
                before = keys[p.key]
                assert p.mesh is before.mesh
                if p.key not in moving:
                    assert p.places == before.places
                else:
                    assert p.places[0][0] == pytest.approx(c.TRAVEL * upper)
                    # Only a dry service pad below. No open pressure path to cargo.
                    assert p.places[1][0] == pytest.approx(-c.TRAVEL * lower * (p.key != "ca-gates"))


def test_rack_retrieval_all_rows_and_shuttle_strokes(dock):
    parts, _ = dock
    lifts = ("ca-lift-clean", "ca-lift-return")
    for key in lifts:
        cart = parts[key].mesh[0]
        centre = (cart[:, 2].min() + cart[:, 2].max()) / 2
        hull = _hull(cart + [0, 0, c.STORE - 0.8 - centre], (0, 0, c.STORAGE_LEN + 0.35))
        _empty(
            hull,
            {k: c._solid(p.mesh) for k, p in parts.items() if k.startswith("ca-") and k != key},
        )

    # Park carts below. Withdraw the entire 660 x 740 mm return lid
    # before transferring a sealed pack. Vertical lift is 41 mm from the
    # shelf to mid-hatch. Clear inner ranks first and take each rank from
    # center to edge. No movement towards center need cross another pack.
    walls = {k: c._solid(parts[k].mesh) for k in ("ca-bins", "ca-tracks", "ca-rack-lights", "ca-access")}
    widest = max(w for _, _, w in c._pack_positions())
    assert widest < 0.66 and c.PACK_H < 0.74
    for row in range(c.ROWS):
        z = c.STORE + 0.05 + (row + 0.5) * c.PITCH
        # Equal pitch and cyclic rows. These are complete radial strokes.
        pack = c._solid(S.box(0.85, 3.882, -widest / 2, widest / 2, z - c.PACK_H / 2, z + c.PACK_H / 2))
        cover = c._solid(S.box(0.0, 1.50, -0.33, 0.33, z - 0.37, z + 0.37))
        for angle in c.SECTORS:
            _empty(pack.rotate((0, 0, angle)), walls)
            if angle in c.DIRTY:
                _empty(cover.rotate((0, 0, angle)), walls)
    for x, y, w in c._pack_positions():
        assert abs(y) + w / 2 < x * c.RACK_Y
        assert x + c.PACK_D < 3.89
        assert max(0.434, w) < 0.457  # smaller plan dimension of the sealed case


def test_trunk_clear_and_permanent_four_layer_face(dock):
    parts, d = dock
    opened, _ = c.build(True, False)
    # The full transfer route starts at the command well and runs through
    # the stowed slides and forward port. Use a circumscribed polygon.
    probe = md.Manifold.cylinder(c.PORT - c.WATCH + 0.01, 0.78 / math.cos(math.pi / 96), quality=96)
    _empty(
        probe.translate((0, D.Y_PAIR, d["z_crew"] + c.WATCH)),
        {p.key + str(i): c._solid(m) for p in opened if p.key.startswith("ca-") for i, m in enumerate(placed(p))},
    )
    # Compare every fixed layer to its actual unbroken annulus and every
    # moving layer to a full bore-sized plug. Never count goods as armor.
    for name, _, z0, t in c.LAYERS:
        z = c.HEAD + 3.78 + z0
        annulus = c._solid(c._ring(0.80, c.R_SKIN, z, z + t))
        assert (annulus - c._solid(parts["ca-" + name].mesh)).volume() < 1e-9
        throat = c._solid(c._ring(0, 0.80, c.COVER_Z + z0, c.COVER_Z + z0 + t))
        assert (throat - c._solid(parts["ca-cover-" + name].mesh)).volume() < 1e-9
    data = c.report()["protection"]
    assert data["loaded_kg_m2"] == data["depleted_kg_m2"] == pytest.approx(31.9)
    assert not data["verified_impact"] and not data["verified_dose"]


def test_berth_strength_failure_and_shadow_bounds(dock):
    parts, d = dock
    result = c.report()
    json.dumps(result, allow_nan=False)
    loads = result["loads"]
    case = loads["loaded"]
    assert case["peak_hardpoint_n"] > 50_000 and case["beam_mpa"] > 150
    assert case["brace_euler_n"] > 2 * case["brace_n"]
    assert case["screening_margin"] > 0 and not case["qualified"]
    assert loads["overload"]["screening_margin"] < 0
    assert loads["empty"]["pressure_n"] > 200_000
    sight = result["sightlines"]
    assert sight["min_shadow_margin_m"] > 0.30
    assert sight["node_to_approach_m"] > 0.23
    assert sight["camera_to_approach_m"] > 0.29
    # Compare the analytic rim bound against the original 72-point rim.
    vertex = np.vstack([v for k, p in parts.items() if p.group == "ca-comms" for v, _ in placed(p)])
    assert D.shadow_clearance_m(vertex[::7], d) >= sight["min_shadow_margin_m"] - 1e-8


def test_new_body_clears_original_thrusters_and_shoulder_sightlines(dock):
    parts, _ = dock
    body = {k + str(i): c._solid(m) for k, p in parts.items() if k.startswith("ca-") for i, m in enumerate(placed(p))}
    for pod, _ in placed(parts["pair-thrusters"]):
        start = pod.mean(0)
        axis = start - [0.0, math.copysign(D.Y_PAIR, start[1]), start[2]]
        axis /= np.linalg.norm(axis)
        outer = 0.30 + 36 * math.tan(math.radians(20))
        # Circumscribe the side jets for 36 m, well beyond the far shoulder.
        jet = md.Manifold.cylinder(
            36,
            0.30 / math.cos(math.pi / 64),
            outer / math.cos(math.pi / 64),
            quality=64,
        )
        angle = math.degrees(math.atan2(axis[1], axis[0]))
        _empty(jet.rotate((0, 90, angle)).translate(start), body)
    for x, y, _, _, _, z, r in D.HOLES["node-armor"]:
        _empty(
            md.Manifold.cylinder(30, r / math.cos(math.pi / 48), quality=48).translate((x, y, z)),
            body,
        )
    local = {k: c._solid(p.mesh) for k, p in parts.items() if k.startswith("ca-")}
    # Check beyond intentional central feed and aperture hardware.
    dish = md.Manifold.cylinder(20, 1.51, quality=64).rotate((-90, 0, 0)).translate((0, 7.00, c.HEAD + 1.0))
    laser = md.Manifold.cylinder(20, 0.11, quality=48).rotate((-90, 0, 0)).translate((-2.03, 5.131, c.HEAD + 1.0))
    for aperture in (dish, laser):
        _empty(aperture, local)
    for x in (-1.15, 1.15):
        path = md.Manifold.cylinder(24, 0.103, quality=48).translate((x, 5.73, c.HEAD + 3.651))
        _empty(path, local)
