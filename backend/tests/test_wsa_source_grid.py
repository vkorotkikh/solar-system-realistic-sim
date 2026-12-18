"""Equal-area sampling of the validated source-surface speed map."""
import math

import numpy as np
import pytest

from sim import pfss_magnetogram as pfss


def _samples():
    # Sparse traces from a finer grid. Source endpoints need not coincide
    # with their photospheric starting pixels.
    return {
        "model": "wsa_inspired_v1",
        "grid_theta": np.arccos(np.linspace(1 - 1/36, -1 + 1/36, 36)),
        "grid_phi": np.arange(72) * math.tau / 72,
        "ss_theta": np.array([[math.acos(-0.75), math.acos(0.75), math.pi / 2]]),
        "ss_phi": np.array([[math.pi / 24, -math.pi / 24, 0.0]]),
        "velocity_map": np.array([[321.25, 654.5, 490.125]]),
        "open_mask": np.array([[True, True, True]]),
    }


def test_grid_matches_independent_lookups_in_south_to_north_row_order():
    source = _samples()
    expected = [
        pfss.wsa_velocity_at_source_surface(
            source, math.asin(-1 + (row + 0.5) * 2 / 12),
            (col + 0.5) * math.tau / 24,
        )
        for row in range(12) for col in range(24)
    ]
    speeds = pfss.wsa_source_grid(source)
    assert speeds == expected
    assert speeds[1 * 24] == 321.25
    assert speeds[10 * 24 + 23] == 654.5
    assert speeds[6 * 24] == speeds[6 * 24 + 23] == 490.125
    assert speeds[6 * 24 + 12] is None
    for key, values in _samples().items():
        np.testing.assert_array_equal(source[key], values)


def test_only_open_finite_in_range_sources_reach_the_output():
    source = _samples()
    source["open_mask"][0, 0] = False
    source["velocity_map"][0, 1] = np.nan
    speeds = pfss.wsa_source_grid(source)
    assert set(speeds) == {None, 490.125}


def test_uncovered_cells_use_the_tracing_resolution_for_the_distance_limit():
    # All 3x4 output centers miss these valid samples by several trace cells.
    assert pfss.wsa_source_grid(_samples(), 3, 4) == [None] * 12


def test_closest_trace_wins_with_first_sample_breaking_exact_ties():
    source = _samples()
    source["ss_theta"][:] = math.pi / 2
    source["ss_phi"][:] = [math.pi + 0.01, math.pi, math.pi]
    assert pfss.wsa_source_grid(source, 1, 1) == [654.5]


@pytest.mark.parametrize("rows,columns", [(0, 1), (1, -1), (1.5, 3), (1, True)])
def test_invalid_dimensions_are_rejected(rows, columns):
    with pytest.raises(ValueError, match="positive integers"):
        pfss.wsa_source_grid(_samples(), rows, columns)


@pytest.mark.parametrize("source", [
    None, {}, {"model": "wsa_inspired_v1"},
    {**_samples(), "model": "unknown"},
    {**_samples(), "model": np.array(["unknown", "wsa_inspired_v1"])},
    {**_samples(), "grid_phi": [0.0, 0.1, 0.2]},
    {**_samples(), "ss_phi": [[0.0, 0.1]]},
    {**_samples(), "open_mask": [[False, False, False]]},
    {**_samples(), "open_mask": [[1, 1, 1]]},
    {**_samples(), "velocity_map": [[np.nan, 264.0, 851.0]]},
    {**_samples(), "ss_theta": [[np.nan, -0.1, math.pi + 0.1]]},
])
def test_missing_or_invalid_sources_produce_no_grid(source):
    assert pfss.wsa_source_grid(source) is None
