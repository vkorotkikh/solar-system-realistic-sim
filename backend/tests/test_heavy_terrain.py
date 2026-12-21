"""Physical reference surface behind the landed views."""

import numpy as np

from shipyard import heavy_terrain
from shipyard import solids as S
from shipyard.parts import MATERIALS


def test_site_is_one_lightweight_closed_reference():
    (site,) = heavy_terrain.build()
    assert (site.key, site.group, site.tag) == ("site-ground", "site", "illustrative")
    assert site.total_kg == MATERIALS[site.material][0] == 0
    assert site.places == [(0.0, 0.0, 0.0, 0.0)]
    v, f = site.mesh
    assert len(f) < 15_000
    assert S.open_edges(site.mesh) == 0
    assert S.volume(site.mesh) > 0
    # The viewer rounds coordinates to 10 µm. Preserve all features through export.
    tri = np.round(v, 5)[f]
    normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    assert np.min(np.linalg.norm(normal, axis=1)) > 1e-4
    assert np.all(normal[tri[:, :, 2].min(axis=1) > -1.0, 2] > 0)


def test_manoeuvre_area_is_really_flat():
    (site,) = heavy_terrain.build()
    v, f = site.mesh
    top = v[f]
    top = top[top[:, :, 2].min(axis=1) > -1.0]
    # The projected box of *every* triangle possibly overlapping the work
    # area must be flat, including the rover turn beyond its 16.90 m park.
    inside = (top[:, :, :2].max(axis=1) >= [-9.0, -17.0]).all(axis=1)
    inside &= (top[:, :, :2].min(axis=1) <= [26.0, 17.0]).all(axis=1)
    assert inside.any() and np.all(top[inside, :, 2] == 0.0)
    assert np.max(top[~inside, :, 2]) > 4.0
    for x in (-9.0, 26.0):
        for y in (-17.0, 17.0):
            # Each corner is inside a top face, using its three inward half-spaces.
            points = top[inside, :, :2]
            edges = np.roll(points, -1, axis=1) - points
            to_corner = [x, y] - points
            cross = (
                edges[:, :, 0] * to_corner[:, :, 1]
                - edges[:, :, 1] * to_corner[:, :, 0]
            )
            assert (cross >= 0.0).all(axis=1).any()


def test_every_landed_configuration_fits_the_clearing():
    from shipyard import heavy

    for state in heavy.SURFACE:
        hardware, dims = heavy.assembly(state)
        (site,) = [p for p in hardware if p.group == "site"]
        assert site.places == [(0.0, 0.0, 0.0, 0.0)], state
        low, high = dims["bounds_m"]
        assert low[2] == 0.0, state
        assert -9.0 <= low[0] < high[0] <= 26.0, state
        assert -17.0 <= low[1] < high[1] <= 17.0, state
