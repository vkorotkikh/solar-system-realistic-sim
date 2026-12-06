"""Starship as solids: closed parts, the catalog's propellant, the published ring, and a ship that fits itself."""

import json
import math

from flight.catalog import get_vehicle
from shipyard import solids as S
from shipyard import starship, viewer


def test_every_part_is_a_closed_solid():
    parts, _ = starship.ship()
    for p in parts:
        assert S.open_edges(p.mesh) == 0, p.key
        assert S.volume(p.mesh) > 0, p.key


def test_propellant_matches_the_flight_catalog():
    parts, d = starship.ship()
    catalog = {t.name: t.capacity_kg for t in get_vehicle("starship-block3-ship").tanks}
    lox = sum(p.total_kg for p in parts if p.material == "liquid oxygen")
    ch4 = sum(p.total_kg for p in parts if p.material == "liquid methane")
    assert math.isclose(lox, catalog["lox"], rel_tol=2e-3)
    assert math.isclose(ch4, catalog["ch4"], rel_tol=2e-3)
    assert math.isclose(sum(t["capacity_kg"] for t in d["tanks"]), lox + ch4, rel_tol=1e-9)


def test_a_ring_weighs_what_the_source_says():
    ring = next(p for p in starship.ship()[0] if p.key == "ring")
    assert len(ring.places) == starship.N_RINGS
    assert abs(ring.copy_kg / starship.RING_KG - 1) < 0.03


def test_tanks_and_engines_fit_inside_the_hull():
    _, d = starship.ship()
    assert d["z_forward"] + starship.DOME_DEPTH < d["z_nose"]  # the forward dome stays inside the rings
    assert len(d["engines"]) == 6
    for e in d["engines"]:
        exit_r = starship.RSL_EXIT_R if e["kind"] == "sea level" else starship.RVAC_EXIT_R
        assert math.hypot(*e["mount"][:2]) + exit_r < starship.RI
    length = {"sea level": starship.RSL_LEN, "vacuum": starship.RVAC_LEN}
    assert min(e["mount"][2] - length[e["kind"]] for e in d["engines"]) >= -1e-9  # no nozzle below the skirt


def test_tiles_come_from_the_published_count():
    _, d = starship.ship()
    assert 0.15 < d["tiles"]["flats_m"] < 0.3
    assert 0.7 * starship.N_TILES < d["tiles"]["count"] < starship.N_TILES


def test_the_viewer_writes_a_page(tmp_path):
    data = viewer.ship_data(starship)
    json.dumps(data)
    viewer.build(data, tmp_path / "starship.html")
    assert "Starship ship, Block 3" in (tmp_path / "starship.html").read_text(encoding="utf-8")


def test_every_skin_names_a_part_and_a_kind_the_viewer_draws():
    keys = {p.key for p in starship.ship()[0]}
    kinds = {"hull", "flap", "tiles", "tile-panel", "steel"}
    for key, spec in starship.SURFACES.items():
        assert key in keys, key
        assert spec["kind"] in kinds, (key, spec)
    assert "SKIN_KIND" in (viewer.TEMPLATE.read_text(encoding="utf-8"))


def test_the_nose_ends_in_a_round_tip_at_the_ships_height():
    assert abs(starship.TIP_ZC + starship.NOSE_TIP_R - starship.LENGTH) < 1e-6
    assert starship.nose_r(starship.Z_NOSE) == starship.R_HULL
    assert starship.nose_r(starship.LENGTH) == 0.0
