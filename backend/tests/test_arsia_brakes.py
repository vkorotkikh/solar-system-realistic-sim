"""The four shoulder engines must hold 2 g, fit their sockets and keep their exhaust off the ship."""

from itertools import product

import numpy as np
import pytest
from scipy.spatial.transform import Rotation

from shipyard import solids as S
from shipyard.Martian import arsia, arsia_brakes
from shipyard.parts import placed

MU0 = 4e-7 * np.pi
# Supply runs start outside the socket and dive under its armour.
RUNS = {"brake-feed", "brake-coolant"}


def _loaded_mass():
    """Full tanks with the crew aboard and Kite docked, as at departure."""
    spec = arsia.flight_spec()
    crew = spec["crew"]
    return sum((spec["dryMassKg"], spec["propellantKg"], spec["corvette"]["massKg"],
                crew["complement"] * crew["kgPerPerson"]))


def _nozzle_thrust():
    """Thrust per engine once the braking force is divided by the cant."""
    spec = arsia.flight_spec()
    brakes = spec["brakes"]
    return brakes["maxG"] * spec["standardGravity"] * _loaded_mass() / 4 / brakes["axialFraction"]


def _nozzle_frame(site, spec):
    """Rotation from the nozzle frame at one site to the ship."""
    tilt = Rotation.from_euler("y", np.arccos(spec["axialFraction"]))
    return Rotation.from_euler("z", site[3], degrees=True) * tilt


def test_brakes_hold_two_g_on_full_tanks_at_the_assumed_throat_field():
    spec = arsia.flight_spec()["brakes"]
    assert spec["maxG"] == 2
    assert arsia_brakes.THROAT_FIELD_T == 38
    assert arsia_brakes.THROAT_RADIUS == .935
    assert 2 * spec["exitRadiusM"] == 4.2
    # revolve widens polygon vertices to preserve area. Recover the straight
    # throat's cross section from its volume and length along the nozzle axis.
    mesh = next(p for p in arsia.ship()[0] if p.key == "brake-exit").mesh
    tilt = Rotation.from_euler("y", np.arccos(spec["axialFraction"]))
    length = np.ptp(tilt.inv().apply(mesh[0])[:, 2])
    throat_area = S.volume(mesh) / length
    assert throat_area == pytest.approx(np.pi * arsia_brakes.THROAT_RADIUS ** 2)
    pressure = arsia_brakes.THROAT_FIELD_T ** 2 / (2 * MU0)
    # A monatomic plasma leaving through this area ratio, by isentropic flow.
    ratio = np.pi * spec["exitRadiusM"] ** 2 / throat_area
    mach = np.linspace(1, 20, 200_001)
    area = (.75 * (1 + mach ** 2 / 3)) ** 2 / mach
    m = np.interp(ratio, area, mach)
    coefficient = ratio * (1 + 5 / 3 * m ** 2) * (1 + m ** 2 / 3) ** -2.5
    assert coefficient == pytest.approx(arsia_brakes.THRUST_COEFFICIENT, abs=.02)
    limit = coefficient * pressure * throat_area
    # The ideal limit is about 10.5% above the installed rating.
    assert 1.10 < limit / _nozzle_thrust() < 1.11


def test_rated_braking_fits_the_bell_cooling_and_reactor_budgets():
    # Match thermal.ts. The nozzle loop retains 1.4 ppb of gross drive
    # input. The 10 MW auxiliary load is shared across the ship.
    drive_w = _nozzle_thrust() * arsia.EXHAUST_SPEED / (2 * arsia.JET_EFFICIENCY)
    assert 4 * drive_w + 10e6 < arsia.REACTOR_POWER_W
    assert drive_w * 1.4e-9 < arsia_brakes.BELL_COOLING_W


def test_magnet_shield_and_hoop_have_room_for_the_assumed_field():
    spec = arsia.flight_spec()["brakes"]
    tilt = Rotation.from_euler("y", np.arccos(spec["axialFraction"]))
    parts = {p.key: p for p in arsia.ship()[0]}

    def span(key, low=-np.inf, high=np.inf):
        v = tilt.inv().apply(parts["brake-" + key].mesh[0])
        v = v[(v[:, 2] > low) & (v[:, 2] < high)]
        # Recover the nominal radii from revolve's area-preserving 12-sided rings.
        step = 2 * np.pi / 12
        radius = np.linalg.norm(v[:, :2], axis=1) * np.sqrt(np.sin(step) / step)
        return radius.min(), radius.max(), v[:, 2].min(), v[:, 2].max()

    inner, outer, aft, fore = span("windings", high=-1)
    throat = tilt.inv().apply(parts["brake-exit"].mesh[0])[:, 2].mean()
    assert aft < throat < fore
    # Peak field of a finite solenoid, then the pull on its own turns.
    # Both loads exceed the old 26 T installation's material limits.
    mean, half = (inner + outer) / 2, (fore - aft) / 2
    current = 2 * arsia_brakes.THROAT_FIELD_T * np.hypot(half, mean) / MU0
    assert 153e6 < current / ((outer - inner) * 2 * half) < arsia_brakes.WINDING_LIMIT_A_M2
    hoop = span("housing", high=-1)
    assert hoop[0] == pytest.approx(outer)
    burst = arsia_brakes.THROAT_FIELD_T ** 2 / (2 * MU0) * mean
    assert 1.02e9 < burst / (hoop[1] - hoop[0]) < arsia_brakes.HOOP_LIMIT_PA
    # 0.85 m separates the winding from the plasma around the throat.
    shield = span("shield")
    assert shield[1] == pytest.approx(inner)
    assert shield[1] - shield[0] > .84


def test_brakes_cancel_lateral_thrust_and_moment():
    parts, _ = arsia.ship()
    exits = next(p for p in parts if p.key == "brake-exit")
    spec = arsia.flight_spec()["brakes"]
    assert len(exits.places) == 4
    centres = np.array(exits.places)[:, :3]
    # Recover each physical axis independently from its recessed throat.
    axes = centres - np.array([v.mean(0) for v, _ in placed(exits)])
    axes /= np.linalg.norm(axes, axis=1)[:, None]
    assert np.allclose(axes[:, 2], spec["axialFraction"])
    assert np.allclose(np.abs(axes[:, :2] / axes[:, 2:]), np.tan(np.radians(spec["projectedCantDeg"])))
    assert np.all(axes[:, :2] * centres[:, :2] > 0)
    assert np.allclose(axes[:, :2].sum(0), 0)
    assert np.allclose(np.cross(centres, axes).sum(0), 0)


def test_brakes_stay_inside_the_widened_shoulder_caps_throughout_shutter_travel():
    # Widened arm-cap sections in metres, independent of the cutouts and
    # brake dimensions. Each row gives z, inner and outer radii, half width
    # and the 45-degree corner cut in the shoulder's diagonal frame.
    stations, *profile = np.array([
        (275.42, 30.71, 48.04, 9.55, 4.35),
        (282.50, 29.25, 48.00, 9.90, 4.70),
        (286.74, 29.59, 38.00, 8.40, 3.20),
    ]).T
    travel = arsia.flight_spec()["brakes"]["shutterTravelM"]
    parts = {p.key: p for p in arsia.ship()[0]}
    for key, part in parts.items():
        if key != "arm-cap" and not key.startswith("brake-") or key in RUNS:
            continue
        assert sorted(a for *_, a in part.places) == [45, 135, 225, 315], key
        for (*_, angle), (vertices, _) in zip(part.places, placed(part), strict=True):
            local = Rotation.from_euler("z", -angle, degrees=True).apply(vertices)
            # The cap is convex, so both endpoints bound every triangle
            # throughout a straight tangential slide, trim included.
            if key.startswith("brake-door-"):
                shift = -travel if key.startswith("brake-door-left") else travel
                local = np.vstack((local, local + [0, shift, 0]))
            x, y, z = local.T
            assert stations[0] - 1e-6 <= z.min() and z.max() <= stations[-1] + 1e-6, key
            inner, outer, width, bevel = (np.interp(z, stations, values) for values in profile)
            radial = np.minimum(x - inner, outer - x)
            lateral = width - np.abs(y)
            assert radial.min() >= -1e-6, key
            assert lateral.min() >= -1e-6, key
            assert (radial + lateral - bevel).min() >= -1e-6, key


def test_widened_cap_still_passes_through_the_last_strut_coupling():
    parts = {p.key: p for p in arsia.ship()[0]}
    v, _ = parts["sleeves"].mesh
    fore = v[np.isclose(v[:, 2], v[:, 2].max())]
    aft = v[np.isclose(v[:, 2], arsia._station(232))]
    cap = parts["arm-cap"].mesh[0]
    for z, ring in ((fore[0, 2], fore), (aft[0, 2], aft)):
        for turn in range(0, 360, 45):
            direction = np.array([np.cos(np.radians(turn)), np.sin(np.radians(turn))])
            # Support function of the cap at this station, between its rings.
            levels = np.unique(cap[:, 2].round(6))
            edge = [(cap[np.isclose(cap[:, 2], level)][:, :2] @ direction).max() for level in (275.42, 282.5)]
            assert {275.42, 282.5} <= set(levels)
            assert np.interp(z, (275.42, 282.5), edge) < (ring[:, :2] @ direction).max(), (z, turn)


def test_engine_wells_leave_the_thrust_beams_and_struts_whole():
    parts = {p.key: p for p in arsia.ship()[0]}
    spec = arsia.flight_spec()["brakes"]
    weights = np.array([(i, j, 8 - i - j) for i in range(9) for j in range(9 - i)]) / 8
    frame = _nozzle_frame(parts["brake-saddle"].places[0], spec)
    origin = parts["brake-saddle"].places[0][:3]
    well = frame.inv().apply(placed(parts["brake-saddle"])[0][0] - origin)
    low, high = well.min(0) + 1e-3, well.max(0) - 1e-3
    for key in ("drive-shoulders", "rams", "arm-bracket", "feed"):
        v, f = placed(parts[key])[0]
        points = np.einsum("kj,njc->nkc", weights, frame.inv().apply(v - origin)[f]).reshape(-1, 3)
        assert not np.any(np.all((points > low) & (points < high), axis=1)), key
    # The seat bridges the step in the beam to the full width of the frame.
    seat, _ = placed(parts["brake-seat"])[0]
    local = frame.inv().apply(seat - origin)
    assert local[:, 2].max() == pytest.approx(well[:, 2].min())
    assert np.ptp(local[np.isclose(local[:, 2], local[:, 2].max())], axis=0)[:2] == pytest.approx(np.ptp(well, axis=0)[:2])
    beam, _ = placed(parts["drive-shoulders"])[0]
    shoulder = Rotation.from_euler("z", -45, degrees=True)
    touching = np.isclose(shoulder.apply(seat)[:, None, 2], shoulder.apply(beam)[None, :, 2], atol=.02)
    assert touching.any(axis=1).sum() >= 4


def test_supply_runs_reach_every_brake():
    parts = {p.key: p for p in arsia.ship()[0]}
    spec = arsia.flight_spec()["brakes"]
    for run, source, target in (("brake-feed", "plumbing-anchors", "brake-injector"),
                                ("brake-coolant", "flank-services", "brake-housing")):
        assert sorted(a for *_, a in parts[run].places) == [45, 135, 225, 315]
        v, _ = parts[run].mesh
        origin = placed(parts[source])[0][0]
        start = Rotation.from_euler("z", -45, degrees=True).apply(origin)
        assert v[:, 2].min() < start[:, 2].max(), run
        near = start[start[:, 2] > start[:, 2].max() - 1]
        first = v[v[:, 2] < v[:, 2].min() + .2]
        for axis in (0, 1):
            side = np.abs if axis else (lambda a: a)
            assert side(near[:, axis]).min() < side(first[:, axis]).mean() < side(near[:, axis]).max(), run
        # Each run ends inside the engine, seen in the nozzle's own frame.
        site = parts[target].places[0]
        local = _nozzle_frame(site, spec).inv().apply(placed(parts[run])[0][0] - np.array(site[:3]))
        goal = _nozzle_frame(site, spec).inv().apply(placed(parts[target])[0][0] - np.array(site[:3]))
        radius = np.linalg.norm(goal[:, :2], axis=1).max()
        inside = (np.linalg.norm(local[:, :2], axis=1) < radius + .3) & (local[:, 2] > goal[:, 2].min() - .3)
        assert inside.any(), run


def test_brakes_clear_the_entire_swept_door_envelope_and_expanding_plumes():
    parts = {p.key: p for p in arsia.ship()[0]}
    spec = arsia.flight_spec()["brakes"]
    sites = parts["brake-exit"].places
    travel = spec["shutterTravelM"]
    tilt = Rotation.from_euler("y", np.arccos(spec["axialFraction"]))
    leaves = [k for k in parts if k.startswith("brake-door-")]
    assert {"brake-door-left", "brake-door-right"} <= set(leaves)
    assert all(parts[k].places == sites for k in leaves)
    closed = tilt.inv().apply(np.vstack([parts[k].mesh[0] for k in leaves]))
    start = closed.min(0) - [0, travel, 0]
    stop = closed.max(0) + [0, travel, 0]
    # The fixed pocket armour overlaps the leaves in projection. Also test
    # separation normal to the cap's front bevel. Travel along Y cannot change it.
    normal = tilt.inv().apply([286.74 - 282.5, 0, 48 - 38])
    back, front_face = (closed @ normal).min(), (closed @ normal).max()

    for x, y, z, angle in sites:
        local = (Rotation.from_euler("z", angle, degrees=True) * tilt).inv()
        for key, part in parts.items():
            for index, (v, f) in enumerate(placed(part)):
                vertices = local.apply(v - [x, y, z])
                moving = key in leaves and sites[index][3] == angle
                if moving:
                    vertices[:, 1] += -travel if key.startswith("brake-door-left") else travel
                if vertices[:, 2].max() <= 0:
                    continue
                # Bound each triangle in nozzle coordinates. The nearest point
                # of its rectangle must miss even the cone's widest section.
                triangles = vertices[f]
                low, high = triangles.min(1), triangles.max(1)
                if not moving:
                    candidate = ((high > start) & (low < stop)).all(1)
                    depths = triangles[candidate] @ normal
                    assert not ((depths.max(1) > back) & (depths.min(1) < front_face)).any(), key
                front = high[:, 2] > 1e-6
                nearest = np.maximum(0, np.maximum(low[front, :2], -high[front, :2]))
                radius = spec["exitRadiusM"] + high[front, 2] * np.tan(np.radians(3))
                assert np.all(np.linalg.norm(nearest, axis=1) > radius), key


def _hull_heating(degrees, spread, thrust, radius):
    """Direct exhaust in W/m² on a surface this many degrees outside the lip."""
    # 95% of the jet power leaves within `spread`, falling off as a Gaussian
    # and smeared from every point of the lip.
    sigma = np.radians(spread) / np.sqrt(2 * np.log(20))
    tail = np.radians(degrees) / sigma
    lip = thrust * arsia.EXHAUST_SPEED / 2 / (np.pi * radius ** 2)
    return lip * np.exp(-tail ** 2 / 2) / (tail * np.sqrt(2 * np.pi))


def test_exhaust_leaves_a_margin_to_the_hull_and_to_moving_guns():
    parts = {p.key: p for p in arsia.ship()[0]}
    spec = arsia.flight_spec()["brakes"]
    sites = parts["brake-exit"].places
    radius = spec["exitRadiusM"]
    # Aim both batteries over their full ±8° sweep, as in the forward mount test.
    battery = [next(iter(placed(p))) for p in parts.values() if p.group == "battery" and p.key != "trunnion"]
    pivot = np.array([49 * arsia.BEAM_SCALE, 0, arsia._station(318)])
    limit = np.tan(np.radians(8))
    guns = []
    for x, y in product((-limit, 0, limit), repeat=2):
        turn, _ = Rotation.align_vectors(np.array([x, y, 1]) / np.linalg.norm([x, y, 1]), [0, 0, 1])
        guns += [(turn.apply(v - pivot) + pivot)[f] for v, f in battery]
    fixed = [(key, site, v[f]) for key, p in parts.items() for site, (v, f) in zip(p.places, placed(p), strict=True)]
    weights = np.array([(i, j, 12 - i - j) for i in range(13) for j in range(13 - i)]) / 12

    clearance = {}
    for site in sites:
        frame = _nozzle_frame(site, spec).as_matrix()
        for key, place, triangles in [*fixed, *(("moving battery", None, t) for t in guns)]:
            local = (triangles - site[:3]) @ frame
            if key.startswith("brake-door-") and place[3] == site[3]:
                local[:, :, 1] += spec["shutterTravelM"] * (-1 if key.startswith("brake-door-left") else 1)
            local = local[local[:, :, 2].max(1) > .05]
            centre = local.mean(1)
            size = np.linalg.norm(local - centre[:, None], axis=2).max(1, initial=0)
            # Sample only triangles that could reach within 20 degrees of the lip.
            offset = np.linalg.norm(centre[:, :2], axis=1) - size - radius
            local = local[offset < np.tan(np.radians(20)) * (centre[:, 2] + size)]
            points = np.einsum("kj,njc->nkc", weights, local).reshape(-1, 3)
            points = points[points[:, 2] > .05]
            if len(points):
                angle = np.degrees(np.arctan2(np.linalg.norm(points[:, :2], axis=1) - radius, points[:, 2])).min()
                clearance[key] = min(angle, clearance.get(key, 90))
    nearest = min(clearance.values())
    assert "moving battery" in clearance
    # Bare armour can radiate 10 kW/m² away at about 400 °C. Stay below that
    # even if the jet spreads to 5° in place of the 3° drawn.
    assert _hull_heating(nearest, 3, _nozzle_thrust(), radius) < 1
    assert _hull_heating(nearest, 5, _nozzle_thrust(), radius) < 10_000
