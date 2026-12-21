"""Drover Heavy: the heavy variant of the pre-Budker-Tsander fleet's Drover (hydrogen only), built as solids with
real wall thicknesses.

The fleet design gives this ship as masses along a line: three fission thermal engines, a 5 t shield, 771.8 t
of liquid hydrogen in 9 m tanks and a 100 t crew module, 1,000 t in all. This file turns that into parts with
walls: each thickness is read from a source, calculated from one, or marked as our choice, and each part's
mass is its volume times its material's density. `summary()` then sets the solids against the fleet's figures.

Evidence tags, one per figure:
  sourced       read in the named document in the session that wrote this file
  summary       taken from a search summary of the named document; the document itself was not opened
  derived       calculated here from the inputs named
  assumed       our choice; no source
  illustrative  a shape for display; not sized

Orientation: forward is +z, toward the Starships' noses; aft is -z, toward the engines. Top is +y, the living ship's
side, which the viewer keeps up on screen; so starboard (the right hand, facing forward) is -x and port is +x.

  python -m shipyard.drover            # prints the summary (run from backend/)
"""

from __future__ import annotations

import math
from dataclasses import replace
from functools import lru_cache

import numpy as np

from . import sizing
from . import solids as S
from . import starship as SS
from .parts import MATERIALS, Part, placed

PSI, LBF = 6894.757, 4.4482216
NAME = "Drover Heavy"
SUBTITLE = (
    "The heavy variant of the fleet's Drover (hydrogen only): its three fission thermal engines and 771.8 t of "
    "hydrogen, carrying two hollowed-out Starships for a crew of 32"
)

SNRE = (
    "Borowski et al., 'Affordable Development and Demonstration of a Small NTR Engine and Stage: How Small "
    "is Big Enough?', Space 2015, NTRS 20150021287 (https://ntrs.nasa.gov/citations/20150021287), table "
    "'Performance Characteristics for Small-to-Full Size GC SNRE-derived Engines', column 'SNRE Baseline +'"
)
SNRE_SMALL = "same paper, page 12: the 7.5 klbf engine's drawing"
FLEET = "fleet design, docs/designs/pre-budker-tsander-fleet-evidence (fleet_ships.out, ledger.csv)"
NIST = "NIST X-Ray Mass Attenuation Coefficients (https://physics.nist.gov/PhysRefData/XrayMassCoef/tab3.html)"
ET = "NASA External Tank presentation, 2010, found through a search summary"
NASEM95 = "National Academies, 'Reusable Launch Vehicle: Technology Development and Test Program' (1995), chapter 5"
ET_PAPER = "NASA Marshall paper on the super lightweight tank and NASA fact sheet 'Super Lightweight External Tank'"
HVIT = "NASA Hypervelocity Impact Technology slides, 2023, NTRS 20230014462"

FIG: dict = {}


def fig(key: str, value: float, unit: str, tag: str, source: str) -> float:
    """Record one figure the model is built from, and hand its value back."""
    FIG[key] = dict(value=value, unit=unit, tag=tag, source=source)
    return value


# --- what the fleet design fixes ---
HYDROGEN_KG = fig("hydrogen load", 771.8e3, "kg", "derived", f"{FLEET}: the load job A flies")
TANK_BUDGET_KG = fig(
    "tank shell budget", 115.8e3, "kg", "assumed", f"{FLEET}: 15% of the hydrogen (tank_share_hydrogen)"
)
SHIELD_KG = fig("shield mass", 5.0e3, "kg", "assumed", f"{FLEET}: shield_mass, for the whole ship")
MODULE_KG = fig("crew module mass", 100e3, "kg", "assumed", f"{FLEET}: crew_module")
N_ENGINES = int(fig("engine count", 3, "engines", "assumed", f"{FLEET}: drover_engine_count"))
N_TANKS = int(fig("tank count", 6, "tanks", "assumed", f"{FLEET}: no tank longer than 30 m gave six"))
R_HULL = fig("tank and module radius", 4.5, "m", "assumed", f"{FLEET}: 9 m wide, the catalog Starship's width")
TRUSS_LEN = fig("truss between engines and tanks", 4.0, "m", "assumed", f"{FLEET}: reactor_gap")
FLEET_LENGTH = fig("fleet layout length", 201.2, "m", "derived", f"{FLEET}: flat-ended tanks 28.5 m long, 1.5 m apart")
FLEET_COM = fig("fleet layout centre of mass", 108.2, "m", "derived", f"{FLEET}: from the aft end, at departure")
LH2_DENSITY = fig(
    "liquid hydrogen density", 70.85, "kg/m3", "sourced", f"{FLEET}: at 20 K, Wikipedia 'Liquid hydrogen'"
)

# --- the engine: the paper's 16.7 klbf engine, which is the fleet's ---
THRUST_N = fig("engine thrust", 16.7e3 * LBF, "N", "sourced", f"{SNRE}: 16.7 klbf")
CHAMBER_PA = fig("chamber pressure", 450 * PSI, "Pa", "sourced", f"{SNRE}: 450 psia")
AREA_RATIO = fig("nozzle area ratio", 300.0, "", "sourced", f"{SNRE}: 300:1")
ENGINE_LEN = fig("engine length", 6.81, "m", "sourced", f"{SNRE}: approximate engine length")
FUEL_LEN = fig("active fuel length", 0.89, "m", "sourced", f"{SNRE}: 89 cm")
REFLECTOR_T = fig("reflector thickness", 0.147, "m", "sourced", f"{SNRE}: 14.7 cm")
VESSEL_R = fig("pressure vessel radius", 0.985 / 2, "m", "sourced", f"{SNRE}: diameter 98.5 cm")
N_FUEL = int(fig("fuel elements", 564, "", "sourced", SNRE))
N_TIE = int(fig("tie tubes", 241, "", "sourced", SNRE))
ENGINE_KG = fig(
    "engine mass", THRUST_N / (3.06 * 9.80665), "kg", "derived", f"{SNRE}: thrust over thrust-to-weight 3.06"
)
ELEMENT_FLATS = fig(
    "fuel element across the flats",
    0.01905,
    "m",
    "assumed",
    "the Rover/NERVA element size as commonly quoted (0.75 in); not confirmed in a source this session; "
    "805 of them make a 0.57 m core, which fits the paper's vessel and reflector",
)
THRUST_COEFF = fig(
    "nozzle thrust coefficient",
    1.87,
    "",
    "derived",
    f"chosen so thrust = C_F x pressure x throat area gives the 132.3 cm exit of the paper's 7.5 klbf engine ({SNRE_SMALL})",
)
SKIRT_RATIO = fig(
    "radiation-cooled skirt length over exit diameter",
    1.26 / 1.323,
    "",
    "sourced",
    f"{SNRE_SMALL}: 126 cm skirt on a 132.3 cm exit",
)
VESSEL_LEN = fig(
    "pressure vessel length",
    1.90,
    "m",
    "assumed",
    "room for the core, its support plate, the inner shield and two plenums",
)
VESSEL_YIELD = fig(
    "vessel alloy yield strength",
    435e6,
    "Pa",
    "assumed",
    "aluminium 7075-T73, a handbook value recalled, not read this session",
)
VESSEL_FACTOR = fig("vessel safety factor on yield", 2.0, "", "assumed", "none")
INNER_SHIELD_T = fig("inner shield thickness", 0.25, "m", "assumed", "none")
ENGINE_CIRCLE = fig("engine circle radius", 1.5, "m", "assumed", "leaves 0.4 m between the nozzle exits")

# --- the shadow shield ---
LIH_T = fig("lithium hydride layer", 0.15, "m", "assumed", "the neutron layer of the shadow shield")
MU_W = fig("tungsten gamma attenuation at 2 MeV", 0.04433, "cm2/g", "sourced", f"{NIST}, element 74")
MU_H = fig("hydrogen gamma attenuation at 2 MeV", 0.08769, "cm2/g", "sourced", f"{NIST}, element 1")

# --- the tanks ---
TANK_PA = fig(
    "tank pressure", 40 * PSI, "Pa", "summary", f"{ET}: the Shuttle tank's hydrogen side ran at up to about 40 psig"
)
ALLOY_ULT = fig(
    "aluminium-lithium 2195 ultimate strength", 80e3 * PSI, "Pa", "summary", f"{NASEM95}: 80 ksi for 2195-T8"
)
ALLOY_2219_ULT = fig(
    "aluminium 2219 ultimate strength",
    80e3 * PSI / 1.15,
    "Pa",
    "derived",
    f"2195 is 15% stronger in ultimate strength than 2219 ({ET_PAPER}, summary)",
)
TANK_FACTOR = fig(
    "tank safety factor on ultimate", 1.4, "", "assumed", "the usual factor for flight structure; recalled, not read"
)
ULLAGE = fig("ullage", 0.03, "of tank volume", "assumed", "none")
MLI_T = fig("insulation blanket thickness", 0.04, "m", "assumed", "multi-layer insulation, about 60 layers")
MLI_AREAL = fig("insulation blanket mass", 1.2, "kg/m2", "assumed", "none")
BUMPER_T = fig("debris bumper thickness", 0.001, "m", "summary", f"{HVIT}: 0.1 cm bumper on the station's DC-1 module")
BUMPER_GAP = fig("debris bumper standoff", 0.10, "m", "assumed", "none")
SKIRT_T = fig("skirt wall", 0.0025, "m", "assumed", "none")
FRAME_PITCH = fig("ring frame spacing", 2.5, "m", "assumed", "none")
DOME_GAP = fig("gap between neighbouring domes", 0.4, "m", "assumed", "none")
STRUT_R, STRUT_WALL, PUMP_OFFSET = 0.10, 0.005, 0.34

# --- the crew module ---
CABIN_PA = fig("cabin pressure", 101.3e3, "Pa", "assumed", "sea level, as on the space station")
CABIN_FACTOR = fig(
    "cabin safety factor on ultimate",
    2.0,
    "",
    "assumed",
    "recalled as the usual factor for crewed pressure shells, not read",
)
SHELL_T = fig("pressure shell", 0.004, "m", "summary", f"{HVIT}: 0.4 cm pressure shell on the station's DC-1 module")
SHELTER_WATER = fig("storm shelter water wall", 0.20, "m", "assumed", "20 g/cm2 of water all round")
SHELTER_AREA = fig(
    "storm shelter floor per person", 1.0, "m2", "assumed", "room to sit out a solar storm, not to live in"
)
DECK_T = fig("deck panel", 0.04, "m", "assumed", "sandwich panel")

# --- the solar arrays ---
DRA5 = (
    "Borowski, 'Nuclear Thermal Propulsion (NTP): A Proven Growth Technology for Human NEO / Mars Exploration "
    "Missions', NASA Glenn, NTRS 20120003776 (https://ntrs.nasa.gov/citations/20120003776)"
)
ISS_EPS = (
    "Wikipedia, 'Electrical system of the International Space Station' "
    "(https://en.wikipedia.org/wiki/Electrical_system_of_the_International_Space_Station)"
)
BODIES = "repo backend/data/bodies.py: semi-major axis"
CREW = int(
    fig(
        "crew",
        32,
        "people",
        "assumed",
        "the owner's choice, 2026-12-06; submarine crowding (sealed volume per person) less 15% would give 40",
    )
)
LIFE_W = fig(
    "life support power per person", 30e3 / 6, "W", "derived", f"{DRA5}, page 11: ~30 kWe of life support for six crew"
)
COOLER_W = fig("power for the coolers that stop boil-off", 10e3, "W", "sourced", f"{DRA5}, page 11: ~10 kWe")
COMMS_W = fig("power for communications", 10e3, "W", "sourced", f"{DRA5}, page 11: ~10 kWe")
POWER_NEED_W = fig(
    "electric power the ship needs",
    CREW * LIFE_W + COOLER_W + COMMS_W,
    "W",
    "derived",
    "life support for the crew, the coolers and communications, as DRA 5.0 budgets them",
)
ARRAY_AREA = fig(
    "solar array area",
    4500.0,
    "m2",
    "assumed",
    "the owner's choice, 2026-12-06: about twice the area that keeps the ship's power at Mars",
)
N_WINGS = int(
    fig("solar array wings", 8, "", "assumed", "two rings of four, so that no wing is longer than about 62 m")
)
ARRAY_RINGS = (
    ("power module, aft", 45.0),
    ("power module, fore", 45.0),
)  # where, and the first wing's angle: both clear of
# the haven's ports, which face along y
ARRAY_W_M2_MARS = fig(
    "array output at Mars", 100.0, "W/m2", "sourced", f"{DRA5}, page 9: '1 kWe at Mars requires ~10 m2 of array area'"
)
MARS_AU = fig("Mars's distance from the Sun", 1.52371034, "AU", "sourced", f"{BODIES}, Mars")
CERES_AU = fig("Ceres's distance from the Sun", 2.765615652424292, "AU", "sourced", f"{BODIES}, Ceres")
ISS_WING_LEN = fig("space station wing length", 35.0, "m", "sourced", f"{ISS_EPS}: 35 m long, 12 m wide")
WING_W = fig("wing width", 12.0, "m", "sourced", f"{ISS_EPS}: the station wing's 12 m")
BLANKET_W = fig("blanket width", 4.57, "m", "sourced", f"{ISS_EPS}: a wing folds into a blanket box 4.57 m long")
BOX_H = fig("blanket box height", 0.51, "m", "sourced", f"{ISS_EPS}: the box is 51 cm high")
ISS_WING_KG = fig("space station wing mass", 1088.0, "kg", "sourced", f"{ISS_EPS}: 'over 1,088 kilograms'")
BOX_DEPTH = fig("blanket box depth", 0.6, "m", "assumed", "none")
LID_H = fig("blanket box lid height", 0.15, "m", "assumed", "none")
BLANKET_T = fig("blanket thickness drawn", 0.002, "m", "illustrative", "a real blanket is thinner")
BOOM_LEN = fig("array boom length", 1.2, "m", "assumed", "clears the collar and the tank's debris bumper")
GIMBAL_KG = fig("array gimbal mass", 150.0, "kg", "assumed", "none")
LM_ARRAYS = "Lockheed Martin's 2006 release on the station's arrays (search summary)"
BLANKET_PANELS = fig(
    "station blanket panels", 84, "", "summary", f"{LM_ARRAYS}: 84 panels a blanket, 82 of them with cells"
)
PANEL_CELLS = fig("cells a panel", 200, "", "summary", f"{LM_ARRAYS}: 200 cells a panel, 32,800 a wing")
CELL = fig(
    "solar cell size drawn",
    0.08,
    "m",
    "assumed",
    "Wikipedia's article on the station's power gives 8 cm squares, 'nearly 33,000' a wing (search summary)",
)
MAST_W = fig("array mast width", 0.7, "m", "assumed", "a square lattice that fits its canister")
FAST_MAST = (
    "Northrop Grumman on the station's FAST mast, a folding square truss: under 2.4 m stowed, over 35 m deployed "
    "(search summary)"
)
WING_SPLIT = dict(blankets=0.55, mast=0.25, boxes=0.20)  # assumed shares of a wing's mass
# --- the service compartment, sized like the station's Harmony node, and the docking ports ---
NODE_R = fig(
    "service compartment radius",
    2.2,
    "m",
    "summary",
    "the space station's Harmony node, 4.4 m across (Wikipedia and ESA, search summary)",
)
NODE_END_H = fig("service compartment end cone depth", 0.8, "m", "assumed", "none")
PASSAGE_R = fig(
    "docking passage radius",
    0.4,
    "m",
    "summary",
    "the international docking standard's 800 mm hatch (Wikipedia, 'NASA Docking System', search summary)",
)
PORT_LEN = fig(
    "docking adapter height",
    1.1,
    "m",
    "summary",
    "the station's International Docking Adapter, 110 cm (Wikipedia, search summary)",
)
PORT_KG = fig(
    "docking adapter mass",
    526.0,
    "kg",
    "summary",
    "the International Docking Adapter, 526 kg (Wikipedia and Gunter's Space Page, search summary)",
)
RING_R = fig("docking ring radius", 0.6, "m", "assumed", "a 1.2 m outer ring, an unofficial figure")
DOCK_SKIRT = fig("skirt forward of the last tank", 0.6, "m", "assumed", "covers its forward dome")
AFTER_BURN_KG = fig(
    "mass at the end of the departure burn",
    471.7e3,
    "kg",
    "derived",
    f"{FLEET}: fleet_ships.out, after the job A departure burn",
)
COLLAR_T, COLLAR_H, BOOM_R, GIMBAL_R, GIMBAL_LEN, MAST_R = 0.02, 0.3, 0.15, 0.35, 0.5, 0.2

# name: (density kg/m3, colour, what the density rests on)
MATERIALS.update(
    {
        "aluminium-lithium 2195": (2700.0, "#b9c4cf", "5% lighter than 2219 (NASA fact sheet, summary)"),
        "aluminium 2219": (2840.0, "#c9ccd1", "handbook value, recalled"),
        "aluminium 6061": (2700.0, "#dfe3e8", "handbook value, recalled"),
        "aluminium 7075": (2810.0, "#9aa7b4", "handbook value, recalled"),
        "insulation blanket": (MLI_AREAL / MLI_T, "#d9a441", "blanket mass over blanket thickness"),
        "tungsten": (19300.0, "#5b6068", "NIST table 1: 19.30 g/cm3"),
        "lithium hydride": (775.0, "#e8e2c8", "handbook value, recalled"),
        "beryllium": (1850.0, "#8fa39a", "handbook value, recalled"),
        "graphite": (1700.0, "#3b3d42", "handbook value, recalled"),
        "fuel element": (
            2500.0,
            "#c2542d",
            "assumed: uranium-zirconium carbide in graphite, less its 19 coolant holes",
        ),
        "tie tube": (4000.0, "#6f8fb3", "assumed: a steel-alloy tube with a zirconium hydride sleeve"),
        "borated shield": (2400.0, "#7d6b8f", "assumed"),
        "cooled nozzle wall": (4000.0, "#a8743f", "assumed: a jacket of steel-alloy tubes, half of it coolant passage"),
        "carbon-carbon": (1800.0, "#2a2c30", "handbook value, recalled"),
        "machinery": (3000.0, "#7f8a94", "assumed: a pump or joint taken as one block"),
        "sandwich panel": (250.0, "#b7ad99", "assumed"),
        "water": (1000.0, "#3f8fd6", ""),
        "liquid hydrogen": (
            LH2_DENSITY,
            "#5aaef5",
            "the fleet ledger's figure; drawn blue, though the liquid is clear",
        ),
        "person": (1000.0, "#e0b08c", ""),
        "hatch": (2800.0, "#e4c46a", "assumed: an aluminium hatch taken as a solid plate"),
        "solar blanket": (
            1000.0,
            "#e6ebf2",
            "not used: a blanket's mass is set from the station wing's; the viewer draws its cells over this near-white",
        ),
    }
)

GROUPS = [
    ("engines", "Engines"),
    ("shield", "Shadow shield"),
    ("structure", "Truss and lines"),
    ("tanks", "Hydrogen tanks"),
    ("propellant", "Liquid hydrogen"),
    ("docking", "Docking node"),
    ("haven", "Safe haven: shelter, water, reserve supplies"),
    ("crew", "Crew section: two Starships"),
    ("interior", "Crew section: rooms"),
    ("power", "Solar arrays and power module"),
    ("comms", "Communications and sensors"),
    ("service", "Service: batteries, supplies and equipment"),
]


def _disc(r, z0, z1, n=64, r_in=0.0):
    return S.revolve([(r_in, z0), (r, z0), (r, z1), (r_in, z1)], n)


def core_cells():
    """Centres of the core's 805 hexagonal cells and which are tie tubes.

    The cells nearest the axis are taken. Tie tubes sit on every third site, so each carries six fuel elements
    (the paper's 'SNRE pattern', about two fuel elements to one tie tube); the outermost tie-tube sites become
    fuel until 241 are left, which is our guess at the rim.
    """
    n, d = N_FUEL + N_TIE, ELEMENT_FLATS
    span = range(-20, 21)
    cells = sorted(
        ((d * (q + r / 2), d * r * math.sqrt(3) / 2, (q - r) % 3 == 0) for q in span for r in span),
        key=lambda c: (round(math.hypot(c[0], c[1]), 9), math.atan2(c[1], c[0])),
    )[:n]
    tie = [i for i, c in enumerate(cells) if c[2]]
    tie = set(tie[:N_TIE])  # sorted by radius: the innermost 241 stay tie tubes
    xy = np.array([c[:2] for c in cells])
    return xy[[i not in tie for i in range(n)]], xy[sorted(tie)]


@lru_cache(maxsize=1)
def engine() -> tuple:
    """One engine in its own frame (z = 0 at the nozzle exit, +z toward the ship), and its key dimensions."""
    at = sizing.throat_area_m2(THRUST_N, CHAMBER_PA, THRUST_COEFF)
    rt, re = math.sqrt(at / math.pi), math.sqrt(AREA_RATIO * at / math.pi)
    ln = sizing.bell_length_m(rt, re)
    skirt_len = SKIRT_RATIO * 2 * re
    # bell: a parabola (quadratic Bezier) leaving the throat at 38 degrees and the exit at 7; x runs downstream
    tn, te = math.tan(math.radians(38)), math.tan(math.radians(7))
    x1 = (re - rt - ln * te) / (tn - te)
    ctrl = (rt + x1 * tn, x1)

    def bell(s):
        return (
            (1 - s) ** 2 * rt + 2 * s * (1 - s) * ctrl[0] + s * s * re,
            ln - (2 * s * (1 - s) * ctrl[1] + s * s * ln),
        )

    a, b, c = ln - 2 * ctrl[1], 2 * ctrl[1], -(ln - skirt_len)  # x(s) = distance of the skirt's top below the throat
    s_split = (-b + math.sqrt(b * b - 4 * a * c)) / (2 * a)
    skirt_curve = [bell(s) for s in np.linspace(1.0, s_split, 24)]
    r_ch = VESSEL_R - 0.165  # the chamber the nozzle opens from, under the core
    throat_up = [(rt + (r_ch - rt) * (1 - math.cos(math.pi * u)) / 2, ln + 0.30 * u) for u in np.linspace(0, 1, 12)[1:]]
    regen_curve = [bell(s) for s in np.linspace(s_split, 0.0, 16)] + throat_up
    z_a = ln + 0.30  # the vessel's aft closure
    t_pv = sizing.hoop_wall_m(CHAMBER_PA, VESSEL_R, VESSEL_YIELD, VESSEL_FACTOR)
    head_h = VESSEL_R / 2
    z_eq, z_top = z_a + VESSEL_LEN - head_h, z_a + VESSEL_LEN
    vessel = S.merge(
        [
            _disc(VESSEL_R, z_a, z_a + 0.03, r_in=r_ch),
            S.revolve(S.wall([(VESSEL_R, z_a + 0.03), *S.ellipse_dome(VESSEL_R, head_h, z_eq, True, 12)], t_pv), 64),
        ]
    )
    z_c0 = z_a + 0.10
    z_c1 = z_c0 + FUEL_LEN
    refl_out = VESSEL_R - t_pv - 0.010
    refl_in = refl_out - REFLECTOR_T
    fuel_xy, tie_xy = core_cells()
    core_r = float(np.hypot(*np.vstack([fuel_xy, tie_xy]).T).max()) + ELEMENT_FLATS / math.sqrt(3)
    snre = lambda what, value: (what, value, "sourced", SNRE)  # noqa: E731
    parts = [
        Part(
            "nozzle-skirt",
            "Nozzle skirt, radiation-cooled",
            "engines",
            "carbon-carbon",
            S.revolve(S.wall(skirt_curve, 0.003, inside=False), 64),
            "derived",
            [
                (
                    "exit diameter",
                    f"{2 * re:.2f} m",
                    "derived",
                    f"throat area = thrust / ({THRUST_COEFF} x chamber pressure); exit = {AREA_RATIO:.0f} x throat. "
                    f"The same sum gives the paper's 7.5 klbf engine its stated 132.3 cm",
                ),
                (
                    "length of this section",
                    f"{skirt_len:.2f} m",
                    "derived",
                    f"scaled by exit diameter from the 126 cm skirt of the 7.5 klbf engine ({SNRE_SMALL})",
                ),
                ("wall", "3 mm carbon-carbon", "assumed", "none"),
                ("contour", "a parabola from 38 to 7 degrees", "illustrative", "the paper gives no contour"),
            ],
            3.0,
        ),
        Part(
            "nozzle-cooled",
            "Nozzle throat and cooled section",
            "engines",
            "cooled nozzle wall",
            S.revolve(S.wall(regen_curve, 0.012, inside=False), 64),
            "derived",
            [
                (
                    "throat diameter",
                    f"{2000 * rt:.0f} mm",
                    "derived",
                    "thrust / (thrust coefficient x chamber pressure)",
                ),
                snre("chamber pressure", "450 psia"),
                snre("area ratio", "300:1"),
                ("nozzle length, throat to exit", f"{ln:.2f} m", "derived", "80% of a 15-degree cone"),
                ("wall", "12 mm tube jacket", "assumed", "none"),
            ],
            12.0,
        ),
        Part(
            "vessel",
            "Reactor pressure vessel",
            "engines",
            "aluminium 7075",
            vessel,
            "derived",
            [
                snre("outside diameter", "98.5 cm"),
                (
                    "wall",
                    f"{1000 * t_pv:.1f} mm",
                    "derived",
                    f"hoop stress at 450 psia held to yield / {VESSEL_FACTOR:.0f}; alloy and factor assumed",
                ),
                ("length", f"{VESSEL_LEN} m", "assumed", FIG["pressure vessel length"]["source"]),
            ],
            1000 * t_pv,
        ),
        Part(
            "reflector",
            "Beryllium reflector",
            "engines",
            "beryllium",
            _disc(refl_out, z_c0 - 0.03, z_c1 + 0.03, r_in=refl_in),
            "sourced",
            [
                snre("thickness", "14.7 cm"),
                ("height", f"{FUEL_LEN + 0.06:.2f} m", "assumed", "the fuel length plus 3 cm each end"),
                ("control drums", "not modelled", "illustrative", "the paper read gives no drum count"),
            ],
            1000 * REFLECTOR_T,
        ),
        Part(
            "core-barrel",
            "Core filler and barrel",
            "engines",
            "graphite",
            _disc(refl_in, z_c0, z_c1, r_in=core_r),
            "illustrative",
            [
                (
                    "thickness",
                    f"{1000 * (refl_in - core_r):.0f} mm",
                    "derived",
                    "what is left between the core's corners and the reflector",
                )
            ],
            1000 * (refl_in - core_r),
        ),
        Part(
            "fuel",
            f"Fuel elements, {N_FUEL}",
            "engines",
            "fuel element",
            S.hex_prisms(fuel_xy, ELEMENT_FLATS, z_c0, z_c1),
            "sourced",
            [
                snre("count", str(N_FUEL)),
                snre("active length", "89 cm"),
                ("across the flats", "19.05 mm", "assumed", FIG["fuel element across the flats"]["source"]),
                (
                    "coolant holes",
                    "not modelled",
                    "illustrative",
                    "each element is drawn solid; its density allows for the holes",
                ),
            ],
        ),
        Part(
            "tie-tubes",
            f"Tie tubes, {N_TIE}",
            "engines",
            "tie tube",
            S.hex_prisms(tie_xy, ELEMENT_FLATS, z_c0, z_c1),
            "sourced",
            [
                snre("count", str(N_TIE)),
                snre("pattern", "each tie tube supports six fuel elements"),
                ("which rim sites are tie tubes", "the innermost 241 of every third site", "illustrative", "our guess"),
            ],
        ),
        Part(
            "support-plate",
            "Core support plate",
            "engines",
            "aluminium 7075",
            _disc(refl_out, z_c1 + 0.03, z_c1 + 0.07),
            "illustrative",
            [("thickness", "40 mm", "assumed", "none")],
            40.0,
        ),
        Part(
            "inner-shield",
            "Inner shield",
            "engines",
            "borated shield",
            _disc(refl_out, z_c1 + 0.07, z_c1 + 0.07 + INNER_SHIELD_T),
            "assumed",
            [
                ("thickness", f"{1000 * INNER_SHIELD_T:.0f} mm", "assumed", "none"),
                (
                    "material",
                    "a boron-loaded hydride",
                    "assumed",
                    "the kind NERVA carried inside its vessel; not read this session",
                ),
            ],
            1000 * INNER_SHIELD_T,
        ),
        Part(
            "thrust-column",
            "Thrust column and gimbal",
            "engines",
            "aluminium 7075",
            S.merge(
                [
                    S.tube((0, 0, z_top - 0.02), (0, 0, ENGINE_LEN - 0.12), 0.11, 0.008, 32),
                    _disc(0.16, ENGINE_LEN - 0.12, ENGINE_LEN, 32),
                ]
            ),
            "illustrative",
            [
                ("length to the gimbal", f"{ENGINE_LEN} m from the nozzle exit", "sourced", SNRE),
                ("tube", "220 mm across, 8 mm wall", "illustrative", "none"),
            ],
            8.0,
        ),
        Part(
            "turbopump",
            "Turbopump",
            "engines",
            "machinery",
            S.merge(
                [
                    S.place(_disc(0.13, 0.0, 0.55, 32), (-PUMP_OFFSET, 0.0, z_top + 0.55)),
                    S.tube((-PUMP_OFFSET, 0.0, z_top + 0.30), (-PUMP_OFFSET, 0.0, z_top + 0.55), 0.06, None, 16),
                ]
            ),
            "illustrative",
            [
                (
                    "shape and place",
                    "a block beside the thrust column, on the side toward the ship's axis",
                    "illustrative",
                    "none",
                )
            ],
        ),
    ]
    dims = dict(
        throat_r=rt,
        exit_r=re,
        nozzle_len=ln,
        skirt_len=skirt_len,
        t_vessel=t_pv,
        z_vessel_top=z_top,
        z_throat=ln,
        z_core=(z_c0, z_c1),
        core_r=core_r,
        refl=(refl_in, refl_out),
    )
    return parts, dims


@lru_cache(maxsize=1)
def tank() -> tuple:
    """One hydrogen tank in its own frame (z = 0 at the aft dome's apex), and its key dimensions."""
    h = R_HULL / math.sqrt(2)  # dome height: the ratio at which a dome's hoop stress stays in tension
    t_b = sizing.hoop_wall_m(TANK_PA, R_HULL, ALLOY_ULT, TANK_FACTOR)
    t_d = sizing.dome_wall_m(TANK_PA, R_HULL, h, ALLOY_ULT, TANK_FACTOR)
    need = HYDROGEN_KG / N_TANKS / LH2_DENSITY * (1 + ULLAGE)

    def build(barrel):
        aft, fwd = S.ellipse_dome(R_HULL, h, h, False), S.ellipse_dome(R_HULL, h, h + barrel, True)
        curve = aft + fwd
        t = [t_d] * (len(aft) - 1) + [t_b, t_b] + [t_d] * (len(fwd) - 1)
        prof = S.wall(curve, t)
        return curve, prof, prof[len(curve) :][::-1]  # the outside curve, the wall, the inside curve

    barrel = 20.0
    for _ in range(3):  # the cavity grows linearly with the barrel
        curve, prof, inner = build(barrel)
        barrel += (need - S.volume(S.revolve(inner))) / (math.pi * (R_HULL - t_b) ** 2)
    curve, prof, inner = build(barrel)
    length = barrel + 2 * h
    n_frames = max(1, round(barrel / FRAME_PITCH) - 1)
    frame_z = [h + barrel * (i + 1) / (n_frames + 1) for i in range(n_frames)]
    frames = S.merge([_disc(R_HULL - t_b, z - 0.002, z + 0.002, S.N_AROUND, R_HULL - t_b - 0.12) for z in frame_z])
    stress = sizing.axial_stress_pa(N_ENGINES * THRUST_N, R_HULL, t_b)
    places = [(0.0, 0.0, 0.0, 0.0)]  # the ship places the six copies
    r_fit = R_HULL - SKIRT_T - 0.004  # a dome's blanket has to fit inside the skirt

    def dome_blanket(z_eq, up):
        prof = np.array(S.wall(S.ellipse_dome(R_HULL, h, z_eq, up, r_rim=r_fit - 0.004), MLI_T, inside=False))
        prof[:, 0] = np.minimum(prof[:, 0], r_fit)
        return S.revolve(prof)

    blanket = S.merge(
        [
            _disc(R_HULL + MLI_T, h, h + barrel, S.N_AROUND, R_HULL),
            dome_blanket(h, False),
            dome_blanket(h + barrel, True),
        ]
    )
    parts = [
        Part(
            "tank-wall",
            "Hydrogen tank wall",
            "tanks",
            "aluminium-lithium 2195",
            S.revolve(prof),
            "derived",
            [
                (
                    "barrel wall",
                    f"{1000 * t_b:.2f} mm",
                    "derived",
                    f"hoop stress p r / t held to ultimate / {TANK_FACTOR}: {TANK_PA / 1e3:.0f} kPa, r = {R_HULL} m, {ALLOY_ULT / 1e6:.0f} MPa",
                ),
                (
                    "dome wall",
                    f"{1000 * t_d:.2f} mm",
                    "derived",
                    "the same, at the dome's crown, where the radius of curvature is r x 1.414",
                ),
                (
                    "dome height",
                    f"{h:.2f} m",
                    "derived",
                    "radius / 1.414: the flattest dome whose rim stays in tension",
                ),
                ("pressure", f"{TANK_PA / 1e3:.0f} kPa", "summary", FIG["tank pressure"]["source"]),
                (
                    "ultimate strength",
                    f"{ALLOY_ULT / 1e6:.0f} MPa",
                    "summary",
                    FIG["aluminium-lithium 2195 ultimate strength"]["source"],
                ),
                (
                    "barrel length",
                    f"{barrel:.2f} m",
                    "derived",
                    f"so the tank holds {HYDROGEN_KG / N_TANKS / 1e3:.1f} t of hydrogen with {100 * ULLAGE:.0f}% ullage",
                ),
                (
                    "stress from thrust",
                    f"{stress / 1e6:.2f} MPa in the barrel",
                    "derived",
                    "three engines' thrust over the wall's cross-section; the pressure stress is far larger",
                ),
            ],
            1000 * t_b,
            places,
        ),
        Part(
            "tank-frames",
            f"Ring frames, {n_frames} per tank",
            "tanks",
            "aluminium-lithium 2195",
            frames,
            "assumed",
            [
                ("size", "120 mm deep, 4 mm thick", "assumed", "none"),
                ("spacing", f"{barrel / (n_frames + 1):.2f} m", "assumed", "none"),
            ],
            4.0,
            places,
        ),
        Part(
            "tank-insulation",
            "Insulation blanket",
            "tanks",
            "insulation blanket",
            blanket,
            "assumed",
            [
                ("thickness", f"{1000 * MLI_T:.0f} mm", "assumed", FIG["insulation blanket thickness"]["source"]),
                ("mass", f"{MLI_AREAL} kg/m2", "assumed", "none"),
                ("on the domes", "thinned where the dome meets the skirt", "illustrative", "none"),
            ],
            1000 * MLI_T,
            places,
        ),
        Part(
            "tank-bumper",
            "Debris bumper",
            "tanks",
            "aluminium 6061",
            _disc(R_HULL + BUMPER_GAP + BUMPER_T, h, h + barrel, S.N_AROUND, R_HULL + BUMPER_GAP),
            "summary",
            [
                ("thickness", f"{1000 * BUMPER_T:.1f} mm", "summary", FIG["debris bumper thickness"]["source"]),
                ("standoff", f"{1000 * BUMPER_GAP:.0f} mm from the tank wall", "assumed", "none"),
                ("supports", "not modelled", "illustrative", "none"),
            ],
            1000 * BUMPER_T,
            places,
        ),
        Part(
            "hydrogen",
            "Liquid hydrogen",
            "propellant",
            "liquid hydrogen",
            S.revolve(inner),
            "derived",
            [
                (
                    "load",
                    f"{HYDROGEN_KG / N_TANKS / 1e3:.1f} t in each tank",
                    "derived",
                    FIG["hydrogen load"]["source"],
                ),
                (
                    "what it is for",
                    "the three engines' propellant: the reactors heat it to about 2,700 K and the nozzles expand it",
                    "sourced",
                    f"{SNRE}: chamber inlet temperature 2,733 K",
                ),
                ("shown", "the whole cavity, which is 3% larger than the liquid", "illustrative", "none"),
            ],
            None,
            places,
            HYDROGEN_KG / N_TANKS,
            True,
            0.5,
        ),
    ]
    return parts, dict(
        h=h,
        barrel=barrel,
        length=length,
        t_barrel=t_b,
        t_dome=t_d,
        capacity_m3=S.volume(S.revolve(inner)),
        thrust_stress_pa=stress,
        n_frames=n_frames,
    )


# --- the crew section: two Starships side by side, emptied of engines, heat shield and propellant, fitted as decks ---
STARSHIP = "the Starship model, backend/shipyard/starship.py (its own sources inside)"
PAIR_GAP = fig("gap between the two Starships", 3.0, "m", "assumed", "room for the tunnels that join them")
Y_PAIR = R_HULL + PAIR_GAP / 2  # each Starship's axis, this far either side of Drover's
DECK_PITCH = fig("deck spacing", 2.5, "m", "assumed", "2.46 m clear under each 40 mm deck")
WELL_R = fig("ladder well radius", 0.5, "m", "assumed", "a 1 m opening through every deck")
MIN_DECK_R = 1.6  # a deck in the nose narrower than this is not built
STEEL_301_ULT = fig(
    "stainless steel 301 ultimate strength", 1275e6, "Pa", "assumed", "full-hard 301, a handbook value recalled"
)
CONSUMABLES_KG = fig(
    "crew consumables, six crew for a year",
    5370.0,
    "kg",
    "sourced",
    f"{DRA5}, page 8: 'Total Crew Consumables: 5.37 t in TransHab (~1-yr for 6 crew)'",
)
ENGINE_ISP = fig("engine specific impulse", 900.0, "s", "sourced", f"{SNRE}: 900 s")
PAIR_AFT_APEX = fig(
    "pair's aft dome apex",
    0.3,
    "m",
    "assumed",
    "lowered from the Starship's 4.0 m into the emptied engine bay, so that space is inside the pressure hull too",
)
KEEP_FROM_STARSHIP = ("hull", "thrusters")  # groups kept, with the aft dome, which becomes the pressure vessel's floor
PAIR = (("living", "Living ship", Y_PAIR, 0.0), ("working", "Working ship", -Y_PAIR, 180.0))  # turned 180: mirror pair
ZONES = dict(  # deck by deck from the aft dome up into the nose; decks past the list are stores
    living=[
        "service",
        "storage",
        "storage",
        "hygiene",
        "sleep",
        "sleep",
        "sleep",
        "sleep",
        "gym",
        "galley",
        "communal",
        "communal",
        "lounge",
        "communal",
        "hygiene",
        "bridge",
        "storage",
        "storage",
        "storage",
    ],
    working=[
        "service",
        "airlock",
        "storage",
        "storage",
        "hydroponics",
        "hydroponics",
        "hydroponics",
        "gym",
        "workshop",
        "medical",
        "hydroponics",
        "workshop",
        "lounge",
        "hydroponics",
        "observation",
        "storage",
        "storage",
        "storage",
        "storage",
    ],
)
ROOM_NAMES = dict(
    service="life support",
    storage="stores",
    hygiene="showers and toilets",
    sleep="sleeping cabins",
    galley="galley",
    communal="communal deck",
    lounge="lounge",
    hydroponics="hydroponics",
    gym="gym",
    workshop="workshop",
    medical="medical bay",
    airlock="airlock",
    bridge="bridge",
    observation="observation deck",
)
TUNNEL_DECKS = (1, 13)  # decks joined by a wide tube between the ships, counted from the aft dome
OUTFIT = {  # furniture: colour, and its mass over the space each piece takes up [kg/m3], all assumed
    "racks": ("#8d96a3", 250.0, "equipment racks; a loaded station rack is about 700 kg in 1.6 m3 (recalled)"),
    "stores": ("#b8a27a", 60.0, "empty shelving; what it holds is not counted"),
    "hygiene": ("#d3e2ec", 100.0, "cubicles, mostly air"),
    "cabins": ("#efe6d6", 250.0, "thin partition panels"),
    "bunks": ("#5f7fa8", 60.0, "sleeping bags on light frames"),
    "galley": ("#c98a4b", 150.0, "counters and a table"),
    "lounge": ("#a8665a", 40.0, "couches, mostly foam"),
    "hydroponics": ("#4f9a4a", 150.0, "grow racks with water, lights and plants"),
    "gym": ("#6a6f7a", 300.0, "exercise machines"),
    "consoles": ("#38404e", 200.0, "control consoles and seats"),
    "medical": ("#e4ebef", 120.0, "beds and cabinets"),
}
MATERIALS.update({f"outfitting: {k}": (rho, c, f"assumed: {note}") for k, (c, rho, note) in OUTFIT.items()})
MATERIALS.update({"window glass": (2500.0, "#14304f", "handbook value, recalled")})
AISLE = 30.0  # degrees either side of the inboard side (-y, 270 degrees) kept clear for the tunnels


def _block(x0, x1, w, z0, h, i=0):
    """A plain block: x from its front x0 to its back x1 against the wall, w across, h tall from z0."""
    return S.box(x0, x1, -w / 2, w / 2, z0, z0 + h)


def _around(n, r_out, depth, width, height, z0, arc=(270.0 + AISLE, 270.0 - AISLE + 360.0), maker=_block):
    """n pieces against the wall, spread evenly over the arc (degrees), each made by `maker` in a frame with its
    back flat at x1 and its front at x0. The back is set in from the curved wall at r_out so that its corners, the
    part nearest the wall, still clear it."""
    back = math.sqrt(max(r_out**2 - (width / 2) ** 2, 0.0))
    if back - depth < WELL_R + 0.3 or n < 1:
        return []
    step = (arc[1] - arc[0]) / n
    return [
        S.place(maker(back - depth, back, width, z0, height, i), turn_deg=arc[0] + (i + 0.5) * step) for i in range(n)
    ]


def _fits(r_out, depth, width, gap, arc=360.0 - 2 * AISLE):
    """How many pieces of that width fit side by side round the wall."""
    return max(0, int(math.radians(arc) * (r_out - depth) / (width + gap)))


def _person():
    """A standing figure 1.8 m tall facing +x, feet at z = 0: legs, body, arms and head."""
    legs = [S.tube((0.0, y, 0.06), (0.0, y, 0.88), 0.075, None, 10) for y in (-0.1, 0.1)]
    feet = [S.box(-0.06, 0.2, y - 0.05, y + 0.05, 0.0, 0.07) for y in (-0.1, 0.1)]
    body = [S.box(-0.11, 0.11, -0.19, 0.19, 0.86, 1.46), S.tube((0.0, 0.0, 1.44), (0.0, 0.0, 1.56), 0.05, None, 10)]
    arms = [S.tube((0.0, s * 0.24, 1.42), (0.06, s * 0.27, 0.82), 0.045, None, 10) for s in (-1.0, 1.0)]
    head = S.place(_ball(0.11, 16), (0.01, 0.0, 1.67))
    return S.merge(legs + feet + body + arms + [head])


def _rack(x0, x1, w, z0, h, i=0, rows=4):
    """An equipment rack: a cabinet between two front posts, its face a stack of panels, each with a handle."""
    e = 0.04
    out = [S.box(x0 + e, x1, -w / 2, w / 2, z0, z0 + h)]
    out += [S.box(x0, x0 + e, -w / 2, -w / 2 + 0.05, z0, z0 + h), S.box(x0, x0 + e, w / 2 - 0.05, w / 2, z0, z0 + h)]
    ph = h / rows
    for k in range(rows):
        za, zc = z0 + k * ph, z0 + (k + 0.5) * ph
        out.append(S.box(x0 + 0.01, x0 + e, -w / 2 + 0.07, w / 2 - 0.07, za + 0.02, za + ph - 0.02))
        out.append(S.box(x0 - 0.03, x0 + 0.01, -0.12, 0.12, zc - 0.015, zc + 0.015))
    return S.merge(out)


def _shelves(x0, x1, w, z0, h, i=0):
    """Open shelving: four posts, five shelves, and soft stowage bags on all but the top one."""
    t = 0.03
    out = [S.box(x, x + t, y, y + t, z0, z0 + h) for x in (x0, x1 - t) for y in (-w / 2, w / 2 - t)]
    zs = np.linspace(z0 + 0.05, z0 + h - t, 5)
    out += [S.box(x0, x1, -w / 2, w / 2, z, z + t) for z in zs]
    for z in zs[:-1]:
        out += [
            S.box(x0 + 0.08, x1 - 0.05, ya, yb, z + t, z + t + 0.75 * (zs[1] - zs[0]))
            for ya, yb in ((-w / 2 + 0.05, -0.02), (0.02, w / 2 - 0.05))
        ]
    return S.merge(out)


def _cubicle(x0, x1, w, z0, h, i=0):
    """A washroom cubicle: walls on three sides, a doorway in the front, and a toilet or, every other one, a shower."""
    t, door = 0.03, 0.65
    out = [S.box(x0, x1, y, y + t, z0, z0 + h) for y in (-w / 2, w / 2 - t)] + [
        S.box(x1 - t, x1, -w / 2, w / 2, z0, z0 + h)
    ]
    out += [S.box(x0, x0 + t, -w / 2, -door / 2, z0, z0 + h), S.box(x0, x0 + t, door / 2, w / 2, z0, z0 + h)]
    out.append(S.box(x0, x0 + t, -door / 2, door / 2, z0 + 2.0, z0 + h))  # over the doorway
    if i % 2:
        out += [
            S.box(x0 + 0.05, x1 - 0.05, -w / 2 + 0.05, w / 2 - 0.05, z0, z0 + 0.06),  # the tray
            S.tube((x1 - t, 0.0, z0 + 1.95), (x1 - 0.3, 0.0, z0 + 1.95), 0.02, None, 8),
            S.place(_disc(0.1, -0.03, 0.0, 16), (x1 - 0.3, 0.0, z0 + 1.95)),  # the shower head
        ]
    else:
        out += [
            S.place(_disc(0.19, 0.0, 0.42, 20), (x1 - 0.4, 0.0, z0)),  # the toilet
            S.box(x1 - 0.2, x1 - t, -0.22, 0.22, z0 + 0.3, z0 + 0.8),  # its tank
            S.box(x0 + 0.1, x0 + 0.45, -w / 2 + t, -w / 2 + 0.4, z0 + 0.8, z0 + 0.95),  # a basin
        ]
    return S.merge(out)


def _bed(x0, x1, w, z0, h, i=0):
    """A bunk's mattress and pillow, on the frame `_bed_frame` draws."""
    return S.merge(
        [
            S.box(x0 + 0.03, x1 - 0.03, -w / 2 + 0.03, w / 2 - 0.03, z0, z0 + 0.16),
            S.box(x0 + 0.12, x1 - 0.12, w / 2 - 0.45, w / 2 - 0.08, z0 + 0.16, z0 + 0.24),
        ]
    )


def _bed_frame(x0, x1, w, z0, h, i=0):
    """A bunk's base with drawers, and a locker on the wall above it."""
    return S.merge(
        [S.box(x0, x1, -w / 2, w / 2, z0 - 0.35, z0), S.box(x1 - 0.35, x1, -0.6, 0.6, z0 + 0.95, z0 + 1.45)]
        + [S.box(x0 - 0.02, x0, y - 0.35, y + 0.35, z0 - 0.3, z0 - 0.05) for y in (-0.45, 0.45)]
    )


def _counter(x0, x1, w, z0, h, i=0):
    """A galley counter: cabinets with two doors over a toe-kick, a worktop, and wall cupboards above."""
    out = [
        S.box(x0 + 0.1, x1, -w / 2, w / 2, z0, z0 + 0.1),
        S.box(x0 + 0.04, x1, -w / 2, w / 2, z0 + 0.1, h + z0 - 0.05),
    ]
    out.append(S.box(x0, x1, -w / 2, w / 2, z0 + h - 0.05, z0 + h))  # the worktop
    for ya, yb in ((-w / 2 + 0.02, -0.01), (0.01, w / 2 - 0.02)):
        out.append(S.box(x0 + 0.02, x0 + 0.04, ya, yb, z0 + 0.14, z0 + h - 0.09))
        out.append(S.box(x0, x0 + 0.02, (ya + yb) / 2 - 0.08, (ya + yb) / 2 + 0.08, z0 + h - 0.2, z0 + h - 0.17))
    out.append(S.box(x1 - 0.35, x1, -w / 2, w / 2, z0 + 1.5, z0 + 2.1))  # wall cupboards
    return S.merge(out)


def _sofa(x0, x1, w, z0, h, i=0):
    """A sofa: base and seat cushions, a back against the wall, and an arm at each end."""
    out = [S.box(x0 + 0.05, x1, -w / 2, w / 2, z0, z0 + 0.3), S.box(x1 - 0.22, x1, -w / 2, w / 2, z0 + 0.3, z0 + h)]
    out += [
        S.box(x0 + 0.02, x1 - 0.2, a, b, z0 + 0.3, z0 + 0.45) for a, b in ((-w / 2 + 0.17, -0.01), (0.01, w / 2 - 0.17))
    ]
    out += [S.box(x0, x1, a, b, z0, z0 + 0.62) for a, b in ((-w / 2, -w / 2 + 0.15), (w / 2 - 0.15, w / 2))]
    return S.merge(out)


def _low_table(x0, x1, w, z0, h, i=0):
    """A low table in front of a sofa."""
    return S.merge(
        [
            S.box(x0 - 0.8, x0 - 0.3, -0.45, 0.45, z0 + 0.36, z0 + 0.4),
            S.box(x0 - 0.6, x0 - 0.5, -0.2, 0.2, z0, z0 + 0.36),
        ]
    )


def _desk(x0, x1, w, z0, h, i=0):
    """A control console: a desk with a recess for the knees, its top, and two screens standing at the back."""
    out = [S.box(x0 + 0.3, x1, -w / 2, w / 2, z0, z0 + 0.7), S.box(x0, x1, -w / 2, w / 2, z0 + 0.7, z0 + 0.74)]
    out += [S.box(x0, x0 + 0.3, y - 0.03, y + 0.03, z0, z0 + 0.7) for y in (-w / 2 + 0.03, w / 2 - 0.03)]
    out += [
        S.box(x1 - 0.12, x1 - 0.08, a, b, z0 + 0.78, z0 + h) for a, b in ((-w / 2 + 0.03, -0.01), (0.01, w / 2 - 0.03))
    ]
    return S.merge(out)


def _chair(x0, x1, w, z0, h, i=0):
    """A swivel chair facing the console: a post on a foot, the seat and its back."""
    xc = (x0 + x1) / 2
    return S.merge(
        [
            S.place(_disc(0.25, 0.0, 0.04, 16), (xc, 0.0, z0)),
            S.tube((xc, 0.0, z0 + 0.04), (xc, 0.0, z0 + 0.42), 0.03, None, 8),
            S.box(x0, x1, -w / 2, w / 2, z0 + 0.42, z0 + 0.5),
            S.box(x0, x0 + 0.06, -w / 2, w / 2, z0 + 0.5, z0 + 1.05),
        ]
    )


def _bench(x0, x1, w, z0, h, i=0):
    """A workbench: a thick top on four legs, a shelf below, a vice at one end and a tool board on the wall above."""
    out = [
        S.box(x0, x1, -w / 2, w / 2, z0 + h - 0.06, z0 + h),
        S.box(x0 + 0.05, x1, -w / 2, w / 2, z0 + 0.15, z0 + 0.18),
    ]
    out += [
        S.box(x, x + 0.05, y, y + 0.05, z0, z0 + h - 0.06)
        for x in (x0 + 0.02, x1 - 0.05)
        for y in (-w / 2, w / 2 - 0.05)
    ]
    out.append(S.box(x0 - 0.05, x0 + 0.15, w / 2 - 0.3, w / 2 - 0.1, z0 + h, z0 + h + 0.12))  # the vice
    out.append(S.box(x1 - 0.03, x1, -w / 2, w / 2, z0 + h + 0.25, z0 + h + 1.0))  # the tool board
    return S.merge(out)


def _grow_rack(r0, r1, z0):
    """A grow rack standing out from the wall, in its own frame along +x: posts and a lamp over each of four trays
    (returned first), and the trays with their plants (second)."""
    frame, green = [], []
    frame += [S.box(x, x + 0.04, y, y + 0.04, z0, z0 + 1.9) for x in (r0, r1 - 0.04) for y in (-0.3, 0.26)]
    for k in range(4):
        z = z0 + 0.15 + 0.45 * k
        frame.append(S.box(r0, r1, -0.27, 0.27, z + 0.36, z + 0.38))  # the lamp over this tray
        green.append(S.box(r0 + 0.02, r1 - 0.02, -0.27, 0.27, z, z + 0.05))  # the tray
        for j, x in enumerate(np.arange(r0 + 0.1, r1 - 0.15, 0.22)):  # plants of uneven height
            green.append(S.box(x, x + 0.16, -0.22, 0.22, z + 0.05, z + 0.12 + 0.08 * ((j * 7 + k * 3) % 4) / 3))
    return S.merge(frame), S.merge(green)


def _furnish(kind, z0, wall):
    """The furniture of one deck, in the ship's frame: material -> [(mesh, the space it takes, m3)], people and
    windows. A piece's mass is the space it takes times its material's density, as when it was drawn as a block.

    `wall(z)` is the inside radius of the hull at height z. Every piece is kept inside the hull at its top.
    """
    out, people, windows = {}, [], []

    def add(mat, meshes, each=None):  # each: the space one piece takes; none given, the mesh's own volume
        out.setdefault(mat, []).extend((m, S.volume(m) if each is None else each) for m in meshes)

    def against(mat, n, r_out, depth, width, height, maker, zz=None, arc=None, counted=True):
        a = {} if arc is None else {"arc": arc}
        ms = _around(n, r_out, depth, width, height, z0 if zz is None else zz, maker=maker, **a)
        add(mat, ms, depth * width * height if counted else 0.0)

    def person(r, turn, dz=0.0):  # a 1.8 m figure, kept clear of the hull at head height, facing the axis
        r = min(r, wall(z0 + dz + 1.8) - 0.2)
        return S.place(S.place(_person(), (r, 0.0, z0 + dz), turn_deg=180.0), turn_deg=turn)

    r_low, r_top = wall(z0) - 0.05, wall(z0 + 2.2) - 0.05
    rw = min(r_low, r_top)  # wall radius for a piece 2.2 m tall
    if kind in ("service", "storage", "workshop"):
        mat, depth, width, maker = {
            "service": ("racks", 0.9, 1.05, _rack),
            "storage": ("stores", 1.1, 1.2, _shelves),
            "workshop": ("racks", 0.8, 1.6, _bench),
        }[kind]
        h = 0.9 if kind == "workshop" else 2.0
        against(mat, _fits(rw, depth, width, 0.1), rw, depth, width, h, maker)
    elif kind == "hygiene" and rw - 1.3 > WELL_R + 0.3:
        against("hygiene", 6, rw, 1.3, 1.3, 2.2, _cubicle)
    elif kind == "sleep" and rw - 2.2 > WELL_R + 0.3:
        n, span = 8, 360.0 - 2 * AISLE
        walls = []
        for i in range(n + 1):  # partitions between cabins
            walls.append(S.place(S.box(rw - 2.2, rw, -0.025, 0.025, z0, z0 + 2.2), turn_deg=270 + AISLE + i * span / n))
        half = math.radians(span / n / 2)
        r_f = (rw - 2.2) * math.cos(half)
        y_f = (rw - 2.2) * math.sin(half)
        front = S.merge(  # each cabin's front wall, with a doorway
            [
                S.box(r_f - 0.025, r_f + 0.025, -y_f, -0.36, z0, z0 + 2.2),
                S.box(r_f - 0.025, r_f + 0.025, 0.36, y_f, z0, z0 + 2.2),
                S.box(r_f - 0.025, r_f + 0.025, -0.36, 0.36, z0 + 2.0, z0 + 2.2),
            ]
        )
        walls += [S.place(front, turn_deg=270 + AISLE + (i + 0.5) * span / n) for i in range(n)]
        add("cabins", walls)
        against("cabins", n, rw - 0.05, 0.9, 1.9, 0.25, _bed_frame, z0 + 0.35, counted=False)
        against("bunks", n, rw - 0.05, 0.9, 1.9, 0.25, _bed, z0 + 0.35)
        port = S.place(_disc(0.22, 0.0, 0.03, 32), (R_HULL, 0.0, z0 + 1.4), axis=(1.0, 0.0, 0.0))
        windows += [S.place(port, turn_deg=270 + AISLE + (i + 0.5) * span / n) for i in range(n)]
    elif kind == "galley":
        against("galley", _fits(rw, 0.7, 1.2, 0.15), rw, 0.7, 1.2, 0.95, _counter)
        add("galley", [_disc(2.1, z0 + 0.72, z0 + 0.76, 64, 1.3), _disc(1.65, z0, z0 + 0.72, 64, 1.55)])
        stool = S.merge(
            [
                S.place(_disc(0.18, 0.0, 0.03, 16), (2.45, 0.0, z0)),
                S.tube((2.45, 0.0, z0 + 0.03), (2.45, 0.0, z0 + 0.6), 0.025, None, 8),
                S.place(_disc(0.18, 0.6, 0.66, 16), (2.45, 0.0, z0)),
            ]
        )
        add("galley", [S.place(stool, turn_deg=a) for a in range(15, 360, 30) if not 270 - AISLE < a < 270 + AISLE])
        people.append(person(2.4, 60))
    elif kind in ("communal", "lounge", "observation"):
        r_couch = min(r_low, wall(z0 + 0.8) - 0.05)
        n = min(6, _fits(r_couch, 0.8, 1.8, 0.4))
        against("lounge", n, r_couch, 0.8, 1.8, 0.8, _sofa)
        against("lounge", n, r_couch, 0.8, 1.8, 0.8, _low_table, counted=False)
        people.append(person(2.2, 120))
        if kind != "observation":  # a band of windows on the outboard side, as on the cutaway's communal deck
            pane = S.box(R_HULL, R_HULL + 0.03, -0.35, 0.35, z0 + 0.5, z0 + 2.2)
            spread = 50.0 if kind == "communal" else 30.0
            step = math.degrees(0.82 / R_HULL)
            windows += [S.place(pane, turn_deg=90.0 + a) for a in np.arange(-spread, spread + 1e-9, step)]
    elif kind == "hydroponics":
        span = 360.0 - 2 * AISLE
        if rw - 0.3 > WELL_R + 1.4:
            frame, green = _grow_rack(WELL_R + 0.9, rw - 0.3, z0)
            turns = [270 + AISLE + (i + 0.5) * span / 8 for i in range(8)]
            add("racks", [S.place(frame, turn_deg=a) for a in turns], 0.0)
            add("hydroponics", [S.place(green, turn_deg=a) for a in turns], (rw - 0.3 - WELL_R - 0.9) * 0.6 * 1.9)
        people.append(person(2.6, 0))
    elif kind == "gym":
        treadmill = S.merge(
            [
                S.box(2.2, 3.9, -0.45, 0.45, z0, z0 + 0.2),
                S.box(2.35, 3.8, -0.38, 0.38, z0 + 0.2, z0 + 0.24),  # the belt
                *[S.tube((2.3, y, z0 + 0.2), (2.3, y, z0 + 1.25), 0.03, None, 8) for y in (-0.42, 0.42)],
                S.box(2.2, 2.4, -0.45, 0.45, z0 + 1.15, z0 + 1.35),  # the console
                *[S.tube((2.3, y, z0 + 1.0), (3.1, y, z0 + 1.0), 0.025, None, 8) for y in (-0.42, 0.42)],
            ]
        )
        bike = S.merge(
            [
                S.box(2.6, 3.4, -0.25, 0.25, z0, z0 + 0.06),
                S.place(_disc(0.28, -0.04, 0.04, 24), (2.8, 0.0, z0 + 0.4), axis=(0.0, 1.0, 0.0)),  # the flywheel
                S.tube((3.2, 0.0, z0 + 0.06), (3.25, 0.0, z0 + 0.85), 0.03, None, 8),
                S.box(3.1, 3.4, -0.13, 0.13, z0 + 0.85, z0 + 0.92),  # the saddle
                S.tube((2.7, 0.0, z0 + 0.06), (2.7, 0.0, z0 + 1.1), 0.03, None, 8),
                S.box(2.65, 2.75, -0.25, 0.25, z0 + 1.08, z0 + 1.12),  # the bars
            ]
        )

        def lifter(x0, x1, w, zb, h, i=0):  # a resistance machine: a platform, a frame either side and a bar
            return S.merge(
                [S.box(x0, x1, -w / 2, w / 2, zb, zb + 0.1)]
                + [S.box(x1 - 0.1, x1, y - 0.05, y + 0.05, zb + 0.1, zb + h) for y in (-w / 2 + 0.05, w / 2 - 0.05)]
                + [S.box(x1 - 0.12, x1, -w / 2, w / 2, zb + h - 0.1, zb + h)]
                + [S.tube((x1 - 0.3, -w / 2 + 0.1, zb + 1.2), (x1 - 0.3, w / 2 - 0.1, zb + 1.2), 0.025, None, 8)]
            )

        add("gym", [S.place(treadmill, turn_deg=90)], 1.7 * 0.9 * 0.3)
        add("gym", [S.place(bike, turn_deg=150)], 0.8 * 0.6 * 1.1)
        against("gym", 1, rw, 0.6, 1.6, 1.8, lifter, arc=(10.0, 50.0))
        people.append(person(3.0, 90, 0.24))
    elif kind == "medical":
        bed = S.merge(
            [
                S.box(2.05, 2.85, -0.95, 0.95, z0, z0 + 0.55),
                S.box(2.08, 2.82, -0.92, 0.92, z0 + 0.55, z0 + 0.7),
                S.box(2.15, 2.75, 0.55, 0.88, z0 + 0.7, z0 + 0.8),  # the pillow
                S.tube((3.0, 0.9, z0), (3.0, 0.9, z0 + 1.6), 0.025, None, 8),  # a stand for the monitor
                S.box(2.95, 3.05, 0.6, 1.1, z0 + 1.4, z0 + 1.75),
            ]
        )
        add("medical", [S.place(bed, turn_deg=a) for a in (60, 120)], 0.9 * 2.0 * 0.7)
        against("medical", 3, rw, 0.6, 1.0, 1.9, lambda *a, i=0: _rack(*a[:5], i, rows=3), arc=(180.0, 230.0))
    elif kind == "airlock":
        can = S.merge([_disc(1.0, z0, z0 + 2.2, 48, 0.96), _disc(1.0, z0 + 2.2, z0 + 2.24, 48)])
        add("airlock", [S.place(S.place(can, (rw - 1.05, 0.0, 0.0)), turn_deg=90)])
        add(
            "hatch",
            [S.place(S.place(_disc(0.55, 0.0, 0.04, 32), (R_HULL, 0.0, z0 + 1.1), axis=(1.0, 0.0, 0.0)), turn_deg=90)],
        )
        against("racks", 4, rw, 0.6, 1.0, 2.0, _rack, arc=(150.0, 230.0))
    elif kind == "bridge":
        r_desk = min(r_low, wall(z0 + 1.1) - 0.05)
        n = min(5, _fits(r_desk, 0.6, 0.9, 0.1, 120.0))
        against("consoles", n, r_desk, 0.6, 0.9, 1.1, _desk, arc=(30.0, 150.0))
        against("consoles", n, r_desk - 1.3, 0.5, 0.5, 0.5, _chair, arc=(30.0, 150.0))
        people.append(person(r_desk - 2.3, 90))  # behind the chairs
    return out, people, windows


def _bearing(mesh) -> float:
    """Direction of a mesh's centre from the ship's axis, degrees in [0, 360)."""
    c = S.centroid(mesh)
    return math.degrees(math.atan2(c[1], c[0])) % 360.0


def crew_section(*, barrel_only=False) -> tuple:
    """The two Starships, emptied and fitted out, in a frame with z = 0 at their skirts' bottom edge and Drover's
    axis on z; ship() moves them forward of the power module. With barrel_only, leave the nose and any
    deck without full headroom below the last ring to the caller."""
    ss_parts, ss = SS.ship()
    kept = [p for p in ss_parts if p.group in KEEP_FROM_STARSHIP or p.key == "aft-dome"]
    if barrel_only:
        kept = [p for p in kept if p.key != "nose"]
    drop = ss["z_aft_equator"] - SS.DOME_DEPTH - PAIR_AFT_APEX  # the aft dome moves down this far
    kept = [
        replace(p, places=[(x, y, z - drop, a) for x, y, z, a in p.places]) if p.key == "aft-dome" else p for p in kept
    ]
    hull = [m for p in ss_parts if p.group == "hull" for m in placed(p)]

    def wall(z):  # the hull's inside radius at height z; a plane exactly on a seam between rings is moved off it
        cut = S.slice_radius(hull, z) or S.slice_radius(hull, z + 1e-4)
        return cut[0] if cut else 0.0

    # decks across the axis, every DECK_PITCH from the aft dome's rim up into the nose
    floors = []
    z = ss["z_aft_equator"] - drop + DECK_T
    while min(wall(z), wall(z - DECK_T)) - 0.03 >= MIN_DECK_R:
        if barrel_only and z + DECK_PITCH > SS.Z_NOSE:
            break
        floors.append(z)
        z += DECK_PITCH
    decks = S.merge([_disc(min(wall(z), wall(z - DECK_T)) - 0.03, z - DECK_T, z, S.N_AROUND, WELL_R) for z in floors])
    ladder = _ladder(0.0, 0.0, PAIR_AFT_APEX + 0.1, floors[-1] + 1.0)  # from the hatch in the aft dome's apex
    both = [(0.0, y, 0.0, turn) for _, _, y, turn in PAIR]

    def on_pair(p, mapping=both):  # a Starship part, re-placed once for each ship of the pair
        places = []
        for _, y_s, _, turn in mapping:
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            places += [(c * x - s * y, s * x + c * y + y_s, z, a + turn) for x, y, z, a in p.places]
        label = {
            "ring": "Starship hull rings",
            "nose": "Starship nose cones",
            "aft-dome": "Starship aft domes, lowered into the old engine bays as the pressure hulls' floor",
            "thrusters": "Starship maneuvering thrusters",
        }.get(p.key, f"Starship {p.label}")
        extra = [
            (
                "in Drover",
                "kept from the Starship; engines, heat shield, flaps, propellant and tank walls removed",
                "illustrative",
                "the owner's decision, 2026-12-05: all of the inside is living space",
            )
        ]
        return replace(p, key=f"pair-{p.key}", label=label, group="crew", places=places, claims=list(p.claims) + extra)

    hoop = CABIN_PA * R_HULL / SS.RING_T
    parts = [on_pair(p) for p in kept]
    parts[0].claims.append(
        (
            "carrying cabin pressure",
            f"{hoop / 1e6:.0f} MPa in the 3.97 mm wall, {STEEL_301_ULT / hoop:.0f} times below its ultimate strength",
            "derived",
            f"p r / t at {CABIN_PA / 1e3:.0f} kPa; strength assumed",
        )
    )
    deck_area = sum(math.pi * ((min(wall(z), wall(z - DECK_T)) - 0.03) ** 2 - WELL_R**2) for z in floors)
    parts += [
        Part(
            "pair-decks",
            f"Decks, {len(floors)} in each ship",
            "crew",
            "sandwich panel",
            decks,
            "assumed",
            [
                ("panel", f"{1000 * DECK_T:.0f} mm", "assumed", FIG["deck panel"]["source"]),
                ("spacing", f"{DECK_PITCH} m, floors across the thrust line", "assumed", FIG["deck spacing"]["source"]),
                (
                    "floor area",
                    f"{deck_area:,.0f} m2 in each ship",
                    "derived",
                    "the decks' areas, less the ladder wells",
                ),
                ("ladder well", f"{2 * WELL_R:.0f} m opening in every deck", "assumed", "none"),
            ],
            1000 * DECK_T,
            both,
        ),
        Part(
            "pair-ladders",
            "Ladders through the decks",
            "crew",
            "aluminium 6061",
            ladder,
            "illustrative",
            [
                (
                    "why",
                    "under thrust there is a floor; coasting, the crew float and use it as a handrail",
                    "illustrative",
                    "none",
                )
            ],
            None,
            both,
        ),
    ]
    rooms = {}
    for key, name, y_s, turn in PAIR:
        kinds = (ZONES[key] + ["storage"] * len(floors))[: len(floors)]
        rooms[key] = list(zip(kinds, floors))
        stuff, people, windows = {}, [], []
        doors = [
            (math.degrees(math.atan2(-y_s, sx * node_axis()[0])) - turn) % 360.0 for sx in (1, -1)
        ]  # both nodes' collars
        for deck, (kind, z0) in enumerate(rooms[key]):
            o, pp, ww = _furnish(kind, z0, wall)
            for mat, pieces in o.items():
                if deck in DNODE_DOORS:  # keep the wall clear round a collar from the node
                    pieces = [
                        (m, e)
                        for m, e in pieces
                        if all(abs((_bearing(m) - dr + 180.0) % 360.0 - 180.0) > 28.0 for dr in doors)
                    ]
                stuff.setdefault(mat, []).extend(pieces)
            people += pp
            windows += ww
        place = [(0.0, y_s, 0.0, turn)]
        names = ", ".join(dict.fromkeys(ROOM_NAMES[k] for k, _ in rooms[key]))
        for mat, pieces in stuff.items():
            if not pieces:  # nothing of that kind fitted on any deck
                continue
            material = {"airlock": "aluminium 2219"}.get(mat, mat if mat in MATERIALS else f"outfitting: {mat}")
            tag = "assumed" if mat in ("airlock", "hatch") else "illustrative"
            label = {"hatch": "spacewalk hatch"}.get(mat, mat)
            parts.append(
                Part(
                    f"{key}-{mat}",
                    f"{name}: {label}",
                    "interior",
                    material,
                    S.merge([m for m, _ in pieces]),
                    tag,
                    [
                        (
                            "rooms",
                            names,
                            "illustrative",
                            "laid out after the owner's reference, a 2018 cutaway of SpaceX's Mars ship",
                        ),
                        (
                            "mass",
                            "the space each piece takes up times an assumed density",
                            "assumed",
                            "see the material",
                        ),
                    ],
                    None,
                    place,
                    sum(e for _, e in pieces) * MATERIALS[material][0],
                )
            )
        if windows:
            parts.append(
                Part(
                    f"{key}-windows",
                    f"{name}: windows",
                    "interior",
                    "window glass",
                    S.merge(windows),
                    "illustrative",
                    [
                        (
                            "where",
                            "portholes in the cabins, bands on the outboard side of the communal decks and lounges",
                            "illustrative",
                            "the hull is not cut for them yet",
                        )
                    ],
                    30.0,
                    place,
                )
            )
        if people:
            parts.append(
                Part(
                    f"{key}-people",
                    f"{name}: people, 1.8 m",
                    "interior",
                    "person",
                    S.merge(people),
                    "illustrative",
                    [("why", "for scale", "illustrative", "none")],
                    None,
                    place,
                )
            )
    for key in (
        "ring",
        "nose",
        "aft dome",
        "ring wall",
        "ring height",
        "ring mass, as published",
        "rings",
        "hull radius",
        "ship height",
        "nose cone wall",
        "dome wall",
        "dome depth",
    ):
        if key in SS.FIG:
            FIG[f"Starship: {key}"] = SS.FIG[key]
    return parts, dict(
        floors=floors,
        rooms=rooms,
        length=SS.Z_NOSE if barrel_only else ss["length_m"],
        aft_apex=PAIR_AFT_APEX,
        deck_area=deck_area,
        hoop=hoop,
    )


# --- the service compartment: batteries and supplies inside the power module's frame, a compartment the crew walk through ---
SERVICE_LEN = fig(
    "service compartment span",
    27.0,
    "m",
    "assumed",
    "the owner's ask, 2026-12-06: half as long again as the first 18 m; its apexes are 1 m in from the span's ends",
)
SVC_APEX = 1.0  # from the span's ends to the compartment's apexes
BATTERY_KWH = fig(
    "station battery energy",
    15.0,
    "kWh",
    "summary",
    "NASA presentation on the space station's lithium-ion batteries: ~15 kWh each (search summary)",
)
BATTERY_KG = fig(
    "station battery mass",
    250.0,
    "kg",
    "summary",
    "JAXA: each battery unit weighs 250 kg; a NASA document lists 197 kg (search summary)",
)
BATTERY_DOD = fig("battery depth of discharge", 0.8, "", "assumed", "none")
BURN_S = fig(
    "longest burn the batteries carry the ship through",
    349 * 60.0,
    "s",
    "derived",
    f"{FLEET}: Drover's job A departure burn, 349 min at the fleet's 1,000 t; longer at its present mass",
)
SUPPLY_DAYS = fig(
    "supplies carried",
    365.0,
    "days",
    "assumed",
    "covers the fleet design's 313-day Mars-to-Ceres leg with 52 days spare",
)
SUPPLY_RHO = fig("packed supplies density", 400.0, "kg/m3", "assumed", "none")
BATTERY_BOX = (1.0, 0.9, 0.6)  # radial, across, along the ship [m], assumed
BCDU_W = fig(
    "charge-discharge unit rating",
    6.6e3,
    "W",
    "summary",
    "Wikipedia, 'Electrical system of the International Space Station': each battery charge-discharge unit supplies up "
    "to 6.6 kW (search summary)",
)
BCDU_KG = fig(
    "charge-discharge unit mass",
    100.0,
    "kg",
    "summary",
    "a mirror of the same article: 24 units on the station, 100 kg each (search summary)",
)
BCDU_BOX = (0.7, 0.8, 0.5)  # radial, across, along [m], assumed
EQUIP_DECK_T = 0.05
EQUIP_R = (1.0, 5.3)  # the decks run from clear of the crew tunnel to just inside the frame
CMG_N = 4
CMG_WHEEL_KG = fig(
    "gyroscope flywheel mass",
    98.0,
    "kg",
    "summary",
    "the space station's control moment gyroscopes: a 98 kg flywheel at 6,600 rpm (NASA paper and Wikimedia, search summary)",
)
CMG_H = fig(
    "gyroscope momentum",
    4760.0,
    "N m s",
    "summary",
    "NASA lessons-learned paper: the station's four double-gimbal gyroscopes hold 4,760 N m s each (search summary)",
)
CMG_KG = fig(
    "gyroscope mass",
    300.0,
    "kg",
    "assumed",
    "the 98 kg flywheel with its gimbals, motors and case; the station's figure was not found",
)
CMG_CASE_R = 0.55  # the case drawn round each, assumed
O2_DAYS = fig("oxygen kept in tanks", 30.0, "days", "assumed", "breathing for the whole crew if the oxygen plant fails")
O2_KG_DAY = fig(
    "oxygen a person breathes",
    0.84,
    "kg/day",
    "assumed",
    "about the figure NASA's life-support baseline uses, recalled",
)
N2_KG = fig("nitrogen kept in tanks", 400.0, "kg", "assumed", "to top up the air the cabins leak")
GAS_PER_TANK_KG = fig(
    "gas carried per kg of tank",
    0.7,
    "",
    "summary",
    "a 2015 NASA life-support paper on the station's oxygen recharge tanks: about 0.7 kg of oxygen per kg of tank (search summary)",
)
GAS_RHO = {"oxygen": 480.0, "nitrogen": 380.0}  # kg/m3 at about 41 MPa (6,000 psi), assumed
PUMP_KG = fig(
    "coolant pump module mass",
    354.0,
    "kg",
    "summary",
    "Wikipedia, 'Orbital replacement unit': the station's pump module, 780 lb (search summary)",
)
AMMONIA_KG = fig(
    "ammonia tank assembly mass",
    772.0,
    "kg",
    "summary",
    "the same list: the station's ammonia tank assembly, 1,702 lb (search summary)",
)
SUN_PRESSURE = fig(
    "sunlight pressure at 1 AU", 4.56e-6, "N/m2", "assumed", "the textbook value for a black surface, recalled"
)
MATERIALS.update(
    {
        "packed supplies": (SUPPLY_RHO, "#c9a46a", "assumed: food, water and spares, packed"),
        "gas tank": (1600.0, "#d7dde4", "assumed: a carbon-wound pressure tank; its mass is set from the gas it holds"),
        "battery": (
            BATTERY_KG / (BATTERY_BOX[0] * BATTERY_BOX[1] * BATTERY_BOX[2]),
            "#2d3440",
            "a station battery unit's mass over the box drawn for it",
        ),
    }
)


def _octa_truss(L, rt, stations):
    """An open eight-sided truss from z = 0 to L round the axis: longerons at radius rt, a ring at every station and
    crossed braces in every bay."""
    corner = lambda k, z: (rt * math.cos(math.radians(22.5 + 45 * k)), rt * math.sin(math.radians(22.5 + 45 * k)), z)  # noqa: E731
    tubes = [(corner(k, 0.0), corner(k, L)) for k in range(8)]
    tubes += [(corner(k, z), corner(k + 1, z)) for z in stations for k in range(8)]
    tubes += [
        (corner(k + a, z0), corner(k + 1 - a, z1))
        for z0, z1 in zip(stations, stations[1:])
        for k in range(8)
        for a in (0, 1)
    ]
    return S.merge([S.tube(a, b, STRUT_R, STRUT_WALL, 12) for a, b in tubes])


def power_module() -> tuple:
    """The power module in its own frame (z = 0 at its aft ring): a wide open truss that carries both rings of solar
    wings, joined at each end to a ring the size of the hull; the service compartment, its batteries and two decks of
    equipment ride inside it, and the crew tunnel runs through its middle."""
    rt, rn = PWR_R, R_HULL - 0.1  # the wide frame's longerons, and the hull-sized end rings
    stations = np.arange(0.0, PWR_LEN + 1e-9, PWR_BAY)
    truss = _octa_truss(PWR_LEN, rt, stations)
    corner = lambda r, k, z: (r * math.cos(math.radians(22.5 + 45 * k)), r * math.sin(math.radians(22.5 + 45 * k)), z)  # noqa: E731
    ends = []
    for z, z_in in ((0.0, PWR_BAY), (PWR_LEN, PWR_LEN - PWR_BAY)):
        ends += [(corner(rn, k, z), corner(rn, k + 1, z)) for k in range(8)]  # the narrow ring
        ends += [(corner(rn, k, z), corner(rt, k, z)) for k in range(8)]  # spokes out to the wide frame
        ends += [(corner(rn, k, z), corner(rt, k, z_in)) for k in range(8)]  # and braces to its next ring
    adapters = S.merge([S.tube(a, b, STRUT_R, STRUT_WALL, 12) for a, b in ends])
    parts = [
        Part(
            "pwr-truss",
            "Power module frame",
            "power",
            "aluminium-lithium 2195",
            truss,
            "illustrative",
            [
                (
                    "frame",
                    f"eight longerons {2 * PWR_R:.0f} m across, rings every {PWR_BAY} m and crossed braces, {PWR_LEN:.0f} m long",
                    "illustrative",
                    "the owner's asks, 2026-12-06: long and wide enough to carry both rings of wings, and the compartment "
                    "between two equipment decks",
                ),
                ("tube", f"{2000 * STRUT_R:.0f} mm across, {1000 * STRUT_WALL:.0f} mm wall", "assumed", "none"),
            ],
            1000 * STRUT_WALL,
        ),
        Part(
            "pwr-adapters",
            "Power module end rings and spokes",
            "power",
            "aluminium-lithium 2195",
            adapters,
            "illustrative",
            [
                (
                    "role",
                    "join the wide frame to the last tank's skirt behind and the haven's struts ahead",
                    "illustrative",
                    "none",
                )
            ],
            1000 * STRUT_WALL,
        ),
    ]
    return parts, dict(length=PWR_LEN)


def service() -> tuple:
    """The service compartment in the power module's frame (z = 0 at its aft ring), from the aft equipment deck's
    ring forward: a pressurised compartment the crew
    walk through, a year's supplies on racks inside it, batteries on rails outside it with portholes to check them
    through, and the units that charge and discharge them outboard of the rails."""
    L = SERVICE_LEN
    r_t = 0.6  # tunnel radius at both ends
    z_b0, z_b1 = SVC_APEX + NODE_END_H, L - SVC_APEX - NODE_END_H
    curve = S.ellipse_dome(NODE_R, NODE_END_H, z_b0, False) + S.ellipse_dome(
        NODE_R, NODE_END_H, z_b1, True, r_hole=r_t + SHELL_T
    )
    shell = S.revolve(S.wall(curve, SHELL_T))
    # supplies: rings of racks against the wall, a ladder up the middle
    supplies_kg = CREW * CONSUMABLES_KG / 6 * SUPPLY_DAYS / 365
    r_in = NODE_R - SHELL_T - 0.03
    per_ring = _fits(r_in, 0.85, 1.0, 0.1, 360.0)
    rack_z = np.arange(z_b0 + 0.1, z_b1 - 1.8, 2.0)
    racks = [m for z in rack_z for m in _around(per_ring, r_in, 0.85, 1.0, 1.8, z, arc=(0.0, 360.0))]
    rack_m3 = len(racks) * S.volume(racks[0])
    rungs = [S.box(-0.22, 0.22, -0.015, 0.015, z, z + 0.03) for z in np.arange(z_b0, z_b1, 0.3)]
    ladder = S.merge([S.tube((x, 0.0, z_b0), (x, 0.0, z_b1), 0.025, None, 8) for x in (-0.24, 0.24)] + rungs)
    # batteries: enough to carry the ship's whole load through the longest burn, while the arrays are rolled up
    energy_kwh = POWER_NEED_W * BURN_S / 3.6e6
    n_batt = math.ceil(energy_kwh / BATTERY_DOD / BATTERY_KWH)
    per_col = math.ceil(n_batt / 8)
    pitch = (z_b1 - z_b0) / per_col
    br, bw, bh = BATTERY_BOX
    r0 = NODE_R + 0.35
    cells, rails, ports = [], [], []
    for k in range(8):
        turn = 45.0 * k
        count = min(per_col, n_batt - k * per_col)
        cells += [
            S.place(S.box(r0, r0 + br, -bw / 2, bw / 2, z_b0 + i * pitch, z_b0 + i * pitch + bh), turn_deg=turn)
            for i in range(max(count, 0))
        ]
        rails.append(
            S.place(S.tube((r0 + br + 0.06, 0.0, z_b0), (r0 + br + 0.06, 0.0, z_b1), 0.06, 0.003, 12), turn_deg=turn)
        )
        port = S.place(_disc(0.2, 0.0, 0.03, 24), (NODE_R, 0.0, 0.0), axis=(1.0, 0.0, 0.0))
        ports += [S.place(port, (0.0, 0.0, z), turn_deg=turn) for z in np.linspace(z_b0 + 1.5, z_b1 - 1.5, 3)]
    # charge-discharge units: enough to carry the whole load, the same number outboard of every column of batteries
    n_bcdu_need = math.ceil(POWER_NEED_W / BCDU_W)
    per_bcdu = math.ceil(n_bcdu_need / 8)
    cr, cw, ch = BCDU_BOX
    r_c = r0 + br + 0.06 + 0.06 + 0.02  # just outboard of the rail
    bcdus = [
        S.place(S.box(r_c, r_c + cr, -cw / 2, cw / 2, z, z + ch), turn_deg=45.0 * k)
        for k in range(8)
        for z in z_b0 + (np.arange(per_bcdu) + 0.5) * (z_b1 - z_b0) / per_bcdu - ch / 2
    ]
    need = sizing.hoop_wall_m(CABIN_PA, NODE_R, ALLOY_2219_ULT, CABIN_FACTOR)
    parts = [
        Part(
            "svc-compartment",
            "Service compartment pressure shell",
            "service",
            "aluminium 2219",
            shell,
            "summary",
            [
                (
                    "size",
                    f"{2 * NODE_R} m across, {z_b1 - z_b0 + 2 * NODE_END_H:.1f} m long, as wide as the station's Harmony node",
                    "summary",
                    FIG["service compartment radius"]["source"],
                ),
                (
                    "wall",
                    f"{1000 * SHELL_T:.0f} mm; cabin pressure needs {1000 * need:.1f} mm",
                    "derived",
                    FIG["pressure shell"]["source"],
                ),
                (
                    "why",
                    "the crew climb down into it from the safe haven to fetch supplies and check the batteries",
                    "illustrative",
                    "the owner's layout, 2026-12-06",
                ),
            ],
            1000 * SHELL_T,
        ),
        Part(
            "svc-supplies",
            f"Supplies for {CREW}, a year",
            "service",
            "packed supplies",
            S.merge(racks),
            "derived",
            [
                (
                    "mass",
                    f"{supplies_kg / 1e3:.1f} t",
                    "derived",
                    f"{CONSUMABLES_KG / 6 / 1e3:.3f} t a person a year x {CREW} x {SUPPLY_DAYS:.0f} days "
                    f"({FIG['crew consumables, six crew for a year']['source']})",
                ),
                (
                    "racks",
                    f"{len(racks)}, {rack_m3:.0f} m3; full at {SUPPLY_RHO:.0f} kg/m3 they would hold {rack_m3 * SUPPLY_RHO / 1e3:.0f} t",
                    "assumed",
                    FIG["packed supplies density"]["source"],
                ),
                ("not counted", "what the hydroponics grow", "illustrative", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            supplies_kg,
        ),
        Part(
            "svc-batteries",
            f"Batteries, {n_batt} units",
            "service",
            "battery",
            S.merge(cells),
            "derived",
            [
                (
                    "why",
                    "the arrays roll up for every burn, so the batteries carry the ship's whole load through it",
                    "derived",
                    "the arrays' shadow check",
                ),
                (
                    "energy",
                    f"{energy_kwh:,.0f} kWh: {POWER_NEED_W / 1e3:.0f} kW for {BURN_S / 60:.0f} min",
                    "derived",
                    FIG["longest burn the batteries carry the ship through"]["source"],
                ),
                (
                    "units",
                    f"{n_batt} of {BATTERY_KWH:.0f} kWh, used to {100 * BATTERY_DOD:.0f}%",
                    "summary",
                    FIG["station battery energy"]["source"],
                ),
                (
                    "mass",
                    f"{BATTERY_KG:.0f} kg each, {n_batt * BATTERY_KG / 1e3:.1f} t",
                    "summary",
                    FIG["station battery mass"]["source"],
                ),
                ("box drawn", f"{br} by {bw} by {bh} m", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            n_batt * BATTERY_KG,
        ),
        Part(
            "svc-bcdus",
            f"Battery charge-discharge units, {len(bcdus)}",
            "service",
            "machinery",
            S.merge(bcdus),
            "summary",
            [
                (
                    "count",
                    f"{n_bcdu_need} carry {POWER_NEED_W / 1e3:.0f} kW at {BCDU_W / 1e3:.1f} kW each; {len(bcdus)} fitted, "
                    f"{per_bcdu} beside each column of batteries",
                    "derived",
                    FIG["charge-discharge unit rating"]["source"],
                ),
                ("mass", f"{BCDU_KG:.0f} kg each", "summary", FIG["charge-discharge unit mass"]["source"]),
                ("box drawn", f"{cr} by {cw} by {ch} m", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            len(bcdus) * BCDU_KG,
        ),
        Part(
            "svc-rails",
            "Battery rails",
            "service",
            "aluminium 6061",
            S.merge(rails),
            "illustrative",
            [("size", "a 120 mm tube, 3 mm wall, one per column", "illustrative", "none")],
            3.0,
        ),
        Part(
            "svc-ladder",
            "Service compartment ladder",
            "service",
            "aluminium 6061",
            ladder,
            "illustrative",
            [("why", "under thrust the compartment is a shaft; coasting, a handrail", "illustrative", "none")],
        ),
        Part(
            "svc-portholes",
            "Service compartment portholes",
            "service",
            "window glass",
            S.merge(ports),
            "illustrative",
            [("why", "to check the batteries from inside", "illustrative", "the hull is not cut for them yet")],
            30.0,
        ),
    ]
    z0 = PWR_BAY  # the aft equipment deck's ring
    for p in parts:
        p.places = [(x, y, z + z0, a) for x, y, z, a in p.places]
    return parts, dict(
        z0=z0,
        length=L,
        apex_fwd=z0 + L - SVC_APEX,
        n_batt=n_batt,
        n_bcdu=len(bcdus),
        energy_kwh=energy_kwh,
        supplies_kg=supplies_kg,
        rack_kg=rack_m3 * SUPPLY_RHO,
    )


def _ball(r, n=32):
    """A solid sphere of radius r round the origin."""
    return S.revolve([(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0.0, math.pi, 17)], n)


def equipment() -> tuple:
    """The equipment in the power module's frame, in the module's own frame (z = 0 at its aft ring): a deck across the
    frame at each end of the service compartment, on its first and last inner rings; the gyroscopes, the coolant pump
    and ammonia tank, and spares on the aft deck; oxygen and nitrogen tanks on the forward one."""
    za, zb = (z + EQUIP_DECK_T / 2 for z in (PWR_BAY, PWR_LEN - PWR_BAY))  # the decks' top faces
    polar = lambda r, a, z: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), z)  # noqa: E731
    decks = S.merge([_disc(EQUIP_R[1], z - EQUIP_DECK_T, z, 64, EQUIP_R[0]) for z in (za, zb)])
    corner = PWR_R - STRUT_R  # brackets out to the frame's longerons
    brackets = S.merge(
        [
            S.tube(
                polar(EQUIP_R[1] - 0.05, a, z - EQUIP_DECK_T / 2),
                polar(corner, a, z - EQUIP_DECK_T / 2),
                0.04,
                0.003,
                8,
            )
            for z in (za, zb)
            for a in 22.5 + 45.0 * np.arange(8)
        ]
    )
    # the aft deck: four gyroscopes, the coolant pump, the ammonia tank and two pallets of spares
    gyros = [
        S.merge(
            [
                S.place(_disc(0.42, 0.0, 0.14, 32, 0.32), polar(3.2, a, za)),
                S.place(_ball(CMG_CASE_R), polar(3.2, a, za + 0.14 + CMG_CASE_R)),
            ]
        )
        for a in (0.0, 90.0, 180.0, 270.0)
    ]
    pump = S.place(
        S.merge([S.box(2.3, 4.0, -0.55, 0.55, 0.0, 0.9), S.box(2.5, 3.0, -0.3, 0.3, 0.9, 1.2)]),
        (0.0, 0.0, za),
        turn_deg=45.0,
    )
    ammonia = S.place(
        S.merge(
            [S.box(2.3, 4.1, -1.0, 1.0, 0.0, 0.08)]
            + [S.place(_disc(0.42, 0.08, 1.6, 32), (3.2, y, 0.0)) for y in (-0.5, 0.5)]
        ),
        (0.0, 0.0, za),
        turn_deg=225.0,
    )
    spare_boxes = [(1.0, 0.9, 0.6), (1.0, 0.9, 0.6), (0.7, 0.8, 0.5), (0.7, 0.8, 0.5), (1.2, 1.0, 0.9)]
    spares = []
    for a in (135.0, 315.0):
        pallet = [S.box(2.2, 4.2, -0.8, 0.8, 0.0, 0.08)]
        x = 2.3
        for dr, dw, dh in spare_boxes[:3] if a == 135.0 else spare_boxes[3:]:
            pallet.append(S.box(x, x + dr * 0.6, -dw / 2, dw / 2, 0.08, 0.08 + dh))
            x += dr * 0.6 + 0.05
        spares.append(S.place(S.merge(pallet), (0.0, 0.0, za), turn_deg=a))
    spares_kg = 2 * BATTERY_KG + 2 * BCDU_KG + CMG_KG + PUMP_KG
    # the forward deck: oxygen in eight tanks round the outside, nitrogen in four nearer the tunnel
    o2_kg = CREW * O2_KG_DAY * O2_DAYS
    tanks = {}
    for gas, kg, n, r, a0 in (("oxygen", o2_kg, 8, 4.25, 22.5), ("nitrogen", N2_KG, 4, 2.3, 45.0)):
        r_in = (3 * kg / n / GAS_RHO[gas] / (4 * math.pi)) ** (1 / 3)
        r_out = 1.04 * r_in
        tanks[gas] = dict(
            kg=kg,
            n=n,
            r=r_out,
            mesh=S.merge(
                [
                    S.merge(
                        [
                            S.place(_disc(0.6 * r_out, 0.0, 0.12, 24, 0.5 * r_out), polar(r, a, zb)),
                            S.place(_ball(r_out, 24), polar(r, a, zb + 0.12 + r_out)),
                        ]
                    )
                    for a in a0 + 360.0 / n * np.arange(n)
                ]
            ),
        )
    gas_claims = lambda gas: [  # noqa: E731
        (
            "carried",
            f"{tanks[gas]['kg']:.0f} kg in {tanks[gas]['n']} tanks",
            "assumed",
            FIG["oxygen kept in tanks" if gas == "oxygen" else "nitrogen kept in tanks"]["source"],
        ),
        (
            "tanks",
            f"{tanks[gas]['kg'] / GAS_PER_TANK_KG:.0f} kg of tank for it",
            "summary",
            FIG["gas carried per kg of tank"]["source"],
        ),
        ("size", f"{2 * tanks[gas]['r']:.2f} m spheres at about 41 MPa", "assumed", "none"),
    ]
    parts = [
        Part(
            "equip-decks",
            "Equipment decks, two",
            "service",
            "sandwich panel",
            decks,
            "assumed",
            [
                (
                    "place",
                    f"across the power module's frame on its first and last inner rings, {PWR_LEN - 2 * PWR_BAY:.0f} m apart, "
                    "one at each end of the compartment",
                    "illustrative",
                    "the owner's asks, 2026-12-06: use the room left inside the frame; a deck at each end",
                ),
                (
                    "size",
                    f"{2 * EQUIP_R[1]:.1f} m across, a {2 * EQUIP_R[0]:.0f} m hole for the crew tunnel, {1000 * EQUIP_DECK_T:.0f} mm thick",
                    "assumed",
                    "none",
                ),
                ("down", "aft, toward the engines, while they burn", "illustrative", "none"),
            ],
            1000 * EQUIP_DECK_T,
        ),
        Part(
            "equip-brackets",
            "Equipment deck brackets",
            "service",
            "aluminium 7075",
            brackets,
            "illustrative",
            [("job", "tie each deck to the frame's eight longerons", "illustrative", "none")],
            3.0,
        ),
        Part(
            "equip-gyros",
            f"Control moment gyroscopes, {CMG_N}",
            "service",
            "machinery",
            S.merge(gyros),
            "summary",
            [
                (
                    "job",
                    "turn and hold the ship without burning propellant, as four do on the space station",
                    "illustrative",
                    "none",
                ),
                (
                    "flywheel",
                    f"{CMG_WHEEL_KG:.0f} kg at 6,600 rpm",
                    "summary",
                    FIG["gyroscope flywheel mass"]["source"],
                ),
                (
                    "momentum",
                    f"{CMG_H:,.0f} N m s each, {CMG_N * CMG_H:,.0f} in all",
                    "summary",
                    FIG["gyroscope momentum"]["source"],
                ),
                ("mass", f"{CMG_KG:.0f} kg each", "assumed", FIG["gyroscope mass"]["source"]),
                ("case drawn", f"a {2 * CMG_CASE_R:.1f} m sphere", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            CMG_N * CMG_KG,
        ),
        Part(
            "equip-pump",
            "Coolant pump module",
            "service",
            "machinery",
            pump,
            "summary",
            [
                (
                    "job",
                    "pumps ammonia through the batteries' and charge units' cold plates, as the station's loops do",
                    "illustrative",
                    "none",
                ),
                ("mass", f"{PUMP_KG:.0f} kg", "summary", FIG["coolant pump module mass"]["source"]),
                ("radiators", "not modelled yet: the heat has nowhere to go", "illustrative", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            PUMP_KG,
        ),
        Part(
            "equip-ammonia",
            "Ammonia tank assembly",
            "service",
            "machinery",
            ammonia,
            "summary",
            [
                ("job", "holds the coolant loop's reserve of ammonia", "illustrative", "none"),
                ("mass", f"{AMMONIA_KG:.0f} kg, filled", "summary", FIG["ammonia tank assembly mass"]["source"]),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            AMMONIA_KG,
        ),
        Part(
            "equip-spares",
            "Spares, two pallets",
            "service",
            "machinery",
            S.merge(spares),
            "assumed",
            [
                (
                    "holds",
                    "two batteries, two charge-discharge units, a gyroscope and a pump module",
                    "assumed",
                    "nothing can be resupplied past Mars",
                ),
                ("mass", f"{spares_kg:.0f} kg, the units' own masses", "derived", "the figures above"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            spares_kg,
        ),
        Part(
            "equip-oxygen",
            "Oxygen tanks, eight",
            "service",
            "gas tank",
            tanks["oxygen"]["mesh"],
            "assumed",
            gas_claims("oxygen")
            + [
                (
                    "why",
                    f"{O2_KG_DAY} kg a person a day for {O2_DAYS:.0f} days",
                    "assumed",
                    FIG["oxygen a person breathes"]["source"],
                )
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            o2_kg * (1 + 1 / GAS_PER_TANK_KG),
        ),
        Part(
            "equip-nitrogen",
            "Nitrogen tanks, four",
            "service",
            "gas tank",
            tanks["nitrogen"]["mesh"],
            "assumed",
            gas_claims("nitrogen"),
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            N2_KG * (1 + 1 / GAS_PER_TANK_KG),
        ),
    ]
    return parts, dict(decks=(za, zb), o2_kg=o2_kg, spares_kg=spares_kg, momentum=CMG_N * CMG_H)


# --- the docking module behind the Starships, the safe haven between them, and the crew tubes ---
TUBE_R = 0.6  # inside radius of the service tunnel, the tubes up into the ships and the haven's collars
TUBE_DZ = 1.25  # a tube's axis above its deck's floor
BETWEEN_R = fig(
    "tubes between the ships, inside radius",
    1.0,
    "m",
    "assumed",
    "the owner asked for thicker tubes, 2026-12-06; they were 0.6 m",
)
HDPE_T = fig(
    "radiation layer on the tubes between the ships",
    0.15,
    "m",
    "assumed",
    "14 g/cm2 of polyethylene, doubled at the owner's ask; the safe haven has 20 g/cm2 of water",
)
CAGE_R, CAGE_WALL = 0.05, 0.003  # the lighter tube of the cages round the crew tubes and the haven
HATCH_R = fig(
    "crew hatch passage radius",
    0.6,
    "m",
    "assumed",
    "a 1.2 m round hatch, between the docking standard's 0.8 m passage and the station's 1.27 m berthing hatch",
)
HATCH_RIM = (0.05, 0.10)  # a hatch frame's width outside the passage, and its reach either side of the wall
HATCH_DOOR_T = 0.03  # the door's plate
HOLES: dict = {}  # part key -> openings the viewer cuts through it, [x0, y0, z0, x1, y1, z1, r] in Drover's frame


def _orient(mesh, origin, z_axis, y_axis):
    """Turn a mesh so its own +z lies along z_axis and its +y as near y_axis as that allows, then move it to origin."""
    z = np.asarray(z_axis, float) / np.linalg.norm(z_axis)
    y = np.asarray(y_axis, float) - np.dot(y_axis, z) * z
    y /= np.linalg.norm(y)
    V, F = mesh
    return V @ np.array([np.cross(y, z), y, z]) + np.asarray(origin, float), F


def _hatch(at, into, hinge, open_deg=90.0):
    """A round pressure hatch in a wall at `at`: a frame round the passage that covers the wall's cut edge on both
    sides, and a door hinged along `hinge` at the passage's edge, swung `open_deg` into the room `into` points to.
    Returns the frame and the door."""
    r, (w, h) = HATCH_R, HATCH_RIM
    face = h + HATCH_DOOR_T
    door = S.merge(
        [
            _disc(r + 0.04, h, face, 48),
            _disc(0.08, face, face + 0.06, 24),  # the hub of its latch handle
            S.box(-0.3, 0.3, -0.025, 0.025, face + 0.06, face + 0.1),  # and the handle
            S.box(r + w - 0.08, r + w + 0.02, -0.2, 0.2, h - 0.02, face),  # the hinge arm
        ]
    )
    V, F = door
    a = math.radians(open_deg)
    x, z = V[:, 0] - (r + w), V[:, 2] - h  # about the hinge line, along the door's own y at the frame's edge
    V = np.column_stack([x * math.cos(a) + z * math.sin(a) + r + w, V[:, 1], -x * math.sin(a) + z * math.cos(a) + h])
    return _orient(_disc(r + w, -h, h, 48, r), at, into, hinge), _orient((V, F), at, into, hinge)


NODE_FRAME_OUT = 1.2  # the node frame's outboard face, this far beyond the node's bumper
HUB_R = 0.16  # the hub at each of the node frame's joints
FRAME_KEYS = (  # the parts drawn as anodised tube and fittings
    "node-frame",
    "node-fittings",
    "haven-frame",
    "pwr-truss",
    "pwr-adapters",
    "pair-mount",
    "tube-cages",
    "truss",
    "truss-ring",
)
NODE_NOSE_TOP = fig(
    "highest the docking node frame may stand",
    35.4,
    "m",
    "assumed",
    "up the Starships from their skirts: the two thrusters in each valley fire across it 1 m higher; the ridge is kept "
    "under this, and the plates fall away from it faster than the thrusters' plumes spread",
)
ARMOR_SLOPE = fig(
    "docking node armor slope",
    35.0,
    "deg",
    "assumed",
    "each face's tilt back from square-on to the ship's axis: the owner asked for a V, 2026-12-07; the angle is our choice",
)
ARMOR_T = fig(
    "docking node armor plate",
    0.006,
    "m",
    "assumed",
    "a Whipple bumper breaks up a particle about four times its own thickness (a rule of thumb, recalled): about "
    "2.5 cm of aluminium",
)
ARMOR_GAP = 0.1  # from the stuffed blanket up to the armor plate over it
SENSORS = {  # the node's forward bay, one set in each node: (what it does, mass [kg]), all assumed
    "debris radar": ("a flat phased array under a radome, watching ahead for debris", 120.0),
    "telescope": ("optical and infrared, for navigation fixes and tracking what the radar finds", 60.0),
    "lidar": ("ranges and shapes anything close ahead", 25.0),
    "particle telescope": ("counts and sorts the charged particles coming in: the solar storm warning", 10.0),
    "neutron spectrometer": ("measures the neutrons the ship's own structure gives off under cosmic rays", 15.0),
    "electronics": ("two boxes that run the bay and send its data inboard", 80.0),
    "cameras": ("two on top of the armor, to watch the dock and the approach", 10.0),
    "dust detectors": ("two impact panels on top of the armor, counting dust hits", 6.0),
    "magnetometer": ("on a 3 m boom outboard, away from the ship's own fields", 15.0),
}
MATERIALS.update(
    {
        "radome": (1850.0, "#ece6d8", "assumed: glass-fibre laminate that radar sees through"),
        "armor plate": (2700.0, "#a9b1bb", "aluminium 6061 (handbook value, recalled), drawn darker than the bumpers"),
    }
)


def _plate(points, t, out=None):
    """A flat plate t thick on the convex polygon `points` (3D, in order), grown on the side `out` points to."""
    P = np.asarray(points, float)
    n = np.cross(P[1] - P[0], P[2] - P[0])
    n /= np.linalg.norm(n)
    if out is not None and np.dot(n, out) < 0:
        P, n = P[::-1].copy(), -n
    k = len(P)
    V = np.vstack([P, P + t * n])
    F = [(k, k + i, k + i + 1) for i in range(1, k - 1)] + [(0, i + 1, i) for i in range(1, k - 1)]
    F += [f for i in range(k) for f in ((i, (i + 1) % k, k + (i + 1) % k), (i, k + (i + 1) % k, k + i))]
    return V, np.array(F)


def _clip(poly, n, d):
    """The part of a convex polygon in the plane (x, y) where n . q >= d."""
    out = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        fa, fb = n[0] * a[0] + n[1] * a[1] - d, n[0] * b[0] + n[1] * b[1] - d
        if fa >= 0:
            out.append(a)
        if (fa >= 0) != (fb >= 0):
            s = fa / (fa - fb)
            out.append((a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])))
    return out


def _clip_x(poly, x0, x1):
    """The part of a convex polygon in the plane (x, y) between x0 and x1."""
    return _clip(_clip(poly, (1.0, 0.0), x0), (-1.0, 0.0), -x1)


def _ladder(x, y, z0, z1):
    """A ladder up z at (x, y): two rails 0.48 m apart along x and a rung every 0.3 m, as the Starships' own."""
    rails = [S.tube((x + dx, y, z0), (x + dx, y, z1), 0.025, None, 8) for dx in (-0.24, 0.24)]
    rungs = [S.box(x - 0.22, x + 0.22, y - 0.015, y + 0.015, z, z + 0.03) for z in np.arange(z0 + 0.3, z1 - 0.1, 0.3)]
    return S.merge(rails + rungs)


HAVEN_R = fig(
    "safe haven inside radius",
    2.4,
    "m",
    "assumed",
    "widened at the owner's ask, 2026-12-06, to hold water and supplies; as the docking gallery it was 1.5 m",
)
HAVEN_HALF = fig("safe haven half length", 12.0, "m", "assumed", "1.5 m past each Starship's outer side")
SHELTER_HALF = fig(
    "shelter half length inside the haven",
    5.0,
    "m",
    "assumed",
    "water walls round the haven's middle 10 m, room for the crew",
)
HAVEN_FLOOR = 1.0  # the haven's floor, this far aft of its axis: aft is down under thrust
DOOR_R = 0.65  # the doors through the shelter's end walls
HAVEN_RESERVE_DAYS = fig(
    "supplies kept in the safe haven",
    90.0,
    "days",
    "assumed",
    "a reserve the crew could live on if both Starships were lost; the year's supplies are in the service compartment",
)
FRAME_STATIONS = (1.5, 4.5, 7.5, 10.5, 12.0)  # frame stations either side of the centre line; the tunnels pass mid-bay
AFT_GAP, FWD_GAP = 1.2, 1.5  # from the power module's ring to the haven's frame, and from the frame to the Starships
DNODE_R = fig("docking node inside radius", 2.0, "m", "assumed", "the module the owner sketched between the ships")
DNODE_DECKS = (7, 8, 9, 10, 11)  # the Starship decks its levels line up with: five since the owner's ask, 2026-12-07
DNODE_DOORS = (8, 10)  # the decks where both ships open into it, clear of the sleeping cabins on deck 7
DNODE_DOME = 0.6  # depth of its end domes
DNODE_CLEAR = 0.15  # between its bumper and each hull
PWR_LEN = fig(
    "power module length",
    35.0,
    "m",
    "assumed",
    "the owner's ask: long enough for both rings of wings, and for the service compartment between an equipment deck "
    "at each end",
)
PWR_R = fig(
    "power module frame radius", 6.0, "m", "assumed", "widened past the hull at the owner's ask, to carry the wings"
)
PWR_BAY = 3.5  # its truss's bay length
TELE_SEGS = (0.80, 0.74, 0.68)  # outer radius of each telescoping section of a node's docking tube, outermost first
TELE_LEN = fig("docking tube section length", 2.8, "m", "assumed", "three sections that nest inside one another")
TELE_OVERLAP = 0.3  # each extended section still overlaps the one before, where the seals are
TELE_WALL = fig("docking tube wall", 0.006, "m", "assumed", "stiffer than the 4 mm pressure shell, for sliding seals")
HGA_D = fig(
    "high-gain dish diameter",
    3.0,
    "m",
    "summary",
    "the Mars Reconnaissance Orbiter's high-gain dish, 3 m (JPL mission page, search summary)",
)
HGA_FD = 0.4  # its focal length over its diameter
LASER_D = fig(
    "laser terminal aperture",
    0.22,
    "m",
    "summary",
    "the 22 cm telescope of the laser terminal NASA flew on Psyche (DSOC fact sheet, search summary)",
)
MAST_LEN = fig("antenna mast above each nose", 3.5, "m", "assumed", "none")
MATERIALS.update({"dish composite": (1600.0, "#e9edf2", "assumed: a carbon-fibre dish skin")})
HAVEN_TANK_T = fig("haven water tank wall", 0.002, "m", "assumed", "none")
TUBE_BUMPER_T = fig("crew tube debris bumper", 0.002, "m", "assumed", "twice the tank bumper")
TUBE_STANDOFF = fig("crew tube bumper standoff", 0.11, "m", "assumed", "none")
WHIPPLE_BLANKET_T = fig(
    "crew tube shield blanket",
    0.01,
    "m",
    "summary",
    "the station's stuffed Whipple shields carry six layers of Nextel and six of Kevlar between "
    "bumper and wall (National Academies, 1997, search summary); the thickness is assumed",
)
MATERIALS.update(
    {
        "polyethylene": (950.0, "#ece6d6", "handbook value, recalled"),
        "shield blanket": (300.0, "#f0d27a", "assumed: ceramic and aramid cloth"),
    }
)


FRAME_X = (
    HAVEN_R + SHELL_T + SHELTER_WATER + HAVEN_TANK_T + TUBE_STANDOFF + TUBE_BUMPER_T + 0.35
)  # the haven's box frame
MOUNT_LEN = fig(
    "from the power module to the Starships",
    AFT_GAP + 2 * FRAME_X + FWD_GAP,
    "m",
    "derived",
    "the safe haven's frame and the struts either side of it",
)


def _shielded(r_in, z0, z1, place, radiation=False):
    """A crew tube from z0 to z1 along its own z: its wall, a polyethylene layer if `radiation`, then a stuffed
    Whipple shield (a blanket half way out, a bumper at the standoff). Material -> placed meshes."""
    r = r_in + SHELL_T
    out = {"aluminium 2219": [place(_disc(r, z0, z1, 32, r_in))]}
    if radiation:
        out["polyethylene"] = [place(_disc(r + HDPE_T, z0, z1, 32, r))]
        r += HDPE_T
    mid = r + TUBE_STANDOFF / 2
    out["shield blanket"] = [place(_disc(mid + WHIPPLE_BLANKET_T / 2, z0, z1, 32, mid - WHIPPLE_BLANKET_T / 2))]
    out["aluminium 6061"] = [place(_disc(r + TUBE_STANDOFF + TUBE_BUMPER_T, z0, z1, 32, r + TUBE_STANDOFF))]
    return out


def _layer(mat, bore_m):
    """Label, evidence tag, claims and thickness [mm] for one layer of a crew tube or of the docking module."""
    if mat == "aluminium 2219":
        return (
            "walls",
            "illustrative",
            [
                ("inside diameter", f"{bore_m:.1f} m", "assumed", "none"),
                ("wall", f"{1000 * SHELL_T:.0f} mm", "summary", FIG["pressure shell"]["source"]),
            ],
            1000 * SHELL_T,
        )
    if mat == "polyethylene":
        return (
            "radiation layer",
            "assumed",
            [
                (
                    "thickness",
                    f"{1000 * HDPE_T:.0f} mm, {HDPE_T * 95:.1f} g/cm2",
                    "assumed",
                    FIG["radiation layer on the tubes between the ships"]["source"],
                ),
                (
                    "why these",
                    "the crew cross between the ships every day",
                    "illustrative",
                    "the owner's ask, 2026-12-06",
                ),
            ],
            1000 * HDPE_T,
        )
    if mat == "shield blanket":
        return (
            "shield blanket",
            "summary",
            [
                (
                    "layers",
                    "ceramic and aramid cloth, half way between bumper and wall",
                    "summary",
                    FIG["crew tube shield blanket"]["source"],
                ),
                ("thickness", f"{1000 * WHIPPLE_BLANKET_T:.0f} mm", "assumed", "none"),
            ],
            1000 * WHIPPLE_BLANKET_T,
        )
    return (
        "debris bumper",
        "assumed",
        [
            ("thickness", f"{1000 * TUBE_BUMPER_T:.0f} mm", "assumed", FIG["crew tube debris bumper"]["source"]),
            ("standoff", f"{1000 * TUBE_STANDOFF:.0f} mm from the wall", "assumed", "none"),
            ("supports", "not modelled", "illustrative", "none"),
        ],
        1000 * TUBE_BUMPER_T,
    )


def _mirror_x(mesh):
    """A mesh reflected through the plane x = 0, its faces turned so it still faces out."""
    V, F = mesh
    return V * [-1.0, 1.0, 1.0], F[:, ::-1]


def node_axis() -> tuple:
    """Where the docking node's axis runs (its x, on y = 0) and its outside radius: in the valley between the two
    hulls on the -x side, clear of both. Its twin on the +x side is its mirror image."""
    r_out = DNODE_R + SHELL_T + TUBE_STANDOFF + TUBE_BUMPER_T
    reach = R_HULL + r_out + DNODE_CLEAR
    return -math.sqrt(reach**2 - Y_PAIR**2), r_out


def crew_links(z_front, z_from, load_n, z_crew, c) -> tuple:
    """Everything that joins the pair: the safe haven lying crosswise behind both Starships, a docking node in each
    valley between them, the crew tubes, and the frames and struts that carry it all. Drover's frame. z_front is the power module's
    front ring; z_from the service compartment's forward apex. Returns the parts and where the modules are."""
    floors = c["floors"]
    tubes, between = {}, {}

    def add(into, meshes):
        for mat, ms in meshes.items():
            into.setdefault(mat, []).extend(ms)

    # --- the safe haven: crosswise behind both Starships, a water-walled shelter in its middle, stores at its ends ---
    z0 = z_front + AFT_GAP  # the frame's aft face
    z1 = z0 + 2 * FRAME_X  # and its forward face
    z_h = (z0 + z1) / 2
    across = lambda m, s=1.0: S.place(m, (0.0, 0.0, z_h), axis=(0.0, s, 0.0))  # noqa: E731
    r_w0 = HAVEN_R + SHELL_T
    r_w1 = r_w0 + SHELTER_WATER
    r_tank = r_w1 + HAVEN_TANK_T
    r_b = r_tank + TUBE_STANDOFF
    mid = r_tank + TUBE_STANDOFF / 2
    shell = [across(_disc(r_w0, -HAVEN_HALF, HAVEN_HALF, S.N_AROUND, HAVEN_R))]
    shell += [across(_disc(r_w0, HAVEN_HALF, HAVEN_HALF + 0.03, 64, PASSAGE_R), s) for s in (1.0, -1.0)]
    water = [across(_disc(r_w1, -SHELTER_HALF, SHELTER_HALF, S.N_AROUND, r_w0))]
    water += [  # a water wall across each end of the shelter, with a door
        across(_disc(HAVEN_R - 0.01, SHELTER_HALF - SHELTER_WATER, SHELTER_HALF, 64, DOOR_R), s) for s in (1.0, -1.0)
    ]
    water = S.merge(water)
    floor_z = z_h - HAVEN_FLOOR
    fw = 2 * math.sqrt((HAVEN_R - 0.03) ** 2 - (HAVEN_FLOOR + DECK_T) ** 2)  # the floor's width, a chord of the shell
    floor = S.box(-fw / 2, fw / 2, -HAVEN_HALF + 0.05, HAVEN_HALF - 0.05, floor_z - DECK_T, floor_z)
    supplies_kg = CREW * CONSUMABLES_KG / 6 * HAVEN_RESERVE_DAYS / 365
    rack_y = np.arange(SHELTER_HALF + 0.3, HAVEN_HALF - 1.1, 1.2)
    racks = []
    for sx in (1, -1):
        for sy in (1, -1):
            for y in rack_y:
                xa, xb = sorted((sx * (fw / 2 - 0.05), sx * (fw / 2 - 1.05)))
                ya, yb = sorted((sy * y, sy * (y + 1.0)))
                racks.append(S.box(xa, xb, ya, yb, floor_z, floor_z + 1.8))
    rack_m3 = sum(S.volume(r) for r in racks)
    ports, hatches = [], []
    port = S.merge(
        [
            _disc(PASSAGE_R + 0.15, HAVEN_HALF + 0.03, HAVEN_HALF + PORT_LEN - 0.12, 48, PASSAGE_R),
            _disc(RING_R, HAVEN_HALF + PORT_LEN - 0.12, HAVEN_HALF + PORT_LEN, 48, PASSAGE_R),
        ]
    )
    for s in (1.0, -1.0):
        ports.append(across(port, s))
        hatches.append(across(_disc(PASSAGE_R, HAVEN_HALF - 0.05, HAVEN_HALF, 48), s))
    people = [
        S.place(_person(), (x, y, floor_z), turn_deg=a)
        for x, y, a in ((0.6, 1.5, 200.0), (-0.9, -2.2, 30.0), (1.2, -1.2, 150.0))
    ]
    ys = sorted({s * y for y in FRAME_STATIONS for s in (1.0, -1.0)})
    node = lambda sx, y, z: (sx * FRAME_X, y, z)  # noqa: E731
    frame = [(node(sx, ys[0], z), node(sx, ys[-1], z)) for sx in (1, -1) for z in (z0, z1)]  # four longerons
    for y in ys:  # a square at every station
        frame += [(node(1, y, z), node(-1, y, z)) for z in (z0, z1)]
        frame += [(node(sx, y, z0), node(sx, y, z1)) for sx in (1, -1)]
    tunnel_bays = {z0: (0.0,), z1: (Y_PAIR, -Y_PAIR)}  # a tunnel passes through these bays: no diagonal across them
    for k, (ya, yb) in enumerate(zip(ys, ys[1:])):
        flip = k % 2
        frame += [(node(sx, ya, z1 if flip else z0), node(sx, yb, z0 if flip else z1)) for sx in (1, -1)]
        for z in (z0, z1):
            if not any(ya < y_t < yb for y_t in tunnel_bays[z]):
                frame.append((node(-1 if flip else 1, ya, z), node(1 if flip else -1, yb, z)))

    # --- struts: the power module's corners to the frame, the frame to each ship's lowest ring, ties between ships ---
    rt = R_HULL - 0.1
    struts = []
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        cx, cy = rt * math.cos(a), rt * math.sin(a)
        struts += [
            ((cx, cy, z_front), node(math.copysign(1, cx), math.copysign(st, cy), z0)) for st in FRAME_STATIONS[:2]
        ]
    zs = z_crew + 0.05
    for y_s in (Y_PAIR, -Y_PAIR):
        stations = [math.copysign(st, y_s) for st in FRAME_STATIONS]
        for i in range(12):
            a = math.radians(30.0 * i)
            px, py = rt * math.cos(a), y_s + rt * math.sin(a)
            near = sorted(stations, key=lambda st: abs(st - py))
            if abs(px) < 1e-6:  # on the centre plane: one strut to each side of the frame
                struts += [((px, py, zs), node(sx, near[0], z1)) for sx in (1, -1)]
            else:
                struts += [((px, py, zs), node(math.copysign(1, px), st, z1)) for st in near[:2]]
    half = math.sqrt(R_HULL**2 - 2.5**2)
    ties = [
        ((x, Y_PAIR - half, z_crew + z), (x, -(Y_PAIR - half), z_crew + z))
        for x in (-2.5, 2.5)
        for z in (0.3, 18.0, 36.0)
    ]
    longest = max(float(np.linalg.norm(np.subtract(b, a))) for a, b in struts)
    inertia = math.pi * (STRUT_R**4 - (STRUT_R - STRUT_WALL) ** 4) / 4
    euler = math.pi**2 * 76e9 * inertia / longest**2

    # --- crew tubes: from the service compartment through the power module into the haven, and on up into each ship ---
    add(tubes, _shielded(TUBE_R, z_from - 0.05, z_h - HAVEN_R + 0.05, lambda m: m))
    for y in (Y_PAIR, -Y_PAIR):
        add(
            tubes,
            _shielded(
                TUBE_R, z_h + HAVEN_R - 0.05, z_crew + c["aft_apex"] + 0.1, lambda m, y=y: S.place(m, (0.0, y, 0.0))
            ),
        )
    # --- the wide tubes between the ships, each in a cage ---
    reach_y = Y_PAIR - math.sqrt(R_HULL**2 - BETWEEN_R**2) + 0.02  # to where the bore meets each hull
    cw = BETWEEN_R + SHELL_T + HDPE_T + TUBE_STANDOFF + TUBE_BUMPER_T + 0.28  # half the cage's width
    ye = Y_PAIR - math.sqrt(R_HULL**2 - cw**2)  # where a line along y at x = cw meets each hull
    cages = []
    for i in TUNNEL_DECKS:
        z = z_crew + floors[i] + TUBE_DZ
        add(
            between,
            _shielded(
                BETWEEN_R,
                -reach_y,
                reach_y,
                lambda m, z=z: S.place(m, (0.0, 0.0, z), axis=(0.0, 1.0, 0.0)),
                radiation=True,
            ),
        )
        for sx in (1, -1):
            cages += [((sx * cw, -ye, z + sz * cw), (sx * cw, ye, z + sz * cw)) for sz in (1, -1)]  # hull to hull
            cages += [((sx * cw, sy * ye, z - cw), (sx * cw, sy * ye, z + cw)) for sy in (1, -1)]  # along each hull
            cages.append(((sx * cw, -ye, z - sx * cw), (sx * cw, ye, z + sx * cw)))  # a diagonal on each side face
        cages += [((-cw, -sz * ye, z + sz * cw), (cw, sz * ye, z + sz * cw)) for sz in (1, -1)]  # and fore and aft

    # --- the docking node: a pressurised room in the valley between the hulls, both ships open into it, a port outboard ---
    hx, n_out = node_axis()
    ri = DNODE_R
    levels = [z_crew + floors[i] for i in DNODE_DECKS]
    zb0 = levels[0] - DECK_T - 0.2
    zb1 = levels[-1] + DECK_PITCH - DECK_T + 0.2
    at = lambda m: S.place(m, (hx, 0.0, 0.0))  # noqa: E731
    n_shell = at(
        S.revolve(
            S.wall(
                S.ellipse_dome(ri + SHELL_T, DNODE_DOME, zb0, False)
                + S.ellipse_dome(ri + SHELL_T, DNODE_DOME, zb1, True),
                SHELL_T,
            )
        )
    )
    n_mid = ri + SHELL_T + TUBE_STANDOFF / 2
    area = len(levels) * math.pi * ((ri - 0.03) ** 2 - WELL_R**2)
    reach = math.hypot(hx, Y_PAIR)
    collars = [
        S.place(
            _disc(TUBE_R + SHELL_T, ri - 0.05, reach - R_HULL + 0.1, 32, TUBE_R),
            (hx, 0.0, z + TUBE_DZ),
            axis=(-hx / reach, y_s / reach, 0.0),
        )
        for y_s in (Y_PAIR, -Y_PAIR)
        for z in (z_crew + floors[i] for i in DNODE_DOORS)
    ]
    z_np = levels[len(levels) // 2] + TUBE_DZ  # the node's port: outboard, on its middle level
    neck = ri + SHELL_T + TUBE_STANDOFF + 0.3  # the tube's fixed collar reaches this far out, past the bumper

    def telescope(extended):
        """The docking tube along local z from the node's wall: a fixed collar, three nested sections and the port.
        Returns the mesh, how far its port reaches from the node's axis, and the tube's volume without the port."""
        tube = [_disc(TELE_SEGS[0] + 0.07, ri - 0.05, neck, 48, TELE_SEGS[0] + 0.01)]  # the collar the sections run in
        for i, r in enumerate(TELE_SEGS):
            z0 = neck + i * (TELE_LEN - TELE_OVERLAP) if extended else neck + 0.02 * i
            tube.append(_disc(r, z0, z0 + TELE_LEN, 48, r - TELE_WALL))
        end = z0 + TELE_LEN
        tube.append(_disc(TELE_SEGS[-1], end, end + 0.05, 48, PASSAGE_R))  # the end plate the port sits on
        port = [
            _disc(PASSAGE_R + 0.15, end + 0.05, end + PORT_LEN - 0.12, 48, PASSAGE_R),
            _disc(RING_R, end + PORT_LEN - 0.12, end + PORT_LEN, 48, PASSAGE_R),
        ]
        mesh = S.place(S.merge(tube + port), (hx, 0.0, z_np), axis=(-1.0, 0.0, 0.0))
        return mesh, end + PORT_LEN, sum(S.volume(m) for m in tube)

    n_port, port_r, tube_m3 = telescope(True)
    n_stowed, stowed_r, _ = telescope(False)
    n_hatch = S.place(_disc(PASSAGE_R, ri + SHELL_T, ri + SHELL_T + 0.05, 48), (hx, 0.0, z_np), axis=(-1.0, 0.0, 0.0))
    x_port = hx - port_r
    n_people = [at(S.place(_person(), (0.9, 0.3, levels[len(levels) // 2]), turn_deg=200.0))]
    n_ladder = at(_ladder(0.0, 0.0, levels[0], levels[-1] + 1.0))  # up the node's wells, level to level

    # --- openings: each tube's end is cut through the walls it meets, with a hatch where it enters a ship or room ---
    holes, frames, doors = {}, [], []
    t_out = TUBE_R + SHELL_T + TUBE_STANDOFF + TUBE_BUMPER_T  # a crew tube's outside, over its bumper

    def cut(keys, centre, axis, r, depth=0.3):
        a = np.asarray(axis, float) / np.linalg.norm(axis)
        for k in keys:
            holes.setdefault(k, []).append([*(np.asarray(centre) - depth * a), *(np.asarray(centre) + depth * a), r])

    def hatch(centre, into, hinge):
        frame_mesh, door_mesh = _hatch(centre, into, hinge)
        frames.append(frame_mesh)
        doors.append(door_mesh)

    for i in TUNNEL_DECKS:  # the wide tubes between the ships: a hatch into each ship's inboard side
        for s in (1.0, -1.0):
            centre = (0.0, s * (Y_PAIR - R_HULL), z_crew + floors[i] + TUBE_DZ)
            cut(["pair-ring"], centre, (0.0, s, 0.0), HATCH_R)
            hatch(centre, (0.0, s, 0.0), (0.0, 0.0, 1.0))
    for nx in (hx, -hx):  # the docking nodes: each collar into a hull, and each port through the node's wall
        for y_s in (Y_PAIR, -Y_PAIR):
            d = np.array([-nx, y_s, 0.0]) / reach  # from the node's axis toward the ship's
            for z in (z_crew + floors[i] + TUBE_DZ for i in DNODE_DOORS):
                o = np.array([nx, 0.0, z])
                cut(["pair-ring"], o + (reach - R_HULL) * d, d, HATCH_R)
                hatch(o + (reach - R_HULL) * d, d, (0.0, 0.0, 1.0))
                cut(["node-shell"], o + (ri + SHELL_T / 2) * d, d, TUBE_R, 0.15)
                cut(["node-blanket", "node-bumper"], o + (ri + n_out) / 2 * d, d, TUBE_R + SHELL_T + 0.01)
        out = np.array([math.copysign(1.0, nx), 0.0, 0.0])
        o = np.array([nx, 0.0, z_np])
        cut(["node-shell"], o + (ri + SHELL_T / 2) * out, out, PASSAGE_R, 0.15)
        cut(["node-blanket", "node-bumper"], o + (ri + n_out) / 2 * out, out, TELE_SEGS[0] + 0.08)
    ladders = []
    for y_s in (Y_PAIR, -Y_PAIR):  # the tubes from the haven's ceiling up into each ship's aft dome
        apex = (0.0, y_s, z_crew + PAIR_AFT_APEX)
        cut(["pair-aft-dome"], apex, (0.0, 0.0, 1.0), HATCH_R)
        hatch(apex, (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        top = (0.0, y_s, z_h + HAVEN_R + SHELL_T / 2)
        cut(["haven-shell"], top, (0.0, 0.0, 1.0), TUBE_R, 0.15)
        cut(["haven-blanket", "haven-bumper"], (0.0, y_s, z_h + (HAVEN_R + r_b) / 2), (0.0, 0.0, 1.0), t_out + 0.01)
        hatch(top, (0.0, 0.0, -1.0), (1.0, 0.0, 0.0))
        ladders.append(_ladder(0.0, y_s, floor_z, z_crew + PAIR_AFT_APEX + 0.1))  # the ship's own ladder goes on up
    # the tube from the service compartment: up through the haven's bottom and water wall, and a trunk to the floor
    cut(["haven-shell"], (0.0, 0.0, z_h - HAVEN_R - SHELL_T / 2), (0.0, 0.0, 1.0), TUBE_R, 0.15)
    cut(
        ["haven-water", "haven-tank", "haven-blanket", "haven-bumper"],
        (0.0, 0.0, z_h - (HAVEN_R + r_b) / 2),
        (0.0, 0.0, 1.0),
        t_out + 0.01,
        0.35,
    )
    trunk = _disc(TUBE_R + SHELL_T, z_h - HAVEN_R - 0.01, floor_z - DECK_T, 48, TUBE_R)
    cut(["haven-floor"], (0.0, 0.0, floor_z - DECK_T / 2), (0.0, 0.0, 1.0), TUBE_R, 0.1)
    hatch((0.0, 0.0, floor_z - DECK_T / 2), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
    ladders.append(_ladder(0.0, 0.0, z_from - NODE_END_H, floor_z + 1.0))  # from the compartment's own ladder

    light = lambda pairs: S.merge([S.tube(a, b, CAGE_R, CAGE_WALL, 8) for a, b in pairs])  # noqa: E731
    both = lambda m: S.merge([m, _mirror_x(m)])  # noqa: E731  the node on -x, and its twin on +x
    cage_tube = ("tube", f"{2000 * CAGE_R:.0f} mm across, {1000 * CAGE_WALL:.0f} mm wall", "assumed", "none")

    # --- the node's frame: a skeleton round its outboard side, its forward end a sensor bay under a V of armor ---
    xo, yo = hx - n_out - NODE_FRAME_OUT, n_out + 0.5  # the outboard longerons
    xs, ys = hx - 0.55, n_out + 0.7  # the side ones, between the node and each hull
    xi, yi = -1.8, Y_PAIR - math.sqrt((R_HULL + 0.4) ** 2 - 1.8**2)  # the bay's inboard corners, 0.4 m off the hull
    tan_v, cos_v = math.tan(math.radians(ARMOR_SLOPE)), math.cos(math.radians(ARMOR_SLOPE))
    z_bay = zb1 + 0.1  # the bay's floor frame, just over the node's top; the outboard face comes down to it
    z_r = z_bay + (hx - xo) * tan_v  # the ridge, across the valley over the node's axis
    if z_r - z_crew > NODE_NOSE_TOP:
        raise ValueError("the docking node's ridge stands in the valley thrusters' plumes")
    roof = lambda x: z_r - abs(x - hx) * tan_v  # noqa: E731  the roof frame's height at x: a V about the node's axis
    x_cut = (xo + hx) / 2  # a purlin halfway down the outboard face, under the seam between its plates
    stations = sorted(
        [z for z in np.arange(z_np - 1.5, zb0 - 0.1, -2.5)]
        + [z for z in np.arange(z_np + 1.5, z_bay - 0.8, 2.5)]
        + [z_bay]
    )

    def O(s, z):  # an outboard longeron; s = 0 is the centre line between the two
        return (xo, s * yo, z)

    def Sd(s, z):  # a side longeron
        return (xs, s * ys, z)

    def Rf(x, s):  # a joint of the roof at x: on its edge beside a hull, or on the centre line for s = 0
        return (x, s * float(np.interp(x, [xo, xs, xi], [yo, ys, yi])), roof(x))

    def to_hull(q, s):  # the nearest point of the hull on that side
        vx, vy = q[0], q[1] - s * Y_PAIR
        n = math.hypot(vx, vy)
        return (R_HULL * vx / n, s * Y_PAIR + R_HULL * vy / n, q[2])

    top = [(xo, -yo), (xs, -ys), (xi, -yi)]
    top += [(x, -y) for x, y in top[::-1]]  # the bay's outline, round from the outboard corner on -y
    yp = Y_PAIR - math.sqrt((R_HULL + 0.1) ** 2 - xi**2)  # thin plates reach on past the tubes, to 0.1 m off the hull
    shield = [(xo - 0.15, -yo), (xs, -ys), (xi, -yp), (xi, yp), (xs, ys), (xo - 0.15, yo)]  # and past the eave
    nose = [(O(0, z_bay), Rf(x_cut, 0)), (Rf(x_cut, 0), Rf(hx, 0)), (Rf(hx, 0), Rf(xi, 0))]  # the centre rafter
    nose.append((Rf(hx, 0), (hx, 0.0, zb1 + DNODE_DOME + 0.05)))  # a post from the ridge down to the node's dome
    for s in (1.0, -1.0):
        nose += [(O(s, stations[0]), O(s, z_bay)), (Sd(s, stations[0]), Rf(xs, s))]  # the longerons
        nose += [(O(s, z_bay), Rf(x_cut, s)), (Rf(x_cut, s), Rf(xs, s)), (Rf(xs, s), Rf(hx, s)), (Rf(hx, s), Rf(xi, s))]
        nose += [(Rf(hx, 0), Rf(hx, s)), (Rf(x_cut, 0), Rf(x_cut, s)), (Rf(xi, 0), Rf(xi, s))]  # ridge, purlin, eave
        nose += [(Rf(hx, s), Sd(s, z_bay)), (Rf(xi, s), Sd(s, z_bay))]  # braces down to the bay's floor
        nose += [(Rf(hx, s), to_hull(Rf(hx, s), s)), (Rf(xi, s), to_hull(Rf(xi, s), s))]  # the roof's ties to the hull
    for k, z in enumerate(stations):
        if z == z_bay:  # the outboard eave
            nose += [(O(1, z), O(0, z)), (O(0, z), O(-1, z))]
        elif abs(z - z_np) > 1.0:  # across the outboard face, clear of the docking tube
            nose.append((O(1, z), O(-1, z)))
        for s in (1.0, -1.0):
            nose += [(O(s, z), Sd(s, z)), (Sd(s, z), to_hull(Sd(s, z), s))]
            if k % 2 == 0:
                nose.append((O(s, z), to_hull(O(s, z), s)))
    for k, (za, zb) in enumerate(zip(stations, stations[1:])):
        if not za < z_np < zb:  # the docking tube's bay stays open
            nose.append((O(1, za), O(-1, zb)) if k % 2 else (O(-1, za), O(1, zb)))
        nose += [(O(s, za), Sd(s, zb)) if k % 2 else (Sd(s, za), O(s, zb)) for s in (1.0, -1.0)]
    # how the frame is joined: a hub at every joint, rings round the node with struts to them, a pad at every tie's
    # end on a hull, and a foot on the node's dome under the ridge post
    key = lambda q: tuple(round(float(c), 4) for c in q)  # noqa: E731
    on_hull = lambda q: [s for s in (1.0, -1.0) if abs(math.hypot(q[0], q[1] - s * Y_PAIR) - R_HULL) < 1e-6]  # noqa: E731
    z_foot = zb1 + DNODE_DOME  # the dome's apex
    joints = sorted({key(q) for m in nose for q in m if not on_hull(q)} - {key((hx, 0.0, z_foot + 0.05))})
    ball = S.revolve([(HUB_R * math.sin(a), -HUB_R * math.cos(a)) for a in np.linspace(0.0, math.pi, 7)], 10)
    hubs = [S.place(ball, q) for q in joints]
    ring_r = n_out + 0.03  # a band round the node's bumper at each station along its barrel
    ring_z = [float(z) for z in stations if zb0 + 0.3 < z < zb1 - 0.3]
    rings = [at(_disc(ring_r, z - 0.06, z + 0.06, 64, n_out)) for z in ring_z]
    links, lugs = [], []
    for z in ring_z:
        for s in (1.0, -1.0):
            for q in (
                O(s, z),
                Sd(s, z),
            ):  # a strut from each longeron to a lug on the ring, straight at the node's axis
                v = np.array([q[0] - hx, q[1]]) / math.hypot(q[0] - hx, q[1])
                links.append((q, (hx + (ring_r + 0.1) * v[0], (ring_r + 0.1) * v[1], z)))
                lugs.append(
                    _orient(
                        S.box(-0.09, 0.09, -0.06, 0.06, 0.0, 0.14),
                        (hx + ring_r * v[0], ring_r * v[1], z),
                        (*v, 0.0),
                        (0, 0, 1),
                    )
                )
    pad = S.merge(  # a doubler plate on the hull's skin, a socket the tie runs into, and six bolts
        [_disc(0.26, -0.002, 0.03, 20), _disc(0.15, 0.03, 0.14, 16)]
        + [
            S.place(_disc(0.022, 0.03, 0.045, 8), (0.21 * math.cos(a), 0.21 * math.sin(a), 0.0))
            for a in np.arange(6) * math.pi / 3
        ]
    )
    hull_ties = [(b, s) for _, b in nose for s in on_hull(b)]
    pads = [_orient(pad, b, (b[0] / R_HULL, (b[1] - s * Y_PAIR) / R_HULL, 0.0), (0, 0, 1)) for b, s in hull_ties]
    foot = at(S.merge([_disc(0.3, z_foot - 0.002, z_foot + 0.03, 24), _disc(0.15, z_foot + 0.03, z_foot + 0.12, 16)]))
    fittings = S.merge(hubs + rings + lugs + pads + [foot])
    fit_kg = dict(
        hub=(len(hubs), 6.0), ring=(len(rings), 110.0), lug=(len(lugs), 3.0), pad=(len(pads), 15.0), foot=(1, 15.0)
    )
    node_frame = S.merge(
        [S.tube(a, b, STRUT_R, STRUT_WALL, 12) for a, b in nose] + [S.tube(a, b, 0.06, 0.004, 10) for a, b in links]
    )

    # armor: two faces in a V over the frame, each in plates with a seam between and a stuffed blanket under it
    off_b = STRUT_R + 0.01  # square to a face: from the frame's centre lines to the blanket's underside
    off_a = off_b + WHIPPLE_BLANKET_T + ARMOR_GAP  # and to the armor's
    lift = lambda poly, off: [(x, y, roof(x) + off / cos_v) for x, y in poly]  # noqa: E731
    n_o, n_i = (-tan_v * cos_v, 0.0, cos_v), (tan_v * cos_v, 0.0, cos_v)  # the outboard and inboard faces' normals
    halves = lambda poly: [_clip(poly, (0.0, s), 0.01) for s in (1.0, -1.0)]  # noqa: E731  either side of the centre seam
    strips = [(_clip_x(shield, xo - 0.15, x_cut - 0.01), n_o), (_clip_x(shield, x_cut + 0.01, hx - 0.02), n_o)]
    strips.append((_clip_x(shield, hx + 0.02, xi), n_i))
    panels = [(half, n) for strip, n in strips for half in halves(strip)]
    z_arm = z_r + (off_a + ARMOR_T) / cos_v  # the armor's ridge
    y_cap = float(np.interp(hx, [xs, xi], [ys, yp]))
    armor = S.merge(
        [_plate(lift(pnl, off_a), ARMOR_T, n) for pnl, n in panels]
        + [S.tube((hx, -y_cap, z_arm - 0.02), (hx, y_cap, z_arm - 0.02), 0.04, None, 10)]  # a cap along the ridge
    )
    armor_blanket = S.merge(
        [
            _plate(lift(_clip_x(shield, xo - 0.15, hx - 0.005), off_b), WHIPPLE_BLANKET_T, n_o),
            _plate(lift(_clip_x(shield, hx + 0.005, xi), off_b), WHIPPLE_BLANKET_T, n_i),
        ]
    )
    shoelace = lambda q: 0.5 * abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])))  # noqa: E731
    armor_m2 = sum(shoelace(pnl) for pnl, _ in panels) / cos_v
    r_dome = ri + SHELL_T  # the least gap between the blanket and the node under it, down the centre line
    armor_gap = min(
        roof(x) + off_b / cos_v - zb1 - DNODE_DOME * math.sqrt(max(1.0 - ((x - hx) / r_dome) ** 2, 0.0))
        for x in np.linspace(hx - r_dome, xi, 60)
    )

    # the skins the viewer draws: bolted, pitted plate on the armor; bolted panels round the node's own hull
    def edge(a, b):  # a plate edge beside a hull, mirrored into x > 0: its outward normal and offset, in plan
        a, b = (-a[0], a[1]), (-b[0], b[1])
        n = np.array([b[1] - a[1], a[0] - b[0]]) / math.hypot(b[0] - a[0], b[1] - a[1])
        n = n if n[1] > 0 else -n
        return float(n[0]), float(n[1]), float(n @ a)

    (n1x, n1y, d1), (n2x, n2y, d2) = edge(shield[-1], shield[-2]), edge(shield[-2], shield[-3])
    SURFACES["node-armor"] = dict(
        kind="armor", ridge=-hx, tan=tan_v, bolt=0.25, cut=-x_cut, x_out=-(xo - 0.15), x_in=-xi,
        n1x=n1x, n1y=n1y, d1=d1, n2x=n2x, n2y=n2y, d2=d2,
    )  # fmt: skip
    panels_skin = dict(kind="panels", axis_x=-hx, row=(zb1 - zb0) / 10, around=12, z0=zb0)
    SURFACES.update({"node-bumper": panels_skin, "node-shell": panels_skin})

    # the sensor bay: a deck over the node's top, the sensors on it looking forward through ports in the armor
    z_deck = zb1 + DNODE_DOME + 0.12
    zd = z_deck + 0.04  # the deck's top
    centre = np.mean(top, axis=0)
    x_dk = hx - (z_r - 0.2 - zd) / tan_v  # the deck stops where the outboard face comes down to 0.2 m over it
    deck = _plate(
        [
            (x, y, z_deck)
            for x, y in _clip([tuple(centre + 0.92 * (np.array(q) - centre)) for q in top], (1.0, 0.0), x_dk)
        ],
        0.04,
        (0, 0, 1),
    )
    plate_top = lambda x: roof(x) + (off_a + ARMOR_T) / cos_v  # noqa: E731  the armor's outer surface at x
    xm = (x_cut + hx) / 2  # the middle of the upper outboard plates
    radar_at, scope_at, lidar_at, ptel_at = (xm, 1.2), (xm, -1.2), (hx - 1.15, -0.45), (hx + 0.75, 0.7)
    zt = roof(xm - 0.45) - 0.03  # as high as the radar's array may stand under the frame
    sensors = [
        S.place(_disc(0.15, zd, zt - 0.12, 16), (*radar_at, 0.0)),  # the radar's pedestal
        S.place(_disc(0.45, zt - 0.12, zt, 48), (*radar_at, 0.0)),  # and its array
        S.place(_disc(0.2, zd + 0.1, plate_top(xm + 0.22) + 0.08, 32, 0.17), (*scope_at, 0.0)),  # the telescope's tube
        S.place(_disc(0.26, zd, zd + 0.1, 32), (*scope_at, 0.0)),  # on its mount
        S.box(lidar_at[0] - 0.18, lidar_at[0] + 0.18, lidar_at[1] - 0.15, lidar_at[1] + 0.15, zd, zd + 0.3),
        S.place(_disc(0.09, zd + 0.3, roof(lidar_at[0] - 0.09) + off_a / cos_v - 0.01, 16), (*lidar_at, 0.0)),
        S.place(
            _disc(0.1, zd + 0.4, plate_top(ptel_at[0] - 0.12) + 0.05, 16), (*ptel_at, 0.0)
        ),  # the particle telescope
        S.place(_disc(0.06, zd, zd + 0.4, 12), (*ptel_at, 0.0)),
        S.box(hx + 0.52, hx + 0.88, -0.98, -0.62, zd, zd + 0.36),  # the neutron spectrometer
        S.box(hx - 0.75, hx - 0.2, 0.2, 0.6, zd, zd + 0.3),  # electronics
        S.box(hx - 0.75, hx - 0.2, -0.6, -0.2, zd, zd + 0.3),
    ]
    apertures = [(*radar_at, 0.5), (*scope_at, 0.24), (*lidar_at, 0.11), (*ptel_at, 0.12)]  # (x, y, r): ports
    radome = _orient(  # a disc in the outboard face, over the port the radar looks through
        _disc(0.5 / cos_v + 0.03, -0.01, ARMOR_T + 0.01, 48),
        (*radar_at, roof(xm) + off_a / cos_v),
        n_o,
        (0.0, 1.0, 0.0),
    )
    x_dust = (xo + x_cut) / 2
    for s in (1.0, -1.0):
        cx, cy = xo + 0.3, s * (yo - 0.35)  # a camera at each outboard corner, low on the face, looking out and forward
        z_cam = plate_top(cx)
        sensors += [
            S.place(_disc(0.1, z_cam - 0.08, z_cam + 0.2, 16), (cx, cy, 0.0)),
            S.place(_disc(0.08, 0.0, 0.3, 16), (cx, cy, z_cam + 0.2), axis=(-1.0, 0.0, 0.6)),
        ]
        square = [(x_dust + a, s * 1.3 + b) for a, b in ((-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25))]
        sensors.append(_plate([(x, y, plate_top(x)) for x, y in square], 0.03, n_o))  # a dust-impact panel on the face
    sensors += [  # the magnetometer, on a boom from the outboard eave
        S.tube((xo, 0.0, z_bay), (xo - 3.0, 0.0, z_bay), 0.035, 0.004, 12),
        S.box(xo - 3.15, xo - 2.95, -0.1, 0.1, z_bay - 0.1, z_bay + 0.1),
    ]
    for x, y, r in apertures:  # the ports through both layers, in each node: cut along the ship's axis
        for sx in (1.0, -1.0):
            cut(
                ["node-armor", "node-armor-blanket"],
                (sx * x, y, roof(x) + (off_b + off_a + ARMOR_T) / 2 / cos_v),
                (0.0, 0.0, 1.0),
                r,
                r * tan_v + 0.3,
            )
    port_claims = lambda where: [  # noqa: E731
        ("standard", "the international docking standard (IDSS)", "summary", FIG["docking passage radius"]["source"]),
        ("passage", f"{2000 * PASSAGE_R:.0f} mm", "summary", FIG["docking passage radius"]["source"]),
        ("height", f"{PORT_LEN} m", "summary", FIG["docking adapter height"]["source"]),
        ("mass", f"{PORT_KG:.0f} kg each", "summary", FIG["docking adapter mass"]["source"]),
        ("where", where, "illustrative", "the owner's layout, 2026-12-06"),
        ("capture latches and guide petals", "not modelled", "illustrative", "none"),
    ]
    y_port = HAVEN_HALF + PORT_LEN
    water_kg = S.volume(water) * 1000.0
    parts = [
        Part(
            "haven-shell",
            "Safe haven pressure shell",
            "haven",
            "aluminium 2219",
            S.merge(shell),
            "derived",
            [
                (
                    "inside",
                    f"{2 * HAVEN_R:.1f} m across, {2 * HAVEN_HALF:.0f} m long, lying across the ship",
                    "assumed",
                    FIG["safe haven inside radius"]["source"],
                ),
                ("wall", f"{1000 * SHELL_T:.0f} mm", "summary", FIG["pressure shell"]["source"]),
                (
                    "purpose",
                    "the storm shelter for all the crew, their refuge if a Starship loses its air, the ship's water store and a "
                    "reserve of supplies; it docks visitors at both ends",
                    "illustrative",
                    "the owner's layout, 2026-12-06",
                ),
                ("its own air and power", "not modelled", "illustrative", "none"),
            ],
            1000 * SHELL_T,
        ),
        Part(
            "haven-water",
            "Safe haven water: shelter walls and the ship's water store",
            "haven",
            "water",
            water,
            "assumed",
            [
                (
                    "where",
                    f"{1000 * SHELTER_WATER:.0f} mm round the {2 * SHELTER_HALF:.0f} m shelter in the middle, and a wall across each end",
                    "assumed",
                    FIG["storm shelter water wall"]["source"],
                ),
                (
                    "store",
                    f"{water_kg / 1e3:.1f} t; life support draws from it and returns to it, so the walls stay full",
                    "derived",
                    "the solid's volume",
                ),
            ],
            1000 * SHELTER_WATER,
        ),
        Part(
            "haven-tank",
            "Safe haven water tank wall",
            "haven",
            "aluminium 6061",
            across(_disc(r_tank, -SHELTER_HALF, SHELTER_HALF, S.N_AROUND, r_w1)),
            "assumed",
            [
                ("wall", f"{1000 * HAVEN_TANK_T:.0f} mm", "assumed", "none"),
                ("baffles", "not modelled", "illustrative", "none"),
            ],
            1000 * HAVEN_TANK_T,
        ),
        Part(
            "haven-blanket",
            "Safe haven shield blanket",
            "haven",
            "shield blanket",
            across(
                _disc(mid + WHIPPLE_BLANKET_T / 2, -HAVEN_HALF, HAVEN_HALF, S.N_AROUND, mid - WHIPPLE_BLANKET_T / 2)
            ),
            "summary",
            _layer("shield blanket", 0.0)[2],
            1000 * WHIPPLE_BLANKET_T,
        ),
        Part(
            "haven-bumper",
            "Safe haven debris bumper",
            "haven",
            "aluminium 6061",
            across(_disc(r_b + TUBE_BUMPER_T, -HAVEN_HALF, HAVEN_HALF, S.N_AROUND, r_b)),
            "assumed",
            _layer("aluminium 6061", 0.0)[2],
            1000 * TUBE_BUMPER_T,
        ),
        Part(
            "haven-floor",
            "Safe haven floor",
            "haven",
            "sandwich panel",
            floor,
            "assumed",
            [
                (
                    "floor",
                    f"{fw:.1f} m wide, {HAVEN_FLOOR:.1f} m aft of the axis: aft is down under thrust",
                    "derived",
                    "a chord of the shell",
                ),
                (
                    "shelter",
                    f"{fw * 2 * SHELTER_HALF:.0f} m2 inside the water walls, {fw * 2 * SHELTER_HALF / CREW:.1f} m2 for each of {CREW}",
                    "derived",
                    FIG["storm shelter floor per person"]["source"],
                ),
            ],
            1000 * DECK_T,
        ),
        Part(
            "haven-supplies",
            f"Safe haven reserve supplies, {HAVEN_RESERVE_DAYS:.0f} days",
            "haven",
            "packed supplies",
            S.merge(racks),
            "derived",
            [
                (
                    "mass",
                    f"{supplies_kg / 1e3:.1f} t: {HAVEN_RESERVE_DAYS:.0f} days for {CREW}",
                    "derived",
                    FIG["crew consumables, six crew for a year"]["source"],
                ),
                (
                    "racks",
                    f"{len(racks)} in the two end bays, room for {rack_m3 * SUPPLY_RHO / 1e3:.0f} t",
                    "assumed",
                    FIG["packed supplies density"]["source"],
                ),
                ("why", FIG["supplies kept in the safe haven"]["source"], "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            supplies_kg,
        ),
        Part(
            "haven-ports",
            "Safe haven docking ports, one at each end",
            "haven",
            "aluminium 6061",
            S.merge(ports),
            "summary",
            port_claims(f"at the haven's ends, {y_port:.1f} m either side of Drover's axis, behind both Starships"),
            150.0,
            [(0.0, 0.0, 0.0, 0.0)],
            2 * PORT_KG,
        ),
        Part(
            "haven-hatches",
            "Safe haven docking hatches",
            "haven",
            "hatch",
            S.merge(hatches),
            "illustrative",
            [("size", f"{2000 * PASSAGE_R:.0f} mm, 50 mm thick", "illustrative", "fills the standard passage")],
            50.0,
        ),
        Part(
            "haven-frame",
            "Safe haven frame",
            "haven",
            "aluminium-lithium 2195",
            S.merge([S.tube(a, b, STRUT_R, STRUT_WALL, 12) for a, b in frame]),
            "illustrative",
            [
                (
                    "frame",
                    f"a box {2 * FRAME_X:.1f} m square and {2 * HAVEN_HALF:.0f} m long round the haven, braced in every bay, "
                    "open where the tunnels pass",
                    "illustrative",
                    "the owner's ask: the same skeleton frame as the power module's",
                ),
                (
                    "tube",
                    f"{2000 * STRUT_R:.0f} mm across, {1000 * STRUT_WALL:.0f} mm wall, as the power module's",
                    "assumed",
                    "none",
                ),
                (
                    "role",
                    "it is also the mount: the power module pushes on its aft face, the Starships sit on its forward face",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * STRUT_WALL,
        ),
        Part(
            "haven-people",
            "Safe haven: people, 1.8 m",
            "haven",
            "person",
            S.merge(people),
            "illustrative",
            [("why", "for scale", "illustrative", "none")],
        ),
        *[
            Part(f"tubes-{mat.replace(' ', '-')}", f"Crew tubes: {label}", "crew", mat, S.merge(ms), tag, claims, thick)
            for mat, ms in tubes.items()
            for label, tag, claims, thick in [_layer(mat, 2 * TUBE_R)]
        ],
        *[
            Part(
                f"tubes-between-{mat.replace(' ', '-')}",
                f"Tubes between the ships: {label}",
                "crew",
                mat,
                S.merge(ms),
                tag,
                claims,
                thick,
            )
            for mat, ms in between.items()
            for label, tag, claims, thick in [_layer(mat, 2 * BETWEEN_R)]
        ],
        Part(
            "tube-cages",
            "Cages round the tubes between the ships",
            "crew",
            "aluminium-lithium 2195",
            light(cages),
            "illustrative",
            [
                (
                    "frame",
                    "four members from hull to hull, two along each hull, a diagonal on every face",
                    "illustrative",
                    "the owner's ask, 2026-12-06",
                ),
                cage_tube,
            ],
            1000 * CAGE_WALL,
        ),
        Part(
            "pair-mount",
            "Mount struts and ties between the ships",
            "crew",
            "aluminium-lithium 2195",
            S.merge([S.tube(a, b, STRUT_R, STRUT_WALL, 12) for a, b in struts + ties]),
            "derived",
            [
                (
                    "layout",
                    "struts from the power module's corners to the haven's frame, from the frame to each ship's lowest ring, "
                    "and six ties between the hulls",
                    "illustrative",
                    "none",
                ),
                (
                    "tube",
                    f"{2000 * STRUT_R:.0f} mm across, {1000 * STRUT_WALL:.0f} mm wall, as the thrust truss's",
                    "assumed",
                    "none",
                ),
                (
                    "buckling",
                    f"the longest strut buckles at {euler / 1e3:.0f} kN; the crew section's whole weight under thrust is "
                    f"{load_n / 1e3:.0f} kN, shared by {len(struts) - 16} struts",
                    "derived",
                    "Euler load, modulus 76 GPa (recalled)",
                ),
            ],
            1000 * STRUT_WALL,
        ),
        Part(
            "node-shell",
            "Docking node pressure shells, two",
            "docking",
            "aluminium 2219",
            both(n_shell),
            "assumed",
            [
                (
                    "inside",
                    f"{2 * ri:.1f} m across, {len(levels)} levels, {zb1 - zb0 + 2 * DNODE_DOME:.1f} m long, {area:.0f} m2 of floor",
                    "assumed",
                    FIG["docking node inside radius"]["source"],
                ),
                ("wall", f"{1000 * SHELL_T:.0f} mm", "summary", FIG["pressure shell"]["source"]),
                (
                    "purpose",
                    "a docking port on each side, and ways between the ships at two levels besides the tubes",
                    "illustrative",
                    "the owner's layout, 2026-12-06",
                ),
            ],
            1000 * SHELL_T,
        ),
        Part(
            "node-blanket",
            "Docking node shield blankets",
            "docking",
            "shield blanket",
            both(at(_disc(n_mid + WHIPPLE_BLANKET_T / 2, zb0, zb1, S.N_AROUND, n_mid - WHIPPLE_BLANKET_T / 2))),
            "summary",
            _layer("shield blanket", 0.0)[2],
            1000 * WHIPPLE_BLANKET_T,
        ),
        Part(
            "node-bumper",
            "Docking node debris bumpers",
            "docking",
            "aluminium 6061",
            both(at(_disc(n_out, zb0, zb1, S.N_AROUND, n_out - TUBE_BUMPER_T))),
            "assumed",
            _layer("aluminium 6061", 0.0)[2],
            1000 * TUBE_BUMPER_T,
        ),
        Part(
            "node-decks",
            f"Docking node levels, {len(levels)} in each",
            "docking",
            "sandwich panel",
            both(at(S.merge([_disc(ri - 0.03, z - DECK_T, z, 64, WELL_R) for z in levels]))),
            "assumed",
            [
                ("heights", f"level with {len(levels)} of the Starships' decks", "illustrative", "none"),
                (
                    "length",
                    "five levels since the owner asked for longer nodes, 2026-12-07; they were three",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * DECK_T,
        ),
        Part(
            "node-collars",
            "Collars from the nodes into each Starship, eight",
            "docking",
            "aluminium 2219",
            both(S.merge(collars)),
            "illustrative",
            [
                (
                    "where",
                    f"its levels at decks {DNODE_DOORS[0]} and {DNODE_DOORS[1]} open into both ships, two ways in from each",
                    "illustrative",
                    "none",
                ),
                ("inside diameter", f"{2 * TUBE_R} m", "assumed", "none"),
                ("hatches", "one where each collar meets a ship's hull, opening into the ship", "illustrative", "none"),
            ],
            1000 * SHELL_T,
        ),
        Part(
            "node-port",
            "Docking tubes, extended, one on each node",
            "docking",
            "aluminium 2219",
            both(n_port),
            "summary",
            port_claims(
                f"at the end of each node's telescoping tube, facing out from the valley, {-x_port:.1f} m from the axis"
            )
            + [
                (
                    "tube",
                    f"a fixed collar and {len(TELE_SEGS)} nested sections of {TELE_LEN} m, {2 * TELE_SEGS[0]:.1f} m across at the "
                    f"base: it reaches {port_r - ri:.1f} m out from the node's wall, or {stowed_r - ri:.1f} m stowed",
                    "assumed",
                    "the owner asked for a docking section that extends to meet a visiting ship, 2026-12-06",
                ),
                (
                    "seals and drives",
                    "not modelled; each section overlaps the next by 0.3 m where the seals would sit",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * TELE_WALL,
            [(0.0, 0.0, 0.0, 0.0)],
            2 * (PORT_KG + tube_m3 * MATERIALS["aluminium 2219"][0]),
        ),
        Part(
            "node-port-stowed",
            "Docking tubes, stowed",
            "docking",
            "aluminium 2219",
            both(n_stowed),
            "illustrative",
            [
                (
                    "state",
                    "the same tubes drawn telescoped in; tick to compare, and untick the extended ones",
                    "illustrative",
                    "none",
                ),
                ("mass", "counted with the extended tubes", "illustrative", "none"),
            ],
            1000 * TELE_WALL,
            [(0.0, 0.0, 0.0, 0.0)],
            0.0,
            False,
        ),
        Part(
            "node-hatch",
            "Docking node hatches",
            "docking",
            "hatch",
            both(n_hatch),
            "illustrative",
            [("size", f"{2000 * PASSAGE_R:.0f} mm, 50 mm thick", "illustrative", "fills the standard passage")],
            50.0,
        ),
        Part(
            "node-frame",
            "Docking node frames",
            "docking",
            "aluminium-lithium 2195",
            both(node_frame),
            "illustrative",
            [
                (
                    "frame",
                    f"four longerons round the node's outboard side, {NODE_FRAME_OUT} m out from its bumper, a station every "
                    "2.5 m, braced in every bay, strutted to the node's support rings and tied to both hulls; open round "
                    "the docking tube",
                    "illustrative",
                    "the owner's ask, 2026-12-07: expand the skeleton frame round the docking modules",
                ),
                (
                    "forward bay",
                    f"a roof over the node's forward end: a ridge beam across the valley over the node's axis, "
                    f"{z_r - z_crew:.1f} m up the ships, rafters down to an eave either side, a purlin under the seam between "
                    "plates, and a post from the ridge down to the node's dome",
                    "assumed",
                    FIG["highest the docking node frame may stand"]["source"],
                ),
                (
                    "tube",
                    f"{2000 * STRUT_R:.0f} mm across, {1000 * STRUT_WALL:.0f} mm wall, as the power module's",
                    "assumed",
                    "none",
                ),
            ],
            1000 * STRUT_WALL,
        ),
        Part(
            "node-fittings",
            "Docking node frame fittings",
            "docking",
            "aluminium 7075",
            both(fittings),
            "assumed",
            [
                (
                    "joints",
                    f"a hub at each of the frame's {len(hubs)} joints on each node, {2000 * HUB_R:.0f} mm across; the tubes "
                    "run into it",
                    "illustrative",
                    "the owner's ask, 2026-12-07: show how the frame is connected",
                ),
                (
                    "to the node",
                    f"{len(rings)} support rings round the node's barrel, one at each frame station along it; a strut from "
                    f"each of the four longerons runs straight at the node's axis to a lug on the ring: {len(links)} struts",
                    "illustrative",
                    "a ring spreads a strut's load round the shell; the ring frame inside the bumper that it would bolt "
                    "to is not modelled",
                ),
                (
                    "to the hulls",
                    f"{len(pads)} ties on each node end on a pad on a Starship's skin: a doubler plate "
                    "520 mm across with six bolts and a socket the tie runs into",
                    "illustrative",
                    "the hull's ring frames that the pads would land on are not modelled",
                ),
                ("nose", "a foot on the node's forward dome under the post from the ridge", "illustrative", "none"),
                (
                    "mass",
                    ", ".join(
                        f"{n} {k}s at {kg:.0f} kg" if n > 1 else f"a {k} at {kg:.0f} kg"
                        for k, (n, kg) in fit_kg.items()
                    )
                    + ", on each node",
                    "assumed",
                    "none; they are drawn solid",
                ),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            2 * sum(n * kg for n, kg in fit_kg.values()),
        ),
        Part(
            "node-armor",
            "Docking node armor plates",
            "docking",
            "armor plate",
            both(armor),
            "assumed",
            [
                (
                    "where",
                    f"a V over the node's forward end, on the outside of the frame: two faces that meet at a ridge across the "
                    f"valley, right over the node's axis, each tilted back {ARMOR_SLOPE:.0f} degrees. The outboard face runs "
                    f"{(hx - xo + 0.15) / cos_v:.1f} m down to an eave past the node's side, the inboard face "
                    f"{(xi - hx) / cos_v:.1f} m down toward the gap between the ships",
                    "illustrative",
                    "the owner's asks, 2026-12-07: forward-facing armor, angled in a V centred on the docking node",
                ),
                (
                    "why a V",
                    f"a particle from dead ahead meets each face {ARMOR_SLOPE:.0f} degrees off square, so it has "
                    f"{1 / cos_v:.2f} times the plate's thickness to get through, and what breaks off is thrown down the "
                    "slope, away from the ridge",
                    "derived",
                    FIG["docking node armor slope"]["source"]
                    + "; how much a slanted hit helps at these speeds is not calculated",
                ),
                (
                    "why outside",
                    f"the frame holds the plates off the node: at least {armor_gap:.1f} m, and "
                    f"{z_r + off_b / cos_v - zb1 - DNODE_DOME:.1f} m over its centre. A particle that hits a plate breaks up and "
                    "spreads before it reaches the node's own bumper, as in a Whipple shield, and the wider that gap the "
                    "better. Under the frame the plates would lie almost on the node. The plates cover the sensors too",
                    "illustrative",
                    "the Whipple principle",
                ),
                (
                    "plate",
                    f"{1000 * ARMOR_T:.0f} mm, in {len(panels)} panels on each node with a seam between, and a cap along the ridge",
                    "assumed",
                    FIG["docking node armor plate"]["source"],
                ),
                ("area", f"{armor_m2:.0f} m2 on each node", "derived", "the plates' outline"),
                ("ports", "cut through for the radar's radome and the sensors that look out", "illustrative", "none"),
                (
                    "surface drawn",
                    "a blasted finish, a row of bolts round every plate, standoff posts on a 0.6 m grid, and small "
                    "impact pits",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * ARMOR_T,
        ),
        Part(
            "node-armor-blanket",
            "Docking node armor: stuffed layer",
            "docking",
            "shield blanket",
            both(armor_blanket),
            "summary",
            [("where", f"{100 * ARMOR_GAP:.0f} cm under each face of the V, on the frame", "assumed", "none")]
            + _layer("shield blanket", 0.0)[2],
            1000 * WHIPPLE_BLANKET_T,
        ),
        Part(
            "node-sensor-deck",
            "Docking node sensor decks",
            "docking",
            "sandwich panel",
            both(deck),
            "illustrative",
            [
                (
                    "where",
                    "across the frame's forward bay, over the node's top, as far out as the roof leaves room",
                    "illustrative",
                    "none",
                )
            ],
            40.0,
        ),
        Part(
            "node-sensors",
            "Docking node sensors and detectors",
            "docking",
            "machinery",
            both(S.merge(sensors)),
            "illustrative",
            [(k, f"{what}; {kg:.0f} kg", "assumed", "none") for k, (what, kg) in SENSORS.items()]
            + [
                (
                    "where",
                    "in the bay under the V of armor, looking forward through ports in it",
                    "illustrative",
                    "none",
                )
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            2 * sum(kg for _, kg in SENSORS.values()),
        ),
        Part(
            "node-radome",
            "Docking node radar radomes",
            "docking",
            "radome",
            both(radome),
            "illustrative",
            [("job", "a window in the armor's outboard face that the radar sees through", "illustrative", "none")],
            1000 * (ARMOR_T + 0.02),
        ),
        Part(
            "node-people",
            "Docking nodes: a person in each, 1.8 m",
            "docking",
            "person",
            both(S.merge(n_people)),
            "illustrative",
            [("why", "for scale", "illustrative", "none")],
        ),
        Part(
            "node-ladders",
            "Docking node ladders",
            "docking",
            "aluminium 6061",
            both(n_ladder),
            "illustrative",
            [("where", "up the middle of each node, through the well in every level", "illustrative", "none")],
        ),
        Part(
            "crew-hatch-frames",
            f"Hatch frames, {len(frames)}",
            "crew",
            "aluminium 2219",
            S.merge(frames),
            "assumed",
            [
                (
                    "where",
                    "wherever a crew tube enters a ship or a room: both ends of the tubes between the ships, the node "
                    "collars, the tubes up into the ships' aft domes, the haven's ceiling and its floor",
                    "illustrative",
                    "the owner's ask, 2026-12-06: the tubes ended at solid hull",
                ),
                ("passage", f"{2 * HATCH_R:.1f} m round", "assumed", FIG["crew hatch passage radius"]["source"]),
                (
                    "the walls",
                    "cut through in the drawing; the few kilograms cut out are not taken off their parts",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * HATCH_RIM[0],
        ),
        Part(
            "crew-hatch-doors",
            f"Hatches, {len(doors)}, shown open",
            "crew",
            "hatch",
            S.merge(doors),
            "assumed",
            [
                (
                    "kind",
                    "ordinary pressure hatches, not airlocks: there is air on both sides. Each opens into its own ship or "
                    "room, so that its air holds the hatch shut if the tube loses pressure",
                    "illustrative",
                    "none",
                ),
                ("shown", "open, as the station's hatches are most of the time", "illustrative", "none"),
                ("plate", f"{1000 * HATCH_DOOR_T:.0f} mm, taken as solid aluminium", "assumed", "none"),
            ],
            1000 * HATCH_DOOR_T,
        ),
        Part(
            "haven-trunk",
            "Safe haven floor trunk",
            "haven",
            "aluminium 2219",
            trunk,
            "assumed",
            [
                (
                    "job",
                    "carries the tube from the service compartment up through the space under the haven's floor to a "
                    "hatch in it, so the crew can reach the compartment from the shelter",
                    "illustrative",
                    "the owner found the shelter cut off from the tube, 2026-12-06",
                ),
                ("wall", f"{1000 * SHELL_T:.0f} mm", "summary", FIG["pressure shell"]["source"]),
            ],
            1000 * SHELL_T,
        ),
        Part(
            "crew-ladders",
            "Ladders through the tubes and the haven",
            "crew",
            "aluminium 6061",
            S.merge(ladders),
            "illustrative",
            [
                (
                    "where",
                    "from the service compartment's ladder up the tube to the shelter's floor, and from the haven's floor "
                    "up each tube into a Starship, where the ship's own ladder carries on",
                    "illustrative",
                    "none",
                ),
                ("why", "under thrust each tube is a shaft; coasting, a handrail", "illustrative", "none"),
            ],
        ),
    ]
    haven_kg = sum(p.total_kg for p in parts if p.group == "haven")
    return parts, dict(
        haven=dict(
            z=z_h,
            z0=z0,
            z1=z1,
            y_port=y_port,
            water_kg=water_kg,
            supplies_kg=supplies_kg,
            rack_kg=rack_m3 * SUPPLY_RHO,
            shelter_m2=fw * 2 * SHELTER_HALF,
            kg=haven_kg,
        ),
        node=dict(
            x=hx,
            r_out=n_out,
            z=(zb0, zb1),
            levels=levels,
            area=area,
            port_x=x_port,
            port_z=z_np,
            stowed_x=hx - stowed_r,
            cap=shield,
            z_ridge=z_r,
            ring_z=ring_z,
            ring_r=ring_r,
            hull_ties=[b for b, _ in hull_ties],
            joints=joints,
            z_armor=z_arm,
            z_deck=z_deck,
        ),
        holes=holes,
        n_hatches=len(doors),
        floor_z=floor_z,
    )


def _dish(diameter, f_over_d, wall, n=24):
    """A parabolic dish facing +z, its rim at z = depth and its vertex at z = 0, as a shell of the given wall."""
    r = diameter / 2
    f = f_over_d * diameter
    curve = [(x, x * x / (4 * f)) for x in np.linspace(0.0, r, n)]
    return S.revolve(S.wall(curve, wall, inside=False), 64), r * r / (4 * f), f


def comms(d) -> tuple:
    """Communications and sensors, in Drover's frame: a mast on each Starship's nose with a steerable high-gain dish
    and a laser terminal, star trackers round each mast's foot, low-gain antennas at the haven's frame ends, and a
    pair of rendezvous sensors beside every docking port."""
    z_tip = d["z_crew"] + SS.LENGTH
    dish, depth, focal = _dish(HGA_D, HGA_FD, 0.02)
    masts, gimbals, dishes, feeds, lasers, trackers, lgas, rdv = [], [], [], [], [], [], [], []
    for y_s in (Y_PAIR, -Y_PAIR):
        top = z_tip + MAST_LEN
        masts.append(S.tube((0.0, y_s, z_tip - 1.0), (0.0, y_s, top), 0.12, 0.006, 16))
        gimbals.append(
            S.place(S.merge([_disc(0.3, -0.25, 0.25, 32), S.box(-0.2, 0.2, -0.2, 0.2, 0.25, 0.75)]), (0.0, y_s, top))
        )
        # the dish looks outboard and up at 45 degrees, as it might when Earth is off to the side
        aim = np.array([0.0, math.copysign(1.0, y_s), 1.0]) / math.sqrt(2.0)
        hub = np.array([0.0, y_s, top + 0.75])
        dishes.append(S.place(dish, hub, axis=aim))
        focus = hub + aim * focal
        feeds += [
            S.tube(hub + aim * depth * 0.2, focus, 0.05, 0.004, 8),
            S.place(_disc(0.12, -0.15, 0.15, 16), focus, axis=aim),
        ]
        side = np.array([1.0, 0.0, 0.0])  # the laser terminal on its own arm, off the dish's shadow
        base = np.array([0.0, y_s, z_tip + 1.6])
        lasers += [
            S.tube(base, base - side * 0.9, 0.05, 0.004, 8),
            S.place(_disc(LASER_D / 2 + 0.06, -0.35, 0.35, 24), base - side * 1.15, axis=aim),
        ]
        tracker = S.merge([S.box(-0.1, 0.1, -0.1, 0.1, 0.0, 0.2), _disc(0.08, 0.2, 0.36, 16)])  # body, then baffle
        for k in range(3):  # three star trackers on the mast, each looking out and up at its own angle
            a = math.radians(120.0 * k + 30.0)
            out = np.array([math.cos(a), math.sin(a), 0.0])
            trackers.append(
                S.place(tracker, np.array([0.0, y_s, z_tip + 0.8]) + out * 0.12, axis=out + [0.0, 0.0, 0.6])
            )
    hv, nd = d["haven"], d["node"]
    cone = S.revolve([(0.0, 0.0), (0.16, 0.0), (0.08, 0.35), (0.0, 0.35)], 16)
    for sy in (1.0, -1.0):  # low-gain antennas on the haven frame's end corners, one looking forward and one aft
        lgas += [
            S.place(cone, (FRAME_X, sy * FRAME_STATIONS[-1], hv["z1"] + STRUT_R)),
            S.place(cone, (-FRAME_X, sy * FRAME_STATIONS[-1], hv["z0"] - STRUT_R), axis=(0.0, 0.0, -1.0)),
        ]
    sensor = S.merge([S.box(-0.15, 0.15, -0.12, 0.12, 0.0, 0.3), _disc(0.07, 0.3, 0.38, 16)])  # lidar, then its window
    for sy in (1.0, -1.0):  # on the haven's end walls, above and below each port
        for dz in (-0.9, 0.9):
            rdv.append(S.place(sensor, (0.0, sy * (HAVEN_HALF + 0.03), hv["z"] + dz), axis=(0.0, sy, 0.0)))
    for sx in (1.0, -1.0):  # on each node's bumper either side of the tube's collar, looking along it
        for dy in (-1.1, 1.1):
            x = sx * (-nd["x"] + math.sqrt(nd["r_out"] ** 2 - dy * dy))
            rdv.append(S.place(sensor, (x, dy, nd["port_z"]), axis=(sx, 0.0, 0.0)))
    sources = {
        "dish": FIG["high-gain dish diameter"]["source"],
        "laser": FIG["laser terminal aperture"]["source"],
        "rdv": "NASA, 'Lasers, stars and sensors will guide NASA's Orion spacecraft' (search summary): a flash lidar is "
        "Orion's main sensor for rendezvous and docking, and there are usually at least two of each sensor",
    }
    parts = [
        Part(
            "comm-masts",
            "Antenna masts, one on each nose",
            "comms",
            "aluminium 7075",
            S.merge(masts),
            "assumed",
            [
                ("length", f"{MAST_LEN} m above the nose", "assumed", FIG["antenna mast above each nose"]["source"]),
                (
                    "why the noses",
                    "nothing stands ahead of them, so the dishes see most of the sky",
                    "illustrative",
                    "none",
                ),
                ("tube", "240 mm across, 6 mm wall", "assumed", "none"),
            ],
            6.0,
        ),
        Part(
            "comm-gimbals",
            "Dish gimbals",
            "comms",
            "machinery",
            S.merge(gimbals),
            "illustrative",
            [
                ("job", "turn each dish to keep it on Earth", "illustrative", "none"),
                ("mass", "60 kg each", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            120.0,
        ),
        Part(
            "comm-dishes",
            f"High-gain dishes, {HGA_D:.0f} m, two",
            "comms",
            "dish composite",
            S.merge(dishes),
            "summary",
            [
                ("diameter", f"{HGA_D:.0f} m", "summary", sources["dish"]),
                ("shape", f"a paraboloid, focal length {HGA_FD} of the diameter, 20 mm skin", "assumed", "none"),
                ("two", "one on each ship, so either can talk to Earth", "illustrative", "none"),
                (
                    "power",
                    f"{COMMS_W / 1e3:.0f} kW for communications in all",
                    "sourced",
                    FIG["power for communications"]["source"],
                ),
            ],
            20.0,
        ),
        Part(
            "comm-feeds",
            "Dish feeds and struts",
            "comms",
            "aluminium 6061",
            S.merge(feeds),
            "illustrative",
            [("place", "at each dish's focus", "derived", "the paraboloid's focal length")],
        ),
        Part(
            "comm-lasers",
            "Laser communication terminals, two",
            "comms",
            "aluminium 7075",
            S.merge(lasers),
            "summary",
            [
                ("aperture", f"{100 * LASER_D:.0f} cm", "summary", sources["laser"]),
                (
                    "why",
                    "far more data than the dish for the same power, when pointed precisely",
                    "illustrative",
                    "none",
                ),
                ("mass", "30 kg each, with its arm", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            60.0,
        ),
        Part(
            "sensor-trackers",
            "Star trackers, three on each mast",
            "comms",
            "machinery",
            S.merge(trackers),
            "illustrative",
            [
                ("job", "fix the ship's attitude from the stars", "illustrative", "none"),
                ("three", "so one can be blinded by the Sun and two still see", "illustrative", sources["rdv"]),
                ("mass", "5 kg each", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            30.0,
        ),
        Part(
            "comm-lga",
            "Low-gain antennas, four",
            "comms",
            "dish composite",
            S.merge(lgas),
            "illustrative",
            [
                ("place", "on the haven frame's end corners", "illustrative", "none"),
                ("job", "a slow link that needs no pointing, if the dishes cannot be aimed", "illustrative", "none"),
                ("mass", "2 kg each", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            8.0,
        ),
        Part(
            "sensor-rendezvous",
            f"Rendezvous sensors, two at each of {2 + 2} ports",
            "comms",
            "machinery",
            S.merge(rdv),
            "summary",
            [
                ("kind", "a flash lidar and a camera, looking along each port's approach", "summary", sources["rdv"]),
                ("two", "at every port", "summary", sources["rdv"]),
                ("mass", "10 kg each", "assumed", "none"),
            ],
            None,
            [(0.0, 0.0, 0.0, 0.0)],
            10.0 * len(rdv),
        ),
    ]
    return parts, dict(z_tip=z_tip, top=float(S.merge(dishes)[0][:, 2].max()), n_rdv=len(rdv))


# The pair's hull wears the Starship model's drawn skin (viewer: SURFACES). Its weld range is given in the
# Starship's own heights, so ship() moves it by the pair's place; ship() fills this when it runs.
SURFACES: dict = {}


def _shifted(surface: dict, dz: float) -> dict:
    return {k: v + dz if k in ("str_z0", "str_z1") else v for k, v in surface.items()}


@lru_cache(maxsize=1)
def ship() -> tuple:
    """Every part of the ship in the body frame (z = 0 at the nozzle exits), and its key dimensions."""
    e_parts, e = engine()
    t_parts, t = tank()
    c_parts, crew = crew_section()
    angles = [90.0 + 360.0 * i / N_ENGINES for i in range(N_ENGINES)]
    mounts = [
        (ENGINE_CIRCLE * math.cos(math.radians(a)), ENGINE_CIRCLE * math.sin(math.radians(a)), 0.0, a) for a in angles
    ]
    for p in e_parts:
        p.places = mounts
    z_ring = ENGINE_LEN + TRUSS_LEN  # where the truss meets the first tank's skirt
    z_tank = [z_ring + 0.2 + i * (t["length"] + DOME_GAP) for i in range(N_TANKS)]
    for p in t_parts:
        p.places = [(0.0, 0.0, z, 0.0) for z in z_tank]
    s_parts, svc = service()
    q_parts, equip = equipment()
    s_parts += q_parts
    p_parts, pwr = power_module()
    z_pwr = z_tank[-1] + t["length"] + DOCK_SKIRT  # the power module starts at the last tank's skirt
    forward_kg = sum(p.total_kg for p in c_parts + s_parts + p_parts)
    accel = N_ENGINES * THRUST_N / (AFTER_BURN_KG - MODULE_KG + forward_kg)  # the departure burn's highest acceleration
    for p in s_parts + p_parts:  # the compartment and the equipment ride inside the power module's frame
        p.places = [(x, y, z + z_pwr, a) for x, y, z, a in p.places]
    z_crew = z_pwr + pwr["length"] + MOUNT_LEN  # the Starships' skirts start here
    for p in c_parts:
        p.places = [(x, y, z + z_crew, a) for x, y, z, a in p.places]
    crew_kg = sum(p.total_kg for p in c_parts)
    link_parts, links = crew_links(z_pwr + pwr["length"], z_pwr + svc["apex_fwd"], crew_kg * accel, z_crew, crew)
    HOLES.clear()
    HOLES.update(links["holes"])
    c_parts += link_parts
    c_parts += s_parts + p_parts
    SURFACES.update({f"pair-{k}": _shifted(SS.SURFACES[k], z_crew) for k in ("ring", "nose") if k in SS.SURFACES})
    SURFACES.update({k: dict(kind="frame") for k in FRAME_KEYS})  # every skeleton frame gets the same anodised finish

    # the shadow shield: one plate per engine, just big enough to shade the whole ship from that engine's core
    z_core = sum(e["z_core"]) / 2
    z_shield = e["z_vessel_top"] + 0.05
    z_shaded = z_tank[0] + t["h"]  # the first full-width section the shield must cover
    k = (z_shield - z_core) / (z_shaded - z_core)
    r_shield = (R_HULL + BUMPER_GAP) * k + e["core_r"] * (1 - k)
    shift = ENGINE_CIRCLE * k  # toward the ship's axis
    hole = 0.13
    area = math.pi * (r_shield**2 - hole**2)
    each = SHIELD_KG / N_ENGINES
    t_w = (each - area * LIH_T * MATERIALS["lithium hydride"][0]) / (area * MATERIALS["tungsten"][0])
    plate = lambda z0, z1: S.place(S.eccentric_ring(r_shield, hole, (shift, 0.0), z0, z1), (-shift, 0.0, 0.0))  # noqa: E731
    through_w = sizing.gamma_transmission(MU_W, t_w * MATERIALS["tungsten"][0])
    column = HYDROGEN_KG / (math.pi * (R_HULL - t["t_barrel"]) ** 2)
    shield_claims = [
        ("mass", f"{each:.0f} kg an engine", "assumed", FIG["shield mass"]["source"]),
        (
            "width",
            f"{2 * r_shield:.2f} m, set {shift:.2f} m toward the ship's axis",
            "derived",
            "the shadow, from this engine's core, of the first full-width section of the ship",
        ),
        (
            "gamma rays let through",
            f"{100 * through_w:.0f}% at 2 MeV",
            "derived",
            f"exp(-mu/rho x areal density), tungsten only, {MU_W} cm2/g ({NIST}); scattered rays not counted",
        ),
        (
            "hole",
            f"{2000 * hole:.0f} mm, for the thrust column",
            "illustrative",
            "radiation leaking up the hole is not counted",
        ),
        (
            "crew dose",
            "not calculated",
            "illustrative",
            "it needs the reactor's leakage, which no source read here gives",
        ),
    ]
    shield = [
        Part(
            "shield-tungsten",
            "Shadow shield, tungsten",
            "shield",
            "tungsten",
            plate(z_shield, z_shield + t_w),
            "derived",
            [
                (
                    "thickness",
                    f"{1000 * t_w:.1f} mm",
                    "derived",
                    f"what is left of {each:.0f} kg after the lithium hydride",
                ),
                *shield_claims,
            ],
            1000 * t_w,
            mounts,
        ),
        Part(
            "shield-hydride",
            "Shadow shield, lithium hydride",
            "shield",
            "lithium hydride",
            plate(z_shield + t_w, z_shield + t_w + LIH_T),
            "assumed",
            [
                ("thickness", f"{1000 * LIH_T:.0f} mm", "assumed", FIG["lithium hydride layer"]["source"]),
                *shield_claims,
            ],
            1000 * LIH_T,
            mounts,
        ),
    ]

    # the thrust truss: each gimbal to four points on the first tank's ring, and the three gimbals to each other
    gimbals = [np.array([x, y, ENGINE_LEN]) for x, y, _, _ in mounts]
    ring_pt = lambda a: np.array([R_HULL * math.cos(math.radians(a)), R_HULL * math.sin(math.radians(a)), z_ring])  # noqa: E731
    struts = [(g, ring_pt(a + d)) for g, a in zip(gimbals, angles) for d in (-45, -15, 15, 45)]
    struts += [(gimbals[i], gimbals[(i + 1) % N_ENGINES]) for i in range(N_ENGINES)]
    longest = max(float(np.linalg.norm(b - a)) for a, b in struts[:4])
    inertia = math.pi * (STRUT_R**4 - (STRUT_R - STRUT_WALL) ** 4) / 4
    euler = math.pi**2 * 76e9 * inertia / longest**2
    h, gap = t["h"], DOME_GAP
    skirt = lambda z0, z1: _disc(R_HULL, z0, z1, S.N_AROUND, R_HULL - SKIRT_T)  # noqa: E731
    skirts = S.merge(
        [
            skirt(z_ring, z_tank[0] + h),
            *[skirt(z + t["length"] - h, z + t["length"] + gap + h) for z in z_tank[:-1]],
            skirt(z_tank[-1] + t["length"] - h, z_tank[-1] + t["length"] + DOCK_SKIRT),
        ]
    )
    manifold = np.array([0.0, 0.0, ENGINE_LEN + 0.8])
    lines = [S.tube((0, 0, z_tank[0]), manifold, 0.125, 0.002, 24)]
    inboard = 1 - PUMP_OFFSET / ENGINE_CIRCLE  # the pumps sit this share of the way out to the engines
    lines += [
        S.tube(manifold, (x * inboard, y * inboard, e["z_vessel_top"] + 1.10), 0.06, 0.002, 16) for x, y, _, _ in mounts
    ]
    lines += [S.tube((0, 0, z + t["length"]), (0, 0, z + t["length"] + gap), 0.125, 0.002, 24) for z in z_tank[:-1]]
    structure = [
        Part(
            "truss",
            "Thrust truss",
            "structure",
            "aluminium-lithium 2195",
            S.merge([S.tube(a, b, STRUT_R, STRUT_WALL, 16) for a, b in struts]),
            "illustrative",
            [
                (
                    "layout",
                    "four struts from each gimbal to the first tank's ring, and a triangle between the gimbals",
                    "illustrative",
                    "none",
                ),
                ("tube", f"{2000 * STRUT_R:.0f} mm across, {1000 * STRUT_WALL:.0f} mm wall", "assumed", "none"),
                (
                    "length",
                    f"{TRUSS_LEN} m between engines and tanks",
                    "assumed",
                    FIG["truss between engines and tanks"]["source"],
                ),
                (
                    "buckling",
                    f"a strut buckles at {euler / 1e3:.0f} kN; it carries about {THRUST_N / 4e3 * longest / TRUSS_LEN:.0f} kN",
                    "derived",
                    "Euler load of the longest strut, modulus 76 GPa (recalled), against a quarter of one engine's thrust along it",
                ),
            ],
            1000 * STRUT_WALL,
        ),
        Part(
            "truss-ring",
            "Thrust ring",
            "structure",
            "aluminium-lithium 2195",
            _disc(R_HULL, z_ring - 0.01, z_ring, S.N_AROUND, R_HULL - 0.15),
            "illustrative",
            [("size", "150 mm deep, 10 mm thick", "assumed", "none")],
            10.0,
        ),
        Part(
            "skirts",
            f"Skirts, {N_TANKS + 2}",
            "structure",
            "aluminium-lithium 2195",
            skirts,
            "assumed",
            [
                ("wall", f"{1000 * SKIRT_T:.1f} mm", "assumed", "none"),
                ("length", f"{2 * h + gap:.2f} m between two tanks", "derived", f"two dome heights and a {gap} m gap"),
                (
                    "role",
                    "joins the tanks rim to rim and covers the domes against debris; the last two meet the docking trusses",
                    "illustrative",
                    "none",
                ),
            ],
            1000 * SKIRT_T,
        ),
        Part(
            "lines",
            "Propellant lines",
            "structure",
            "aluminium-lithium 2195",
            S.merge(lines),
            "illustrative",
            [
                (
                    "layout",
                    "each tank drains into the one aft of it; one line runs from the last tank to the three pumps",
                    "illustrative",
                    "none",
                ),
                ("size", "250 mm main line, 2 mm wall", "illustrative", "valves and insulation are not modelled"),
            ],
            2.0,
        ),
    ]
    parts = e_parts + shield + structure + t_parts + c_parts
    dims = dict(
        e,
        tank=t,
        crew=crew,
        z_ring=z_ring,
        z_tank=z_tank,
        z_crew=z_crew,
        length=z_crew + crew["length"],
        shield=dict(r=r_shield, shift=shift, t_w=t_w, z=z_shield, through_w=through_w, area=area),
        hydrogen_column_kg_m2=column,
        hydrogen_mfp=MU_H * column / 10.0,
        strut_euler_n=euler,
        mounts=mounts,
        haven=dict(links["haven"], load_n=forward_kg * accel),
        node=links["node"],
        holes=links["holes"],
        n_hatches=links["n_hatches"],
        haven_floor_z=links["floor_z"],
        z_pwr=z_pwr,
        array_rings=[z_pwr + pwr["length"] / 4, z_pwr + 3 * pwr["length"] / 4],
        array_mount_r=PWR_R + STRUT_R,
        svc=svc,
        equip=equip,
    )
    a_parts, dims["arrays"] = arrays(dims)
    m_parts, dims["comms"] = comms(dims)
    a_parts += m_parts
    return parts + a_parts, dims


def shadow_clearance_m(points, d) -> float:
    """How far inside the shadow shields the points lie, in metres; negative if a point sees a core past them.

    For every engine, every point of its core's rim and every point given, the sight line from the rim to the
    point crosses the shield plate's plane somewhere: this is the least, over all of them, of the plate's radius
    less that crossing's distance from the plate's centre. The core is taken as a disc at its mid-height, as the
    shield is sized; the thrust column's hole is not counted.
    """
    sh, z_core = d["shield"], sum(d["z_core"]) / 2
    ang = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    rim = d["core_r"] * np.stack([np.cos(ang), np.sin(ang)], 1)
    P = np.asarray(points, float)
    k = (sh["z"] - z_core) / (P[:, 2] - z_core)
    worst = np.inf
    for x, y, _, _ in d["mounts"]:
        engine_xy = np.array([x, y])
        centre = engine_xy * (1 - sh["shift"] / ENGINE_CIRCLE)
        C = engine_xy + rim
        crossing = C[:, None] + k[None, :, None] * (P[None, :, :2] - C[:, None])
        worst = min(worst, float((sh["r"] - np.linalg.norm(crossing - centre, axis=2)).min()))
    return worst


def _lattice_mast(x0, x1, w=MAST_W):
    """A square lattice mast along x from x0 to x1, w across: four longerons, a square frame every w, and two
    crossed wires in each face of each bay, as the station's folding mast is built."""
    h = w / 2
    c = [(h, h), (-h, h), (-h, -h), (h, -h)]
    xs = np.linspace(x0, x1, max(2, int(round((x1 - x0) / w)) + 1))
    rods = [((x0, y, z), (x1, y, z), 0.02, 6) for y, z in c]
    rods += [((x, *c[k]), (x, *c[(k + 1) % 4]), 0.012, 6) for x in xs for k in range(4)]
    rods += [
        rod
        for xa, xb in zip(xs, xs[1:])
        for k in range(4)
        for rod in (((xa, *c[k]), (xb, *c[(k + 1) % 4]), 0.004, 4), ((xa, *c[(k + 1) % 4]), (xb, *c[k]), 0.004, 4))
    ]
    return S.merge([S.tube(a, b, r, None, n) for a, b, r, n in rods])


def arrays(d) -> tuple:
    """Eight solar array wings, four on each of two collars round the power module's wide frame.

    Each wing is laid out like a space station wing: two blankets either side of a mast, their boxes at the
    root and the lids at the tip. The eight share the owner's area. One wing is built pointing along +x with its
    width along the ship; the copies are turned about the axis.
    """
    area = ARRAY_AREA / N_WINGS  # one wing's blanket area
    blanket_len = area / (2 * BLANKET_W)
    gap = WING_W - 2 * BLANKET_W  # between the blankets, where the mast runs
    iss_area = 2 * BLANKET_W * (ISS_WING_LEN - BOX_H - LID_H)
    wing_kg = ISS_WING_KG * area / iss_area
    z_rings = d["array_rings"]
    r0 = d["array_mount_r"] + COLLAR_T
    r_joint = r0 + BOOM_LEN
    r_box = r_joint + GIMBAL_LEN
    r_blanket = r_box + BOX_H
    r_tip = r_blanket + blanket_len
    halves = [(gap / 2, gap / 2 + BLANKET_W), (-gap / 2 - BLANKET_W, -gap / 2)]
    blankets = S.merge([S.box(r_blanket, r_tip, -BLANKET_T / 2, BLANKET_T / 2, z0, z1) for z0, z1 in halves])
    along = dict(axis=(1.0, 0.0, 0.0))  # a revolved piece's own z laid along the wing
    boxes = S.merge(
        [S.box(r_box, r_blanket, -BOX_DEPTH / 2, BOX_DEPTH / 2, z0, z1) for z0, z1 in halves]
        + [S.box(r_tip, r_tip + LID_H, -LID_H, LID_H, z0, z1) for z0, z1 in halves]
        + [
            S.place(_disc(0.42, 0.0, BOX_H, 32), (r_box, 0, 0), **along),  # the mast's canister
            S.box(r_box + 0.08, r_box + 0.38, 0.42, 0.6, -0.12, 0.12),  # the motor that deploys and retracts the mast
            S.box(r_box, r_box + 0.2, -0.15, 0.15, 0.4, gap / 2),  # bars to the boxes
            S.box(r_box, r_box + 0.2, -0.15, 0.15, -gap / 2, -0.4),
            S.box(r_tip, r_tip + LID_H, -0.25, 0.25, -gap / 2, gap / 2),
        ]  # the tip fitting
    )
    mast = S.merge(
        [_lattice_mast(r_blanket, r_tip)]
        + [  # a tension wire down each blanket's outer edge, from its box to its lid
            S.tube((r_blanket, 0.0, s * (gap / 2 + BLANKET_W)), (r_tip, 0.0, s * (gap / 2 + BLANKET_W)), 0.006, None, 6)
            for s in (1.0, -1.0)
        ]
    )
    gimbal = S.merge(
        [
            S.place(_disc(GIMBAL_R, 0.0, GIMBAL_LEN, 32), (r_joint, 0, 0), **along),  # the fixed housing
            S.place(
                _disc(GIMBAL_R + 0.15, GIMBAL_LEN - 0.05, GIMBAL_LEN, 32), (r_joint, 0, 0), **along
            ),  # the turning flange
            S.place(_disc(0.12, 0.05, 0.42, 16), (r_joint, GIMBAL_R + 0.13, 0.0), **along),  # its drive motor
            S.box(r_joint + 0.08, r_joint + 0.38, GIMBAL_R - 0.05, GIMBAL_R + 0.02, -0.1, 0.1),  # the motor's mount
        ]
    )
    boom = S.merge(
        [S.tube((r0, 0, 0), (r_joint, 0, 0), BOOM_R, 0.006, 16), S.box(r0, r0 + 0.04, -0.35, 0.35, -0.35, 0.35)]
        + [  # a base plate on the collar, and four braces from its corners to the boom
            S.tube((r0 + 0.04, sy * 0.3, sz * 0.3), (r0 + 0.7, sy * 0.1, sz * 0.1), 0.025, None, 8)
            for sy in (1.0, -1.0)
            for sz in (1.0, -1.0)
        ]
    )
    panel = (ISS_WING_LEN - BOX_H - LID_H) / BLANKET_PANELS  # the station's panel, fold to fold
    n_panels = round(blanket_len / panel)
    SURFACES["array-blankets"] = dict(
        kind="solar", x0=r_blanket, panel=panel, half_gap=gap / 2, width=BLANKET_W, rows=5, cols=40, cell=CELL
    )
    SURFACES.update({k: dict(kind="steel") for k in ("array-boxes", "array-gimbals", "array-booms", "array-collar")})
    per_ring = N_WINGS // len(ARRAY_RINGS)
    places = [
        (0.0, 0.0, z, turn + 360.0 * i / per_ring)
        for z, (_, turn) in zip(z_rings, ARRAY_RINGS)
        for i in range(per_ring)
    ]
    corners = np.vstack(
        [S.place(m, (x, y, z), turn_deg=a)[0] for m in (blankets, boxes, mast, gimbal, boom) for x, y, z, a in places]
    )
    clear = shadow_clearance_m(corners, d)
    # Rolled up, each blanket and its lid sit on the box at the root: the station's blankets retract.
    stowed_parts = [
        S.merge([S.box(r_box, r_blanket + LID_H, -BOX_DEPTH / 2, BOX_DEPTH / 2, z0, z1) for z0, z1 in halves]),
        gimbal,
        boom,
    ]
    stowed = shadow_clearance_m(
        np.vstack([S.place(m, (x, y, z), turn_deg=a)[0] for m in stowed_parts for x, y, z, a in places]), d
    )
    clear_of_ports = d["haven"]["z0"] - (max(z_rings) + WING_W / 2)  # from the wings' forward edge to the ports' rings
    power = {au: ARRAY_AREA * ARRAY_W_M2_MARS * (MARS_AU / au) ** 2 for au in (1.0, MARS_AU, CERES_AU)}
    shadow = (
        "in the shield's shadow",
        f"deployed, {'yes' if clear >= 0 else 'no'}: {abs(1000 * clear):.0f} mm {'inside' if clear >= 0 else 'outside'} the plate's edge "
        f"at the worst corner; rolled up, {'yes' if stowed >= 0 else 'no'}: {abs(1000 * stowed):.0f} mm "
        f"{'inside' if stowed >= 0 else 'outside'}",
        "derived",
        "every sight line from each engine's core to every corner of the wings crosses that engine's plate; the station's "
        f"blankets retract ({ISS_EPS}), so they are rolled up for a burn",
    )
    share = lambda what: (f"{what}, of the wing's mass", f"{100 * WING_SPLIT[what]:.0f}%", "assumed", "none")  # noqa: E731
    parts = [
        Part(
            "array-blankets",
            "Solar array blankets",
            "power",
            "solar blanket",
            blankets,
            "derived",
            [
                (
                    "power the ship needs",
                    f"{POWER_NEED_W / 1e3:.0f} kWe for {CREW} people",
                    "derived",
                    f"{LIFE_W / 1e3:.0f} kWe of life support a person and {(COOLER_W + COMMS_W) / 1e3:.0f} kWe for coolers and "
                    f"communications ({DRA5}, page 11)",
                ),
                ("output", f"{ARRAY_W_M2_MARS:.0f} W per m2 at Mars", "sourced", FIG["array output at Mars"]["source"]),
                (
                    "blanket area",
                    f"{area:.0f} m2 a wing, {ARRAY_AREA:,.0f} m2 in all",
                    "assumed",
                    FIG["solar array area"]["source"],
                ),
                (
                    "power",
                    f"{power[1.0] / 1e3:,.0f} kW near Earth, {power[MARS_AU] / 1e3:.0f} kW at Mars, {power[CERES_AU] / 1e3:.0f} kW at "
                    f"Ceres, against the {POWER_NEED_W / 1e3:.0f} kW needed",
                    "derived",
                    "falls with the square of the distance from the Sun; cell ageing and the loss in weak light are not counted",
                ),
                (
                    "layout",
                    f"two blankets {BLANKET_W} m wide and {blanket_len:.1f} m long, {gap:.2f} m apart",
                    "derived",
                    f"the space station wing's: blanket width from its 4.57 m box, {WING_W:.0f} m overall ({ISS_EPS})",
                ),
                (
                    "mass",
                    f"{wing_kg:,.0f} kg a wing",
                    "derived",
                    f"the station wing's 1,088 kg over its {iss_area:.0f} m2 of blanket, {ISS_WING_KG / iss_area:.2f} kg/m2 ({ISS_EPS}); "
                    "the DRA 5.0 core stage's small 25 m2 array is 18 kg/m2 (page 9)",
                ),
                share("blankets"),
                shadow,
                (
                    "cells",
                    f"{n_panels} panels a blanket, {PANEL_CELLS} cells a panel: {2 * n_panels * PANEL_CELLS:,} a wing, "
                    f"{N_WINGS * 2 * n_panels * PANEL_CELLS:,} in all",
                    "derived",
                    f"the station's panel, {1000 * panel:.0f} mm fold to fold ({LM_ARRAYS}); drawn as {CELL * 100:.0f} cm cells "
                    "in 5 rows of 40, with copper bus strips down the long edges",
                ),
                ("back", "amber polyimide film, as the station's", "illustrative", "none"),
                ("thickness drawn", "2 mm", "illustrative", "a real blanket is thinner"),
            ],
            1000 * BLANKET_T,
            places,
            WING_SPLIT["blankets"] * wing_kg,
        ),
        Part(
            "array-masts",
            "Solar array masts",
            "power",
            "aluminium 6061",
            mast,
            "assumed",
            [
                ("length", f"{blanket_len:.1f} m", "derived", "the blankets' length"),
                (
                    "shape",
                    f"a square lattice {MAST_W} m across: four longerons, a frame every {MAST_W} m and crossed wires in "
                    "each bay; a tension wire down each blanket's outer edge",
                    "assumed",
                    FAST_MAST,
                ),
                (
                    "stowed",
                    f"the station's stows in under 2.4 m for 35 m; one {blanket_len:.0f} m long would need a canister about "
                    f"{2.4 * blanket_len / 35:.0f} m long, longer than the one drawn",
                    "derived",
                    FAST_MAST,
                ),
                share("mast"),
            ],
            None,
            places,
            WING_SPLIT["mast"] * wing_kg,
        ),
        Part(
            "array-boxes",
            "Blanket boxes, lids and canisters",
            "power",
            "aluminium 6061",
            boxes,
            "derived",
            [
                ("box", f"{BLANKET_W} m long, {1000 * BOX_H:.0f} mm high", "sourced", f"{ISS_EPS}: the blanket box"),
                ("depth", f"{1000 * BOX_DEPTH:.0f} mm", "assumed", "none"),
                ("lids", "at the tips, holding the blankets taut", "illustrative", "none"),
                share("boxes"),
            ],
            None,
            places,
            WING_SPLIT["boxes"] * wing_kg,
        ),
        Part(
            "array-gimbals",
            "Array gimbals",
            "power",
            "machinery",
            gimbal,
            "assumed",
            [
                (
                    "job",
                    "a motor turns the wing about its mast to face the Sun; another, on the mast's canister, deploys the "
                    "mast and pulls it back in before a burn",
                    "illustrative",
                    "the station's beta gimbals and mast canisters do these jobs",
                ),
                (
                    "pointing",
                    "coasting end-on to the Sun, every wing can be turned square to it; with the Sun broadside the wings, "
                    "45 degrees off its line, get at best 71% of the light",
                    "derived",
                    "a wing turns only about its own length: the cosine left is the square root of 1 - (Sun . wing)^2",
                ),
                ("mass", f"{GIMBAL_KG:.0f} kg", "assumed", "none"),
            ],
            None,
            places,
            GIMBAL_KG,
        ),
        Part(
            "array-booms",
            "Array booms",
            "power",
            "aluminium 7075",
            boom,
            "assumed",
            [
                ("length", f"{BOOM_LEN} m", "assumed", FIG["array boom length"]["source"]),
                ("tube", f"{2000 * BOOM_R:.0f} mm across, 6 mm wall", "assumed", "none"),
            ],
            6.0,
            places,
        ),
        Part(
            "array-collar",
            "Array collar",
            "power",
            "aluminium 7075",
            _disc(d["array_mount_r"] + COLLAR_T, -COLLAR_H / 2, COLLAR_H / 2, S.N_AROUND, d["array_mount_r"]),
            "illustrative",
            [
                (
                    "place",
                    f"round the power module's frame, {PWR_LEN / 2:.0f} m apart, the forward wings ending "
                    f"{clear_of_ports:.1f} m short of the safe haven's frame",
                    "illustrative",
                    "the owner's choice, 2026-12-05, to keep the docking approach clear; NASA's designs carry them at the crew end",
                ),
                ("size", f"{1000 * COLLAR_T:.0f} mm thick, {1000 * COLLAR_H:.0f} mm long", "assumed", "none"),
            ],
            1000 * COLLAR_T,
            [(0.0, 0.0, z, 0.0) for z in z_rings],
        ),
    ]
    return parts, dict(
        area=area,
        blanket_len=blanket_len,
        wing_kg=wing_kg,
        z=z_rings,
        clearance=clear,
        stowed_clearance=stowed,
        clear_of_ports=clear_of_ports,
        power=power,
        span=2 * (r_tip + LID_H),
        root_r=r_joint,
        panel=panel,
        cells=N_WINGS * 2 * n_panels * PANEL_CELLS,
    )


def room(crew, ship_key, kind) -> float:
    """Height of the first deck of that kind in that ship, in the pair's frame."""
    return next(z for k, z in crew["rooms"][ship_key] if k == kind)


def views() -> list:
    """Places worth looking at, in the body frame: where to look from and to, and where to cut the ship open.

    A cut is ("lengthwise", x): everything nearer the viewer than the plane x is removed; or ("across", z):
    everything forward of z is removed. The viewer stands on the -x side.
    """
    _, d = ship()
    t, sh = d["tank"], d["shield"]
    length, zt, zc0, crew = d["length"], d["z_tank"], d["z_crew"], d["crew"]
    ex, ey = d["mounts"][0][:2]  # the first engine, which the lengthwise cut passes through
    zc = sum(d["z_core"]) / 2
    rim = zt[0] + t["h"]  # where the first tank's barrel starts
    a = d["arrays"]
    return [
        dict(
            key="ship",
            label="Whole ship",
            target=(0, 0, length / 2),
            eye=(-370, 95, length / 2 - 115),
            cut=None,
            note=f"{length:.1f} m from the nozzle exits to the noses of the Starships, 9 m across the tanks. "
            "Aft to nose: three engines, their shields, the thrust truss, six hydrogen tanks, the power module with eight "
            "solar wings and the service compartment inside it, the safe haven lying across the ship, and two Starships side by side for the "
            "crew with a docking node in each valley between them. Antenna masts stand on both noses.",
        ),
        dict(
            key="engines",
            label="Engines",
            target=(0, 0.2, 5.0),
            eye=(-13, 6, -6),
            cut=None,
            note=f"Three 16.7 klbf engines on a {2 * ENGINE_CIRCLE:.0f} m circle, each {ENGINE_LEN} m long with a "
            f"{2 * d['exit_r']:.2f} m nozzle exit. Each carries its own shield plate; twelve struts take the thrust to the first tank's ring.",
        ),
        dict(
            key="reactor",
            label="Reactor, cut open",
            target=(ex, ey, 4.3),
            eye=(-3.9, ey + 1.5, 2.3),
            cut=("lengthwise", 0.0),
            note=f"From the nozzle up: throat {2000 * d['throat_r']:.0f} mm across, the 89 cm core in its {1000 * REFLECTOR_T:.0f} mm beryllium reflector, "
            f"the {1000 * d['t_vessel']:.0f} mm pressure vessel, the inner shield, then the shadow shield and the thrust column.",
        ),
        dict(
            key="core",
            label="Core, cut across",
            target=(ex, ey, zc),
            eye=(ex + 0.25, ey + 0.35, zc + 1.7),
            cut=("across", zc),
            note=f"{N_FUEL} fuel elements (orange) and {N_TIE} tie tubes (blue), each 19 mm across. Every tie tube carries the six fuel elements round it. "
            "Outside them: graphite filler, the beryllium reflector and the vessel wall.",
        ),
        dict(
            key="shield",
            label="Shadow shield",
            target=(ex, ey - 0.15, sh["z"] + 0.1),
            eye=(-2.7, ey + 1.0, sh["z"] + 1.3),
            cut=("lengthwise", 0.0),
            note=f"{1000 * sh['t_w']:.0f} mm of tungsten under {1000 * LIH_T:.0f} mm of lithium hydride, {2 * sh['r']:.2f} m across and set "
            f"{sh['shift']:.2f} m toward the ship's axis, so that it shades the whole ship from this engine's core.",
        ),
        dict(
            key="tank",
            label="A tank, cut open",
            target=(0, 0, zt[0] + t["length"] / 2),
            eye=(-44, 13, zt[0] - 6),
            cut=("lengthwise", 0.0),
            note=f"One of six: {t['length']:.1f} m long, a {t['barrel']:.1f} m barrel between two domes {t['h']:.2f} m deep, "
            f"{t['n_frames']} ring frames inside. It holds {HYDROGEN_KG / N_TANKS / 1e3:.1f} t of liquid hydrogen (blue) at 20 K, the engines' "
            "propellant; all six hold the same.",
        ),
        dict(
            key="tank-wall",
            label="Tank wall, close up",
            target=(0, R_HULL + 0.045, rim + 1.0),
            eye=(0.3, R_HULL + 0.08, rim + 1.85),
            cut=("across", rim + 1.0),
            note=f"The tank sliced across, seen from the nose side near the top. From the outside in: a {1000 * BUMPER_T:.0f} mm debris bumper, "
            f"a {1000 * BUMPER_GAP:.0f} mm gap, a {1000 * MLI_T:.0f} mm insulation blanket and the {1000 * t['t_barrel']:.2f} mm tank wall. "
            f"Below them is the inside of the tank; its dome, {1000 * t['t_dome']:.2f} mm thick, closes the far end.",
        ),
        dict(
            key="crew-section",
            label="Crew section",
            target=(0, 0, zc0 + 26),
            eye=(-72, 44, zc0 - 18),
            cut=None,
            note=f"Two Starships side by side, {PAIR_GAP:.0f} m apart, emptied of engines, heat shield and propellant: all "
            f"{len(crew['floors'])} decks of each are living space. Their maneuvering thrusters stay. They sit on the safe haven's "
            "frame behind them; a docking node lies in each valley between the hulls, and two caged tubes cross the gap.",
        ),
        dict(
            key="crew-cutaway",
            label="Crew section, cut open",
            target=(0, 0, zc0 + 27),
            eye=(-64, 0, zc0 + 27),
            cut=("lengthwise", 0.0),
            note="Cut down the middle, nose to the right. The upper ship is the living ship: life support, stores, showers, "
            "cabins, a gym, galley, communal decks and the bridge low in the nose. The lower is the "
            "working ship: life support, airlock, green hydroponics racks, gym, workshop, medical bay and an observation deck. "
            "Two wide tubes cross between them; the near docking node is cut away here and the far one shows between the hulls. Under thrust, down is toward "
            "the engines.",
        ),
        dict(
            key="cabins",
            label="Cabins and communal deck",
            target=(0, Y_PAIR + 0.5, zc0 + room(crew, "living", "sleep") + 5),
            eye=(-17, Y_PAIR + 6, zc0 + room(crew, "living", "sleep") + 9),
            cut=("lengthwise", 0.0),
            note="Sleeping cabins, eight to a deck, each with a porthole; above them a gym, "
            "then the galley and the communal decks with bands of windows on the outboard side.",
        ),
        dict(
            key="hydroponics",
            label="Hydroponics",
            target=(0, -Y_PAIR, zc0 + room(crew, "working", "hydroponics") + 3.5),
            eye=(-15, -Y_PAIR - 5, zc0 + room(crew, "working", "hydroponics") + 8),
            cut=("lengthwise", 0.0),
            note="Grow racks radiating from the ladder well on three decks of the working ship, with the gym and workshop above.",
        ),
        dict(
            key="bridge",
            label="Bridge",
            target=(0, Y_PAIR + 1.6, zc0 + room(crew, "living", "bridge") + 1.3),
            eye=(-10, Y_PAIR + 1.0, zc0 + room(crew, "living", "bridge") + 1.3),
            cut=("lengthwise", 0.0),
            note="The living ship's bridge, on the first wide deck of the nose: consoles and seats round the outboard side.",
        ),
        dict(
            key="haven",
            label="Safe haven",
            target=(0, 0, d["haven"]["z"]),
            eye=(-26, 22, d["haven"]["z"] + 16),
            cut=None,
            note=f"The safe haven lies crosswise behind both Starships, {2 * HAVEN_R:.1f} m across, in the same skeleton frame as the "
            f"power module. Water walls its middle {2 * SHELTER_HALF:.0f} m, where all {CREW} shelter in a solar storm; reserve "
            f"supplies fill its ends. A docking port stands at each end, {d['haven']['y_port']:.1f} m either side of the axis.",
        ),
        dict(
            key="haven-inside",
            label="Safe haven, cut open",
            target=(0, 0, d["haven"]["z"]),
            eye=(-13, 6, d["haven"]["z"] - 2),
            cut=("lengthwise", 0.0),
            note=f"Cut down the middle. The shelter in the haven's middle has {1000 * SHELTER_WATER:.0f} mm of water all round "
            f"({d['haven']['water_kg'] / 1e3:.0f} t, the ship's water store) and a floor on the aft side, which is down under thrust. "
            f"Racks of reserve supplies stand in the end bays, behind water walls with doors. Tunnels lead aft to the service "
            "compartment and forward into each Starship.",
        ),
        dict(
            key="docking-node",
            label="Docking node",
            target=(d["node"]["x"], 0, sum(d["node"]["z"]) / 2),
            eye=(d["node"]["x"] - 26, 8, sum(d["node"]["z"]) / 2 - 12),
            cut=None,
            note=f"A {len(DNODE_DECKS)}-level node in each valley between the hulls, which both Starships open into at two levels, "
            "inside a skeleton frame tied to both hulls. Each port "
            f"stands at the end of a telescoping tube, {-d['node']['port_x']:.1f} m from the axis when extended, so visiting craft "
            "come in from the side, clear of the hulls. The armor over its forward end faces ahead, so from here you see "
            "under it.",
        ),
        dict(
            key="node-nose",
            label="Docking node's armored nose",
            target=(-3.4, 0, d["node"]["z_ridge"] - 0.8),
            eye=(-8.0, 3.2, d["node"]["z_ridge"] + 7.5),
            cut=None,
            note="A skeleton frame wraps each docking node's outboard side, tied to both hulls. Its forward end is a "
            f"sensor bay under a V of armor: {1000 * ARMOR_T:.0f} mm plates over a stuffed blanket, in two faces that meet "
            f"at a ridge across the valley, right over the node's axis, each tilted back {ARMOR_SLOPE:.0f} degrees. The "
            "plates stand off the node on the frame, so a particle breaks up before it reaches it. Ports in the armor let "
            "the sensors look forward; cameras and dust panels sit on the outboard face, a magnetometer on a boom from "
            "its eave.",
        ),
        dict(
            key="node-bay",
            label="Docking node sensor bay, ridge cut away",
            target=(-3.6, 0, d["node"]["z"][1] + 1.0),
            eye=(-8.5, 4.5, d["node"]["z"][1] + 7.5),
            cut=("across", d["node"]["z"][1] + 1.62),
            note="Under the armor, on a deck over the node's top: the debris radar's array, the telescope, the lidar, the "
            "particle telescope and neutron spectrometer for space weather, and the bay's electronics. The ridge "
            f"stands {SS.Z_NOSE - 2.0 - (d['node']['z_ridge'] - zc0):.1f} m below the two thrusters that fire across "
            "each valley, and the outboard face falls away under their plumes.",
        ),
        dict(
            key="node-joints",
            label="Docking node frame: joints, rings and hull pads",
            target=(d["node"]["x"] - 1.3, 2.2, d["node"]["ring_z"][-2]),
            eye=(-8.2, 5.0, d["node"]["ring_z"][-2] + 3.0),
            cut=None,
            note="How the frame is held. A hub at every joint takes the tubes. At each station along the node a ring goes "
            "round its barrel, and a strut from each longeron runs straight at the node's axis to a lug on the ring. Each "
            "tie to a Starship ends in a socket on a pad bolted to the hull's skin. The node's own hull is drawn as its "
            "debris bumper: bolted panels in staggered rows.",
        ),
        dict(
            key="docking-tube",
            label="Docking tube, cut open",
            target=((d["node"]["x"] + d["node"]["port_x"]) / 2, 0, d["node"]["port_z"]),
            eye=((d["node"]["x"] + d["node"]["port_x"]) / 2 - 3, -6, d["node"]["port_z"] + 11),
            cut=("across", d["node"]["port_z"]),
            note=f"The tube runs out from the node's wall in {len(TELE_SEGS)} nested sections, {TELE_LEN} m each, "
            f"{2 * TELE_SEGS[0]:.1f} m across at the base, overlapping {TELE_OVERLAP} m where the seals sit. Extended, the port "
            f"is {-d['node']['port_x']:.1f} m from the axis; stowed, {-d['node']['stowed_x']:.1f} m. Tick 'Docking tubes, "
            "stowed' in the parts list, and untick the extended ones, to see it pulled in.",
        ),
        dict(
            key="crew-tubes",
            label="Tubes between the ships",
            target=(0, 0, zc0 + crew["floors"][TUNNEL_DECKS[0]] + TUBE_DZ),
            eye=(-13, 2, zc0 + crew["floors"][TUNNEL_DECKS[0]] - 8),
            cut=None,
            note=f"Two tubes {2 * BETWEEN_R:.0f} m across join the ships, each in a cage. From the bore out: a "
            f"{1000 * SHELL_T:.0f} mm wall, {1000 * HDPE_T:.0f} mm of polyethylene against radiation, a cloth blanket and a "
            f"{1000 * TUBE_BUMPER_T:.0f} mm debris bumper.",
        ),
        dict(
            key="tube-hatches",
            label="Inside a tube between the ships",
            target=(0, Y_PAIR - R_HULL + 1.0, zc0 + crew["floors"][TUNNEL_DECKS[1]] + TUBE_DZ - 0.1),
            eye=(0.35, -1.2, zc0 + crew["floors"][TUNNEL_DECKS[1]] + TUBE_DZ + 0.3),
            cut=None,
            note=f"Each end of a tube between the ships opens through the hull into a ship by a {2 * HATCH_R:.1f} m round "
            "hatch. Each hatch opens into its own ship, so that ship's air would hold it shut if the tube lost "
            f"pressure. {d['n_hatches']} hatches like it join the tubes, the docking nodes, the safe haven and the ships, "
            "all shown open.",
        ),
        dict(
            key="service",
            label="Service compartment",
            target=(0, 0, d["z_pwr"] + d["svc"]["z0"] + d["svc"]["length"] / 2),
            eye=(-22, 12, d["z_pwr"] - 4),
            cut=("lengthwise", 0.0),
            note=f"A pressurised compartment in the power module's frame, between its two equipment decks, which the crew climb down into from the "
            f"safe haven. Inside: a year's supplies for {CREW} on racks round the wall. Outside: {d['svc']['n_batt']} battery units "
            f"on rails, checked through portholes, and {d['svc']['n_bcdu']} charge-discharge units outboard of them.",
        ),
        dict(
            key="power-module",
            label="Power module",
            target=(0, 0, d["z_pwr"] + PWR_LEN / 2),
            eye=(-30, 18, d["z_pwr"] - 6),
            cut=None,
            note=f"An open frame {2 * PWR_R:.0f} m across and {PWR_LEN:.0f} m long, wider than the hull, between the last tank "
            f"and the safe haven. Spokes join each end to a ring the size of the hull. A collar round it at each of two stations "
            f"carries four wings. Inside it: an equipment deck at each end, and between them the {SERVICE_LEN:.0f} m service "
            "compartment with its batteries; the crew tunnel runs down its middle.",
        ),
        dict(
            key="equipment",
            label="Aft equipment deck, cut open",
            target=(2.5, 0, d["z_pwr"] + d["equip"]["decks"][0] + 0.7),
            eye=(-10, 4, d["z_pwr"] + d["equip"]["decks"][0] + 2),
            cut=("lengthwise", 0.0),
            note=f"A deck across each end of the power module's frame, either side of the service compartment. On the aft deck: {CMG_N} control "
            "moment gyroscopes like the station's, the pump and ammonia tank of the coolant loop that serves the batteries, and "
            "two pallets of spare units.",
        ),
        dict(
            key="equipment-forward",
            label="Forward equipment deck, cut open",
            target=(2.5, 0, d["z_pwr"] + d["equip"]["decks"][1] + 0.5),
            eye=(-10, 4, d["z_pwr"] + d["equip"]["decks"][1] + 3),
            cut=("lengthwise", 0.0),
            note="On the forward deck, by the safe haven: eight oxygen tanks round the outside and four nitrogen tanks nearer "
            "the crew tunnel, which passes through the deck's middle.",
        ),
        dict(
            key="comms",
            label="Antennas and sensors",
            target=(0, 0, d["comms"]["z_tip"] + 1),
            eye=(-22, 15, d["comms"]["z_tip"] - 7),
            cut=None,
            note=f"A mast {MAST_LEN} m tall on each nose carries a {HGA_D:.0f} m dish on a gimbal, a laser terminal with a "
            f"{100 * LASER_D:.0f} cm telescope and three star trackers. Low-gain antennas stand on the haven frame's corners, and "
            "every docking port has a lidar on each side.",
        ),
        dict(
            key="arrays",
            label="Solar arrays",
            target=(0, 0, sum(a["z"]) / 2),
            eye=(-150, 100, sum(a["z"]) / 2 - 120),
            cut=None,
            note=f"Eight wings laid out like the space station's, {a['span']:.0f} m tip to tip, four on each of two collars "
            f"round the power module's wide frame, turned 45 degrees off the haven's ports. {ARRAY_AREA:,.0f} m2 of blanket give {a['power'][MARS_AU] / 1e3:.0f} kW at Mars against the "
            f"{POWER_NEED_W / 1e3:.0f} kW the ship needs. Each turns on its gimbal to face the Sun, and rolls up for a burn.",
        ),
        dict(
            key="array-root",
            label="A wing's root: mount, gimbal and mast",
            target=(*(np.array([1.0, 1.0]) * (a["root_r"] + 0.6) / math.sqrt(2.0)), a["z"][0]),
            eye=(*(np.array([1.0, 1.0]) * (a["root_r"] + 0.6) / math.sqrt(2.0) + [-4.2, 1.2]), a["z"][0] - 3.2),
            cut=None,
            note="Each wing stands on a boom from the collar round the power module's frame, braced at its base plate. At "
            "the boom's end the beta gimbal: a motor on its side turns the wing about its length to face the Sun. Then "
            "the mast's canister, with the motor that deploys the mast and pulls it back in before a burn, between "
            "the two blanket boxes; the lattice mast runs out between the blankets to the lids at the tip.",
        ),
        dict(
            key="array-cells",
            label="Solar cells, close up",
            target=(*(np.array([1.0, 1.0]) * 14.0 / math.sqrt(2.0)), a["z"][0] + 3.6),
            eye=(
                *(
                    np.array([1.0, 1.0]) * 14.0 / math.sqrt(2.0)
                    + np.array([-1.0, 1.0]) * 2.6 / math.sqrt(2.0)
                    + [0.9, 0.9]
                ),
                a["z"][0] + 2.6,
            ),
            cut=None,
            note=f"The blankets carry the station's pattern: panels {1000 * a['panel']:.0f} mm fold to fold, {PANEL_CELLS} cells "
            f"to a panel, a copper bus strip down each long edge. {a['cells']:,} cells in all. The back is amber film.",
        ),
    ]


def summary() -> dict:
    """The solids set against the fleet design's figures."""
    parts, d = ship()
    budget = {
        "engines": ("Engines, three", N_ENGINES * ENGINE_KG),
        "shield": ("Shadow shield", SHIELD_KG),
        "tanks": ("Tanks, truss, skirts and lines", TANK_BUDGET_KG),
        "propellant": ("Liquid hydrogen", HYDROGEN_KG),
        "crew": ("Crew, service, docking, arrays", MODULE_KG),
    }
    kg, rows, moment = {}, [], 0.0
    for g, (label, allowed) in budget.items():
        group = [
            p
            for p in parts
            if p.group == g
            or (g, p.group)
            in (
                ("tanks", "structure"),
                ("crew", "interior"),
                ("crew", "power"),
                ("crew", "docking"),
                ("crew", "service"),
                ("crew", "haven"),
                ("crew", "comms"),
            )
        ]  # the truss, skirts and lines count as tank structure; the arrays, service, docking, haven and comms as the crew's
        w = np.array([p.copy_kg for p in group for _ in p.places])
        zc = np.array([S.centroid(mesh)[2] for p in group for mesh in placed(p)])
        kg[g] = float(w.sum())
        rows.append(dict(group=g, label=label, solids_kg=kg[g], budget_kg=allowed))
        moment += allowed * float((w * zc).sum() / w.sum())  # the fleet's mass for the group, at its solids' centre
    total = sum(allowed for _, allowed in budget.values())
    t, sh, a = d["tank"], d["shield"], d["arrays"]
    crew_kg = sum(p.total_kg for p in parts if p.group in ("crew", "interior"))
    steel_kg = sum(p.total_kg for p in parts if p.key in ("pair-ring", "pair-nose", "pair-aft-dome"))
    cabins = 8 * sum(1 for k, _ in d["crew"]["rooms"]["living"] if k == "sleep")
    extra = kg["crew"] - MODULE_KG
    dv = lambda m0: ENGINE_ISP * 9.80665 * math.log(m0 / (m0 - HYDROGEN_KG)) / 1e3  # noqa: E731  ideal, every tank emptied
    power_kg = sum(p.total_kg for p in parts if p.group == "power")
    dock_kg = sum(p.total_kg for p in parts if p.group == "docking")
    svc_kg = sum(p.total_kg for p in parts if p.group == "service")
    comms_kg = sum(p.total_kg for p in parts if p.group == "comms")
    pwr_kg = sum(p.total_kg for p in parts if p.key.startswith("pwr-"))
    hv, nd = d["haven"], d["node"]
    lever = sum(a["z"]) / len(a["z"]) - moment / total  # from the centre of mass, full tanks, to the wings' middle
    torque = SUN_PRESSURE * ARRAY_AREA * lever
    hours = d["equip"]["momentum"] / torque / 3600.0
    findings = [
        f"Length. Domed tank ends, {100 * ULLAGE:.0f}% ullage, the {PWR_LEN:.0f} m power module and the "
        f"{d['crew']['length']:.1f} m Starships make the ship {d['length']:.1f} m long. The fleet layout's flat-ended tanks "
        f"and 12 m crew module gave {FLEET_LENGTH} m.",
        f"Tank wall. {TANK_PA / 1e3:.0f} kPa in a 9 m tank needs a {1000 * t['t_barrel']:.1f} mm barrel and {1000 * t['t_dome']:.1f} mm domes "
        f"in aluminium-lithium. Thrust adds {t['thrust_stress_pa'] / 1e6:.1f} MPa to the barrel, which is small beside the pressure stress.",
        f"Tank budget. The walls, frames, insulation, bumpers, skirts, truss and lines modelled here weigh {kg['tanks'] / 1e3:.1f} t. "
        f"The fleet design allows {TANK_BUDGET_KG / 1e3:.1f} t, so {(TANK_BUDGET_KG - kg['tanks']) / 1e3:.1f} t is not yet given to any part "
        f"(valves, coolers to stop boil-off, wiring, joints, margin).",
        f"Shield. Five tonnes buys each engine a plate {2 * sh['r']:.2f} m across: {1000 * sh['t_w']:.0f} mm of tungsten and "
        f"{1000 * LIH_T:.0f} mm of lithium hydride. The tungsten lets through about {100 * sh['through_w']:.0f}% of 2 MeV gamma rays. "
        f"Full tanks put {d['hydrogen_mfp']:.0f} mean free paths of hydrogen behind it; that cover drains away with the propellant. "
        f"The crew's dose is not calculated.",
        f"Engine. One engine's modelled parts weigh {kg['engines'] / N_ENGINES:.0f} kg. Its thrust-to-weight in the paper gives {ENGINE_KG:.0f} kg; "
        f"valves, lines, drum drives and the control drums are not modelled.",
        f"Crew section. Two Starships side by side, emptied of engines, heat shield, flaps and propellant, keep their 3.97 mm steel "
        f"hulls, nose cones, aft domes and maneuvering thrusters and become {len(d['crew']['floors'])} decks each, "
        f"{d['crew']['deck_area']:,.0f} m2 of floor per ship. The living ship holds {cabins} cabins, showers, the galley, communal decks "
        "with windows, a gym and the bridge; the working ship holds life support, the airlock, hydroponics, a gym, "
        "workshops and a medical bay. Two wide tubes and the two docking nodes join them, and a tunnel from each leads aft to the safe "
        "haven. Cabin pressure puts "
        f"{d['crew']['hoop'] / 1e6:.0f} MPa in the hull wall.",
        f"Crew section mass. The pair weighs {crew_kg / 1e3:.0f} t as modelled, {steel_kg / 1e3:.0f} t of it Starship steel. With the "
        f"power module and what it carries, the safe haven, docking nodes, arrays and antennas the row is {kg['crew'] / 1e3:.0f} t against the fleet's {MODULE_KG / 1e3:.0f} t crew module. "
        f"Carrying the same hydrogen, Drover leaves at {(total + extra) / 1e3:,.0f} t instead of {total / 1e3:,.0f} t, and its ideal "
        f"speed change with every tank emptied falls from {dv(total):.1f} to {dv(total + extra):.1f} km/s, so every trip gets slower; "
        "the fleet benchmark must be rerun for the new times. Not modelled yet: life support machinery, power systems and what "
        "the Starships' own stores hold; the year's supplies are in the service compartment.",
        f"Safe haven. A module {2 * HAVEN_R:.1f} m across and {2 * HAVEN_HALF:.0f} m long lies crosswise behind both Starships, "
        f"in a box frame like the power module's that is also the mount. Its middle {2 * SHELTER_HALF:.0f} m is the shelter: "
        f"{hv['shelter_m2']:.0f} m2 of floor inside {1000 * SHELTER_WATER:.0f} mm of water all round, where all {CREW} sit out a "
        f"solar storm, or wait if a Starship loses its air. The {hv['water_kg'] / 1e3:.0f} t of water is the ship's store as well "
        f"as the shield. Its end bays hold {hv['supplies_kg'] / 1e3:.1f} t of reserve supplies, {HAVEN_RESERVE_DAYS:.0f} days for "
        f"the crew. A port to the international docking standard stands at each end, {hv['y_port']:.1f} m either side of the "
        f"axis. It weighs {hv['kg'] / 1e3:.0f} t, counted with the crew section; its own air and power are not modelled.",
        f"Docking nodes. One in each valley between the hulls: {len(DNODE_DECKS)} levels, two of which both Starships open into, each node with a port "
        f"at the end of a telescoping tube. Extended, the tube puts the port {-nd['port_x']:.1f} m from the axis, out where a "
        f"visitor can reach it without coming near the hulls; stowed, {-nd['stowed_x']:.1f} m. With the haven's two that makes four "
        f"places to dock. The two nodes weigh {dock_kg / 1e3:.1f} t and balance each other across the axis. The tubes' seals, "
        "drives and latches are not modelled.",
        f"Crew tubes. The two tubes between the ships are now {2 * BETWEEN_R:.0f} m across, with {1000 * HDPE_T:.0f} mm of "
        f"polyethylene ({HDPE_T * 95:.0f} g/cm2) under a stuffed Whipple shield like the station's, each in its own cage. With the "
        "two docking nodes and the safe haven there are five separate ways between the ships. The tunnels to the haven keep "
        f"the {2 * TUBE_R:.1f} m bore and the Whipple shield.",
        f"Power. {CREW} people need {POWER_NEED_W / 1e3:.0f} kW: {LIFE_W / 1e3:.0f} kW of life support each and "
        f"{(COOLER_W + COMMS_W) / 1e3:.0f} kW for the boil-off coolers and communications, as NASA's DRA 5.0 budgets them. "
        f"{ARRAY_AREA:,.0f} m2 of arrays on eight wings give {a['power'][1.0] / 1e3:,.0f} kW near Earth, "
        f"{a['power'][MARS_AU] / 1e3:.0f} kW at Mars and {a['power'][CERES_AU] / 1e3:.0f} kW at Ceres, "
        f"{100 * a['power'][CERES_AU] / POWER_NEED_W:.0f}% of the need there. The wings and the power module weigh "
        f"{power_kg / 1e3:.1f} t ({pwr_kg / 1e3:.1f} t of it the module's frame) and span {a['span']:.0f} m tip to tip, all eight "
        f"on the {PWR_LEN:.0f} m power module, {2 * PWR_R:.0f} m across, after the last tank. Deployed, "
        f"their tips stick {-1000 * a['clearance']:.0f} mm out of the shield's shadow at the plate, so they roll up for every burn (rolled up "
        f"they are {1000 * a['stowed_clearance']:.0f} mm inside it), and {d['svc']['n_batt']} station-type batteries, "
        f"{d['svc']['energy_kwh']:,.0f} kWh, carry the ship through the longest burn.",
        f"Communications. A {MAST_LEN} m mast on each Starship's nose carries a {HGA_D:.0f} m dish like the Mars "
        f"Reconnaissance Orbiter's and a laser terminal with a {100 * LASER_D:.0f} cm telescope like the one NASA flew on "
        "Psyche; three star trackers on each mast fix the attitude. Four low-gain antennas on the haven's frame need no "
        "pointing. Every docking port has two rendezvous sensors (a flash lidar and a camera, as Orion carries). "
        f"They weigh {comms_kg / 1e3:.1f} t; radios, amplifiers and the ship's computers are not modelled. The masts stand "
        f"{d['comms']['top'] - d['comms']['z_tip']:.1f} m past the noses and sit inside the shields' shadow.",
        f"Service compartment. {SERVICE_LEN:.0f} m long, it rides in the power module's frame between the two equipment decks, "
        f"so it needs no truss of its own. The crew climb down into it: {d['svc']['supplies_kg'] / 1e3:.1f} t of "
        f"supplies, a year for {CREW} at NASA's {CONSUMABLES_KG / 6 / 1e3:.2f} t a person, on racks inside, and the batteries on "
        f"rails outside, checked through portholes, with {d['svc']['n_bcdu']} charge-discharge units of {BCDU_W / 1e3:.1f} kW "
        "outboard of them.",
        f"Equipment. A deck across the frame at each end of the compartment; together they carry {CMG_N} control moment gyroscopes "
        f"({d['equip']['momentum']:,.0f} N m s in all, as the station's four), the coolant loop's pump and ammonia tank, "
        f"{d['equip']['spares_kg'] / 1e3:.1f} t of spare units, {d['equip']['o2_kg']:.0f} kg of oxygen ({O2_DAYS:.0f} days of "
        f"breathing) and {N2_KG:.0f} kg of nitrogen. With the compartment they weigh {svc_kg / 1e3:.1f} t. Sunlight pressing on the "
        f"wings, {lever:.0f} m forward of the centre of mass, twists the ship with {torque:.1f} N m when the Sun is broadside; "
        f"the gyroscopes are full after {hours:.0f} hours of that, so the ship must coast end-on to the Sun or dump the "
        f"momentum with thrusters that often. The coolant loop has no radiators yet: the ship has none at all, "
        f"and its {POWER_NEED_W / 1e3:.0f} kW of power ends up as heat.",
    ]
    return dict(
        rows=rows,
        length_m=d["length"],
        fleet_length_m=FLEET_LENGTH,
        com_m=moment / total,
        fleet_com_m=FLEET_COM,
        total_solids_kg=sum(r["solids_kg"] for r in rows),
        total_budget_kg=sum(r["budget_kg"] for r in rows),
        findings=findings,
    )


if __name__ == "__main__":
    s = summary()
    print(
        f"{NAME}: {s['length_m']:.1f} m long (fleet layout {s['fleet_length_m']} m); centre of mass "
        f"{s['com_m']:.1f} m from the aft end, {100 * s['com_m'] / s['length_m']:.1f}% of the length "
        f"(fleet layout {s['fleet_com_m']} m, {100 * s['fleet_com_m'] / s['fleet_length_m']:.1f}%)"
    )
    for r in s["rows"]:
        print(f"  {r['label']:32s} solids {r['solids_kg'] / 1e3:8.1f} t   fleet figure {r['budget_kg'] / 1e3:8.1f} t")
    print(
        f"  {'Total':32s} solids {s['total_solids_kg'] / 1e3:8.1f} t   fleet figure {s['total_budget_kg'] / 1e3:8.1f} t"
    )
    for f in s["findings"]:
        print(" -", f)
