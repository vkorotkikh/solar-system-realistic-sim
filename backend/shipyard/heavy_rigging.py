"""Surface freight hoist in the translating bridge frame, metres, +z up.

Four single-fall winches drive the same platform. Each drum translates on
its splined shaft to keep the tangent over a stationary fairlead. The free
line below z=3.62 is in heavy_freight. Dimensions and ratings here are
design assumptions. No dynamic load sharing or brake qualification claimed.
"""

from __future__ import annotations

from itertools import product
from math import ceil, hypot, pi

import numpy as np

from . import solids as S
from .parts import MATERIALS, Part

MATERIALS.update({
    "fr-rig-alloy": (2700, "#a6b4ba", "Assumed aluminium alloy"),
    "fr-rig-steel": (7850, "#758691", "Assumed steel"),
    "fr-rig-rope": (4100, "#b6c9d5", "Assumed wire rope including strand gaps"),
    "fr-rig-ceramic": (250, "#dfdfd6", "Assumed insulating door-jamb facing"),
    "fr-rig-carbon": (1580, "#313a40", "Assumed carbon composite backing"),
    "fr-rig-amber": (2700, "#fb9638", "Assumed orange painted aluminium"),
    "fr-rig-teal": (2700, "#177477", "Assumed blue-green painted aluminium"),
    "fr-rig-white": (2700, "#e8e8dd", "Assumed satin white painted aluminium"),
    "fr-rig-black": (2700, "#374856", "Assumed black anodized alloy"),
    "fr-rig-lamp": (1200, "#c8f8ff", "Assumed diffusing lens and emitter"),
})

WINCH_N = 12_000
LINE_R = .005
LINE_SPEED = .060
DRUM_R = .100           # To axis of rope
SHAFT_R = .029
DRUM_Z = 3.748
FAIRLEAD_Z = 3.620
PITCH = .012
WRAPS = 6
TURN = hypot(2*pi*DRUM_R, PITCH)
SIDES = (-1, 1)
FACETS = 24


def winding(payout_m):
    """Geometric and drive requirements per winch. No embedded safety factor."""
    if not 0 <= payout_m <= 1.30:
        raise ValueError("Hoist payout outside the floor-to-terrain stroke")
    paid = payout_m / TURN
    return {
        "wraps": WRAPS-paid,
        "traverse_m": PITCH*paid,
        "stored_m": TURN*WRAPS-payout_m+DRUM_Z-FAIRLEAD_Z,
        "torque_nm": WINCH_N*DRUM_R,
        "input_w": WINCH_N*LINE_SPEED/.72,
        "shaft_shear_pa": 2*WINCH_N*DRUM_R/(pi*SHAFT_R**3),
    }


def _part(key, name, material, mesh, *, kg=None, frame=False, claims=()):
    mat = "fr-rig-" + material
    if kg is None:
        mass = ("Mass basis", f"{MATERIALS[mat][0]} kg/m³", "assumed", MATERIALS[mat][2])
    elif material == "rope":
        mass = ("Stored wire", f"{kg:.3f} kg", "derived", "Four exact helix and tail lengths, 4100 kg/m³")
    else:
        mass = ("Equipment allowance", f"{kg:g} kg", "assumed", "Total for all four drives")
    return Part("fr-rig-"+key, name, "fr-frame" if frame else "fr-lift", mat,
                mesh, "assumed", [mass, *claims], mass_kg=kg)


def _hoists(mesh):
    """Front and rear drives face opposite directions to balance the gearbox offsets."""
    return S.merge(S.place(mesh, (sx*1.64, sy*1.10, 0), turn_deg=180 if sx < 0 else 0)
                   for sx, sy in product(SIDES, repeat=2))


def _paired(mesh):
    v, f = mesh
    return S.merge([mesh, (v*[1, -1, 1], f[:, ::-1])])


def _axis(x, outer, start, end, inner=0):
    return S.tube((x, start, DRUM_Z), (x, end, DRUM_Z), outer, outer-inner if inner else None, FACETS)


def _bearing(w, h, bore, start, end):
    """Machine a true axial through-hole in a rectangular bearing block."""
    v, f = S.eccentric_ring(.1, bore, (0, 0), start, end, FACETS)
    outer = np.hypot(*v[:, :2].T) > .09
    xy = v[outer, :2]
    v[outer, :2] = xy / np.abs(xy).max(axis=1)[:, None] * [w/2, h/2]
    return v, f


def _helix(turns):
    """Single continuous capped rope with cross-sections in radial/axial planes."""
    n = 8
    a = np.arange(n) * 2*pi/n
    # Sample at drum vertices, retaining the partial last sector at the anchor.
    t = np.minimum(np.arange(ceil(turns*FACETS)+1)/FACETS, turns)[:, None]
    r = DRUM_R + LINE_R*np.cos(a)
    v = np.stack((r*np.cos(2*pi*t)-DRUM_R, PITCH*t+LINE_R*np.sin(a),
                  DRUM_Z+r*np.sin(2*pi*t)), axis=-1).reshape(-1, 3)
    i = np.arange(len(v)-n)
    j = i + 1 - n*(i % n == n-1)
    p = np.arange(1, n-1)
    f = np.concatenate([np.stack((i, j, i+n), axis=1), np.stack((j, j+n, i+n), axis=1),
                        np.stack((0*p, p+1, p), axis=1),
                        np.stack((0*p, p, p+1), axis=1) + len(v)-n])
    return v, f


def _vertex_radius(r, n):
    """Undo S.revolve's area correction where two different sections meet."""
    step = 2*pi/n
    return r*np.sqrt(np.sin(step)/step)


def _reel(payout_m):
    d = winding(payout_m)
    suffix = f"-paid-{payout_m:g}" if payout_m else ""
    root = _vertex_radius(DRUM_R-LINE_R, FACETS)
    drum = S.merge([_axis(-DRUM_R, root, -.021, .095, root-.008),
                    _axis(-DRUM_R, .115, -.029, -.021, SHAFT_R),
                    _axis(-DRUM_R, .115, .095, .103, SHAFT_R)])
    drum = S.place(drum, (0, -d["traverse_m"], 0))
    tail = S.tube((0, 0, FAIRLEAD_Z), (0, 0, DRUM_Z), _vertex_radius(LINE_R, 8), n_around=8)
    wire = S.merge([_helix(d["wraps"]), tail])
    return [
        _part("reels"+suffix, "Traversing drums on splined shafts", "alloy", _hoists(drum),
              claims=[("Drum travel", f"{d['traverse_m']*1000:.2f} mm", "derived",
                       "12 mm lead per turn holds each rope over its fairlead")]),
        _part("windings"+suffix, "10 mm wire · wound stock and guide tails", "rope", _hoists(wire),
              kg=4*pi*LINE_R**2*d["stored_m"]*MATERIALS["fr-rig-rope"][0],
              claims=[("Per drum", f"{d['wraps']:.2f} turns", "derived",
                       "Helical length at 200 mm pitch diameter, plus a straight tail to each guide")]),
    ]


def _panel(x0, x1, y0, y1, z0, z1, bevel):
    """Clip the corners of an end-facing plate without additional shells."""
    v, f = S.revolve([(0, x0), (1, x0), (1, x1), (0, x1)], 8)
    v[[0, -1], :2] = ((y0+y1)/2, (z0+z1)/2)
    v[1:9, :2] = v[9:17, :2] = [
        (y0+bevel, z0), (y1-bevel, z0), (y1, z0+bevel), (y1, z1-bevel),
        (y1-bevel, z1), (y0+bevel, z1), (y0, z1-bevel), (y0, z0+bevel),
    ]
    return v[:, [2, 0, 1]], f


def _drives():
    bits = []

    def add(key, name, mat, meshes, **kw):
        bits.append(_part(key, name, mat, _hoists(S.merge(meshes)), **kw))

    add("shoes", "Rail shoes and 8 mm suspension plates", "black", [
        S.box(-.26, .26, -.152, .152, 3.875, 3.883),
        *(S.box(x-.056, x+.056, -.08, .08, 3.883, 3.90) for x in (-.15, .15)),
        *(S.box(x-.011, x+.011, -.102, .102, 3.796, 3.875) for x in (-.249, .249)),
    ])
    stations = [(-.074, -.060), (.107, .121)]
    add("cheeks", "Twin bearing cheeks and fairlead ties", "alloy", [
        *(S.place(_bearing(.18, .16, SHAFT_R, a, b), (-DRUM_R, 0, DRUM_Z), (0, 1, 0))
          for a, b in stations),
        *(S.box(-.19, -.01, a, b, 3.828, 3.875) for a, b in stations),
        S.box(-.04, -.01, .107, .121, 3.640, 3.668),
        _bearing(.08, .242, .014, 3.624, 3.640),
    ])
    add("spindles", "Spindles and replaceable fairlead bushings", "steel", [
        _axis(-DRUM_R, SHAFT_R, -.074, .121),
        S.tube((0, 0, FAIRLEAD_Z), (0, 0, 3.648), .014, .008, FACETS),
    ])
    add("reducers", "Sealed reduction gear and traverse drive", "teal", [
        S.place(_panel(-.152, -.074, -.215, .215, 3.64, 3.875, .036), turn_deg=90)
    ], kg=4*16., claims=[("Line force per winch", f"{WINCH_N/1000:g} kN", "assumed",
                         "Target at the drum under balanced load, unqualified")])
    add("motors", "Electric hoist motors and controls", "black", [
        _axis(.118, .071, -.074, .12),
        _axis(.118, .059, .12, .152),
        S.box(.055, .185, -.074, .083, 3.829, 3.875),
    ], kg=4*11., claims=[("Electrical demand", f"{winding(0)['input_w']/1000:g} kW each",
                         "derived", "60 mm/s at target force, 72% efficiency assumed")])
    add("brakes", "Spring-set holding brakes", "amber", [
        _axis(-DRUM_R, .075, .121, .153),
    ], kg=4*4.8, claims=[("Holding torque", f"{winding(0)['torque_nm']*1.5:g} N·m", "derived",
                          "Target 1.5 times static drum torque, thermal testing pending")])
    add("ribs", "Motor ribs, service covers and fasteners", "alloy", [
        *(_axis(.118, .080, y, y+.006, .071) for y in np.arange(-.06, .11, .027)),
        _axis(-DRUM_R, .067, -.160, -.152),
        _axis(.118, .053, -.160, -.152),
        _axis(-DRUM_R, .047, .153, .162),
        _axis(.118, .036, .152, .160),
        S.place(S.hex_prisms([(x, z) for x in (-.178, 0, .178) for z in (-3.665, -3.848)],
                             .014, -.163, -.152), axis=(0, 1, 0)),
    ])
    return bits


def _bridge():
    # Pairs of thin I-sections keep the carriages on each rail synchronized.
    sections = [S.box(-1.38, 1.38, 1.015, 1.135, z, z+.004) for z in (3.796, 3.871)]
    sections.append(S.box(-1.38, 1.38, 1.072, 1.078, 3.8, 3.871))
    conduits = [S.tube((-1.38, y, 3.835), (1.38, y, 3.835), .012, .002, 12)
                for y in (1.034, 1.116)]
    lamps = [S.box(x-.32, x+.32, 1.056, 1.094, 3.786, 3.796) for x in (-.888, 0., .888)]
    return [
        _part("ties", "Carriage tie beams", "teal", _paired(S.merge(sections))),
        _part("conduits", "Protected power and encoder conduits", "alloy", _paired(S.merge(conduits))),
        _part("task", "Bridge task lights", "lamp", _paired(S.merge(lamps))),
    ]


def parts(payout_m=0.):
    """Translate the complete rig with the carriage. z is already in vehicle coordinates."""
    return [*_reel(payout_m), *_drives(), *_bridge()]


def facade():
    """A pair of removable jamb facings behind the shutter tracks."""
    bits = []

    def add(key, name, mat, meshes):
        bits.append(_part(key, name, mat, _paired(S.merge(meshes)), frame=True))

    def port(z, curve):
        return S.place(S.revolve(curve, 20), (0, 1.704, z), (1, 0, 0))

    intervals = [(1.33, 1.66), (1.67, 2.79), (2.80, 3.24), (3.25, 3.98), (3.99, 4.31)]
    lights = (1.49, 4.15)
    sockets = (2.20, 3.61)
    add("backs", "Door jamb backing", "carbon", [S.box(3.98, 3.982, 1.317, 2., 1.32, 4.32)])
    add("facings", "Segmented insulating access panels", "ceramic", [
        _panel(3.982, 3.993, 1.432, 1.991, lo, hi, .041) for lo, hi in intervals])
    add("frames", "Light shrouds and hoist placard frames", "black", [
        *(_panel(3.993, 4.003, 1.506, 1.902, z-.068, z+.068, .035) for z in lights),
        _panel(3.993, 4.001, 1.462, 1.946, 2.87, 3.17, .027),
    ])
    add("lamps", "Sill and header work lights", "lamp", [
        _panel(4.003, 4.007, y, y+.096, z-.033, z+.033, .011)
        for y, z in product((1.541, 1.656, 1.771), lights)])
    add("signs", "Lift rating and restricted zone placards", "white", [
        _panel(4.001, 4.004, 1.477, 1.931, 2.883, 3.157, .019)])
    add("bands", "Shutter rail locator bands", "teal", [
        S.box(3.982, 3.984, 1.328, 1.412, 1.70, 3.94),
        *(S.box(3.993, 3.994, 1.467, 1.503, a+.087, b-.087)
          for a, b in (intervals[1], intervals[3])),
    ])
    add("collars", "Service port lips and captive fasteners", "alloy", [
        *(port(z, [(.070, 3.993), (.103, 3.993), (.103, 4.003), (.097, 4.009), (.070, 4.009)])
          for z in sockets),
        S.place(S.hex_prisms([(-z, y) for a, b in intervals for z in (a+.045, b-.045)
                              for y in (1.47, 1.954)], .020, 3.993, 4.001), axis=(1, 0, 0)),
    ])
    add("caps", "Recessed shutter service caps", "black", [
        port(z, [(0, 3.993), (.069, 3.993), (.069, 4.), (0, 4.)]) for z in sockets])
    stripes = []
    for z in (1.353, 1.46, 1.567, 4.001, 4.108, 4.215):
        v, f = S.box(3.982, 3.984, 1.328, 1.412, z, z+.053)
        v[:, 2] += .45*(v[:, 1]-1.328)
        stripes.append((v, f))
    add("tabs", "Travel marks and service cap handles", "amber", [
        *stripes, *(S.box(4., 4.007, 1.65, 1.758, z-.011, z+.011) for z in sockets)])
    return bits


def shutters(stroke):
    """Moving leaf hardware. Keep 9 mm clear of either jamb and the print fields."""
    if not 0 <= stroke <= 1.30:
        raise ValueError("Shutter stroke outside its track")
    bits = []

    def add(key, name, mat, meshes):
        p = _part(key, name, mat, S.merge(meshes), frame=True)
        p.places = [(0, side*(.65+stroke), 0, 0) for side in SIDES]
        bits.append(p)

    edges = (-.606, .606)
    locks = list(product(edges, (1.80, 3.712)))
    add("seams", "Shutter edge seals and panel joints", "carbon", [
        *(S.box(4.09, 4.093, y-.012, y+.012, 1.31, 4.33) for y in (-.638, .638)),
        *(S.box(4.09, 4.092, -.59, .59, z, z+.013) for z in (2.04, 3.82)),
    ])
    add("stiles", "Shutter stiles, sill guards and top carriage hangers", "alloy", [
        *(S.box(4.09, 4.094, y-.015, y+.015, 1.334, 4.317) for y in edges),
        *(S.box(4.09, 4.094, -.59, .59, z, z+.046) for z in (1.334, 4.165)),
        *(S.box(4.09, 4.101, y-.051, y+.051, 4.214, 4.34) for y in (-.426, .426)),
    ])
    add("keepers", "Recesses for the transport locks", "black", [
        _panel(4.094, 4.102, y-.035, y+.035, z-.083, z+.083, .012) for y, z in locks])
    add("locks", "Shutter lock levers", "amber", [
        _panel(4.102, 4.117, y-.015, y+.015, z-.046, z+.046, .009) for y, z in locks])
    add("pins", "Hanger pins and rail fasteners", "steel", [
        S.place(S.hex_prisms([(-z, y) for y, z in product(edges, (1.36, 2.047, 2.625, 3.18, 3.83, 4.19))],
                             .018, 4.094, 4.101), axis=(1, 0, 0)),
        S.place(S.hex_prisms([(-4.26, y) for y in (-.426, .426)], .035, 4.101, 4.113), axis=(1, 0, 0)),
    ])
    return bits


def anchors():
    """Four captive stops. The swage shoulders bear against the underside of the sockets.

    The bottom wire section is a decagon, matching heavy_freight's free rope.
    The plate and load collar have real bores, including in the lowered pose.
    """
    plate = _bearing(.164, .070, .014, .070, .081)
    collar = S.revolve([(.0095, .081), (.026, .081), (.026, .089), (.016, .105), (.0095, .105)], FACETS)
    stop = S.revolve([(LINE_R, .070), (.013, .070), (.013, .081),
                      (.009, .081), (.009, .105), (LINE_R, .105)], 10)
    bolts = S.hex_prisms(product((-.059, .059), (-.019, .019)), .015, .081, .090)
    witness = S.revolve([(.007, .105), (.016, .105), (.016, .113), (.012, .120), (.007, .120)], FACETS)
    return [
        _part("sockets", "Platform cable sockets", "alloy", _hoists(S.merge([plate, collar]))),
        _part("swages", "Captive wire stops and hold-down bolts", "steel", _hoists(S.merge([stop, bolts]))),
        _part("flags", "Cable socket witness bands", "amber", _hoists(witness)),
    ]
