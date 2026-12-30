"""The battlecruiser uses the same body frame for its decks, motors and flight model."""

import json
import math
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
    centres = np.array(parts["ports"].places)
    assert len(centres) == 6
    assert len(np.unique(centres[:, 0])) == 3
    assert len(np.unique(centres[:, 1])) == 2
    brow_front = parts["brow"].mesh[0][:, 2].max()
    for plate, cap, collar, (x, y, _, _) in zip(
        placed(parts["cell-block"]), placed(parts["ports"]), placed(parts["collars"]), centres, strict=True
    ):
        back = cap[0][:, 2].max()
        lip = collar[0][:, 2].max()
        assert back + 5 < lip < brow_front - 2
        # An axial slice above each cap must still have an open, round bore.
        for mesh in (plate, collar):
            section = _section(mesh, 2, (back + lip) / 2).reshape(-1, 3)
            radius = np.linalg.norm(section[:, :2] - [x, y], axis=1)
            assert len(radius) and radius.min() > 3.5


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
    previous = np.full(4, 31.5)  # Half beam and half height of the armour belt.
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


def test_decks_are_transverse_and_the_central_lift_stops_at_the_command_block():
    parts, dims = arsia.ship()
    parts = {p.key: p for p in parts}
    decks = dims["decks"]
    assert [d["number"] for d in decks] == list(range(1, 33))
    assert [d["floor_m"] for d in decks] == [408 - n * 3.5 for n in range(1, 33)]
    assert [(d["use"], d["kind"]) for d in decks[13:17]] == [
        ("Intelligence", "ops"), ("Gunnery & GNC", "ops"),
        ("Combat information center", "ops"), ("Medical & triage", "medical"),
    ]
    assert parts["medical"].places == [(0, 0, decks[16]["floor_m"], 0)]
    for key, levels in (("floors", decks[:13] + decks[16:]), ("command-floors", decks[13:16])):
        for deck, (v, _) in zip(levels, placed(parts[key]), strict=True):
            assert np.unique(v[:, 2]) == pytest.approx([deck["floor_m"], deck["floor_m"] + 0.16])
            if key == "floors":
                assert np.linalg.norm(v[:, :2], axis=1).min() >= 3
            else:
                assert np.ptp(v[:, :2], axis=0) == pytest.approx([30.8, 30.8])
    sump = placed(parts["command-sump"])[0][0][:, 2].min()
    assert sump - decks[16]["floor_m"] - arsia.FLOOR_T == pytest.approx(2.84)
    for key in ("lifts", "guides"):
        mesh, = placed(parts[key])
        assert arsia.HAB_BASE <= mesh[0][:, 2].min() < sump
        assert decks[12]["floor_m"] < mesh[0][:, 2].max() <= arsia.HAB_TOP
        for deck in decks[13:16]:
            assert not len(_section(mesh, 2, deck["floor_m"] + 1.5))


def test_pressure_hull_and_all_regular_decks_follow_the_same_eight_flats():
    parts = {p.key: p for p in arsia.ship()[0]}
    angles = np.arange(8) * math.pi / 4
    normals = np.stack((np.cos(angles), np.sin(angles)))
    area = 8 * math.tan(math.pi / 8)
    shell, = placed(parts["shell"])
    assert np.ptp(shell[0][:, 2]) == pytest.approx(112)
    assert S.volume(shell) == pytest.approx(area * (22.03**2 - 22**2) * 112)
    for key, a in (("shell", 22.03), ("ends", 22.03), ("floors", 22), ("walkway", 21.78), ("lane", 20.53)):
        for vertices, _ in placed(parts[key]):
            distances = vertices[:, :2] @ normals
            assert distances.max(axis=0) == pytest.approx(np.full(8, a))
            # Each adjacent pair of flats shares a real vertex at full reach.
            assert (np.isclose(distances, a).sum(axis=1) == 2).sum() >= 16
    # Closing the trunk at Deck 13 must leave neither a slit nor an overlap.
    floor = parts["floors"].mesh[0]
    roof = parts["command-roofs"].mesh[0]
    bore = floor[(np.linalg.norm(floor[:, :2], axis=1) < 4) & (floor[:, 2] == 0), :2]
    cap = roof[np.isclose(roof[:, 2], 10.5), :2]
    assert len(bore) >= 32
    assert np.all(np.linalg.norm(bore[:, None] - cap, axis=-1).min(axis=1) < 1e-8)


def test_command_belt_surrounds_only_decks_14_to_16_and_both_cic_doors_are_clear():
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, a, b in (("citadel-liner", 22.04, 22.35), ("citadel-belt", 22.35, 22.88)):
        mesh, = placed(parts[key])
        assert np.unique(mesh[0][:, 2]) == pytest.approx([352, 362.5])
        assert S.volume(mesh) == pytest.approx(8 * math.tan(math.pi / 8) * (b*b - a*a) * 10.5)
    faces = list(placed(parts["citadel-plates"]))
    assert len(faces) == 8
    for v, _ in faces:
        for z in (353.75, 357.25, 360.75):
            assert len(v[np.abs(v[:, 2] - z) < 1.75]) == 4 * 16
    for key in ("cic-armour", "cic-jambs", "cic-liner", "cic-lights", "cic-consoles", "cic-seats"):
        for y in (-.999, 0, .999):
            assert not len(_section(parts[key].mesh, 1, y)), key
    jambs = parts["cic-jambs"].mesh[0]
    lamps = parts["cic-lights"].mesh[0]
    assert lamps[:, 0].min() < jambs[:, 0].min() < jambs[:, 0].max() < lamps[:, 0].max()


def test_command_hall_lobby_pods_and_two_ended_cic():
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, deck, front, rear, y, width in (
        ("gunnery", 15, 12.55, 17.55, -6.35, 5.6),
        ("gnc", 15, 19.65, 23.6, 3.05, 5.6),
        ("cic", 16, 11.9, 21.8, 0, 9.2),
    ):
        mesh, = placed(parts[key])
        v = mesh[0]
        assert v[:, 2].min() == pytest.approx(408 - deck * 3.5 + .16)
        assert [v[:, 0].min(), v[:, 0].max()] == pytest.approx([front - 8.7, rear - 8.7])
        assert [v[:, 1].min(), v[:, 1].max()] == pytest.approx([y - width / 2, y + width / 2])
        # At torso height the pod centreline hits only the rear wall.
        # The CIC has a through aisle, with both hatches open.
        for dy in (-.9, .9):
            cut = _section(mesh, 1, y + dy)
            if key == "cic":
                assert not len(cut)
            else:
                assert cut[:, :, 0].min() > rear - 8.7 - .4
        for suffix in ("-seats", "-consoles"):
            assert not len(_section(parts[key + suffix].mesh, 1, y + .9))
    for deck, y in ((14, -8.4), (15, 8.4), (16, 0)):
        frame = parts[f"command-entry-{deck}"].mesh
        assert not len(_section(frame, 1, y))
        assert len(_section(frame, 1, y + 1.1))
    doors = parts["command-doors"].mesh
    for side in (-1, 1):
        lift = _section(doors, 1, side * 14.98)
        assert [lift[:, :, 0].min(), lift[:, :, 0].max()] == pytest.approx([-5.45, -3.36])
        assert np.ptp(lift[:, :, 2]) == pytest.approx(2.386)


def test_grating_spans_the_two_crossings_and_both_sides_of_the_cic():
    parts = {p.key: p for p in arsia.ship()[0]}
    gallery, crossings, loop = (parts[f"command-bridges-{n}"].mesh for n in (14, 15, 16))
    assert not len(_section(gallery, 1, 0))
    assert len(_section(gallery, 1, -8.4))
    for y in (-10, 0, 10):
        x = _section(crossings, 1, y)[:, :, 0] + 8.7
        # Exactly two isolated transverse walks at each of the three stations.
        assert np.all(np.minimum(abs(x - 11.6), abs(x - 18.7)) <= .951)
        assert [x.min(), x.max()] == pytest.approx([10.65, 19.65], abs=.03)
    for y in (-5.75, 5.75):
        x = _section(loop, 1, y)[:, :, 0] + 8.7
        assert [x.min(), x.max()] == pytest.approx([9.5, 23.75])
    assert not len(_section(loop, 1, 7.1))


def test_offline_hall_drawings_identify_the_visible_compartments_and_lifts():
    plans = Path(arsia.__file__).parent / "battlecruiser-heavy-v3/plans"
    expected = ({"GALLERY"}, {"GUNNERY", "GNC"}, {"CIC"}, {"TRIAGE"})
    for deck, labels in zip(arsia.deck_schedule()[13:17], expected, strict=True):
        number = deck["number"]
        sheet = ElementTree.parse(plans / f"deck-{number}.svg")
        assert sheet.findtext("{*}title") == f"Hyperion • Deck {number} • {deck['use']}"
        text = [el.text for el in sheet.findall("{*}text")]
        assert set(text) & set.union(*expected) == labels
        assert text.count("LIFT") == (0 if number == 17 else 2)
        assert ("LIFTS" in text) == (number == 17)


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
    rack_count = len(quarters.mesh[0]) // 8
    assert len(quarters.places) == 10
    assert rack_count == 68
    assert rack_count * 3 * len(quarters.places) == arsia.flight_spec()["crew"]["complement"]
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
    assert bay["openingHeightM"] == 63 < kite["lengthM"] == 65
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


def test_kite_uses_tapered_displacement_and_fits_ten_full_deck_intervals():
    kite = arsia.corvette_spec()
    stations = kite["stations"]
    h = kite["deckBaseM"] + np.arange(11) * kite["pitchM"]
    assert h[7] == 9 and h[-1] == 18.75
    assert min(np.interp(h, *zip(*stations))) > 4.6
    assert kite["beamM"] / kite["lengthM"] == pytest.approx(625 / 1679, rel=.01)
    assert 2 * max(w for _, w in stations) / kite["lengthM"] == pytest.approx(451 / 1679, rel=.01)
    # Independent integration of homothetic octagonal frusta.
    area = 4 * 0.865 - 2 * (1 - 0.41) * (0.865 - 0.32)
    volume = sum(area * (b - a) * (r*r + r*s + s*s) / 3 for (a, r), (b, s) in zip(stations, stations[1:]))
    assert kite["displacementM3"] == pytest.approx(volume)
    assert -5 < kite["comOffsetZM"] < 0
    xx, yy, zz = kite["specificInertiaM2"]
    assert 0 < zz < xx < yy
    assert kite["massKg"] == 2_500_000
