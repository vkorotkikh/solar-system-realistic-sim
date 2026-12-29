"""Broadside mounts on Hyperion, in the same body frame as the rest of the ship."""

import numpy as np
import pytest
from shipyard import solids as S
from shipyard.Martian import arsia
from shipyard.parts import placed


def _battery():
    return [part for part in arsia.ship()[0] if part.group == "battery"]


def _section(mesh, station):
    """Each cut triangle contributes one segment in the transverse plane."""
    vertices, faces = mesh
    start = vertices[faces.ravel()]
    end = vertices[faces[:, [1, 2, 0]].ravel()]
    z = arsia._station(station)
    crossing = (start[:, 2] < z) != (end[:, 2] < z)
    a, b = start[crossing], end[crossing]
    points = a + (b - a) * ((z - a[:, 2]) / (b[:, 2] - a[:, 2]))[:, None]
    return points[:, :2].reshape(-1, 2, 2)


def test_batteries_balance_on_opposite_sides_of_the_tower():
    for part in _battery():
        (right, _), (left, _) = placed(part)
        np.testing.assert_allclose(left, right * [-1, -1, 1], atol=1e-10)
        assert right[:, 0].min() > 0


def test_trunnion_bridges_socket_and_receiver_at_pivot():
    parts = {part.key: part for part in arsia.ship()[0]}

    def intercepts(key):
        # Cross the pivot at y=0, excluding its separate top and bottom caps.
        segments = _section(placed(parts[key])[0], 318)
        (x0, y0), (x1, y1) = segments.transpose(1, 2, 0)
        cut = (y0 > 0) != (y1 > 0)
        return sorted(x0[cut] - y0[cut] * (x1 - x0)[cut] / (y1 - y0)[cut])

    base, tip = intercepts("trunnion")
    assert base < max(intercepts("socket")) < min(intercepts("receiver")) < tip


def test_battery_tapers_from_a_heavy_pivot_to_a_framed_muzzle():
    mount = S.merge(placed(part)[0] for part in _battery())
    # Preserve the heavy side elevation while keeping the barrel narrow in plan.
    for station, height in ((302, 15), (318, 22.5), (350, 15), (384, 11)):
        assert np.ptp(_section(mount, station)[:, :, 1]) == pytest.approx(height, abs=1.5)
    for station, half_beam in ((302, 3.6), (345, 3.7), (360, 3.3), (384, 2.6)):
        extent = np.max(np.abs(_section(mount, station)[:, :, 0] / arsia.BEAM_SCALE - 49))
        assert extent == pytest.approx(half_beam, abs=0.4)
    # Only the two lips reach the tip. Check the whole assembly so an insert
    # protruding into the gap would fail even if the rails themselves match.
    muzzle = _section(mount, 384.92)[:, :, 1]
    assert muzzle.min() < 0 < muzzle.max()
    assert np.abs(muzzle).min() > 1
    assert np.all(np.prod(muzzle, axis=1) > 0)
    assert mount[0][:, 2].max() == pytest.approx(arsia._station(385))


def test_insert_and_lining_end_inside_the_receiver():
    parts = {p.key: placed(p)[0] for p in _battery()}
    layers = [parts["battery-tube"], parts["battery-liner"]]
    for vertices, _ in layers:
        assert vertices[:, 2].max() < parts["receiver"][0][:, 2].max()
    section = _section(S.merge(layers), 328) - [49 * arsia.BEAM_SCALE, 0]
    radii = np.linalg.norm(section, axis=2)
    assert radii.min() == pytest.approx(1, abs=.01)
    assert radii.max() > 1.15


def test_channel_has_paired_ribs_over_a_recessed_bed():
    parts = {p.key: placed(p)[0] for p in _battery()}
    mount = S.merge(parts.values())
    for station in (337.2, 350, 368, 381):
        ribs = _section(parts["rail-channel"], station)[:, :, 1]
        section = _section(mount, station)
        assert np.ptp(ribs) / np.ptp(section[:, :, 1]) == pytest.approx(.33, abs=.04)
        assert ribs.min() == pytest.approx(-ribs.max())
        assert np.all(np.prod(ribs, axis=1) > 0)
        assert 0 < np.abs(ribs).min() < .3
        # From broadside the slit reveals only the back of the channel.
        centre = section[np.prod(section[:, :, 1], axis=1) <= 0]
        assert centre[:, :, 0].max() < 49 * arsia.BEAM_SCALE - 1


def test_round_has_an_open_channel_from_receiver_to_muzzle():
    mount = S.merge(placed(part)[0] for part in _battery())
    for station in [326.7, 333.5, 334.3, 337.2, 345.35, 354.1, 377.25, 381, 383, 384.92]:
        segments = _section(mount, station) - [49 * arsia.BEAM_SCALE, 0]
        a, b = segments.transpose(1, 0, 2)
        v = b - a
        t = np.clip(-np.sum(a * v, axis=1) / np.maximum(np.sum(v * v, axis=1), 1e-12), 0, 1)
        assert np.linalg.norm(a + t[:, None] * v, axis=1).min() > .98
