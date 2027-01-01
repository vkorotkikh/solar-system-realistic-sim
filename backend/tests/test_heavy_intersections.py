"""Small counterexamples for the static interference audit."""

import json

import numpy as np
import pytest

from shipyard import heavy_intersections as I
from shipyard import solids as S
from shipyard.parts import Part


def _part(key, mesh, **kwargs):
    return Part(key, key, "test", "test", mesh, "assumed", [], **kwargs)


def test_faces_touch_positive_gaps_and_overlapping_bounds_are_clear():
    # A ring's axis-aligned bounding box fills its empty bore.
    ring = _part("ring", S.revolve([(1, 0), (2, 0), (2, 1), (1, 1)], 32))
    axle = _part("axle", S.box(-0.5, 0.5, -0.5, 0.5, 0, 1))
    top = _part("mate", S.box(-0.5, 0.5, -0.5, 0.5, 1, 2))
    gap = _part("above", S.box(-0.5, 0.5, -0.5, 0.5, 2.00001, 3))
    report = I.audit([ring, axle, top, gap])
    assert not report["overlaps"] and not report["invalid"]
    assert report["contacts"] == 1
    assert report["candidates"] > report["contacts"]
    json.dumps(report, allow_nan=False)


def test_inside_is_an_overlap_and_placement_applies_turn_before_translation():
    big = _part("case", S.box(-1, 1, -1, 1, 0, 3), places=[(3, -6, 300, 90)])
    inside = _part(
        "load",
        S.box(0, 0.2, 0, 0.3, 0.5, 0.8),
        places=[(0, 0, 0, 0), (3, -6, 300, 180)],
    )
    report = I.audit([big, inside])
    assert not report["invalid"]
    (hit,) = report["overlaps"]
    assert (hit["a"], hit["b"], hit["copy_b"]) == ("case", "load", 1)
    assert hit["m3"] == pytest.approx(0.018)
    assert hit["xyz_m"] == pytest.approx([2.9, -6.15, 300.65])


def test_cavity_is_empty_and_interior_against_wall_interferes():
    outer, inner = S.box(-2, 2, -2, 2, -2, 2), S.box(-1, 1, -1, 1, -1, 1)
    shell = _part("wall", S.merge([outer, (inner[0], inner[1][:, ::-1])]))
    load = _part(
        "load",
        S.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5),
        places=[(0, 0, 0, 0), (1, 0, 0, 0)],
    )
    report = I.audit([shell, load])
    assert not report["invalid"]
    assert report["contacts"] == 1
    (hit,) = report["overlaps"]
    assert hit["a"] == "wall" and hit["copy_b"] == 1 and hit["m3"] == pytest.approx(0.5)


def test_same_key_and_hidden_hardware_are_checked_for_each_copy():
    part = _part(
        "rails",
        S.merge([S.box(0, 1, 0, 1, 0, 1), S.box(0.99, 1.2, 0, 1, 0, 1)]),
        places=[(0, 0, 0, 0), (5, 0, 0, 90)],
        shown=False,
    )
    report = I.audit([part])
    assert len(report["overlaps"]) == 2
    assert report["cached"] >= 1
    assert report["shells"] == 4
    for hit in report["overlaps"]:
        assert hit["copy_a"] == hit["copy_b"]
        assert hit["shell_a"] != hit["shell_b"]
        assert hit["m3"] == pytest.approx(0.01)
    assert report["overlaps"][1]["xyz_m"] == pytest.approx([4.5, 0.995, 0.5])


def test_repeated_placements_can_hit_each_other_and_baseline_never_hides_changes():
    box = S.box(0, 1, 0, 1, 0, 1)
    pair = _part("pair", box, places=[(0, 0, 0, 0), (0.9, 0, 0, 0)])
    audit = I.Auditor()
    baseline = audit.audit([pair], baseline=True)
    assert baseline["overlaps"][0]["m3"] == pytest.approx(0.1)
    assert audit.audit([pair])["overlaps"][0]["inherited"]
    pair.places[1] = (0.8, 0, 0, 0)
    assert not audit.audit([pair])["overlaps"][0]["inherited"]
    pair.places[1] = (0.9, 0, 0, 0)
    pair.mesh = S.box(0, 2, 0, 1, 0, 1)
    assert not audit.audit([pair])["overlaps"][0]["inherited"]


@pytest.mark.parametrize("failure", ["missing", "inverted", "nonfinite", "collapsed", "crossed"])
def test_reports_invalid_solid_even_when_it_is_alone(failure):
    vertices, faces = S.box(0, 1, 0, 1, 0, 1)
    if failure == "missing":
        faces = faces[:-1]
    elif failure == "inverted":
        faces = faces[:, ::-1]
    elif failure == "nonfinite":
        vertices[0, 0] = np.nan
    elif failure == "collapsed":
        vertices[1] = (vertices[0] + vertices[2]) / 2
    else:
        # Drive a corner through the opposite face. Topology and total volume survive.
        vertices[6] = (0.75, 0.6, -0.25)
        assert S.volume((vertices, faces)) > 0
        assert S.open_edges((vertices, faces)) == 0
    report = I.audit([_part("bad", (vertices, faces))])
    assert report["invalid"][0]["a"] == "bad"
    json.dumps(report, allow_nan=False)


def test_inherited_recut_pair_requires_geometric_inclusion():
    # A welded plate in place of two adjacent strips may inherit their old
    # joint penetration, but an equal-volume intersection elsewhere is new.
    rails = _part("rails", S.merge([S.box(x, x + 1, 0, 1, 0, 1) for x in (0, 1)]))
    pin = _part("pin", S.box(0.9, 1.1, 0.2, 0.4, -0.3, 0.3))
    audit = I.Auditor()
    audit.audit([rails, pin], baseline=True)
    rails.mesh = S.box(0, 2, 0, 1, 0, 1)
    assert audit.audit([pin, rails])["new"] == 0
    pin.places[0] = (0.05, 0, 0, 0)
    assert audit.audit([pin, rails])["new"] == 1
    pin.places[0] = (0, 0, 0, 0)
    pin.key = "new-pin"
    assert audit.audit([pin, rails])["new"] == 1


def test_axis_sweep_matches_exhaustive_aabb_check():
    rng = np.random.default_rng(29)
    minimum = rng.normal(size=(240, 3))
    maximum = minimum + rng.lognormal(-2, 1.75, minimum.shape)
    minimum[0] = maximum[1]
    bounds = np.stack((minimum, maximum), axis=1)
    intersects = np.all(minimum[:, None] <= maximum[None, :] + I.CONTACT_M, axis=-1)
    expected = set(zip(*np.where(np.triu(intersects & intersects.T, 1))))
    actual = list(I._pairs(bounds))
    assert sorted(actual) == sorted(expected)


def test_only_inactive_massless_references_are_excluded_from_summary():
    box = S.box(0, 1, 0, 1, 0, 1)
    parts = [
        _part("alt", box, shown=False, mass_kg=0.0),
        _part("actual", box, shown=False, mass_kg=3.0),
        _part("figure", box, shown=True, mass_kg=0.0),
    ]
    result = I._summary(I.Auditor(), parts)
    assert result["references"] == ["alt"]
    assert result["new"] == 1
    assert result["overlaps"][0]["m3"] == pytest.approx(1.0)


@pytest.mark.parametrize("vehicle", ["crew", "freight"])
def test_every_lander_phase_including_intermediate_freight_parking(vehicle):
    from shipyard import heavy

    # Include the installed cabin, fittings, rover and rigging in the same
    # static audit. Component tests exercise their additional moving poses.
    expected = {getattr(mission, vehicle) for mission in heavy.STATES.values()} - {None}
    if vehicle == "freight":
        # In particular the last two rack transfers used to clip the platform toe.
        expected.update(key for key, _ in heavy.freight.route())
    states = I.report(vehicle)["states"]
    assert set(states) == expected
    for phase, row in states.items():
        assert not row["references"], phase
        assert row["shells"] >= row["placements"] > 0 and row["contacts"] > 0
        assert not row["invalid"], (phase, row["invalid"])
        assert not row["overlaps"], (phase, row["overlaps"][:3])


def test_actual_docked_contacts_on_flipped_roofs_and_pad_contacts_at_grade():
    from shipyard import heavy

    for state, keys, expected in [
        (
            "both",
            {"ca-ring", "cr-port", "fr-coupling"},
            {("ca-ring", "cr-port"): 1, ("ca-ring", "fr-coupling"): 1},
        ),
        (
            "redocked",
            {"ca-ring", "cr-port", "fr-coupling"},
            {("ca-ring", "cr-port"): 1},
        ),
        (
            "deployed",
            {"site-ground", "cr-pad", "fr-shoes"},
            {("cr-pad", "site-ground"): 8, ("fr-shoes", "site-ground"): 4},
        ),
    ]:
        row = I.audit(p for p in heavy.assembly(state)[0] if p.key in keys)
        assert not row["invalid"] and not row["overlaps"], state
        assert {(r["a"], r["b"]): r["count"] for r in row["interface_contacts"]} == expected


def test_partial_door_can_hit_a_lander_even_when_ends_are_clear():
    # A parked rail and two copies of the same door. The upper leaf
    # touches the rail while the moving door passes the lander fitting.
    door = _part("sg-leaf", S.box(0, 1, 0, 1, 0, 1), places=[(0, 6, 300, 0), (0, -6, 300, 0)])
    rail = _part("ca-support", S.box(0, 5, 6, 7, 301, 302))
    fitting = _part("cr-guide", S.box(2, 3, 6, 7, 299, 300.02))
    plate = _part("sg-rail", S.box(2, 3, -6, -5, 300.96, 301.5))
    aft = _part("ca-aft", S.box(0, 1, 6, 7, 0, 1))
    auditor = I.Auditor()
    for travel, count in [(0, 0), (2, 2), (4, 0)]:
        door.places = [(travel, 6, 300, 0), (travel, -6, 300, 0)]
        result = I._summary(auditor, [door, rail, fitting, plate, aft], shroud_only=True)
        assert result["parts"] == 4 and result["shroud_placements"] == 3
        assert result["interface_contacts"] == [{"a": "ca-support", "b": "sg-leaf", "count": 1}]
        assert result["new"] == count
        if count:
            assert [row["m3"] for row in result["overlaps"]] == pytest.approx([0.04, 0.02])


def test_enclosure_and_neighbors_in_every_orbital_pose():
    from shipyard import heavy

    rows = I.report("shroud")["states"]
    assert set(rows) == set(heavy.ORBIT)
    assert {
        "parting",
        "release-crew",
        "release-freight",
        "exposed",
        "depart-crew",
        "depart-freight",
        "recover",
        "sealed",
    } <= rows.keys()
    # Both independent sets of panels stay with the carrier, including when
    # the vehicles are absent. Neither parked nor translating doors touch a lander.
    count = rows["both"]["shroud_placements"]
    assert count > 0
    for state, row in rows.items():
        assert row["shroud_placements"] == count
        assert row["candidates"] > 0
        assert not row["invalid"], (state, row["invalid"])
        assert not row["overlaps"], (state, row["overlaps"][:3])
        assert {(r["a"], r["b"]): r["count"] for r in row["interface_contacts"]} == {
            ("ca-bumper", "sg-crew-aft-outer"): 1,
            ("ca-bumper", "sg-freight-aft-outer"): 1,
        }, state
