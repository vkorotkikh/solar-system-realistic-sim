"""The cheek pair sits on the forecastle and projects beyond the bow in a head-on view."""

import numpy as np

from shipyard.Martian import arsia
from shipyard.parts import placed


def test_bow_mounts_follow_the_skirt_and_project_past_the_launch_cells():
    parts = {p.key: p for p in arsia.ship()[0]}
    mounts = parts["pdc-bow"]
    right, left = mounts.places
    assert np.allclose(left, [-right[0], right[1], right[2], 180 - right[3]])
    beam = max(
        abs(v[:, 0]).max()
        for p in parts.values()
        if p.group == "bow"
        for v, _ in placed(p)
        if v[:, 2].max() > right[2]
    )
    skirt = placed(parts["fore-rim"])[0][0]
    seats = placed(parts["pdc-support-bow"])
    for (_, _, z, angle), (gun, _), (seat, _) in zip(mounts.places, placed(mounts), seats, strict=True):
        # Only the lower part of the pedestal is embedded. The launch cells
        # and the sensor spars both lie inboard of the barrel tips.
        normal = [np.cos(np.radians(angle)), np.sin(np.radians(angle)), 0]
        lip = skirt[skirt[:, 2] > z] @ normal
        base = seat @ normal
        assert (gun @ normal).min() < base.min() < lip.max() < base.max() < (gun @ normal).max()
        tips = gun[gun[:, 2] > z + .9 * arsia.PDC["muzzleM"]]
        assert tips.size and np.all(abs(tips[:, 0]) > beam)
