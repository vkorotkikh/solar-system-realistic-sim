"""Continuous motion and adverse cases on the full as-built landers."""

import json

import numpy as np
import pytest

from shipyard import heavy_motion as motion
from shipyard import solids as S


@pytest.fixture(scope="module")
def ledger():
    return json.loads(json.dumps(motion.report(), allow_nan=False))


@pytest.mark.parametrize(
    ("vehicle", "feet", "release"),
    [("crew", 8, "cr-up-plate"), ("freight", 4, "fr-deck")],
)
def test_release_and_touchdown(ledger, vehicle, feet, release):
    hardware = ledger[vehicle]
    contact = hardware["touchdown"]
    assert contact["feet"] == feet
    assert contact["nonpad_m"] >= 0.13
    assert contact["terrain_relief_m"] == 0
    shield = hardware["release"]
    assert shield["contact_faces"] == [release]
    assert shield["split_modelled"]
    assert hardware["packed_clearance_m"] > 0.10
    assert shield["clearance_bound_m"] > 0.075
    assert shield["split_z_margin_m"] > 0.059
    assert shield["split_x_margin_m"] > 0.60


def test_insufficient_release_stroke():
    shield = motion._shield(*motion.crew.build("entry"), 1.38)
    assert shield["split_z_margin_m"] == pytest.approx(-0.76)


@pytest.mark.parametrize(
    ("vehicle", "stage", "engines", "minimum"),
    [
        ("crew", "descent", 8, 0.017),
        ("crew", "ascent", 6, 0.024),
        ("freight", "descent", 8, 0.005),
    ],
)
def test_gimballed_bells_and_throats(ledger, vehicle, stage, engines, minimum):
    motor = ledger[vehicle][stage]
    assert motor["engines"] == engines
    assert motor["bell_bottom_m"] > 0.30
    assert motor["bell_clearance_bound_m"] > minimum
    assert motor["plume_separation_slack_m"] > 0.29
    assert motor["throat_diameter_m"] == pytest.approx(
        motor["nominal_throat_diameter_m"], rel=0.003
    )


def test_overtravel_can_foul_freight_pump():
    parts, dims = motion.freight.build("landed")
    bad = motion._engine(parts, {**dims["descent"], "gimbal_deg": 13.0}, "fr-bell")
    assert bad["bell_clearance_bound_m"] < 0


def test_launch_clears_well_but_plume_reaches_base(ledger):
    split = ledger["crew"]["separation"]
    assert split["radial_margin_m"] > 0.118
    assert split["lift_margin_m"] >= 0.013 - 1e-8
    for angle, lower, upper in (("0deg", 5.05, 5.07), ("10deg", 2.89, 2.91)):
        cone = split["plume"][angle]
        assert lower < cone["first_possible_m"] <= cone["reaches_vertex_m"] < upper
        assert cone["reaches_base_at_rise"]


def test_access_and_interlocks(ledger):
    crew, freight = (ledger[name]["access"] for name in ("crew", "freight"))
    assert crew["strokes"] >= 9 and not crew["conflicts"]
    assert crew["closed_outer_blocks_patient"]
    assert freight["strokes"] == len(list(motion.freight.route())) - 1
    assert not freight["conflicts"]
    assert freight["closed_shutter_blocks_lift"]
    assert freight["wheel_crossings"] == 13
    assert freight["runout_margin_m"] > 0.13
    rover = freight["rover"]
    assert rover["turn_margin_m"] > 3.75
    assert rover["terrain_relief_m"] == rover["deck_to_toe_m"] == 0
    assert rover["stop_side_m"] >= 0.013 - 1e-8
    assert rover["droop_margin_m"] == pytest.approx(0.02)
    assert rover["tire_radius_m"] == pytest.approx(0.36)


def test_crossing_between_clear_endpoints():
    part = ("door", 0)
    obstacle = ("cable", 0)
    left = S.box(-1.0, -0.95, -0.1, 0.1, 0.0, 1.0)
    right = S.place(left, (2.0, 0.0, 0.0))
    assert motion._sweep(
        {part: left, obstacle: right}, {part: right, obstacle: left}
    ) == [["door", "cable"]]
    # The projections coincide only at a sliding contact plane.
    above = S.place(right, (0.0, 0.0, 1.0))
    assert not motion._sweep(
        {part: left, obstacle: above}, {part: right, obstacle: above}
    )


def test_axis_distance_includes_edges_and_caps():
    tri = np.array([[[-1.0, -1.0, 0], [1.0, -1.0, 1], [0.0, 1.0, 0]]])
    assert motion._near(tri)[0] == 0
    assert motion._near(tri, (0.0, -2.0))[0] == pytest.approx(1.0)
