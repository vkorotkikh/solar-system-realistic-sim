"""Freight hoist stroke, line inventory, load interfaces and shutter motion."""

import math

import numpy as np
import pytest

from shipyard import heavy_freight as freight
from shipyard import heavy_rigging as rig
from shipyard import solids as S
from shipyard.heavy_intersections import Auditor
from shipyard.parts import MATERIALS, TAGS, placed


def _vertices(parts):
    return np.vstack([v for p in parts for v, _ in placed(p)])


def test_rigging_closed_solids_and_evidence():
    hardware = [*rig.parts(), *rig.anchors(), *rig.shutters(0), *rig.facade()]
    assert len({p.key for p in hardware}) == len(hardware)
    for p in hardware:
        assert p.key.startswith("fr-rig-") and p.material in MATERIALS
        assert p.group in {"fr-frame", "fr-lift"} and p.tag in TAGS
        assert p.claims and all(tag in TAGS and source for _, _, tag, source in p.claims)
        assert S.open_edges(p.mesh) == 0 and S.volume(p.mesh) > 0
        assert p.total_kg > 0


def test_level_wind_across_stroke():
    assert rig.PITCH - 2*rig.LINE_R == pytest.approx(.002)
    assert rig.DRUM_R / rig.LINE_R == pytest.approx(20)
    # Inspect the actual centreline rather than assuming a stack of rings.
    for payout in (0, .07, .65, 1.30):
        w = rig.winding(payout)
        assert w["wraps"] > 3
        assert w["traverse_m"] < .025
        v, _ = rig._helix(w["wraps"])
        x, y, z = v.reshape(-1, 8, 3).mean(axis=1).T
        np.testing.assert_allclose([x[0], y[0], z[0]], [0, 0, rig.DRUM_Z], atol=1e-12)
        angle = np.unwrap(np.arctan2(z - rig.DRUM_Z, x + rig.DRUM_R))
        np.testing.assert_allclose(y, angle * rig.PITCH / (2*math.pi), atol=1e-12)
        assert y[-1] + w["traverse_m"] == pytest.approx(.072)
        assert math.hypot(rig.DRUM_R*angle[-1], y[-1]) + payout == pytest.approx(6*rig.TURN)

        reel = next(p for p in rig.parts(payout) if p.key.startswith("fr-rig-reels"))
        xyz = reel.mesh[0]
        flange_y = xyz[(xyz[:, 0] > 0) & (xyz[:, 1] > 0), 1] - 1.10
        # The flanges translate monotonically between the two fixed cheek faces.
        assert flange_y.min() >= -.060 + .006
        assert flange_y.max() <= .107 - .004 + 1e-12


def test_hoist_power_and_static_torsion():
    data = rig.winding(1.30)
    assert data["torque_nm"] == pytest.approx(1200)
    assert data["input_w"]*.72 == pytest.approx(rig.WINCH_N*rig.LINE_SPEED)
    assert data["shaft_shear_pa"] == pytest.approx(16*1200/(math.pi*.058**3))
    for bad in (-.001, 1.301, float("nan")):
        with pytest.raises(ValueError):
            rig.parts(bad)
        with pytest.raises(ValueError):
            rig.shutters(bad)


def test_shutter_and_carriage_sweep_envelopes():
    jambs = _vertices(rig.facade())
    assert jambs[:, 0].min() == pytest.approx(3.98)
    assert 4.02 - jambs[:, 0].max() >= .010  # clear for the whole lateral stroke
    assert np.abs(jambs[:, 1]).min() > freight.LANE
    assert np.abs(jambs[:, 1]).max() <= 2.02
    for stroke in (0, freight.CLEAR):
        trim = _vertices(rig.shutters(stroke))
        assert trim[:, 0].min() == pytest.approx(4.09)
        assert trim[:, 2].max() <= 4.34
        assert np.abs(trim[:, 1]).min() >= stroke - 1e-12
        assert np.abs(trim[:, 1]).max() <= stroke + freight.LANE + 1e-12
    for payout in (0, 1.30):
        carriage = _vertices(rig.parts(payout))
        assert freight.LANE - np.abs(carriage[:, 1]).max() >= .030
        assert carriage[:, 2].min() == pytest.approx(3.62)
        assert carriage[:, 2].max() == pytest.approx(3.90)
        shoes = carriage[carriage[:, 2] == 3.90]
        assert np.max(np.abs(np.abs(shoes[:, 1])-1.10)) <= freight.BEAM_W/2
    anchors = _vertices(rig.anchors())
    assert np.abs(anchors[:, 1]).min() > 1.05  # wheel envelope ends at 1.00 m
    assert np.abs(anchors[:, 1]).max() < 1.14
    assert anchors[:, 2].min() == pytest.approx(freight.LIFT_T)


def test_hung_line_aligns_at_both_ends_and_conserves_wire_inventory():
    auditor = Auditor()
    masses = []
    for state in ("landed", "open", "unloading", "extended", "lowered", "bags"):
        parts, _ = freight.build(state)
        kit = {p.key: p for p in parts if p.group == "fr-lift" or p.key.startswith("fr-rig-")
               or p.key in {"fr-shutter", "fr-walls", "fr-shutter-rail"}}
        check = auditor.audit(kit.values())
        assert not check["invalid"] and not check["overlaps"], (state, check)
        masses.append(sum(p.total_kg for p in kit.values() if p.group == "fr-lift"
                          and (p.key.startswith("fr-rig-") or p.key == "fr-line")))
        swage = _vertices([kit["fr-rig-swages"]])
        wire = _vertices([p for k, p in kit.items() if k.startswith("fr-rig-windings")])
        lines = placed(kit["fr-line"])
        assert len(lines) == 4
        for line, _ in lines:
            centre = (line.min(axis=0) + line.max(axis=0))[:2] / 2
            for sleeve, z in ((swage, line[:, 2].min()), (wire, line[:, 2].max())):
                ring = sleeve[np.isclose(sleeve[:, 2], z) & (np.linalg.norm(sleeve[:, :2]-centre, axis=1) < .006)]
                assert len(ring) >= 8
                np.testing.assert_allclose(ring[:, :2].mean(axis=0), centre, atol=1e-12)
    assert masses[0] <= 240  # kg including free line and four lower sockets
    np.testing.assert_allclose(masses, masses[0], rtol=1e-10)
