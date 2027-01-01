"""The battlecruiser uses the same body frame for its decks, motors and flight model."""

import json
import math
import re
from pathlib import Path
from xml.etree import ElementTree

import numpy as np
import pytest
from flight.dynamics import point_mass_derivative, point_mass_state
from flight.vehicle import G0, MassModel
from shipyard import solids as S
from shipyard import viewer
from shipyard.Martian import arsia
from shipyard.parts import placed


def _assert_manifest_matches(actual, expected, abs_tol=1e-12):
    if isinstance(expected, dict):
        assert actual.keys() == expected.keys()
        for key, value in expected.items():
            # BLAS reduction order affects small cross terms in a tensor of scale 10^12 kg m².
            _assert_manifest_matches(actual[key], value, 1e-4 if key == "dryInertiaKgM2" else abs_tol)
    elif isinstance(expected, list):
        for item, value in zip(actual, expected, strict=True):
            _assert_manifest_matches(item, value, abs_tol)
    elif isinstance(expected, float):
        assert actual == pytest.approx(expected, rel=1e-12, abs=abs_tol)
    else:
        assert actual == expected


def test_browser_flight_inputs_come_from_current_ship():
    manifest = Path(arsia.__file__).parent / "battlecruiser-heavy-v3/flight.json"
    spec = json.loads(manifest.read_text())
    _assert_manifest_matches(spec, arsia.flight_spec())
    ship = arsia.vehicle()
    model = MassModel(ship)
    dry = model.at(np.zeros_like(model.capacity))
    assert dry.mass_kg == pytest.approx(270_000_000, abs=1e-5)
    assert spec["dryMassKg"] == 270_000_000
    assert spec["lengthM"] == 563
    assert spec["crew"]["complement"] >= 2000
    assert spec["dryComM"] == pytest.approx(dry.com_m)
    tensor = np.array(spec["dryInertiaKgM2"])
    assert np.array_equal(tensor, tensor.T)
    assert tensor == pytest.approx(dry.inertia_kg_m2, rel=1e-12, abs=1e-4)
    for tank, data in zip(ship.tanks, spec["tanks"], strict=True):
        assert data["aftEndM"] == pytest.approx(tank.aft_end_m)
        assert data["radiusM"] == tank.radius_m
        assert data["lengthM"] == tank.length_m
        assert data["capacityKg"] == pytest.approx(tank.capacity_kg)
    assert spec["decks"] == arsia.deck_schedule()
    crew = spec["crew"]["complement"] * spec["crew"]["kgPerPerson"]
    empty = spec["dryMassKg"] + crew + spec["corvette"]["massKg"]
    full = empty + spec["propellantKg"]
    assert spec["maxGravityG"] == 15
    assert full * 15 * G0 <= spec["thrustN"]
    assert spec["thrustN"] * spec["exhaustMps"] / 2 < spec["reactorPowerW"] * spec["jetEfficiency"]
    assert spec["propellantName"] == "CO₂"
    assert spec["propellantEfficiency"] == 10
    assert spec["propellantEfficiency"] * spec["exhaustMps"] * math.log(full / empty) > 86400 * 15 * G0


def test_closed_parts_and_overall_envelope():
    parts, dims = arsia.ship()
    assert len({p.key for p in parts}) == len(parts)
    assert {p.group for p in parts} == dict(arsia.GROUPS).keys()
    assert all(p.places and p.claims for p in parts)
    for p in parts:
        assert not S.open_edges(p.mesh), p.key
        vertices, faces = p.mesh
        a, b, c = vertices[faces].transpose(1, 0, 2)
        assert np.linalg.norm(np.cross(b - a, c - a), axis=1).min() > 1e-9, p.key
        assert S.volume(p.mesh) > 0, p.key
    points = np.vstack([v for p in parts for v, _ in placed(p)])
    assert points[:, 2].min() == pytest.approx(0)
    assert points[:, 2].max() == dims["length"] == 563
    assert np.abs(points[:, :2]).max() <= arsia.R_HULL
    assert sum(len(p.mesh[1]) * len(p.places) for p in parts) < 400_000


def _section(mesh, axis, station):
    """Cut each triangle at a body coordinate, returning one segment per crossing."""
    v, f = mesh
    d = v[:, axis] - station
    a, b = f, f[:, [1, 2, 0]]
    cuts = (d[a] > 0) != (d[b] > 0)
    a, b = a[cuts], b[cuts]
    t = d[a] / (d[a] - d[b])
    return (v[a] + (v[b] - v[a]) * t[:, None]).reshape(-1, 2, 3)


def _bow_mesh(parts):
    return S.merge(mesh for p in parts.values() if p.group == "bow" for mesh in placed(p))


def test_split_bow_tapers_outboard_and_six_ports_are_recessed():
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, z, sign in (("upper", 515, 1), ("lower", 465, -1)):
        # Both jaws are broad at the centre slot and narrow at the outside.
        (shell,) = placed(parts[key])
        side = _section(shell, 2, z).reshape(-1, 3)
        height = sign * side[:, 1]
        inner = side[height < height.min() + 3.5]
        outer = side[height > height.max() - 2]
        assert np.ptp(inner[:, 0]) > 1.25 * np.ptp(outer[:, 0])
    bow = _bow_mesh(parts)
    centres = parts["ports"].places
    expected = [(x, y) for x in (-9, 0, 9) for y in (19.35, 30.6)]
    np.testing.assert_allclose(sorted((x, y) for x, y, *_ in centres), expected, atol=.05)
    brow_front = parts["brow"].mesh[0][:, 2].max()
    for plate, cap, collar, (x, y, _, _) in zip(
        placed(parts["cell-block"]), placed(parts["ports"]), placed(parts["collars"]), centres, strict=True
    ):
        back = cap[0][:, 2].max()
        lip = collar[0][:, 2].max()
        assert back + 5 < lip < brow_front - 2
        # Measure the 6.2 m bore inside the larger opening in each plate.
        for mesh, target in ((plate, 3.6), (collar, 3.1)):
            section = _section(mesh, 2, (back + lip) / 2).reshape(-1, 3)
            radius = np.linalg.norm(section[:, :2] - [x, y], axis=1)
            assert len(radius) and radius.min() == pytest.approx(target, abs=.08), (x, y)
        # From the front the cap must remain visible through the whole assembly.
        for dx, dy in ((0, 0), (-3, 0), (3, 0), (0, -3), (0, 3)):
            front = _face_positions(bow, 2, x + dx, y + dy)[-1]
            assert front == pytest.approx(_face_positions(cap, 2, x + dx, y + dy)[-1]), (x, y, dx, dy)


def test_raised_brow_leaves_headroom_around_the_tapered_launch_carrier():
    parts = {p.key: p for p in arsia.ship()[0]}
    bow = _bow_mesh(parts)
    (tower,) = placed(parts["tower"])
    (upper,) = placed(parts["upper"])
    (brow,) = placed(parts["brow"])
    (carrier,) = placed(parts["cell-carrier"])
    (web,) = placed(parts["cell-web"])
    roof = brow[0][:, 1].max()
    assert roof - _section(tower, 2, 374.5)[:, :, 1].max() == pytest.approx(9, abs=.3)
    assert _section(upper, 2, 515)[:, :, 1].max() == pytest.approx(roof, abs=.3)
    assert bow[0][:, 1].max() - roof == pytest.approx(1.5, abs=.3)
    assert 6 < roof - carrier[0][:, 1].max() < 7
    for y, width in ((12, 37.7), (36.5, 25.9)):
        assert np.ptp(_section(carrier, 1, y)[:, :, 0]) == pytest.approx(width, abs=.4)

    # The recessed bulkhead must show through above the carrier and on both sides.
    for x, y in ((-8, 38.2), (0, 38.2), (8, 38.2), (-16.5, 26), (16.5, 26)):
        assert _face_positions(bow, 2, x, y)[-1] == pytest.approx(_face_positions(web, 2, x, y)[-1]), (x, y)
    # The exposed top bar sits between the bulkhead and the front of the brow.
    front = _face_positions(bow, 2, 0, 36.5)[-1]
    assert front == pytest.approx(_face_positions(carrier, 2, 0, 36.5)[-1])
    assert _face_positions(web, 2, 0, 36.5)[-1] + 5 < front < _face_positions(brow, 2, 0, 42)[-1]


def test_side_elevation_has_raked_lips_and_enclosed_forward_compartments():
    parts = {p.key: p for p in arsia.ship()[0]}

    def section(key, axis, at):
        return _section(placed(parts[key])[0], axis, at).reshape(-1, 3)

    # The upper face slopes aft as it rises. The lower lip projects forward
    # of its heel, which aligns with the raised orange forecastle collar.
    def tip(key, y):
        return section(key, 1, y)[:, 2].max()

    assert tip("brow", 11) == pytest.approx(546, abs=.3)
    assert tip("brow", 11) - tip("brow", 34) == pytest.approx(6.5, abs=.2)
    assert tip("sill", -10) == pytest.approx(494.6, abs=.3)
    assert tip("sill", -10) - tip("sill", -27) == pytest.approx(6, abs=.2)
    for key, stations, floor, ceiling in (
        ("fore-hull", [457, 470, 485], -7, 6),
        ("sensor-trunk", [493, 515, 535], 8.3, 8.5),
    ):
        for station in stations:
            x, y, _ = section(key, 2, station).T
            assert np.ptp(x) > 32
            assert y.min() < floor and y.max() > ceiling

    # Bound the actual orange plates, including the step and the shorter lower skirt.
    for station, limits in [(455, (6.36, 14.63)), (475, (-15.75, 14.63)), (515, (8.33, 17.27))]:
        y = section("fore-rim", 2, station)[:, 1]
        assert (y.min(), y.max()) == pytest.approx(limits, abs=.1)
    for ridge in placed(parts["docking-coaming"]):
        y = _section(ridge, 2, 385)[:, :, 1]
        assert np.ptp(y) > 4.5 and abs(y).max() > 44


def test_instrument_bay_is_recessed_and_the_masts_clear_the_bow():
    parts = {p.key: p for p in arsia.ship()[0]}
    # All upper hardware, including the tips projecting beyond the lip,
    # clears the bottom of the orange guard. The aft probes stay below.
    guard = placed(parts["sensor-sills"])[0][0][:, 1].min()
    assert guard == pytest.approx(3.645)
    for key in (k for k in parts if k.startswith("sensor-") and k != "sensor-sills"):
        assert placed(parts[key])[0][0][:, 1].min() > guard, key
    for key in ("aerials", "mast-bases", "tips"):
        vertices = placed(parts[key])[0][0]
        assert vertices[vertices[:, 2] > 535, 1].min() > guard
        assert vertices[vertices[:, 2] < 525, 1].max() < 0
    # The tank saddles and conduits sit in the recess between the sealed
    # trunk and the protective rim. Check fitted solids in metres.
    tanks = placed(parts["sensor-tanks"])[0][0]
    bed = placed(parts["sensor-bed"])[0][0]
    assert 0 < tanks[:, 1].min() < bed[:, 1].min()
    assert tanks[:, 0].min() < -13 and tanks[:, 0].max() > 13
    assert tanks[:, 2].min() > 495
    assert tanks[:, 2].max() < 539
    for key in ("sensor-plumbing", "sensor-clamps", "sensor-tanks", "aerials", "tips"):
        assert S.open_edges(parts[key].mesh) == 0
    # Five staggered lights ahead of the lip, plus one on a recessed probe.
    beacons = placed(parts["tips"])[0][0]
    points = beacons[np.isclose(beacons[:, 2], beacons[:, 2].max())]
    assert points[0, 2] == pytest.approx(563)
    assert -2 < points[0, 0] < -1
    ranges = np.unique(beacons[:, 2])
    assert np.count_nonzero(np.diff(ranges) > 1) == 5
    assert ranges[0] < 520 and ranges[-5] > 560


def test_aft_core_position_and_ventral_width():
    parts = {p.key: p for p in arsia.ship()[0]}
    (hangar,) = placed(parts["hangar"])
    face = hangar[0][:, 2].min()
    assert face == pytest.approx(45)
    assert face < parts["stern-cover"].mesh[0][:, 2].min() < face + 2
    assert face < parts["aft-covers"].mesh[0][:, 2].min() < face + 2
    # Measure the flat between the two chamfers just aft of the bay doors.
    x, y, _ = _section(hangar, 2, 75).reshape(-1, 3).T
    assert np.ptp(x[np.isclose(y, y.min())]) == pytest.approx(54, abs=2)


def test_bare_tower_has_52_metre_flats_and_nine_metre_corner_setbacks():
    parts = {p.key: p for p in arsia.ship()[0]}
    (tower,) = placed(parts["tower"])
    # Cut the armour alone at the railgun pivot and on either side of it.
    # The casemates, docking trunks and guns all project beyond this outline.
    for z in (330, 374.5, 408):
        xy = _section(tower, 2, z).reshape(-1, 3)[:, :2]
        assert np.ptp(xy, axis=0) == pytest.approx([70, 70]), z
        for axis in (0, 1):
            for side in (-1, 1):
                flat = xy[np.isclose(xy[:, axis], side * 35), 1 - axis]
                assert (flat.min(), flat.max()) == pytest.approx((-26, 26)), (z, axis, side)
        # Each 45° cut runs from (35, 26) to (26, 35), mirrored in X and Y.
        assert np.abs(xy).sum(axis=1).max() == pytest.approx(35 + 26), z


def _deck_offsets(vertices):
    """Signed distances from the four 38 m flats and four 9√2 m corner faces."""
    angles = np.arange(8) * math.pi / 4
    normals = np.stack((np.cos(angles), np.sin(angles)))
    return vertices[:, :2] @ normals - np.tile([28, 47 / math.sqrt(2)], 4)


def _deck_area(offset):
    # A square minus four right triangles. The cut grows as both flats
    # move outwards by the same distance along their own normals.
    cut = 9 + (2 - math.sqrt(2)) * offset
    return (56 + 2 * offset)**2 - 2 * cut**2


def test_tower_fittings_meet_the_armour_outside_the_pressure_vessel():
    parts = {p.key: p for p in arsia.ship()[0]}
    (tower,) = placed(parts["tower"])
    (shell,) = placed(parts["shell"])
    for key, z in (("channels", 318), ("spines", 318), ("shoulder", 374.5), ("docking-trunks", 374.5)):
        for (*_, turn), fitting in zip(parts[key].places, placed(parts[key]), strict=True):
            # Rotate each face towards +X to trace a line through its centre.
            def radial(mesh):
                return _face_positions(S.place(mesh, turn_deg=-turn), 0, 0, z)

            radius = 47 / math.sqrt(2) if turn % 90 else 28
            assert radial(shell)[-2:] == pytest.approx([radius, radius + .03])
            back, front = radial(fitting)
            assert radius + .03 < back < radial(tower)[-1] < front, (key, turn)


def test_exterior_clears_pressure_skin_and_citadel_end_frames():
    # Each exterior triangle must lie wholly beyond at least one of the
    # eight flats. The shoulder casemates leave only 90 mm at the frames.
    for part in arsia.ship()[0]:
        if part.group in ("decks", "rooms", "habitat"):
            continue
        for v, f in placed(part):
            if v[:, 2].max() < 295.96 or v[:, 2].min() > 408.04:
                continue
            offsets = _deck_offsets(v)
            z = v[f, 2]
            for low, high, skin in ((295.96, 408.04, .03), (352, 362.5, 1.16)):
                faces = f[(z.max(axis=1) >= low) & (z.min(axis=1) <= high)]
                clearance = offsets[faces].min(axis=1).max(axis=1) - skin
                assert np.all(clearance > 0), (part.key, low, clearance.min())
                if part.key == "shoulder" and low == 352:
                    assert clearance.min() == pytest.approx(.09)


def test_reactor_trunk_steps_out_on_all_four_faces_near_the_hangar():
    parts = {p.key: p for p in arsia.ship()[0]}
    (trunk,) = placed(parts["spine"])
    # Measure the shell itself, without the service rails or keel collars.
    for z, radius in ((195, 39.375), (210, 33.75), (240, 33.75), (270, 33.75)):
        xy = _section(trunk, 2, z).reshape(-1, 3)[:, :2]
        assert xy.min(axis=0) == pytest.approx([-radius, -radius]), z
        assert xy.max(axis=0) == pytest.approx([radius, radius]), z


def test_reactor_trunk_never_pinches_inward_from_the_belt_to_the_hangar():
    parts = {p.key: p for p in arsia.ship()[0]}
    hull = S.merge(placed(parts[key])[0] for key in ("tower", "spine", "hangar"))
    # Walk aft from the first end frame, tracking each side independently.
    belt_aft = placed(parts["belt"])[0][0][:, 2].min()
    previous = np.full(4, 33.75)  # The trunk meets the aft side of the flared end frame here.
    for z in np.arange(belt_aft, arsia.BAY_CEILING, -0.5):
        xy = _section(hull, 2, z).reshape(-1, 3)[:, :2]
        extent = np.r_[xy.max(axis=0), -xy.min(axis=0)]
        assert np.all(extent >= previous - 1e-9), (z, extent, previous)
        previous = extent


def test_nacelle_armour_tapers_around_a_straight_core_opening():
    parts = {p.key: p for p in arsia.ship()[0]}
    cowlings = placed(parts["cowling"])
    assert len(cowlings) == 4
    # Measure along all eight facet normals, including the two diagonals.
    angles = np.arange(8) * np.pi / 4
    normals = np.array([np.cos(angles), np.sin(angles)])
    arms = placed(parts["armour-arms"])
    for mesh, (coils, _), arm in zip(cowlings, placed(parts["coils"]), arms, strict=True):
        aft = _section(mesh, 2, 37).reshape(-1, 3)[:, :2]
        clearance = (aft @ normals).max(axis=0) - (coils[:, :2] @ normals).max(axis=0)
        assert 0 < clearance.min() <= clearance.max() < 3.5
        for z in range(22, 153, 5):
            # Keep the inner edges clear of the central opening. The outer
            # facets step in behind the lip and flare back out at the socket.
            xy = np.abs(_section(mesh, 2, z).reshape(-1, 3)[:, :2])
            assert len(xy), z
            assert xy.min(axis=0) == pytest.approx([27.5, 27.5], abs=0.5)
            edge = np.interp(z, [37.55, 44.32, 150.88, 153.16], [72.41, 69.83, 65.35, 67.0])
            assert xy.max(axis=0) == pytest.approx([edge, edge], abs=0.1)
        # Past the tank the armour sweeps in to meet the diagonal arm.
        end = mesh[0][:, 2].max()
        assert 177 <= end <= 183
        rim = mesh[0][mesh[0][:, 2] == end, :2]
        rib = _section(arm, 2, end).reshape(-1, 3)[:, :2]
        assert (rim @ normals).max(axis=0) == pytest.approx((rib @ normals).max(axis=0), abs=0.8)


def test_nacelle_lips_are_raked_above_the_exposed_nozzles():
    parts = {p.key: p for p in arsia.ship()[0]}
    for (frame, _), (bell, _) in zip(placed(parts["pod-lips"]), placed(parts["bell"]), strict=True):
        # Measure the aft rim at the two ends of the radial diameter.
        axis = bell[:, :2].mean(axis=0)
        radial = (frame[:, :2] - axis) @ (axis / np.linalg.norm(axis))
        outboard = frame[radial > 15, 2].min() - bell[:, 2].min()
        inboard = frame[radial < -15, 2].min() - bell[:, 2].min()
        assert outboard == pytest.approx(16, abs=1)
        assert 2 < inboard - outboard < 5


def test_nacelle_collars_clear_the_extended_bells_and_coils():
    parts = {p.key: p for p in arsia.ship()[0]}
    # All four copies share the same local nozzle axis.
    for key in ("pod-lips", "bell", "coils", "ribs"):
        assert parts[key].places == parts["cowling"].places
    armour = S.merge(parts[k].mesh for k in ("pod-lips", "cowling"))
    engine = S.merge(parts[k].mesh for k in ("bell", "coils", "ribs"))
    start = armour[0][:, 2].min()
    for z in np.arange(start + 0.01, 37.6, 0.25):
        radius = np.linalg.norm(_section(engine, 2, z)[:, :, :2], axis=2).max()
        # The closest point on a facet can be inside the cut segment.
        a, b = _section(armour, 2, z)[:, :, :2].transpose(1, 0, 2)
        assert len(a), z
        d = b - a
        t = np.clip(-np.sum(a * d, axis=1) / np.maximum(np.sum(d * d, axis=1), 1e-12), 0, 1)
        assert np.linalg.norm(a + t[:, None] * d, axis=1).min() > radius + 0.5, z


def test_nacelle_supports_clear_the_full_hangar_width():
    floor, ceiling = arsia.BAY_FLOOR, arsia.BAY_CEILING
    half_width = arsia.HANGAR["widthM"] / 2
    for part in arsia.ship()[0]:
        if part.group not in ("arms", "pods", "tanks") and part.key != "pipes":
            continue
        for mesh in placed(part):
            # The shoulders sweep inward above the bay. Clipping every edge
            # to the deck planes catches overhangs between mesh stations.
            x, _, z = mesh[0].T
            within = x[(z > floor) & (z < ceiling)]
            cuts = [_section(mesh, 2, level)[:, :, 0].ravel() for level in (floor, ceiling)]
            span = np.concatenate([within, *cuts])
            if span.size:
                assert span.max() <= -half_width or span.min() >= half_width, part.key


def test_drive_shoulders_fill_the_gap_to_each_pod():
    parts = {p.key: p for p in arsia.ship()[0]}
    shoulders = placed(parts["drive-shoulders"])
    assert len(shoulders) == 4

    def axial_section(meshes, angle):
        # Intersect each triangle with the axial plane bisecting the drive.
        return np.vstack([_section(S.place(mesh, turn_deg=-angle), 1, 0) for mesh in meshes])[:, :, [0, 2]]

    def hits(lines, z):
        (x0, z0), (x1, z1) = lines.transpose(1, 2, 0)
        cut = (z0 > z) != (z1 > z)
        return (x0[cut] + (x1 - x0)[cut] * (z - z0[cut]) / (z1 - z0)[cut])

    keel = [mesh for key in ("hangar", "spine", "tower") for mesh in placed(parts[key])]
    for i, shoulder in enumerate(shoulders):
        angle = 45 + i * 90
        outer = [placed(parts[key])[i] for key in ("cowling", "armour-arms", "arm-cap")]
        inside = [placed(parts[key])[i] for key in ("core", "tank", "bell", "coils")]
        hull, web, drive, internals = [axial_section(group, angle) for group in (keel, [shoulder], outer, inside)]
        aft, fore = web[:, :, 1].min(), web[:, :, 1].max()
        assert aft == pytest.approx(45)
        assert 284 <= fore <= 290
        assert drive[:, :, 1].max() <= 290
        # Through the thrust collar the bore must meet the core, and its
        # inboard rim must seat inside both the cowl wall and the support.
        collar = axial_section([placed(parts["pod-lips"])[i]], angle)
        rim, left, right, _ = sorted(hits(collar, 59))
        assert [left, right] == pytest.approx(sorted(hits(internals, 59)))
        shell = sorted(hits(drive, 59))
        root, tip = sorted(hits(web, 59))
        assert max(root, shell[0]) < rim < min(tip, shell[1])
        # The armour steps in at the end of the cowling, then narrows to the waist.
        for z, half_beam in ((185, 53), (282, 36)):
            outline = np.vstack([_section(mesh, 2, z) for mesh in (shoulder, *outer)])
            assert np.abs(outline[:, :, :2]).max() == pytest.approx(half_beam, abs=3)
        # Cover both ends of the web as well as its full run at half-metre spacing.
        for z in np.linspace(aft + 0.01, fore - 0.01, math.ceil((fore - aft) / 0.5) + 1):
            # A single solid interval reaches both adjacent structures at every station.
            root, tip = sorted(hits(web, z))
            assert 0 < root < max(hits(hull, z)), (i, z)
            assert tip > min(hits(drive, z)), (i, z)
            # Embed the tip in the armour without cutting into the drive core or tank liner.
            assert tip < min(hits(internals, z), default=math.inf), (i, z)


def test_decks_are_transverse_and_both_lift_wells_are_continuous():
    pieces, dims = arsia.ship()
    parts = {p.key: p for p in pieces}
    decks = dims["decks"]
    assert [d["number"] for d in decks] == list(range(1, 33))
    assert [d["floor_m"] for d in decks] == [408 - n * 3.5 for n in range(1, 33)]
    assert [(d["use"], d["kind"]) for d in decks[13:17]] == [
        ("Intelligence", "ops"), ("Gunnery & GNC", "ops"),
        ("Combat information center", "ops"), ("Medical & triage", "medical"),
    ]
    assert parts["medical"].places == [(0, 0, decks[16]["floor_m"], 0)]
    for key, levels in (
        ("floors", decks[:13] + decks[16:]), ("command-floors", decks[13:16]), ("command-aprons", decks[13:16]),
    ):
        for deck, (v, _) in zip(levels, placed(parts[key]), strict=True):
            assert np.unique(v[:, 2]) == pytest.approx([deck["floor_m"], deck["floor_m"] + 0.16])
    sump = placed(parts["command-sump"])[0][0][:, 2].min()
    assert sump - decks[16]["floor_m"] - arsia.FLOOR_T == pytest.approx(2.84)

    for key in ("lift-wells", "lift-doors"):
        assert parts[key].places == [(0, 0, d["floor_m"], 0) for d in decks]
    wells = parts["lift-wells"].mesh[0]
    doors = parts["lift-doors"].mesh[0]
    for v, _ in placed(parts["trunnion"]):
        # Both wells lie on the same broadside axis as the outboard batteries.
        side = np.sign(v[:, 0].mean())
        assert np.min(side * v[:, 0]) > 28.03
        assert v[:, 1].min() + v[:, 1].max() == pytest.approx(0)
        well = wells[side * wells[:, 0] > 0] * [side, 1, 1]
        assert well.min(axis=0) == pytest.approx([24.5, -1.55, 0])
        assert well.max(axis=0) == pytest.approx([27.7, 1.55, 3.5])
        door = doors[side * doors[:, 0] > 0] * [side, 1, 1]
        assert door[:, 0].min() == pytest.approx(24.5)
        assert np.ptp(door[:, 1:], axis=0) == pytest.approx([2, 2.386])
    for key in ("lifts", "guides"):
        v, _ = S.merge(placed(parts[key]))
        assert np.all((24.5 <= abs(v[:, 0])) & (abs(v[:, 0]) <= 27.7))
        assert np.max(abs(v[:, 1])) <= 1.55
    guides = S.merge(placed(parts["guides"]))
    for deck in decks:
        cut = _section(guides, 2, deck["floor_m"] + 1.5)
        assert cut[:, :, 0].min() < -24.5 and cut[:, :, 0].max() > 24.5


def test_pressure_hull_and_all_decks_share_the_short_corner_flats():
    parts = {p.key: p for p in arsia.ship()[0]}
    shell, = placed(parts["shell"])
    assert np.unique(shell[0][:, 2]) == pytest.approx([296, 408])
    assert S.volume(shell) == pytest.approx((_deck_area(.03) - _deck_area(0)) * 112)
    for end, z in zip(placed(parts["ends"]), (295.96, 408), strict=True):
        assert np.unique(end[0][:, 2]) == pytest.approx([z, z + .04])
        assert S.volume(end) == pytest.approx(_deck_area(.03) * .04)
    for key, offset in (
        ("shell", .03), ("ends", .03), ("floors", 0), ("command-aprons", 0), ("walkway", -.22), ("lane", -1.47),
    ):
        for vertices, _ in placed(parts[key]):
            distances = _deck_offsets(vertices)
            assert distances.max(axis=0) == pytest.approx(np.full(8, offset)), key
            # Every adjacent pair must meet, even on the open service aprons.
            at_face = np.isclose(distances, offset)
            assert (at_face & np.roll(at_face, 1, axis=1)).any(axis=0).all(), key
    # The aprons also leave a full-width cutout for the hall and landings.
    for key, opening in (("floors", 0), ("command-aprons", 49 * 30)):
        slab = parts[key].mesh
        assert S.volume(slab) == pytest.approx((_deck_area(0) - 2 * 3.2 * 3.1 - opening) * .16)
        for y in (-1.54, 0, 1.54):
            x = np.abs(_section(slab, 1, y)[:, :, 0])
            assert not np.any((x > 24.5001) & (x < 27.6999))


def _face_positions(mesh, axis, u, v):
    """Intersect a line along axis, fixing the other two coordinates in XYZ order."""
    first, second = (i for i in range(3) if i != axis)
    cut = _section(mesh, first, u)
    a, b = cut[:, 0], cut[:, 1]
    hits = (a[:, second] > v) != (b[:, second] > v)
    a, b = a[hits], b[hits]
    t = (v - a[:, second]) / (b[:, second] - a[:, second])
    return np.sort(a[:, axis] + t * (b[:, axis] - a[:, axis]))


def test_regular_decks_keep_perimeter_and_outer_hatches_but_open_the_centre():
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, edge in (("walkway", -.22), ("lane", -1.47)):
        # The inner edge follows the hull at 1.6 m even on the short flats.
        assert parts[key].places == parts["floors"].places
        offsets = _deck_offsets(parts[key].mesh[0]).max(axis=1)
        assert [offsets.min(), offsets.max()] == pytest.approx([-1.6, edge])
    # The two rows have three 2 m openings each. Short returns join the
    # ends of the radial dividers, leaving the lift-to-lift aisle open.
    tip, elbow = 6.7 * math.cos(math.pi / 8), 6.7 * math.sin(math.pi / 8)
    rails = parts["rails"].mesh
    for sign in (-1, 1):
        y = sign * 4.2
        x = _face_positions(rails, 0, y, .18)
        assert x[abs(x) < 7] == pytest.approx([-5.2, -3.2, -1, 1, 3.2, 5.2])
        for key in ("walls", "medical-walls"):
            mesh = parts[key].mesh
            x = _face_positions(mesh, 0, y, 1.5)
            assert x[abs(x) < 7] == pytest.approx([-tip - .08, -5.2, -3.2, -1, 1, 3.2, 5.2, tip + .08])
            for at, centre in ((3.5, tip), (5, elbow)):
                x = _face_positions(mesh, 0, sign * at, 1.5)
                assert x[abs(x) < 6.5] == pytest.approx([-centre - .08, -centre + .08, centre - .08, centre + .08])
            y_faces = _face_positions(mesh, 1, sign * 1.5, 1.5)
            assert y_faces[abs(y_faces) < 7] == pytest.approx([-4.29, -4.11, 4.11, 4.29])
    for x in (-4.2, 0, 4.2):
        y = _face_positions(rails, 1, x, .18)
        assert y[abs(y) < 7] == pytest.approx([-4.5, -3.9, 3.9, 4.5])
    # All eight outer hatches and sills remain radial.
    for angle in range(0, 360, 45):
        x = _face_positions(S.place(rails, turn_deg=-angle), 0, 0, .18)
        assert x[x > 8] == pytest.approx([14.9, 15.45])
        for key in ("walls", "medical-walls"):
            mesh = S.place(parts[key].mesh, turn_deg=-angle)
            for side in (-1, 1):
                x = _face_positions(mesh, 0, side * 1.001, 1.5)
                assert x[x > 8] == pytest.approx([15.1, 15.25])
                assert not np.any(_face_positions(mesh, 0, side * .999, 1.5) > 8)
            divider = S.place(mesh, turn_deg=-22.5)
            assert _face_positions(divider, 0, 0, 1.5)[-1] == pytest.approx(26.2 / math.cos(math.pi / 8))


def test_fittings_clear_the_inner_returns_and_leave_the_perimeter_walk_free():
    parts = {p.key: p for p in arsia.ship()[0]}
    tip = 6.7 * math.cos(math.pi / 8)
    # A diagonal berth corner can clip the return even when the aisle is clear.
    for key in ("cabins", "medical", "ops", "screens", "seats", "mess", "stores", "plant", "utility"):
        vertices = parts[key].mesh[0]
        x, y = np.abs(vertices[:, :2]).T
        assert np.all((x > tip + .08) | (y > 4.29)), key
        assert _deck_offsets(vertices).max() < -1.6, key
    # Lockers flank every divider. Only the diagonal sectors have space for worktops.
    assert parts["utility"].places == parts["floors"].places
    for angle in range(0, 180, 45):
        sector = S.place(parts["utility"].mesh, turn_deg=-angle)
        divider = S.place(sector, turn_deg=-22.5)
        for side in (-1, 1):
            lockers = _face_positions(divider, 0, side * .73, 2.5)
            assert lockers == pytest.approx([-26.92, -24.68, 24.68, 26.92])
            worktops = _face_positions(sector, 0, side * 3.5, .8)
            assert worktops == pytest.approx([-27.94, -26.06, 26.06, 27.94] if angle % 90 else [])


def test_command_belt_surrounds_only_decks_14_to_16():
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, a, b in (("citadel-liner", .04, .35), ("citadel-belt", .35, .88)):
        mesh, = placed(parts[key])
        assert np.unique(mesh[0][:, 2]) == pytest.approx([352, 362.5])
        assert S.volume(mesh) == pytest.approx((_deck_area(b) - _deck_area(a)) * 10.5)
    ends, = placed(parts["citadel-ends"])
    assert np.unique(ends[0][:, 2]) == pytest.approx([352, 352.36, 362.14, 362.5])
    assert S.volume(ends) == pytest.approx((_deck_area(1.16) - _deck_area(.88)) * .72)

    plates = S.merge(placed(parts["citadel-plates"]))
    offsets = _deck_offsets(plates[0]).max(axis=1)
    assert [offsets.min(), offsets.max()] == pytest.approx([.88, 1.1])
    armour = S.merge(placed(parts[key])[0] for key in ("shell", "citadel-liner", "citadel-belt", "citadel-ends"))
    for angle in range(0, 360, 45):
        radius, half, count = (47 / math.sqrt(2), 9 / math.sqrt(2), 2) if angle % 90 else (28, 19, 8)
        backing = S.place(armour, turn_deg=-angle)
        for z in (352.18, 357.25, 362.32):
            x = _face_positions(backing, 0, 1.6, z)
            frame = [] if z == 357.25 else [.88, 1.16]
            assert x[x > 0] - radius == pytest.approx([0, .03, .04, .35, .35, .88, *frame])
        # The plates sit on the backing with 70 mm between adjacent panels
        # and a half gap at each end. Check both axes of the three courses.
        face = S.place(plates, turn_deg=-angle)
        span = half + .88 * math.tan(math.pi / 8)
        seams = np.linspace(-span, span, count + 1)
        panels = np.column_stack((seams[:-1] + .035, seams[1:] - .035))
        for z in (353.75, 357.25, 360.75):
            y = _face_positions(face, 1, radius + 1.08, z)
            assert y == pytest.approx(panels.ravel()), (angle, z)
            x = _face_positions(face, 0, 1.6, z)
            assert x[x > 0] - radius == pytest.approx([.88, 1.10])
        z = _face_positions(face, 2, radius + 1.08, 1.6)
        assert z == pytest.approx([352.395, 355.465, 355.535, 358.965, 359.035, 362.105])


def _triangles_over(mesh, x0, x1, y0, y1):
    """Select triangles whose bounding boxes extend inside the footprint."""
    v, f = mesh
    xy = v[f, :2]
    overlap = (xy.min(axis=1) < [x1, y1]) & (xy.max(axis=1) > [x0, y0])
    return v[f[overlap.all(axis=1)]]


@pytest.mark.parametrize("key, floor, x, y", [
    ("cic", 352.16, 0, 0),
    ("gnc", 355.66, 6, 5.95),
    ("gunnery", 355.66, 8.4, -5.95),
])
def test_equal_command_rooms_with_one_front_hatch_and_a_sealed_rear(key, floor, x, y):
    parts = {p.key: p for p in arsia.ship()[0]}
    assert not {"cic-armour", "cic-liner", "cic-jambs"} & parts.keys()
    roofs, = placed(parts["command-roofs"])
    mesh, = placed(parts[key])
    assert mesh[0].min(axis=0) == pytest.approx([x - 4.95, y - 4.6, floor])
    assert mesh[0].max(axis=0) == pytest.approx([x + 4.95, y + 4.6, floor + 3.30])
    for suffix in ("-seats", "-consoles"):
        (v, _), = placed(parts[key + suffix])
        assert np.all(abs(v[:, :2] - [x, y]) <= np.array([4.915, 4.565]) + 1e-6)
        assert np.all((v[:, 2] >= floor) & (v[:, 2] < floor + 3.215))
    # The recessed cap and its rim each retain the full 35 mm skin.
    for dy, heights in ((0, [3.215, 3.25]), (4, [3.265, 3.30])):
        z = _face_positions(roofs, 2, x + .25, y + dy) - floor
        assert z[(z > 3) & (z < 3.5)] == pytest.approx(heights)
    for dx in (-4.8, 0, 4.8):
        assert _face_positions(mesh, 1, x + dx, floor + 1.5) - y == pytest.approx([-4.6, -4.565, 4.565, 4.6])
    for dy in (-4.5, -1.001, 1.001, 4.5):
        assert _face_positions(mesh, 0, y + dy, floor + 1.5) - x == pytest.approx([-4.95, -4.915, 4.915, 4.95])
    for dy in (-.999, 0, .999):
        assert _face_positions(mesh, 0, y + dy, floor + 1.5) - x == pytest.approx([4.915, 4.95])
        z = _face_positions(roofs, 2, x - 4.93, y + dy) - floor
        assert z[(z > 0) & (z < 3.5)][0] == pytest.approx(2.34)
        assert not len(_section(parts[key + "-seats"].mesh, 1, y + dy))
        screens = _section(parts[key + "-consoles"].mesh, 1, y + dy)
        if key == "cic":
            assert not len(screens)
        else:
            assert x + 4.45 < screens[:, :, 0].min() < screens[:, :, 0].max() <= x + 4.915 + 1e-6

    # A deep truss below the next deck would puncture the roof. The slab
    # starts just 40 mm above the rim, including over the shifted Gunnery pod.
    overhead = ["command-bridges-14"] if key != "cic" else ["command-bridges-15", "command-supports"]
    for part in overhead:
        above = _triangles_over(placed(parts[part])[0], x - 4.95, x + 4.95, y - 4.6, y + 4.6)
        assert np.all(above[:, :, 2] >= floor + 3.30), part


def test_command_chamber_is_enclosed_between_two_clear_landings():
    parts = {p.key: p for p in arsia.ship()[0]}
    assert not {"command-partitions", "command-desks", "command-seats"} & parts.keys()
    landings = parts["command-floors"].mesh
    assert S.volume(landings) == pytest.approx(2 * (24.5 - 22.2) * 30 * .16)
    assert np.ptp(parts["command-sump"].mesh[0][:, :2], axis=0) == pytest.approx([44.4, 30])
    armour = parts["command-armour"].mesh
    for x in (-23.32, 0, 23.32):
        assert _face_positions(armour, 1, x, 1.5) == pytest.approx([-15.2, -15, 15, 15.2])
    for y in (-14, 14):
        assert _face_positions(armour, 0, y, 1.5) == pytest.approx([-24.7, -24.5, 24.5, 24.7])
    for deck, y in ((14, -8.4), (15, 8.4), (16, 0)):
        frame = parts[f"command-entry-{deck}"].mesh
        for side in (-1, 1):
            assert not len(_section(frame, 1, y + side * .999))
            cut = _section(frame, 1, y + side * 1.001)
            assert np.min(abs(cut[:, :, 0])) == pytest.approx(22.2)
            assert cut[:, :, 0].min() < -22.2 and cut[:, :, 0].max() > 22.2


def test_upper_brackets_reach_the_hall_and_transverse_webs_reach_the_pressure_hull():
    parts = {p.key: p for p in arsia.ship()[0]}
    brackets = parts["command-supports"].mesh
    for centre, side in ((6, 1), (8.4, -1)):
        for x in (centre - 3.3, centre + 3.3):
            for z in (.11, 2.45):
                y = _face_positions(brackets, 1, x, z)
                assert np.sort(side * y) == pytest.approx([10.55, 15])
    webs = parts["command-frames"].mesh
    for axis, start in ((0, 24.7), (1, 15.2)):
        spans = _face_positions(webs, 1 - axis, 27, 1.5).reshape(-1, 2)
        assert np.ptp(spans, axis=1) == pytest.approx(np.full(6, .22))
        for station in (-14, -8, -2, 2, 8, 14):
            ends = _face_positions(webs, axis, station, 1.5)
            assert ends == pytest.approx([-28, -start, start, 28])


def test_gallery_and_staggered_crossings_guard_the_drops_and_clear_both_upper_hatches():
    parts = {p.key: p for p in arsia.ship()[0]}
    gallery, crossings = (parts[f"command-bridges-{n}"].mesh for n in (14, 15))
    assert not len(_section(gallery, 1, 0))
    assert len(_section(gallery, 1, -8.4))
    balcony = _section(gallery, 1, -4)[:, :, 0]
    assert [balcony.min(), balcony.max()] == pytest.approx([-9.05, -6.85])
    # The grating stops 250 mm short of the wall. Its beams reach the wall.
    assert _face_positions(gallery, 1, -7.95, .145) == pytest.approx([-14.75, -3])
    assert _face_positions(gallery, 1, -8.97, -.15) == pytest.approx([-15, -3])
    for centre in (.1, 14.3):
        assert _face_positions(crossings, 1, centre, .145) == pytest.approx([-14.75, 14.75])
        beams = _face_positions(crossings, 1, centre + .87, -.15)
        assert [beams.min(), beams.max()] == pytest.approx([-15, 15])
    guards = parts["command-guards-15"].mesh
    for y in (-14.6, -5.95, 5.95, 14.6):
        centres = [.1, 2.5, 14.3] if y < 0 else [.1, 14.3]
        x = _section(crossings, 1, y)[:, :, 0].ravel()
        assert np.all(np.min(abs(x[:, None] - centres), axis=1) <= .951)
        # The spur reaches only the Gunnery side, with a gap at its hatch.
        rails = _face_positions(guards, 0, y, 1.18).reshape(-1, 2).mean(axis=1)
        expected = [c + d for c in centres for d in (-.9, .9)]
        if abs(y) == 5.95:
            expected.remove(3.4 if y < 0 else 1)
        assert rails == pytest.approx(expected)
    for x, centre in ((-21, 8.4), (6, 0), (21, 8.4)):
        y = _section(crossings, 0, x)[:, :, 1] - centre
        assert [y.min(), y.max()] == pytest.approx([-1.05, 1.05], abs=.025)


def test_lift_b_landing_replaces_the_first_third_of_the_cic_bridge():
    parts = {p.key: p for p in arsia.ship()[0]}
    landing, = placed(parts["command-landing-16"])
    assert landing[0].min(axis=0) == pytest.approx([-22.2, -3, 352])
    assert landing[0].max(axis=0) == pytest.approx([-18.05, 3, 352.16])
    assert S.volume(landing) == pytest.approx(4.15 * 6 * .16)

    # Cut the centre bearing bar above the ties, stopping at the transverse grating.
    loop = parts["command-bridges-16"].mesh
    start, end = _face_positions(loop, 0, 0, .152)[:2]
    assert [start, end] == pytest.approx([-18.05, -9.75])
    assert (end - start) / 12.45 == pytest.approx(2 / 3)
    assert loop[0][:, 0].min() == pytest.approx(start)
    for x in (start + .05, end - .05):
        assert _face_positions(loop, 1, x, .08) == pytest.approx([-1.1, 1.1])
    crossing = _triangles_over(loop, -9.74, -7.36, 1.1, 4.6)[:, :, 0]
    assert [crossing.min(), crossing.max()] == pytest.approx([-9.75, -7.35])

    # The landing edge and first tie both bear on the service deck.
    sump = parts["command-sump"].mesh
    for x, y in ((-18.15, -2.5), (-18.15, 2.5), (-18, 0)):
        assert _face_positions(sump, 2, x, y) == pytest.approx([-.5, -.34, -.34, 0])
    guards = parts["command-guards-16"].mesh
    for x in (-21, -19.17):
        rails = _face_positions(guards, 1, x, 1.18).reshape(-1, 2).mean(axis=1)
        assert rails == pytest.approx([-2.95, 2.95])
    for y in (-2.5, 2.5):
        rails = _face_positions(guards, 0, y, 1.18).reshape(-1, 2).mean(axis=1)
        assert rails == pytest.approx([-18.1, -9.7, -7.4, 19.85])


def test_single_cic_approach_and_guarded_side_walks_to_the_far_landing():
    parts = {p.key: p for p in arsia.ship()[0]}
    loop = parts["command-bridges-16"].mesh
    guards = parts["command-guards-16"].mesh
    for y in (-5.75, 5.75):
        x = _section(loop, 1, y)[:, :, 0]
        assert [x.min(), x.max()] == pytest.approx([-9.75, 22.2], abs=.025)
    assert not len(_section(loop, 1, 7.1))
    for x in (-18, -15, -11, -9.8):
        bridge = _section(loop, 0, x)
        assert np.ptp(bridge[:, :, 1]) == pytest.approx(2.2, abs=.05)
        guard = _section(guards, 0, x)
        assert [guard[:, :, 1].min(), guard[:, :, 1].max()] == pytest.approx([-1.09, 1.09])
    # No axial walk, even a short stub, from the sealed room to lift A.
    assert not len(_triangles_over(loop, 4.95, 19.8 - 1e-6, -4.6, 4.6))
    for x in (-6, 8, 19):
        rails = _face_positions(guards, 1, x, 1.18).reshape(-1, 2).mean(axis=1)
        assert rails == pytest.approx([-6.85, -4.65, 4.65, 6.85])
    # Full-width guard at the open drop on the inboard edge of the A landing.
    assert _face_positions(guards, 0, 0, 1.18) == pytest.approx([19.81, 19.89])
    vestibule, = placed(parts["cic-vestibule"])
    for x in (-6.95, -6.15, -5.35):
        y = _face_positions(vestibule, 1, x, 353.66)
        assert [y.min(), y.max()] == pytest.approx([-1.1, 1.1])
        assert min(abs(y)) == pytest.approx(1)
    lights, = placed(parts["cic-vestibule-lights"])
    for y in (-1.03, 1.03):
        strips = _face_positions(lights, 0, y, 352.27).reshape(-1, 2)
        assert strips.mean(axis=1) == pytest.approx([-6.95, -6.15, -5.35])


def test_receiving_room_has_two_open_hatches_below_the_cic_and_one_continuous_volume():
    parts = {p.key: p for p in arsia.ship()[0]}
    walls, = placed(parts["receiving"])
    lintels, = placed(parts["receiving-lintels"])
    assert walls[0].min(axis=0) == pytest.approx([-4.95, -2.5, 348.66])
    assert walls[0].max(axis=0) == pytest.approx([4.95, 2.5, 351.50])
    # The side and rear walls are blind. The centre pier stops at the front face.
    for x in (-4.8, 0, 4.8):
        assert _face_positions(walls, 1, x, 350) == pytest.approx([-2.5, -2.4, 2.4, 2.5])
    openings = _face_positions(walls, 1, -4.87, 350)
    assert openings[abs(openings) < 2.39] == pytest.approx([-2.22, -.62, .62, 2.22])
    for y in (-1.42, 1.42):
        assert _face_positions(walls, 0, y, 350) == pytest.approx([4.85, 4.95])
        assert _face_positions(lintels, 2, -4.87, y) - 348.66 == pytest.approx([2.18, 2.84])


def test_sump_leaves_the_full_sight_well_open_over_receiving():
    sump, = placed(next(p for p in arsia.ship()[0] if p.key == "command-sump"))
    for y in (-1.42, 0, 1.42):
        assert _face_positions(sump, 0, y, 351.58) == pytest.approx([-22.2, -12.6, -4.95, 22.2])
    assert _face_positions(sump, 1, -9, 351.58) == pytest.approx([-15, -2.5, 2.5, 15])
    # Neither the slab nor one of the short pedestals may bridge the opening.
    assert not len(_triangles_over(sump, -12.6 + 1e-6, -4.95 - 1e-6, -2.5, 2.5))


def _assert_opening(mesh, x0, x1, y, half_width=1, height=2.34):
    """Include trim, rails and retracted leaves, right up to both jambs."""
    faces = _triangles_over(mesh, x0, x1, y - half_width + 1e-6, y + half_width - 1e-6)
    z = faces[:, :, 2] - arsia.FLOOR_T
    blocked = (z.min(axis=1) < height - 1e-6) & (z.max(axis=1) > 1e-6)
    assert not np.any(blocked), faces[blocked]


def _assert_walk(mesh, fixed_axis, at, start, end, sill=.04, headroom=2.2):
    """Follow the deck surface across a vertical section, allowing only grating slots."""
    cut = _section(mesh, fixed_axis, at)
    z = cut[:, :, 2] - arsia.FLOOR_T
    lo, hi = np.sort(cut[:, :, 1 - fixed_axis], axis=1).T
    # A low sill is fine. Neither a rail nor anything overhead should block a standing crew member.
    blocked = (hi > start) & (lo < end) & (z.max(axis=1) > sill) & (z.min(axis=1) < headroom - 1e-6)
    assert not np.any(blocked), cut[blocked]
    floor = np.isclose(z, 0).all(axis=1)
    reach = start
    for left, right in sorted(zip(lo[floor], hi[floor])):
        if left > reach + .049:
            break
        reach = max(reach, right)
    assert reach >= end - .049, (fixed_axis, at, reach, end)


def test_clear_routes_between_the_lifts_and_around_the_cic():
    parts, dims = arsia.ship()
    lift = 24.49  # Stop 10 mm before the closed lift doors.
    for deck in dims["decks"]:
        n, z = deck["number"], deck["floor_m"]
        # Include actual fittings, guards, service deck and roofs, even where their
        # reference level is different from the level of the walk.
        mesh = S.merge(
            S.place(p.mesh, (x, y, base - z), turn_deg=angle)
            for p in parts if p.group in ("decks", "rooms", "habitat")
            for x, y, base, angle in p.places
            if base + p.mesh[0][:, 2].max() >= z and base + p.mesh[0][:, 2].min() < z + arsia.PITCH
        )
        if n == 15:
            _assert_opening(mesh, 1, 1.1, 5.95)
            _assert_opening(mesh, 3.4, 3.5, -5.95)
        elif n == 16:
            _assert_walk(mesh, 0, -19.17, -2.85, 2.85)
            _assert_opening(mesh, -21.9, -9.75, 0)
            _assert_opening(mesh, -7.4, -4.9, 0)
        elif n == 17:
            for y in (-1.42, 1.42):
                _assert_opening(mesh, -5, -4.75, y, half_width=.8, height=2.18)
        for dy in (-.5, 0, .5):
            if n == 15:
                # B crossing to GNC, then a spur off the central bridge to Gunnery.
                _assert_walk(mesh, 1, 8.4 + dy, -lift, .1)
                _assert_walk(mesh, 1, 8.4 + dy, 14.3, lift)
                for x in (.1, 14.3):
                    _assert_walk(mesh, 0, x + dy, -14.55, 14.55)
                _assert_walk(mesh, 1, dy, .1, 14.3)
                _assert_walk(mesh, 0, 2.5 + dy, -14.55, 0)
                _assert_walk(mesh, 1, 5.95 + dy, .1, 10.45)
                _assert_walk(mesh, 1, -5.95 + dy, 2.5, 12.85)
            elif n == 16:
                _assert_walk(mesh, 1, dy, -lift, 4.45)
                _assert_walk(mesh, 1, dy, 21, lift)
                for x in (-8.55, 21):
                    _assert_walk(mesh, 0, x + dy, -5.75, 5.75)
                for y in (-5.75, 5.75):
                    _assert_walk(mesh, 1, y + dy, -8.55, 21)
            elif n == 17:
                # The two doors reach the same room. The lift route passes
                # outside along either aisle, turning inside the row returns.
                for side in (-1, 1):
                    _assert_walk(mesh, 1, dy, *sorted((side * 5.55, side * lift)))
                    _assert_walk(mesh, 0, side * 5.55 + dy, -3.35, 3.35)
                    _assert_walk(mesh, 1, side * 3.35 + dy, -5.55, 5.55, sill=1e-6)
                    _assert_walk(mesh, 1, side * 1.42 + dy, -7.3, 4.7, headroom=2.18)
                for x in (-4, 0, 4):
                    _assert_walk(mesh, 0, x + dy, -1.92, 1.92)
            else:
                y = -8.4 if n == 14 else 0
                _assert_walk(mesh, 1, y + dy, -lift, lift)
                if n == 14:
                    _assert_walk(mesh, 0, -7.95 + dy, -14.55, -3.2)
        if 14 <= n <= 16:
            for side in (-1, 1):
                _assert_walk(mesh, 0, side * 23.32, -14.35, 14.35)
                _assert_walk(mesh, 1, 0, *sorted((side * 23.32, side * lift)))
        else:
            # The lift aisle is flat all the way to both outer sills, up
            # to the turns into the medical side aisles on D17.
            for y in (-1.1, 0, 1.1):
                for side in (-1, 1):
                    start = 5.55 if n == 17 else 0
                    _assert_walk(mesh, 1, y, *sorted((side * start, side * 14.89)), sill=1e-6)
            # Follow all six routes through the outer hatches to the perimeter walk.
            for angle in (45, 90, 135):
                rotated = S.place(mesh, turn_deg=-angle)
                start = 3.35 / math.sin(math.radians(angle)) if n == 17 else 0
                end = (47 / math.sqrt(2) if angle % 90 else 28) - .9
                for offset in (-.5, 0, .5):
                    for side in (-1, 1):
                        _assert_walk(rotated, 1, offset, *sorted((side * start, side * end)))
            for side in (-1, 1):
                _assert_walk(mesh, 0, side * 24.05, -2.2, 2.2)


def test_offline_drawings_show_the_visible_compartments_and_aligned_side_lifts():
    plans = Path(arsia.__file__).parent / "battlecruiser-heavy-v3/plans"
    expected = {
        14: {"GALLERY"},
        15: {"GUNNERY", "GNC", "SPUR"},
        16: {"CIC", "VESTIBULE", "D17 WELL"},
        17: {"TRIAGE", "RECEIVING", "OPEN ABOVE"},
    }
    parts, dims = arsia.ship()
    for deck in dims["decks"]:
        number = deck["number"]
        sheet = ElementTree.parse(plans / f"deck-{number:02d}.svg")
        assert sheet.findtext("{*}title") == f"Hyperion • Deck {number:02d} • {deck['use']}"
        labels = sheet.findall(".//{*}text")
        text = [el.text for el in labels]
        drawing = sheet.find("{*}g")
        cx, cy, scale, sy = map(float, re.findall(r"-?[\d.]+", drawing.get("transform")))
        assert scale == -sy > 0
        # The end frames must fit between the orientation labels, left of the deck index.
        radius = scale * (29.16 if 14 <= number <= 16 else 28.03)
        assert 50 < cx - radius and cx + radius < 850
        assert 182 < cy - radius and cy + radius < 903
        bar = [float(next(el for el in labels if el.text == mark).get("x")) for mark in ("0", "10 m")]
        assert bar[1] - bar[0] == pytest.approx(10 * scale)
        outline = drawing.find("{*}polygon").get("points")
        points = np.fromstring(outline.replace(",", " "), sep=" ").reshape(8, 2)
        np.testing.assert_allclose(points, arsia.pressure_outline(28.03), atol=.0005)
        assert any("56 m across flats" in line and "9 m corner cuts" in line for line in text)
        assert set(text) & set.union(*expected.values()) == expected.get(number, set())
        assert text.count("LANDING") == (2 if 14 <= number <= 16 else 0)
        assert text.count("BRIDGE") == (1 if number in (15, 16) else 0)
        assert text.count("CATWALK") == (2 if number == 16 else 0)
        assert text.count("CROSSING") == (2 if number == 15 else 0)
        assert text.count("AISLE") == (2 if number == 17 else 0)
        assert text.count("OPEN FLOOR") == (0 if 14 <= number <= 17 else 1)
        for name, x, y in (
            ("GUNNERY", 8.4, -5.95), ("GNC", 6, 5.95), ("CIC", 0, 0), ("RECEIVING", 0, 0), ("OPEN FLOOR", 0, 0),
        ):
            if name in text:
                label = next(el for el in labels if el.text == name)
                assert float(label.get("x")) == pytest.approx(cx + scale * x)
                assert float(label.get("y")) - float(label.get("font-size")) / 3 == pytest.approx(cy - scale * y)
        assert "LIFTS" not in text
        centres = {"LIFT": [-26.1, 26.1], "A": [26.1], "B": [-26.1]}
        if number == 16:
            centres.update(LANDING=[-20.125, 23.35], BRIDGE=[-13.9])
        for label, x in centres.items():
            positions = sorted((float(el.get("x")) - cx) / scale for el in labels if el.text == label)
            assert positions == pytest.approx(x)
        paths = {el.get("id") for el in drawing.findall("{*}path")}
        modules = {
            p.key for p in parts if p.group in ("decks", "rooms")
            and any(z == deck["floor_m"] for _, _, z, _ in p.places)
        }
        if 14 <= number <= 16:
            modules.update(("citadel-liner", "citadel-belt", "citadel-plates"))
            if number != 15:
                modules.add("citadel-ends")
            copies = drawing.findall("{*}use[@href='#citadel-plates']")
            assert {el.get("transform") for el in copies} == {"rotate(90)", "rotate(180)", "rotate(270)"}
        assert paths == modules


def test_gravity_matches_the_flight_integrator_even_as_propellant_is_used():
    ship = arsia.vehicle()
    model = MassModel(ship)
    assert ship.tier == "fiction" and len(ship.engines) == len(ship.tanks) == 4
    assert model.at(model.capacity).mass_kg == pytest.approx(arsia.summary()["total_solids_kg"])
    for fraction in (0, 0.5, 1):
        props = model.at(model.capacity * fraction)
        assert np.linalg.norm(props.com_m[:2]) < 0.01
        assert np.linalg.eigvalsh(props.inertia_kg_m2).min() > 0
    for fraction in (1, 0.5, 0.01):
        loads = model.capacity * fraction
        state = point_mass_state([0, 0, 0], [0, 0, 1e4], loads)
        for g in (0, 0.3, 1, 15):
            burn = arsia.burn(g, fraction)
            rhs = point_mass_derivative(
                ship, mu=0, steer=lambda *_: np.array([0.0, 0.0, 1.0]), throttle=burn["throttle"]
            )
            derivative = rhs(0, state)
            assert derivative[3:6] == pytest.approx([0, 0, g * G0])
            assert -sum(derivative[7:]) == pytest.approx(burn["flow_kg_s"])
            assert burn["flow_kg_s"] == pytest.approx(g * G0 * model.at(loads).mass_kg / (10 * arsia.EXHAUST_SPEED))
    assert arsia.burn(1, 0)["thrust_n"] == 0
    assert arsia.burn(0, 1)["flow_kg_s"] == 0
    assert arsia.burn(1, 1)["duration_s"] == pytest.approx(
        10 * arsia.EXHAUST_SPEED / G0 * math.log(1 + model.capacity.sum() / model.dry_mass)
    )


def test_standard_shipyard_page(tmp_path):
    data = viewer.ship_data(arsia)
    json.dumps(data, allow_nan=False)
    assert data["length"] == 563 and data["views"]
    viewer.build(data, tmp_path / "ship.html")
    assert "Budker" in (tmp_path / "ship.html").read_text()


def test_mass_tensor_of_offset_rotated_test_box():
    # A box 2 by 4 by 6 m rotated a quarter turn has Ixx = m(2²+6²)/12 about its centre.
    part = arsia.Part(
        "box", "box", "test", "Hyperion propellant", S.box(0, 2, 0, 4, 0, 6), "derived", [], places=[(3, 5, 7, 90)]
    )
    (box,) = arsia._structure(part)
    assert box.mass_kg == pytest.approx(48_000)
    assert box.com_m == pytest.approx([1, 6, 10])
    assert box.inertia_kg_m2 == pytest.approx(np.diag([160_000, 208_000, 80_000]), abs=1e-8)


def test_crew_racks_match_the_manifest_and_are_separate_from_propellant_and_dry_steel():
    parts, _ = arsia.ship()
    quarters = next(p for p in parts if p.key == "cabins")
    racks = quarters.mesh[0].reshape(-1, 8, 3)
    assert len(quarters.places) == 10
    assert len(racks) == 68
    # Measure each box along its own edges, including those on the 22.5° walls.
    edges = np.linalg.norm(racks[:, [1, 3, 4]] - racks[:, :1], axis=2)
    np.testing.assert_allclose(edges, np.tile([2.28, 1.08, 3.12], (68, 1)))
    assert len(racks) * 3 * len(quarters.places) == arsia.flight_spec()["crew"]["complement"] == 2040
    assert arsia.MATERIALS["Hyperion propellant"][0] == 1000
    assert arsia.MATERIALS["Hyperion steel"][0] == 7800
    assert sum(p.total_kg for p in parts if p.key != "propellant") == pytest.approx(270_000_000, abs=1e-5)


def test_pdc_positions_match_the_six_sets_in_the_layout():
    mounts = {p.key: p for p in arsia.ship()[0] if p.group == "defence"}
    assert {key: len(p.places) for key, p in mounts.items()} == {
        "pdc-cyan": 44,
        "pdc-pink": 12,
        "pdc-red": 2,
        "pdc-yellow": 1,
        "pdc-forward": 6,
        "pdc-bow": 2,
    }
    for key in ("pdc-cyan", "pdc-pink"):
        sites = np.array(mounts[key].places)[:, :3]
        for x, y, z in sites:
            assert np.any(np.all(np.isclose(sites, [-y, x, z]), axis=1))
    assert len({tuple(np.round(site[:3], 4)) for p in mounts.values() for site in p.places}) == 67
    assert mounts["pdc-yellow"].places[0][1] < 0
    assert np.allclose(np.sum(np.array(mounts["pdc-red"].places)[:, :2], axis=0), 0)


def test_hyperion_stencils_fit_both_hangar_plates():
    parts = {p.key: p for p in arsia.ship()[0]}
    stencil = parts["markings-arsia"]  # Keep the existing mesh key.
    assert "HYPERION" in stencil.label
    ((vertices, _),) = placed(stencil)
    for plate, _ in placed(parts["markings-plate"]):
        side = np.sign(plate[0, 0])
        lettering = vertices[side * vertices[:, 0] > 0]
        assert len(lettering) * 2 == len(vertices)
        # Each raised letter must meet the plate and clear its bevelled edge.
        depth = side * lettering[:, 0]
        assert depth.min() < (side * plate[:, 0]).max() < depth.max()
        assert (lettering[:, 1:].min(axis=0) > plate[:, 1:].min(axis=0) + 1).all()
        assert (lettering[:, 1:].max(axis=0) < plate[:, 1:].max(axis=0) - 1).all()


def test_rear_hangar_has_clear_ventral_access_when_doors_are_hidden():
    parts, dims = arsia.ship()
    # Test the full approach from outside the pods to the inner bulkhead.
    # Only the door leaves and the details mounted on them may cross this volume.
    spec = arsia.flight_spec()
    bay, kite = spec["hangar"], spec["corvette"]
    assert bay["centreZM"] == 147.5
    # In the annotated elevation the stern datum, aft and forward jambs
    # are approximately 256, 580 and 901 px at 4.76 px/m.
    assert bay["centreZM"] - arsia._station(arsia.STERN) == pytest.approx(102.5)
    assert bay["openingHeightM"] == 63 < kite["lengthM"] == 67.5
    assert bay["heightM"] > kite["lengthM"]
    assert bay["boardingLevel"] == 8
    by_key = {p.key: p for p in parts}
    for key, limits in (("bay-frame", (114, 181)), ("hangar-doors", (116, 179))):
        (mesh,) = placed(by_key[key])
        z = mesh[0][:, 2]
        assert (z.min(), z.max()) == pytest.approx(limits)
    # Two leaves, each with one numbered course and five braced courses.
    inset = by_key["door-insets"].mesh[0][:, 2]
    assert arsia.DOOR_COURSES == 6
    assert len(np.unique(inset.reshape(12, -1).min(axis=1))) == 6
    assert bay["openingWidthM"] - kite["beamM"] == pytest.approx(14.05)
    assert bay["levels"] == 12 and bay["levelPitchM"] == 6
    assert bay["heightM"] == bay["levels"] * bay["levelPitchM"] == 72
    galleries = next(p for p in parts if p.key == "gallery-decks")
    assert [z for _, _, z, _ in galleries.places] == [114.5 + 6 * i for i in range(12)]
    crossing = set()
    for part in parts:
        # Above the lintel some struts turn sharply inboard. Their triangle
        # boxes overstate the footprint, so the full-width test clips them.
        if part.group in ("arms", "pods", "tanks") or part.key == "pipes":
            continue
        for v, f in placed(part):
            faces = v[f]
            overlap = (faces.max(axis=1) > [-15, -110, 116.01]) & (faces.min(axis=1) < [15, 37, 178.99])
            if overlap.all(axis=1).any():
                crossing.add(part.key)
                assert v[:, 1].max() < -38
    assert "hangar-doors" in crossing
    assert crossing == set(dims["hangar_doors"])
    cover = next(p for p in parts if p.key == "stern-cover")
    assert cover.group == "keel" and cover.mesh[0][:, 2].max() < arsia.BAY_FLOOR


def test_kite_shoulders_match_the_front_and_side_elevations():
    kite = arsia.corvette_spec()
    z, width = np.array(kite["stations"]).T
    depth = .865 * width + kite["depthOffsetsM"]
    # The neck, maximum spans and gun tips retain the original 65 m
    # housing scale. Each tip extension added 1.25 m along Z only.
    nose, feet = 246, 2381
    scale = 65 / (feet - nose)
    assert kite["beamM"] == pytest.approx(794 * scale, abs=.1)
    front = [(1068, 394), (1090, 531), (1124, 573), (1345, 573), (1456, 513)]
    # The side flats extend further aft than the full beam.
    side = [(1143, 497), (1345, 497), (1430, 497)]
    for radius, samples in [(width, front), (depth, side)]:
        rows, pixels = np.array(samples).T
        stations = ((nose + feet) / 2 - rows) * scale
        assert 2 * radius.max() == pytest.approx(pixels.max() * scale, abs=.12)
        assert 2 * np.interp(stations, z, radius) == pytest.approx(pixels * scale, abs=.12)

    # The aft loft retains the 66 m reference scale despite the longer tips.
    # The shoulder holds the 532 px span measured at row 1429 up to the bevel.
    mast, feet = 247, 2382
    scale = 66 / (feet - mast)
    shoulder, bevel, fore, aft = ((mast + feet) / 2 - np.array([1375, 1429, 1527, 1888])) * scale
    np.testing.assert_allclose(2 * np.interp([shoulder, bevel], z, width), 532 * scale, rtol=0, atol=.12)

    # The cargo flats follow the mean of the two end spans in each view.
    # Check both ends and every intervening corner so a pinch cannot hide between samples.
    cargo = np.r_[aft, z[(z > aft) & (z < fore)], fore]
    for radius, spans in [(width, (445, 450)), (depth, (444, 450))]:
        np.testing.assert_allclose(2 * np.interp(cargo, z, radius), np.mean(spans) * scale, rtol=0, atol=.12)


def test_kite_uses_tapered_displacement_and_fits_ten_full_deck_intervals():
    kite = arsia.corvette_spec()
    z, width = np.array(kite["stations"]).T
    offset = np.array(kite["depthOffsetsM"])
    assert np.all(np.diff(z) > 0)
    h = kite["deckBaseM"] + np.arange(11) * kite["pitchM"]
    assert h[7] == 9 and h[-1] == 18.75
    assert min(np.interp(h, z, width)) > 4.6

    def area(w, extra):
        return 4 * w * (.865 * w + extra) - 2 * (1 - .41) * (.865 - .32) * w**2

    # Width and depth vary independently. Simpson's rule is exact for the
    # resulting quadratic area between each pair of octagonal sections.
    ends = area(width, offset)
    mids = area((width[:-1] + width[1:]) / 2, (offset[:-1] + offset[1:]) / 2)
    volume = np.sum(np.diff(z) * (ends[:-1] + 4 * mids + ends[1:]) / 6)
    assert kite["displacementM3"] == pytest.approx(volume)
    assert -5 < kite["comOffsetZM"] < 0
    xx, yy, zz = kite["specificInertiaM2"]
    assert 0 < zz < xx < yy
    assert kite["massKg"] == 2_500_000
