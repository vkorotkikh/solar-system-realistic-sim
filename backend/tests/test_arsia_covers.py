"""Exterior coverage of the tank compartments, viewed from the bow."""

import numpy as np

from shipyard import solids as S
from shipyard.Martian import arsia
from shipyard.parts import placed


def _covers(front, samples):
    """Cast axial rays at the counterclockwise faces in the projection."""
    edge = np.roll(front, -1, axis=1) - front
    delta = samples[:, None, None, :] - front
    cross = edge[..., 0] * delta[..., 1] - edge[..., 1] * delta[..., 0]
    return (cross >= -1e-8).all(axis=2).any(axis=1).all()


def test_forward_nacelle_frames_cover_the_tanks():
    parts = {p.key: p for p in arsia.ship()[0]}
    frames = placed(parts["pod-lips"])
    shells = placed(parts["cowling"])
    tanks = placed(parts["tank"])
    cores = placed(parts["core"])
    assert len(frames) == len(shells) == len(tanks) == 4
    for frame, shell, (tank, _), (core, _) in zip(frames, shells, tanks, cores, strict=True):
        # The longer exhaust shifts the liner and core forward together,
        # preserving the two metres between them.
        assert 2 < tank[:, 2].min() - core[:, 2].max() < 2.2

        # An open rim left the liner visible next to each shoulder. Its surface
        # is only 50 mm ahead of the water, so the two flicker at long range.
        vertices, faces = S.merge([frame, shell])
        height = vertices[faces, 2] - tank[:, 2].max()
        ahead = (height > 1e-8).all(axis=1)

        # The nose slopes into the shoulder. A ray may hit the sloped armour
        # or the recessed bulkhead. Include the actual outer rim of the liner.
        centre = tank[:, :2].mean(axis=0)
        line = np.linspace(-arsia.TANK_R, arsia.TANK_R, 57)
        xy = np.array(np.meshgrid(line, line)).reshape(2, -1).T
        disk = centre + xy[np.linalg.norm(xy, axis=1) <= arsia.TANK_R]
        samples = np.vstack([disk, tank[:, :2]])
        assert _covers(vertices[faces[ahead], :2], samples)

        # The opposite face of the bulkhead seats directly against the liner.
        flush = (np.abs(height) < 1e-8).all(axis=1)
        assert _covers(vertices[faces[flush, ::-1], :2], samples)
