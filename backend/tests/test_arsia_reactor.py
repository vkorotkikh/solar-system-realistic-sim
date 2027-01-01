"""Geometry of the main reactor in the space aft of Hyperion's hangar."""

import numpy as np
import pytest
from shipyard.Martian import arsia
from shipyard.parts import placed


def test_main_reactor_has_two_spherical_surfaces_around_a_separate_core():
    parts = {p.key: p for p in arsia.ship()[0]}
    ((shell, _),) = placed(parts["reactor"])
    ((core, _),) = placed(parts["reactor-core"])
    centre = [0, 0, 81]
    # Revolved polygons preserve area, widening a 24 m ring by up to 5 cm.
    radii = np.linalg.norm(shell - centre, axis=1)
    assert np.allclose(np.where(radii > 23, 24, 22.2), radii, atol=0.05)
    assert np.ptp(radii) == pytest.approx(1.8, abs=0.05)
    assert np.ptp(shell, axis=0) == pytest.approx([48, 48, 48], abs=0.1)
    assert np.allclose(np.linalg.norm(core - centre, axis=1), 11.5, atol=0.05)


def test_reactor_mounts_meet_both_bulkheads_and_the_room_is_clear():
    parts = {p.key: p for p in arsia.ship()[0]}
    aft = placed(parts["stern-cover"])[0][0][:, 2].max()
    fore = placed(parts["bay-deck"])[0][0][:, 2].min()
    shell_z = placed(parts["reactor"])[0][0][:, 2]
    assert aft + 5 < shell_z.min() < shell_z.max() < fore - 5
    assert len(parts["reactor-cradle"].places) == 4
    for key in ("reactor-cradle", "reactor-sockets"):
        for vertices, _ in placed(parts[key]):
            z = vertices[:, 2]
            assert (z.min(), z.max()) == pytest.approx((aft, fore))

    # Bound each other triangle conservatively. A frame can cross the reactor
    # even if both ends of the frame lie well outside the sphere.
    for key, part in parts.items():
        for vertices, faces in placed(part):
            z = vertices[:, 2]
            if part.group == "keel" and key.startswith("reactor"):
                assert z.min() >= aft - 1e-8 and z.max() <= fore + 1e-8, key
                assert np.linalg.norm(vertices[:, :2], axis=1).max() < 27, key
            elif z.max() > aft and z.min() < fore:
                triangles = vertices[faces]
                lo, hi = triangles.min(axis=1), triangles.max(axis=1)
                between = (hi[:, 2] > aft) & (lo[:, 2] < fore)
                nearest = np.maximum(lo[between, :2], -hi[between, :2]).clip(min=0)
                assert np.all(np.linalg.norm(nearest, axis=1) > 27), key
