"""Coverage witness, sleeve extraction, guide and actuator fault checks."""

import json

import numpy as np
import pytest

from shipyard import heavy_coverage as audit
from shipyard import heavy_shroud as shield


@pytest.fixture(scope="module")
def ledger():
    return json.loads(json.dumps(audit.report(), allow_nan=False))


def test_physical_shields_intercept_forward_and_oblique_samples(ledger):
    assert ledger["rays"] >= 610000 and ledger["missed"] == 0
    assert ledger["polar_deg"][-1] == 90
    assert ledger["azimuth_count"] == 24
    for berth in ("crew", "freight"):
        data = ledger[berth]
        assert data["head_on"]["rays"] >= 100000
        assert data["head_on"]["min_chord_m"] >= 0.013 - 1.0e-8
        assert data["oblique_and_side"]["rays"] == data["placements"] * 2 * 8 * 24
        assert data["seams_and_rim"]["rays"] >= 1000
        assert data["aft_annulus"]["rays"] >= 12000


@pytest.mark.parametrize(("berth", "margin"), [("crew", 0.085), ("freight", 0.247)])
def test_independent_captive_strokes(ledger, berth, margin):
    path = ledger[berth]["opening"]
    assert path["swept_conflicts"] == []
    assert path["stroke_m"] == [-5.82, 5.82]
    assert path["moving_placements"] == 14
    assert path["centre_plane_gap_m"] >= 0.033
    assert path["forward_gap_m"] == pytest.approx(0.45)
    assert path["rail_overrun_margin_m"] > 0.46
    assert path["drive_stop_margin_m"] > 0.10
    assert path["axial_path_margin_m"] > margin
    assert path["corridor_margin_m"] > 0.008


@pytest.mark.parametrize("berth", ["crew", "freight"])
def test_steep_corner_paths_need_the_return_webs(ledger, berth):
    edge = ledger[berth]["corner"]
    assert edge["rays"] == 1536
    assert edge["single_sheet_before_webs"]["inner"] > 1300
    assert edge["also_crossing_rim"] == edge["single_sheet_before_webs"]["inner"]
    assert edge["single_sheet_after_webs"] == 0


def test_unscheduled_opening_is_detected():
    def port(t):
        return audit._berth(shield.build(0, crew=t), "crew", np.array([0.0, 6.0, 0.0]))

    shut, halfway, open_ = map(port, (0.0, 0.5, 1.0))
    with pytest.raises(ValueError, match="Coupled"):
        audit._opening(shut, halfway, open_, halfway, open_, [np.zeros((1, 3))])
    # The sleeve itself cannot intercept a forward ray through open doors.
    for door, misses in ((shut, 0), (halfway, 1), (open_, 1)):
        probe = audit._rays(audit._solid(door.values()), np.array([[0.13, 0.23, 1.0]]), np.array([[0.0, 0.0, 15.0]]))
        assert probe["missed"] == misses
        assert len(probe["examples"]) == misses
