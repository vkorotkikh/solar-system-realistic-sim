"""Check real solids and swept envelopes. These are packaging checks, not flight qualification."""

import math
from functools import cache

import manifold3d as m
import numpy as np
import pytest

from shipyard import heavy_crew as C
from shipyard import solids as S
from shipyard.parts import MATERIALS, TAGS, placed

PHASES = ["docked", "entry", "landed", "unloaded", "transfer", "ascent", "redocked"]
LITTER = {"cr-litter", "cr-undercarriage", "cr-retention"}


@cache
def _parts(phase):
    return {p.key: p for p in C.build(phase)[0]}


@cache
def _bodies(phase):
    return [
        (p.key, mesh, np.asarray([mesh[0].min(0), mesh[0].max(0)]))
        for p in _parts(phase).values()
        for mesh in placed(p)
    ]


def _body(mesh):
    v, f = mesh
    return m.Manifold(m.Mesh64(v, f.astype(np.uint64)))


def _obstructions(phase, sweep, skip=()):
    """Use broad bounds only for pruning. Test the swept solid against actual meshes."""
    lo, hi = np.reshape(sweep.bounding_box(), (2, 3))
    return {
        key
        for key, mesh, (a, b) in _bodies(phase)
        if key not in skip
        and (b > lo + 1e-9).all()
        and (a < hi - 1e-9).all()
        and (sweep ^ _body(mesh)).volume() > 1e-10
    }


def _hull(mesh, delta):
    v = mesh[0]
    return m.Manifold.hull_points(np.vstack((v, v + delta)))


def test_all_parts_and_phase_ledgers():
    full, d = C.build()
    assert d["entry_kg"] == pytest.approx(12 * math.pi * 12.5**2 + 250)
    assert d["mass_kg"] == pytest.approx(sum(p.total_kg for p in full))
    for phase in PHASES:
        parts, meta = C.build(phase)
        assert len(parts) == len(_parts(phase))
        for p in parts:
            assert p.tag in TAGS and p.key.startswith("cr-") and p.material in MATERIALS
            assert p.group in dict(C.GROUPS) and p.shown
            assert S.volume(p.mesh) > 0 and not S.open_edges(p.mesh), p.key
        assert sum(p.total_kg for p in parts) == pytest.approx(
            meta["dry_kg"] + meta["payload_kg"] + meta["propellant_kg"]
        )
        assert meta["seats"] == 16 and meta["payload_kg"] == 16 * 130
        assert (
            len(meta["entry_keys"]) > 0
            if phase in {"entry", "docked"}
            else not meta["entry_keys"]
        )
        assert meta["ascent"]["dry_kg"] == pytest.approx(d["ascent"]["dry_kg"])
        assert meta["dry_kg"] == pytest.approx(
            meta["ascent"]["dry_kg"]
            + meta["entry_kg"]
            + (meta["descent"]["dry_kg"] if meta["descent"] else 0)
        )
    returned, cr = C.build("redocked")
    assert not cr["descent"] and not cr["entry_keys"] and not cr["feet"]
    assert all(p.group not in {"cr-base", "cr-lift"} for p in returned)
    assert cr["mass_kg"] == pytest.approx(
        cr["ascent"]["dry_kg"] + 16 * 130 + 0.015 * 44000
    )
    assert {v["key"] for v in C.views()} >= {
        "cr-entry",
        "cr-aisle",
        "cr-exit",
        "cr-ground",
        "cr-transfer",
        "cr-ascent",
    }
    with pytest.raises(ValueError):
        C.build("invisible")


def test_tanks_follow_actual_fill_levels_with_ullage_and_no_external_propellant():
    for phase in ("docked", "landed", "ascent", "redocked"):
        _, d = C.build(phase)
        for name, count, load in (("ascent", 7, 44000), ("descent", 16, 34000)):
            stage = d[name]
            if not stage:
                assert phase == "redocked" and name == "descent"
                continue
            tanks = stage["tanks"]
            parts = _parts(phase)
            assert sum(t["count"] for t in tanks.values()) == count
            assert stage["propellant_kg"] == load
            actual = [parts[tanks[k]["key"]] for k in ("o2", "ch4")]
            assert sum(p.total_kg for p in actual) == pytest.approx(
                load * stage["fraction"]
            )
            assert actual[0].total_kg / actual[1].total_kg == pytest.approx(3.6)
            for tank in tanks.values():
                liquid = parts[tank["key"]]
                capacity = S.volume(S.revolve(tank["curve"], 24))
                assert capacity == pytest.approx(tank["capacity_m3"])
                assert S.volume(liquid.mesh) * 1.05 == pytest.approx(
                    stage["fraction"] * capacity
                )
        if phase in {"landed", "ascent"}:
            assert d["propellant_kg"] == 44000 + 34000 * 0.08


def test_human_scale_clear_plan_seats_storage_and_consumables():
    parts = _parts("landed")
    seats = parts["cr-seat-frame"].places
    assert len(seats) == len({p[3] for p in seats}) == 16
    assert parts["cr-pilot-display"].places == seats[-2:]
    assert parts["cr-lockers"].places == seats
    assert C.LOCKER_M3 >= 0.27
    for p in parts.values():
        if p.group == "cr-people":
            v = p.mesh[0]
            assert np.all(v[:, 0] >= 1.84 - 1e-9) and np.all(v[:, 0] <= 2.96)
            assert np.all(np.abs(v[:, 1]) < v[:, 0] * math.tan(math.pi / 20))
            assert v[:, 2].max() < parts["cr-aisle-light"].mesh[0][:, 2].min()
    assert all(
        len(p.places) == 16 for p in parts.values() if p.key.startswith("cr-person-")
    )
    _, d = C.build("landed")
    body = d["cabin"]
    assert 55 < body["net_m3"] < body["gross_m3"] < 79
    assert body["gross_m3"] == pytest.approx(
        20 * C.APOTHEM**2 * math.tan(math.pi / 20) * 2.36
    )
    assert all(
        v > C.HOURS
        for k, v in d["endurance"].items()
        if k.endswith("_h") and k != "rated_h"
    )
    assert d["endurance"]["makeup_kg"] < 12
    # A suited 720 mm x 1.95 m walking envelope to the approach of every station.
    for _, _, _, a in seats:
        angle = math.radians(math.copysign(max(42.0, abs(a)), a))
        approach = (1.46 * math.cos(angle), 1.46 * math.sin(angle), 0.0)
        via = (0.0, math.copysign(0.99, a), 0.0) if abs(a) < 80 else (0.0, 0.0, 0.0)
        person = C._disc(0.36, C.DECK, C.DECK + 1.95, n=24)
        for start, finish in (((0.0, 0.0, 0.0), via), (via, approach)):
            sweep = _hull(S.place(person, start), np.subtract(finish, start))
            assert not _obstructions("landed", sweep), a


def test_dust_lock_and_roof_gate_sweeps_with_interlock():
    with pytest.raises(ValueError):
        C._pressure_cabin([], False, True, True)
    for closed, opened, prefix in (
        ("entry", "docked", "cr-slide"),
        ("entry", "landed", "cr-outer-"),
        ("entry", "transfer", "cr-inner-"),
    ):
        start, end = _parts(closed), _parts(opened)
        moved = {
            k
            for k in start
            if k == prefix
            or k.startswith(prefix + "-")
            or prefix.endswith("-")
            and k.startswith(prefix)
        }
        assert moved
        for k in moved:
            a, b = placed(start[k])[0], placed(end[k])[0]
            sweep = m.Manifold.hull_points(np.vstack((a[0], b[0])))
            assert not _obstructions(closed, sweep, moved), k
    center = _body(C._disc(0.777, C.DECK, C.HEIGHT + 0.1))
    assert not _obstructions("docked", center)
    assert not _obstructions("redocked", center)
    assert _obstructions("landed", center) == {"cr-slide"}
    p = _parts("docked")["cr-port"].mesh
    ri, ro = S.slice_radius([p], C.HEIGHT - 0.02)
    assert 0.78 < ri < 0.81 and 1.04 < ro < 1.06


def test_lift_synchronization_and_swept_clearance():
    with pytest.raises(ValueError):
        C._lift([], 0.8, 0.2)
    with pytest.raises(ValueError):
        C._lift([], 1.0, C.DECK + 0.01)
    stowed, ext, low = [], [], []
    C._lift(stowed, 0.0, 0.0)
    C._lift(ext, 1.0, 0.0)
    lift = C._lift(low, 1.0, C.DECK)
    # Sweep each connected member separately, including dissimilar telescoping strokes.
    moving = {p.key for p, b in zip(stowed, ext, strict=True) if p.places != b.places}
    for p, q in zip(stowed, ext, strict=True):
        if p.key not in moving:
            continue
        dx = q.places[0][0] - p.places[0][0]
        for sub in _body(p.mesh).decompose():
            v = sub.to_mesh64().vert_properties + p.places[0][:3]
            sweep = m.Manifold.hull_points(np.vstack((v, v + [dx, 0.0, 0.0])))
            assert not _obstructions("docked", sweep, moving), p.key
    # During vertical motion, carriage and four lines stay strictly beyond the widest hardware.
    lowered = {p.key for p, b in zip(ext, low, strict=True) if p.places != b.places}
    assert lowered >= LITTER | {"cr-lift-deck"}
    assert (
        min(mesh[0][:, 0].min() for k, mesh, _ in _bodies("unloaded") if k in lowered)
        >= 5.37 - 1e-9
    )
    assert (
        max(
            mesh[0][:, 0].max()
            for k, mesh, _ in _bodies("unloaded")
            if k not in lowered and mesh[0][:, 2].min() < 6.32 and k != "cr-lines"
        )
        < 5.34
    )
    assert _parts("unloaded")["cr-lift-deck"].places[0][2] == pytest.approx(0.08)
    assert min(
        box[0, 2] for k, _, box in _bodies("unloaded") if k in lowered
    ) == pytest.approx(0.0)
    assert 3 * lift["rating_n"] > 1.6 * (lift["capacity_kg"] + lift["moving_kg"]) * 3.72


def test_continuous_litter_path_inside_and_out_through_true_apertures():
    # 2.00 x .80 x .90 m occupied envelope. The same inner/outer doors are never open together.
    horizontal = lambda x0, x1: _body(S.box(x0, x1, -0.40, 0.40, C.DECK, C.DECK + 0.90))
    assert not _obstructions("landed", horizontal(1.095, 7.39), LITTER)
    assert not _obstructions("entry", horizontal(1.095, 3.095))
    assert not _obstructions("transfer", horizontal(-1.25, 3.095), LITTER)
    assert _obstructions("transfer", horizontal(2.0, 4.0), LITTER) == {
        "cr-outer-left",
        "cr-outer-right",
        "cr-outer-left-stripe",
        "cr-outer-right-stripe",
        "cr-outer-left-grip",
        "cr-outer-right-grip",
    }
    assert _obstructions("landed", horizontal(0.0, 2.0), LITTER)
    # The entire arc through 90° is inside the bounding diagonal, also after the inner leaves shut.
    diagonal = math.hypot(1.0, 0.45)
    swing = _body(
        S.box(
            -0.25 - diagonal,
            -0.25 + diagonal,
            -0.40,
            0.40,
            C.DECK + 1.18 - diagonal,
            C.DECK + 1.18 + diagonal,
        )
    )
    assert not _obstructions("landed", swing)
    upright = _body(S.box(-0.70, 0.45, -0.40, 0.40, C.DECK + 0.18, C.DECK + 2.18))
    assert not _obstructions("landed", upright)
    assert math.hypot(0.45, 0.40) < 0.78
    assert not _obstructions(
        "redocked",
        _body(S.box(-0.45, 0.45, -0.40, 0.40, C.DECK + 0.18, C.HEIGHT + 2.0)),
    )


def test_entry_touchdown_launch_and_continuous_core_separation():
    d = C.build("docked")[1]
    assert len(d["feet"]) == 8
    assert all(math.hypot(*p) == pytest.approx(4.8) for p in d["feet"])
    for phase in ("docked", "landed", "unloaded", "transfer"):
        touching = {k for k, _, (a, _) in _bodies(phase) if abs(a[2]) < 1e-8}
        assert "cr-pad" in touching
        assert min(b[0, 2] for k, _, b in _bodies(phase)) > -1e-8
    v = np.vstack([mesh[0] for _, mesh, _ in _bodies("docked")])
    assert v[:, 2].max() == pytest.approx(C.HEIGHT)
    assert np.hypot(v[:, 0], v[:, 1]).max() < 5.45
    up = d["ascent"]["keys"]
    sub = np.vstack(
        [
            mesh[0]
            for k, mesh, (a, b) in _bodies("docked")
            if k in up and a[2] < C.JOINT - 1e-6
        ]
    )
    sub = sub[sub[:, 2] < C.JOINT]
    assert np.hypot(sub[:, 0], sub[:, 1]).max() < 2.935
    for key in up:
        p, q = _parts("docked")[key], _parts("ascent")[key]
        if key != "cr-slide":
            assert np.allclose(np.subtract(q.places, p.places), [0.0, 0.0, C.RISE, 0.0])
    # Clear well starts below the thrust shelf. No requirement that the disposable liner survive far-field heating.
    start = _body(C._disc(3.03, 0.05, C.JOINT))
    assert not _obstructions("landed", start, up)
    for name, prefix in (("ascent", "up"), ("descent", "down")):
        motors = d[name]
        bells = _parts("landed")[f"cr-{prefix}-bell"]
        assert S.slice_radius([bells.mesh], 1.75)[0] == pytest.approx(
            motors["throat_r"], rel=0.003
        )
        for x, y, _ in motors["engines"]:
            nozzle = _body(
                S.place(C._disc(motors["throat_r"] * 0.99, 0.05, 1.99), (x, y, 0.0))
            )
            assert not _obstructions("landed", nozzle)
