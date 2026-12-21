"""Outer equipment of the D16 in the landed frame. The host supplies the pressure walls.

The removable covers, side heat rejection panels and docking aids do not penetrate
the cabin. The load-bearing barrel underneath them stays continuous. Connector
recesses, optical baffles and jet throats have actual open bores. Pipework behind
these line-replaceable units is a mass allowance. No cooling or entry TPS credit
is claimed for the surface finishes.
"""

from __future__ import annotations

import math

import numpy as np

from . import solids as S
from .parts import MATERIALS

# Bulk densities for installed assemblies, all preliminary design assumptions.
MATERIALS.update(
    {
        "cr-af-panel": (98.0, "#e6e6df", "22 mm cover, 2 × 0.37 mm CFRP faces at 1560 kg/m³ and 47 kg/m³ core"),
        "cr-af-quilt": (51.0, "#dadbd4", "Insulating batting and sewn fabric jacket"),
        "cr-af-shell": (1560.0, "#dfe4e4", "Painted carbon composite skin"),
        "cr-af-tile": (124.0, "#393f47", "Low-density coated tile and strain isolation pad"),
        "cr-af-radiator": (610.0, "#bccbd3", "Optical reflector and bonded fluid strip, no heat rejection credit"),
        "cr-af-n2": (235.0, "#87b9cc", "Compressed nitrogen, assumed bulk fill density at room temperature"),
    }
)

# S.revolve matches the polygon area to that of a circle. Place cover backs
# on the actual flat faces of the 64-sided landing barrel.
BASE_FACE = 5.0 * math.sqrt((math.pi / 32) / math.sin(math.pi / 32)) * math.cos(math.pi / 64)
WALL = 3.244
ROOF = 8.76
CROWN_FACES = range(36, 342, 18)  # door and its two leaf pockets remain clear
QUADS = range(30, 360, 90)
RADIATORS = (72, 90, 108, 144, 162, 198, 216, 252, 270, 288)


def _repeat(mesh, angles):
    """Use one Part per subsystem, so a cut or selection handles all its stations."""
    return S.merge(S.place(mesh, turn_deg=a) for a in angles)


def _chamfer(x0, x1, y0, y1, z0, z1, corner, *, vertical=False):
    """Eight-sided hardware with clipped corners in the xy or yz mounting plane."""
    if vertical:
        x0, x1, y0, y1, z0, z1 = y0, y1, z0, z1, x0, x1
    c = corner
    ring = [
        (x0 + c, y0),
        (x1 - c, y0),
        (x1, y0 + c),
        (x1, y1 - c),
        (x1 - c, y1),
        (x0 + c, y1),
        (x0, y1 - c),
        (x0, y0 + c),
    ]
    v = np.array([(x, y, z) for z in (z0, z1) for x, y in ring])
    f = [(0, i + 1, i) for i in range(1, 7)] + [(8, 8 + i, 9 + i) for i in range(1, 7)]
    for i in range(8):
        j = (i + 1) % 8
        f.extend([(i, j, j + 8), (i, j + 8, i + 8)])
    return (v[:, [2, 0, 1]] if vertical else v), np.asarray(f)


def _face(back, front, half, lower, upper, corner=0.024):
    return _chamfer(back, front, -half, half, lower, upper, corner, vertical=True)


def _round(profile, centre, n=16):
    """Round fitting with a +x axis. The second coordinate of profile is depth."""
    return S.place(S.revolve(profile, n), centre, (1, 0, 0))


def _saddle(mesh, x, z, n=16):
    """Mount a +y bottle/tube by its polygon flat, including area correction."""
    return S.place(mesh, (x, 0.0, z), axis=(0, 1, 0), turn_deg=180 / n)


def _fairing():
    """Tapered open-backed cover, with separate inner faces and a return rim."""
    skins = []
    t = 0.0025
    for offset in (0.0, t):
        v, f = _face(5.020, 5.231 - offset, 0.182 - offset, 3.088 + offset, 4.84 - offset, 0.055)
        outer = v[:, 0] > 5.020
        v[outer, 1] = 0.68 * v[outer, 1]
        v[outer, 2] = 3.97 + 0.68 * (v[outer, 2] - 3.97)
        # The first six triangles are the discarded backing plate.
        skins.append((v, f[6:] if not offset else f[6:, ::-1]))
    v, f = S.merge(skins)
    rim = []
    for i in range(8):
        j = (i + 1) % 8
        rim.extend([(i, i + 16, j), (j, i + 16, j + 16)])
    return v, np.vstack([f, rim])


def _landing(add):
    # Four facets per tank. All the way round under the medical lift.
    faces = [(i + 0.5) * 360 / 64 for i in range(64)]
    add(
        "af-skirts",
        "Descent · removable sandwich skins",
        "af-panel",
        _repeat(_face(BASE_FACE, 5.020, 0.239, 3.016, 4.914), faces),
        thickness=22.0,
    )
    add(
        "af-batts",
        "Descent · quilted shoulder blankets",
        "af-quilt",
        _repeat(_face(BASE_FACE, 5.020, 0.238, 4.94, 5.76, 0.036), faces),
        thickness=22.0,
    )
    add(
        "af-tiles",
        "Descent · replaceable lower edge tiles",
        "af-tile",
        _repeat(S.merge(_face(BASE_FACE, 5.045, 0.239, z, z + 0.34, 0.014) for z in (2.28, 2.636)), faces),
        thickness=47.0,
        why="124 kg/m³ assumed. Local plume and impact protection unqualified.",
    )
    add(
        "af-brim",
        "Descent · separation ledge fairings",
        "panel",
        _repeat(_face(BASE_FACE, 5.053, 0.24, 5.782, 5.96), faces),
        thickness=55.0,
    )
    add(
        "af-telltales",
        "Descent · separation witnesses",
        "amber",
        _repeat(S.box(5.053, 5.056, -0.106, 0.106, 5.812, 5.928), faces[1::4]),
    )

    # Paired fluid and vent disconnects sit beside 15 tank centre lines.
    # The sixteenth tank behind the lift shares a neighbouring manifold.
    stations = [i * 22.5 + 2.8125 for i in range(1, 16)]
    add(
        "af-servicing",
        "Descent · fill and vent service cassettes",
        "liner",
        _repeat(_face(5.020, 5.035, 0.212, 3.245, 4.171, 0.042), stations),
        why="External socket carriers. Lines within the tank bays are schematic.",
    )
    sockets = ((3.482, 0.14), (3.795, 0.097))
    bezels, plugs = [], []
    for z, r in sockets:
        # This is a hollow ferrule with the dust plug 32 mm below its lip.
        centre = (5.035, 0.0, z)
        bezels.append(
            _round(
                [
                    (r + 0.021, 0),
                    (r + 0.024, 0),
                    (r + 0.024, 0.015),
                    (r, 0.045),
                    (r, 0.062),
                    (r - 0.023, 0.062),
                    (r - 0.023, 0.059),
                    (r - 0.003, 0.059),
                    (r - 0.003, 0.044),
                    (r + 0.021, 0.014),
                ],
                centre,
            )
        )
        plugs.append(
            _round(
                [
                    (r - 0.038, 0.0),
                    (r - 0.035, 0.0),
                    (r - 0.035, 0.022),
                    (r - 0.046, 0.03),
                    (0.0, 0.03),
                    (0.0, 0.027),
                    (r - 0.047, 0.027),
                    (r - 0.038, 0.021),
                ],
                centre,
                12,
            )
        )
    add(
        "af-sockets",
        "Service · recessed disconnects",
        "alloy",
        _repeat(S.merge(bezels), stations),
        thickness=3.0,
        why="30 flared aluminium shrouds. Valve internals budgeted in descent feeds.",
    )
    add("af-caps", "Service · keyed dust caps", "carbon", _repeat(S.merge(plugs), stations), thickness=3.0)
    for i, (name, label, material) in enumerate((("ox", "Oxygen", "green"), ("fuel", "Methane", "amber"))):
        rims = S.merge(
            _round([(r - 0.023, 0), (r, 0), (r, 0.003), (r - 0.023, 0.003)], (5.097, 0.0, z)) for z, r in sockets
        )
        add("af-" + name + "-rim", label + " · disconnect keying", material, _repeat(rims, stations[i::2]))

    # The name plates bridge two adjacent sandwich panels on narrow bevelled feet.
    axes = (0, 45, 135, 225, 315)
    feet = []
    for sign in (-1, 1):
        v, f = S.box(5.04, 5.055, -0.368, -0.301, 4.353, 4.715)
        v[:, 1] *= sign
        if sign == -1:
            f = f[:, ::-1]
        rear = v[:, 0] < 5.055
        a = math.pi / 64
        v[rear, 0] = (5.020 - abs(v[rear, 1]) * math.sin(a)) / math.cos(a)
        feet.append((v, f))
    add(
        "af-plate-mounts",
        "Descent · panel bridge clips",
        "carbon",
        _repeat(S.merge(feet), axes),
        4.0,
        why="Ten hollow standoffs with vibration pads",
    )
    add(
        "af-plaques",
        "Descent · vehicle identifiers",
        "panel",
        _repeat(_face(5.055, 5.070, 0.457, 4.299, 4.759, 0.041), axes),
    )

    # The medical lift moves above the foundation before lowering outside the
    # barrel. Recess the visual alignment guides behind its nearest swept edge.
    guides = (-8.4375, 8.4375)
    add(
        "af-guides",
        "Medical lift · visual alignment guides",
        "liner",
        _repeat(_face(5.020, 5.043, 0.076, 3.071, 5.721), guides),
    )
    add(
        "af-strobes",
        "Medical lift · descent path markers",
        "amber",
        _repeat(
            S.merge(S.box(5.043, 5.053, -0.043, 0.043, z, z + 0.124) for z in np.arange(3.148, 5.56, 0.342)), guides
        ),
    )

    # Protect the umbilical runs adjacent to the eight landing engine stations.
    # End tapers let the lower thermal tiles be exchanged independently.
    bays = [s * (30.9375 + 45 * i) for i in range(4) for s in (-1, 1)]
    add(
        "af-fairings",
        "Landing engine harness · impact fairings",
        "af-shell",
        _repeat(_fairing(), bays),
        why="Removable composite fairings, 2.5 mm nominal face thickness",
    )
    add(
        "af-fairing-covers",
        "Fairing · inspection strips",
        "carbon",
        _repeat(_face(5.231, 5.239, 0.089, 3.478, 4.454), bays),
        4.0,
        why="Eight hollow access strips and gaskets",
    )
    add(
        "af-latches",
        "Fairing · quarter-turn catches",
        "alloy",
        _repeat(
            S.merge(
                _round([(0, 0), (0.033, 0), (0.025, 0.011), (0, 0.011)], (5.239, 0.0, z), 8) for z in (3.547, 4.384)
            ),
            bays,
        ),
    )


def _ledge(add):
    # Each intertank bay has a removable blanket secured by an access cassette.
    # The two omitted bays span the lift roots and the fixed transfer bridge.
    axes = [33.75 + 22.5 * i for i in range(14)]
    v, f = S.box(3.485, 4.832, -1.0, 1.0, 5.98, 5.995)
    v[:, 1] *= v[:, 0] * math.tan(math.pi / 16) - 0.012
    add("af-gore", "Landing ledge · individually removable quilts", "af-quilt", _repeat((v, f), axes), thickness=15.0)
    add(
        "af-rim",
        "Landing ledge · service panel seals",
        "liner",
        _repeat(_chamfer(3.844, 4.475, -0.237, 0.237, 5.995, 5.999, 0.068), axes),
        thickness=4.0,
    )
    add(
        "af-doors",
        "Landing ledge · intertank inspection covers",
        "panel",
        _repeat(_chamfer(3.872, 4.447, -0.209, 0.209, 5.999, 6.014, 0.05), axes),
        thickness=15.0,
    )
    add(
        "af-dogs",
        "Landing ledge · captive panel fasteners",
        "metal",
        _repeat(S.hex_prisms([(x, y) for x in (3.948, 4.371) for y in (-0.14, 0.14)], 0.046, 6.014, 6.022), axes),
    )
    add(
        "af-grips",
        "Landing ledge · pull tabs",
        "amber",
        _repeat(S.box(4.113, 4.206, -0.128, 0.128, 6.014, 6.022), axes),
    )


def detail(add, base):
    """Add gear to the landing barrel or exclusively to the return module."""
    if base:
        _landing(add)
        _ledge(add)
    else:
        _cabin(add)
        _roof(add)
        _rcs(add)


def _cabin(add):
    # Circumferential relief at top and bottom, with the broadest chords at the
    # pressure panel supports. Exposed edges taper toward roof and separation.
    add(
        "af-cabin-jackets",
        "Return · insulated pressure panel covers",
        "panel",
        _repeat(_face(WALL, 3.274, 0.501, 6.603, 8.218, 0.047), CROWN_FACES),
        thickness=30.0,
    )
    lower, f = S.box(WALL, 3.338, -0.501, 0.501, 6.217, 6.583)
    upper, _ = S.box(WALL, 3.338, -0.501, 0.501, 8.238, 8.545)
    lower[(lower[:, 0] > WALL) & (lower[:, 2] < 6.5), 0] = 3.265
    upper[(upper[:, 0] > WALL) & (upper[:, 2] > 8.5), 0] = 3.265
    add(
        "af-shoulders",
        "Return · tapered edge fairings",
        "panel",
        _repeat(S.merge([(lower, f), (upper, f)]), CROWN_FACES),
    )
    add(
        "af-bonds",
        "Return · exposed frame bonds",
        "metal",
        _repeat(S.box(3.274, 3.277, -0.487, -0.46, 6.716, 8.113), CROWN_FACES),
        thickness=3.0,
    )
    add(
        "af-index",
        "Return · release alignment tabs",
        "green",
        _repeat(S.box(3.274, 3.278, -0.379, 0.379, 6.667, 6.733), (54, 126, 234, 306)),
    )

    # Ten parallel heat rejection cassettes. Thin strips leave physical expansion
    # gaps. The exposed reflector area excludes both headers and the strip gaps.
    strips = S.merge(
        S.box(3.274, 3.282, y, y + 0.131, 6.67, 8.18) for y in (-0.416, -0.276, -0.136, 0.004, 0.144, 0.284)
    )
    add(
        "af-radiators",
        "Return · bonded radiator strips",
        "af-radiator",
        _repeat(strips, RADIATORS),
        thickness=8.0,
        why="610 kg/m³ installed including fluid. No heat rejection credit.",
    )
    tube = _saddle(S.tube((0.0, 0.0, -0.41), (0.0, 0.0, 0.41), 0.013, 0.0018, 12), 0.0, 0.0, 12)
    x = 3.274 - tube[0][:, 0].min()
    add(
        "af-headers",
        "Return · radiator headers",
        "alloy",
        _repeat(S.merge(S.place(tube, (x, 0.0, z)) for z in (6.64, 8.197)), RADIATORS),
        thickness=1.8,
    )

    # External video heads use independent lenses on a continuous pressure wall.
    cameras = (36, 180, 324)
    add(
        "af-video",
        "Return · stereo camera packs",
        "carbon",
        _repeat(_face(3.274, 3.335, 0.434, 7.625, 8.094, 0.092), cameras),
        24.0,
        why="Two forward and one aft stereo pack with shielded electronics, 8 kg each",
    )
    tubes, glass, trim = [], [], []
    for y in (-0.206, 0.206):
        centre = (3.335, y, 7.86)
        tubes.append(_round([(0.132, 0), (0.168, 0), (0.168, 0.015), (0.152, 0.070), (0.132, 0.070)], centre, 20))
        glass.append(_round([(0, 0), (0.129, 0), (0.129, 0.027), (0.116, 0.037), (0.0, 0.037)], centre, 20))
        trim.append(_round([(0.133, 0.070), (0.152, 0.070), (0.152, 0.074), (0.133, 0.074)], centre, 20))
    add("af-hoods", "Video · light baffles", "liner", _repeat(S.merge(tubes), cameras))
    add(
        "af-optics",
        "Video · protected lenses",
        "glass",
        _repeat(S.merge(glass), cameras),
        4.8,
        why="Six lens assemblies and protective windows",
    )
    add("af-glints", "Video · retaining rings", "alloy", _repeat(S.merge(trim), cameras))
    add(
        "af-camera-hatches",
        "Video · removable bus access panels",
        "core",
        _repeat(_face(3.274, 3.321, 0.382, 6.719, 7.461, 0.085), cameras),
    )
    add(
        "af-camera-latches",
        "Video · over-centre latches",
        "metal",
        _repeat(
            S.merge(
                S.box(3.321, 3.346, y - 0.021, y + 0.021, z, z + 0.092) for z in (6.834, 7.252) for y in (-0.315, 0.315)
            ),
            cameras,
        ),
        1.8,
        why="150 g per captive latch",
    )
    add(
        "af-lamps",
        "Return · approach light bars",
        "screen",
        _repeat(_face(3.321, 3.336, 0.214, 7.294, 7.36, 0.015), cameras),
        1.5,
    )


def _roof(add):
    """Leave the axial transfer collar clear. All windows look along +z."""
    arrays, nav = (75, 255), (165, 345)
    add(
        "af-race",
        "Return · protected cable race",
        "liner",
        S.revolve([(1.24, ROOF), (1.375, ROOF), (1.356, 8.805), (1.257, 8.805)], 48),
        12.0,
        why="Sealed electrical race with two isolated harnesses",
    )
    add(
        "af-radio",
        "Communications · redundant array controllers",
        "carbon",
        _repeat(_chamfer(1.53, 2.78, -0.608, 0.608, ROOF, 8.866, 0.186), arrays),
        39.0,
        why="Two steerable radio packages including shielded enclosures. Link budget unverified.",
    )
    add(
        "af-array-frames",
        "Communications · dielectric array frames",
        "panel",
        _repeat(_chamfer(1.548, 2.762, -0.59, 0.59, 8.866, 8.893, 0.185), arrays),
    )
    # Non-steering physical geometry. The electronics provide beam steering.
    patches = S.merge(
        _chamfer(x - 0.119, x + 0.119, y - 0.119, y + 0.119, 8.893, 8.904, 0.019)
        for x in (1.75, 2.02, 2.29, 2.56)
        for y in (-0.405, -0.135, 0.135, 0.405)
    )
    add(
        "af-array",
        "Communications · phased apertures",
        "glass",
        _repeat(patches, arrays),
        16.0,
        why="Two 4 × 4 radome tile groups including feeds",
    )
    add(
        "af-radomes",
        "Surface links · low-gain aerials",
        "panel",
        _repeat(
            S.place(
                S.revolve([(0.0, 0.0), (0.125, 0.0), (0.125, 0.085), (0.095, 0.144), (0.052, 0.168), (0.0, 0.174)], 16),
                (2.971, 0.0, ROOF),
            ),
            arrays,
        ),
        6.0,
        why="Dual omnidirectional antenna enclosures, coverage unverified",
    )
    add(
        "af-range",
        "Rendezvous · independent range and docking heads",
        "panel",
        _repeat(_chamfer(1.599, 2.737, -0.39, 0.39, ROOF, 8.93, 0.153), nav),
        42.0,
        why="Two 21 kg lidar and optical navigation packages. Relative navigation unqualified.",
    )
    add(
        "af-bench",
        "Rendezvous · isolated optical benches",
        "carbon",
        _repeat(_chamfer(1.648, 2.689, -0.341, 0.341, 8.93, 8.974, 0.132), nav),
        9.0,
        why="Two 4.5 kg honeycomb benches",
    )
    hoods, optics = [], []
    for x, y, r in ((1.982, 0.0, 0.277), (2.468, -0.144, 0.13), (2.468, 0.144, 0.13)):
        centre = (x, y, 8.974)
        hoods.append(
            S.place(
                S.revolve([(r - 0.026, 0.0), (r, 0.0), (r, 0.032), (r - 0.012, 0.098), (r - 0.026, 0.098)], 20), centre
            )
        )
        optics.append(
            S.place(
                S.revolve([(0.0, 0.0), (r - 0.029, 0.0), (r - 0.029, 0.027), (0.67 * r, 0.049), (0.0, 0.054)], 20),
                centre,
            )
        )
    add("af-range-hoods", "Rendezvous · glare shields", "liner", _repeat(S.merge(hoods), nav))
    add(
        "af-range-optics",
        "Rendezvous · optics and rangefinders",
        "glass",
        _repeat(S.merge(optics), nav),
        11.0,
        why="Two sets of windows and optics",
    )
    add(
        "af-beacons",
        "Rendezvous · flashing approach beacons",
        "amber",
        _repeat(
            S.place(
                S.revolve([(0.0, 0.0), (0.088, 0.0), (0.088, 0.088), (0.049, 0.134), (0.0, 0.134)], 12),
                (2.988, 0.0, ROOF),
            ),
            nav,
        ),
        2.0,
    )


def _bottle():
    r = 0.114
    return S.ellipse_dome(r, r, -0.35, False, 5) + S.ellipse_dome(r, r, 0.35, True, 5)


def rcs():
    """Nozzle mounting points and exhaust directions. Reverse axis for thrust."""
    jets = []
    c = math.sqrt(0.5)
    quad = [((2.83, s * 0.177, 8.946), (c, s * c, 0.0), 0.173) for s in (-1, 1)]
    quad.extend([((2.618, 0.0, 8.999), (0.0, 0.0, 1.0), 0.086), ((2.606, 0.0, 1.975), (0.0, 0.0, -1.0), 0.173)])

    def rotate(point, u, v):
        x, y, z = point
        return x * u - y * v, x * v + y * u, z

    for a in QUADS:
        u, v = math.cos(math.radians(a)), math.sin(math.radians(a))
        for origin, axis, length in quad:
            jets.append({"origin": rotate(origin, u, v), "axis": rotate(axis, u, v), "length": length, "exit_r": 0.036})
    return {
        "propellant_kg": 8 * MATERIALS["cr-af-n2"][0] * S.volume(S.revolve(_bottle(), 16)),
        "isp_s": 65.0,
        "thrust_n": 120.0,
        "jets": jets,
    }


def _rcs(add):
    """Independent cold-gas system. Valve timing and close-in plume effects are open."""

    # Two bottles per station, each captured by a pair of aluminium bands.
    def racks(shape):
        return _repeat(S.merge(_saddle(shape, x, centre) for x in (1.718, 2.031)), QUADS)

    bands = S.merge(
        S.revolve([(0.122, y - 0.026), (0.127, y - 0.026), (0.127, y + 0.026), (0.122, y + 0.026)], 16)
        for y in (-0.225, 0.225)
    )
    centre = 8.8 - _saddle(bands, 0.0, 0.0)[0][:, 2].min()
    add(
        "af-bases",
        "Attitude control · isolating trays",
        "core",
        _repeat(_chamfer(1.51, 2.338, -0.515, 0.515, ROOF, 8.8, 0.092), QUADS),
    )
    add("af-bands", "Attitude control · paired vessel bands", "alloy", racks(bands), thickness=5.0)
    add(
        "af-vessels",
        "Attitude control · eight pressure vessels",
        "carbon",
        racks(S.revolve(S.wall(_bottle(), 0.008, inside=False), 16)),
        thickness=8.0,
        why="Composite vessels, assumed 8 mm equivalent wall. Pressure and burst rating unverified.",
    )
    add(
        "af-n2",
        "Attitude control · dedicated nitrogen charge",
        "af-n2",
        racks(S.revolve(_bottle(), 16)),
        why="Assumed 235 kg/m³. Full charge carried as mass in every pose, separate from main tanks.",
    )
    add(
        "af-valves",
        "Attitude control · four isolated upper quads",
        "panel",
        _repeat(_chamfer(2.338, 2.91, -0.257, 0.257, ROOF, 8.999, 0.16), QUADS),
        72.0,
        why="4 × 18 kg incl regulators, thermal covers, valves, harnesses and lines",
    )
    add(
        "af-rcs-lower",
        "Attitude control · thrust frame valves",
        "carbon",
        _repeat(_chamfer(2.456, 2.756, -0.15, 0.15, 1.975, 2.14, 0.059), QUADS),
        36.0,
        why="4 × 9 kg incl feed lines and mounts below the return thrust plate",
    )
    add(
        "af-rcs-guards",
        "Attitude control · keep-clear markers",
        "amber",
        _repeat(S.box(2.91, 2.914, -0.083, 0.083, 8.825, 8.938), QUADS),
    )
    bells = []
    data = rcs()
    # Assume 1.4 MPa and Cf 1.56. All jets have identical throats.
    throat = math.sqrt(data["thrust_n"] / (1.4e6 * 1.56 * math.pi))
    for jet in data["jets"]:
        d = jet["length"]
        profile = [
            (0.012, 0.0),
            (0.012, 0.14 * d),
            (throat, 0.23 * d),
            (throat, 0.27 * d),
            (0.019, 0.56 * d),
            (jet["exit_r"], d),
        ]
        bells.append(S.place(S.revolve(S.wall(profile, 0.0018, inside=False), 16), jet["origin"], jet["axis"]))
    add(
        "af-jets",
        "Attitude control · sixteen cold-gas jets",
        "metal",
        S.merge(bells),
        thickness=1.8,
        why="120 N and 65 s each assumed. Inhibited during ascent through the well. Terminal plume limits open.",
    )


def control_authority(cg):
    """Independent force and torque bounds on a detached, free return vehicle.

    For each signed axis maximize the time-averaged control with the other five
    components held at zero. Include the worst complete quad isolated. This
    subsumes any single closed valve. Sharing a supply across stations, jet
    transients, propellant draw and carrier keep-outs require separate checks.
    """
    from scipy.optimize import linprog

    data = rcs()
    arms = np.array([j["origin"] for j in data["jets"]]) - cg
    force = -np.array([j["axis"] for j in data["jets"]])
    wrench = np.hstack((force, np.cross(arms, force))).T

    def screen(active):
        limits = []
        for axis in range(6):
            balanced = np.delete(active, axis, axis=0)
            signed = []
            for direction in (-1, 1):
                result = linprog(
                    direction * active[axis], A_eq=balanced, b_eq=np.zeros(5), bounds=(0, data["thrust_n"])
                )
                if not result.success:
                    raise ValueError(result.message)
                signed.append(-result.fun)
            limits.append(min(signed))
        return limits

    isolated = [screen(np.delete(wrench, np.s_[i : i + 4], axis=1)) for i in range(0, len(data["jets"]), 4)]
    return {
        "axes": ["Fx_N", "Fy_N", "Fz_N", "Mx_Nm", "My_Nm", "Mz_Nm"],
        "nominal": screen(wrench),
        "one_quad_out": np.min(isolated, axis=0).tolist(),
    }
