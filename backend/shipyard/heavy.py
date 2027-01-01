"""Drover Heavy field review. One manifest supplies physical assemblies and the offline inspector.

Run from backend with python -m shipyard.viewer --ship heavy --offline --out heavy.html.
Body coordinates are metres. A berthed craft points its roof at the carrier, then flies straight
out along +z. Local surface coordinates instead have +z up. No camera changes this configuration.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from functools import cache
from pathlib import Path

import numpy as np

from . import drover, heavy_terrain
from . import heavy_carrier as carrier
from . import heavy_crew as crew
from . import heavy_freight as freight
from . import heavy_shroud as shroud
from . import solids as S
from .heavy_motion import PLUME_DEG
from .parts import MATERIALS, Part, placed

__all__ = ["MATERIALS", "assembly", "ship", "summary", "viewer_data", "viewer_parts", "views"]
NAME = "Drover Heavy"
SUBTITLE = "Mars landers  /  Revision 1"
R_HULL = drover.R_HULL
GROUPS = [*crew.GROUPS, *freight.GROUPS, *shroud.GROUPS, *carrier.GROUPS, *drover.GROUPS, ("site", "Surface reference")]
SURFACES = carrier.SURFACES
HOLES = carrier.HOLES
FIG = {**shroud.FIG, **carrier.FIG, **crew.FIG, **freight.FIG}
SURFACE_Y = 9.0


@dataclass(frozen=True)
class Mission:
    label: str
    view: str
    carrier: bool
    crew: str | None
    freight: str | None
    note: str
    doors: tuple[float, float] = (0.0, 0.0)
    departing: str | None = None


STATES = {
    "both": Mission(
        "Both docked",
        "armored",
        True,
        "docked",
        "docked",
        "Both vehicles travel feet first inside independent shields. Staggered layers cover the front, flanks and aft annuli. Impact resistance is unverified.",
    ),
    "parting": Mission(
        "Doors halfway open",
        "door-sweep",
        True,
        "docked",
        "docked",
        "Inspection stop. Both door pairs remain captive on their rails. Release inhibited while any required panel is moving.",
        (0.5, 0.5),
    ),
    "release-crew": Mission(
        "Open crew sleeve",
        "crew-gate",
        True,
        "docked",
        "docked",
        "Crew port open for transfer. Seal the pressure gates and verify the panel locks before release. Freight stays enclosed.",
        (1, 0),
    ),
    "depart-crew": Mission(
        "Crew clear",
        "crew-away",
        True,
        "docked",
        "docked",
        "Crew lander 12 m off the port. The pressure gates and bore cover have closed. Kinematic pose only. Balance release forces and inhibit jets through the sleeve. Guidance is unproven.",
        (1, 0),
        "crew",
    ),
    "release-freight": Mission(
        "Open freight sleeve",
        "freight-gate",
        True,
        "docked",
        "docked",
        "Freight departure requires a clear guide path and latched panels. The crew vehicle remains enclosed.",
        (0, 1),
    ),
    "depart-freight": Mission(
        "Freight clear",
        "freight-away",
        True,
        "docked",
        "docked",
        "Freight lander 12 m off the port. The pressure gates and bore cover have closed. Kinematic pose only. Balance release forces and inhibit jets through the sleeve. Guidance is unproven.",
        (0, 1),
        "freight",
    ),
    "exposed": Mission(
        "Both sleeves open",
        "open-gates",
        True,
        "docked",
        "docked",
        "Inspection only. The panels have translated clear of both bores. Operate one berth at a time in flight.",
        (1, 1),
    ),
    "sealed": Mission(
        "Empty and enclosed",
        "armored",
        True,
        None,
        None,
        "Both landers away. Closing the outer panels again shields the empty transfer ports.",
    ),
    "crew": Mission(
        "Crew only",
        "armored",
        True,
        "docked",
        None,
        "The freight berth is shut. Sending freight separately requires its own transfer and capture.",
    ),
    "freight": Mission(
        "Freight only",
        "armored",
        True,
        None,
        "docked",
        "The crew berth is shut. No passenger provision in the cargo bay.",
    ),
    "empty": Mission(
        "Carrier alone",
        "berths",
        True,
        None,
        None,
        "Two independently sealed inner berths. Outer panels parked to expose the docking apertures.",
        (1, 1),
    ),
    "entry": Mission(
        "Crew entry",
        "cr-entry",
        False,
        "entry",
        None,
        "Inflated decelerator. Heating, trim and inflation are unverified. An intact shield can recontact the craft after release.",
    ),
    "freight-entry": Mission(
        "Freight entry",
        "fr-entry",
        False,
        None,
        "entry",
        "Independent freight descent. Heat margin, trim and inflation remain unverified. A safe release path is required.",
    ),
    "deployed": Mission(
        "Both on Mars",
        "surface",
        False,
        "landed",
        "landed",
        "Shown together at the same scale. Actual landing site spacing requires a plume and debris analysis.",
    ),
    "open": Mission(
        "Open freight bay",
        "fr-route",
        False,
        "landed",
        "open",
        "The shutters clear the lane before the platform moves.",
    ),
    "unloading": Mission(
        "Rover transfer",
        "fr-unloading",
        False,
        "landed",
        "unloading",
        "The loaded platform moves beyond the bay. No surface crane is credited.",
    ),
    "extended": Mission(
        "Lift outboard",
        "fr-route",
        False,
        "landed",
        "extended",
        "The hoist supports the loaded platform beyond the vehicle.",
    ),
    "lowered": Mission(
        "Lower to grade", "fr-route", False, "landed", "lowered", "Set the toe down and release the wheel locks."
    ),
    "clear": Mission(
        "Rover clear",
        "fr-route",
        False,
        "landed",
        "clear",
        "The rover has driven off the powered platform. The equipment sleds go next.",
    ),
    "bags": Mission(
        "Transfer canisters",
        "fr-route",
        False,
        "landed",
        "bags",
        "The separately sealed supply canisters travel after the equipment.",
    ),
    "unloaded": Mission(
        "Surface access",
        "fr-unloaded",
        False,
        "unloaded",
        "unloaded",
        "Ground delivery and medical access. Flat grade is an assumption.",
    ),
    "transfer": Mission(
        "Dust lock transfer",
        "cr-transfer",
        False,
        "transfer",
        "unloaded",
        "The outer door seals before the cabin opens. Pressure cycling and decontamination are unverified.",
    ),
    "ascent": Mission(
        "Crew liftoff",
        "cr-ascent",
        False,
        "ascent",
        "unloaded",
        "The landing base stays on Mars. Plume strike, ejecta and damage during separation remain unresolved.",
    ),
    "recover": Mission(
        "Crew captured",
        "capture",
        True,
        "redocked",
        None,
        "Crew cabin back in the sleeve. Approach with jets inhibited before entering the sleeve. Alignment, braking and capture remain unverified.",
        (1, 0),
    ),
    "redocked": Mission(
        "Return module docked",
        "return",
        True,
        "redocked",
        None,
        "Inhibit jets before capture. The carrier blocks forward exhaust. Replace the landing base before another sortie.",
    ),
}
ORBIT = [k for k, s in STATES.items() if s.carrier]
SURFACE = [k for k, s in STATES.items() if not s.carrier and s.crew and s.freight]


@dataclass(frozen=True)
class Placement:
    """Whole component transform outside a part's own rotation and translation."""

    part: Part
    y: float = 0.0
    z: float = 0.0
    flip: bool = False

    def poses(self):
        sign = -1 if self.flip else 1
        return [(x, self.y + sign * y, self.z + sign * z, a, self.flip) for x, y, z, a in self.part.places]

    def physical(self):
        # Rx(pi) Rz(a) = Rz(-a) Rx(pi). This keeps Shipyard's native xyza placements for OBJ and analyses.
        if not self.flip and not self.y and not self.z:
            return self.part
        v, f = self.part.mesh
        places = [(x, y, z, -a if flip else a) for x, y, z, a, flip in self.poses()]
        return replace(self.part, mesh=(v * [1, -1, -1], f) if self.flip else self.part.mesh, places=places)


@cache
def _manifest(state):
    m = STATES[state]
    instances = []
    dims = {}
    if m.carrier:
        fixed, base = carrier.build(
            bool(m.crew) and m.departing != "crew", bool(m.freight) and m.departing != "freight"
        )
        panels = shroud.build(base["port_z"], *m.doors)
        kg = sum(p.total_kg for p in panels)
        dims = dict(base, shroud_kg=kg, door_fractions=m.doors)
        for k in ("carrier_kg", "added_kg", "growth_kg"):
            dims[k] += kg
        instances.extend(Placement(p) for p in [*fixed, *panels])
    elif state in SURFACE:
        instances.extend(Placement(p) for p in heavy_terrain.build())
    for name, model, phase, side in (("crew", crew, m.crew, 1), ("freight", freight, m.freight, -1)):
        if phase is None:
            continue
        parts, vehicle = model.build(phase)
        if m.carrier:
            y, z = side * drover.Y_PAIR, dims["port_z"] + vehicle["height"] + (12 if name == m.departing else 0)
        else:
            y, z = (side * SURFACE_Y if state in SURFACE else 0.0), 0.0
        instances.extend(Placement(p, y, z, m.carrier) for p in parts)
        dims = {**dims, name + "_vehicle": vehicle}
    if len({i.part.key for i in instances}) != len(instances):
        raise ValueError(f"duplicate part keys in {state}")
    return instances, dims


def bounds(parts):
    """Full hardware envelope, including deployed equipment. Excludes terrain and inactive reference poses."""
    limits = [(v.min(0), v.max(0)) for p in parts if p.group != "site" and p.shown for v, _ in placed(p)]
    low, high = zip(*limits)
    return np.min(low, 0), np.max(high, 0)


@cache
def assembly(state="both"):
    instances, dims = _manifest(state)
    parts = [i.physical() for i in instances]
    lower, upper = bounds(parts)
    return parts, dict(dims, state=state, length=float(upper[2] - lower[2]), bounds_m=[lower.tolist(), upper.tolist()])


def ship():
    parts, dims = assembly("both")
    # Some figures, including the measured rack capacities, are generated during assembly.
    for module in (carrier, shroud, crew, freight):
        FIG.update(module.FIG)
    return parts, dims


def _same(a, b):
    return a is b or (
        a.material == b.material
        and a.label == b.label
        and a.group == b.group
        and a.mass_kg == b.mass_kg
        and a.tag == b.tag
        and a.claims == b.claims
        and a.opacity == b.opacity
        and a.thickness_mm == b.thickness_mm
        and a.shown == b.shown
        and all(np.array_equal(x, y) for x, y in zip(a.mesh, b.mesh))
    )


@cache
def _catalogue():
    """Store each local mesh once. Tank contents and deforming mechanisms can have phase-specific geometry."""
    variants, catalogue, poses = {}, [], {}
    for key in STATES:
        poses[key] = {}
        for item in _manifest(key)[0]:
            p = item.part
            same_key = variants.setdefault(p.key, [])
            identity = next((name for name, old in same_key if _same(p, old)), None)
            if identity is None:
                identity = p.key if not same_key else f"{p.key}--{key}"
                same_key.append((identity, p))
                catalogue.append(replace(p, key=identity))
                if p.key in SURFACES:
                    SURFACES[identity] = SURFACES[p.key]
            poses[key][identity] = item.poses()
    return catalogue, poses


def viewer_parts():
    return _catalogue()[0]


def detail_script():
    """Trusted local Three.js extensions. Never interpret a manifest string as code."""
    modules = ("heavy_finishes.js", "heavy_markings.js", "heavy_terrain.js", "heavy_plume.js", "heavy_shroud.js")
    return (
        "\n".join(Path(__file__).with_name(name).read_text(encoding="utf-8") for name in modules)
        + """
const detailLayer = (() => {
  const ctx = { THREE, D, parts, scene, root, renderer, camera, clip, state, stats };
  const updates = [landerFinishes(ctx), landerMarkings(ctx), landingSite(ctx), departureEnvelope(ctx), shroudFinishes(ctx)].filter(Boolean);
  return { update: s => { for (const step of updates) step(s); } };
})();
"""
    )


def _offset(view, y):
    def move(pt):
        return (pt[0], pt[1] + y, pt[2])

    return dict(
        view,
        eye=move(view["eye"]),
        target=move(view["target"]),
        up=view.get("up", (0, 0, 1)),
        labels=[dict(x, at=move(x["at"])) for x in view.get("labels", [])],
    )


def _view(key, label, states, eye, target, note, labels=(), up=(0, 1, 0)):
    return {
        "key": key,
        "label": label,
        "missions": states,
        "eye": eye,
        "target": target,
        "note": note,
        "up": up,
        "labels": [{"at": p, "text": t, "side": s} for p, t, s in labels],
        "cut": None,
    }


def views():
    _, d = ship()
    z, length = d["port_z"], d["length"]
    h = d["crew_vehicle"]["height"]
    f = d["freight_vehicle"]["height"]
    entry = (0, 0, z + 5)
    head = (0, 0, z + 51)
    nose = (20, 4, z + 46)
    cut = ("lengthwise", 0.0)
    result = [
        _view(
            "armored",
            "Transit protection",
            ORBIT,
            nose,
            entry,
            f"Two captive enclosures add {d['shroud_kg'] / 1000:.2f} t. The port rings are inside the sleeves. No panel is discarded.",
        ),
        dict(
            _view(
                "shield-cut",
                "Inside the shields",
                ORBIT,
                (-42, 0, z + 5),
                entry,
                "Midline section. The sleeves surround both landers. The docking walls and annular liners close the aft edges. Impact and puncture limits remain unknown.",
                [((0, 6, z + h), "Crew landing base", "left"), ((0, -6, z + f), "Freight underside", "right")],
            ),
            cut=cut,
        ),
        _view(
            "bow",
            "Forward faces",
            ORBIT,
            head,
            entry,
            "View along the incoming flight direction. Each sliding face has staggered joints between its layers.",
        ),
        dict(
            _view(
                "door-sweep",
                "Panel travel",
                ["parting", "both", "exposed"],
                head,
                entry,
                "Captive powered panels at three stops. Before either vehicle moves, confirm its own pair is fully open and latched.",
            ),
            stepLabel="Move panels",
            steps=["both", "parting", "exposed"],
        ),
        _view("crew-gate", "Crew aperture", ["release-crew"], head, entry, "Only the crew side is exposed."),
        _view(
            "freight-gate", "Freight aperture", ["release-freight"], head, entry, "Only the freight side is exposed."
        ),
        _view(
            "open-gates",
            "Both apertures",
            ["exposed"],
            head,
            entry,
            "Maintenance configuration. Both shutters are at their open stops.",
        ),
        _view(
            "crew-away",
            "Crew release",
            ["depart-crew"],
            (45, 4, z + 19),
            (0, 0, z + 10),
            "The freight shutters stay closed. Separation impulse and drift control are unproven.",
        ),
        _view(
            "freight-away",
            "Freight release",
            ["depart-freight"],
            (45, -4, z + 19),
            (0, 0, z + 9),
            "The crew shutters stay closed. Separation impulse and drift control are unproven.",
        ),
        _view(
            "capture",
            "Cabin recovery",
            ["recover"],
            (-8, 6, z + 29),
            (0, 6, z + 2),
            "The landing base is absent. Passive final approach through a narrow sleeve requires separate validation.",
        ),
        _view(
            "paired",
            "Twin berths",
            ORBIT,
            (38, 6, z + 15),
            (0, 0, z),
            "Facing the bow. Living ship above, working ship below. The two roof rings mate at the same station.",
        ),
        _view(
            "ship",
            "Whole ship",
            ORBIT,
            (-0.92 * length, 0.21 * length, 0.35 * length),
            (0, 0, 0.48 * length),
            f"Both docked span {length:.2f} m. The docking plane is {z:.2f} m from the nozzle exits.",
        ),
        dict(
            _view(
                "plume",
                "Exhaust clearance",
                ["ascent"],
                (-14, 6.5, 7.4),
                (0, SURFACE_Y, 5.6),
                f"Centreline cut through the launch well. Rings every 0.5 m on assumed {PLUME_DEG:g}° exhaust cones. "
                "The jets expand into the liner. Backflow, impingement and ejecta are unverified.",
                [
                    ((0, SURFACE_Y + 3.05, 3.7), "Liner impingement", "right"),
                    ((0, SURFACE_Y - 1.43, 7.4), "Exhaust envelope", "left"),
                ],
                (0, 0, 1),
            ),
            cut=("lengthwise", 0.0),
        ),
        dict(
            _view(
                "return",
                "Return collar",
                ["redocked"],
                (-14, 10, z + 9),
                (0, 6, z + 0.38 * h),
                "Roof first, shown in section behind the closed shield. The landing base is still on Mars.",
            ),
            cut=cut,
        ),
        _view(
            "crew-profile",
            "Crew exterior",
            ["deployed", "unloading", "unloaded"],
            (14.5, 20, 10.6),
            (0, 9, 4.2),
            "The roof ring, pressure cabin and propulsion core return to orbit together. The wider base stays behind.",
            up=(0, 0, 1),
        ),
        _view(
            "freight-profile",
            "Freight exterior",
            ["deployed", "open", "unloading", "unloaded"],
            (13.3, -20, 8.6),
            (0, -9, 2.5),
            "Outboard propulsion leaves a full-height loading path through the centre of the bay.",
            up=(0, 0, 1),
        ),
        _view(
            "surface",
            "Landing site",
            SURFACE,
            (28, -10, 14),
            (0, 0, 3.2),
            "Same scale and grade. The vehicles would land at separate times and at safe stand-off distances.",
            [((0, 9, h * 0.85), "Crew · return stage", "right"), ((0, -9, f * 0.75), "Freight · no seats", "left")],
            (0, 0, 1),
        ),
    ]
    for model, side in ((crew, 1), (freight, -1)):
        for view in model.views():
            offsets = {side * SURFACE_Y if k in SURFACE else 0.0 for k in view["missions"]}
            if len(offsets) != 1:
                raise ValueError(f"conflicting vehicle frames in camera {view['key']}")
            if view["key"] == "fr-route":
                view = dict(
                    view, stepLabel="Unload freight", steps=[k for k in SURFACE if k not in ("transfer", "ascent")]
                )
            result.append(_offset(view, offsets.pop()))
    for view in carrier.views():
        if view["key"] == "berths":
            view = dict(view, eye=head)
        result.append(dict(view, missions=view.get("missions", ["empty", "crew", "freight", "both", "redocked"])))
    # Only unchanged aft equipment may inherit a preset from main.
    retained = {"engines", "reactor", "shield", "tank", "haven-inside", "docking-node", "power-module", "arrays"}
    result.extend(dict(v, missions=ORBIT) for v in drover.views() if v["key"] in retained)
    return result


def _centroid(parts):
    total = 0.0
    moment = np.zeros(3)
    for p in parts:
        if not p.total_kg:
            continue
        kg = p.copy_kg
        for mesh in placed(p):
            moment += kg * S.centroid(mesh)
            total += kg
    return moment / total


def _category(p):
    if p.key.startswith("sg-"):
        return "shrouds"
    if p.group.startswith("cr-"):
        return "crew_vehicle"
    if p.group.startswith("fr-"):
        return "freight_vehicle"
    if p.group in ("engines", "tanks", "structure", "shield", "propellant"):
        return "drive"
    if p.group in ("power", "service", "docking", "haven"):
        return "support"
    return "barrels"


def _mass_table(parts):
    masses = {}
    for p in parts:
        key = _category(p)
        masses[key] = masses.get(key, 0.0) + p.total_kg
    return masses


@cache
def summary():
    """Compare like-for-like Part masses, never the original aspirational fleet caps."""
    from . import heavy_flight as flight

    baseline, _ = drover.ship()
    parts, d = ship()
    old, new = _mass_table(baseline), _mass_table(parts)
    labels = {
        "drive": "Drive and tanks",
        "support": "Service and nodes",
        "barrels": "Barrels and berths",
        "shrouds": "Transit protection",
        "crew_vehicle": "Crew lander",
        "freight_vehicle": "Freight lander",
    }
    rows = [
        {"group": k, "label": v, "solids_kg": new.get(k, 0.0), "budget_kg": old.get(k, 0.0)} for k, v in labels.items()
    ]
    dimensions = {k: assembly(k)[1]["length"] for k in ("both", "crew", "freight", "empty", "redocked")}
    lengths = ", ".join(f"{STATES[k].label.lower()} {v:.2f} m" for k, v in dimensions.items())
    findings = [
        (
            "Departure comparison only. Both vehicles are fully loaded here. Part masses include explicit equipment "
            "allocations. Flight calculations carry additional allowances for omitted systems."
        ),
        *flight.findings(),
        f"Physical envelopes measured from the nozzles, including deployed hardware. {lengths.capitalize()}.",
        (
            f"The permanent sections hold {d['goods_m3']:.2f} m³ of clean supplies and {d['waste_m3']:.2f} m³ of waste "
            "capacity. The latter starts empty. Service stores and shelter reserves are separate."
        ),
        (
            "Standoff layers and the closed centre bore are physical geometry. Impact resistance, reactor leakage "
            "and crew dose are unverified. No landing, ascent, entry shield or transfer mechanism is flight qualified."
        ),
    ]
    old_z = bounds(baseline)[1][2]
    return {
        "rows": rows,
        "total_solids_kg": sum(new.values()),
        "total_budget_kg": sum(old.values()),
        "budget_label": "Original",
        "layout_label": "original",
        "length_m": d["length"],
        "fleet_length_m": round(float(old_z), 2),
        "com_m": float(_centroid(parts)[2]),
        "fleet_com_m": round(float(_centroid(baseline)[2]), 2),
        "findings": findings,
    }


def viewer_data():
    from . import heavy_flight as flight

    dispatch = flight.report()["dispatch"]
    poses = _catalogue()[1]
    _, d = ship()
    freight_dims = d["freight_vehicle"]
    rows = []
    for key, m in STATES.items():
        warns = []
        if m.crew:
            warns.append(
                f"{dispatch['seats']} seats · crew landing "
                + ("unverified" if dispatch["crew_available"] else "unavailable")
            )
        if m.freight:
            warns.append(
                f"{dispatch['useful_kg'] / 1000:g} t useful cargo · delivery "
                + ("unverified" if dispatch["freight_available"] else "unavailable")
            )
        if m.carrier:
            warns.append("Impact limits unknown")
        note = m.note
        if m.carrier:
            note += f" Overall length {assembly(key)[1]['length']:.2f} m."
        rows.append(
            {
                "key": key,
                "label": m.label,
                "note": note,
                "status": "  /  ".join(warns),
                "view": m.view,
                "poses": poses[key],
            }
        )
    detail = {
        "jet": {
            "angle": PLUME_DEG,
            "travel": crew.RISE,
            "radius": d["crew_vehicle"]["ascent"]["exit_r"],
            "lip": d["crew_vehicle"]["ascent"]["exit_z"],
        },
        "seats": dispatch["seats"],
        "payload_kg": dispatch["useful_kg"],
        "lift_kn": freight_dims["lift_kn"],
        "rover_kg": freight_dims["rover_kg"],
        "medical_kg": d["crew_vehicle"]["medical_kg"],
    }
    return {"missions": rows, "defaultMission": "deployed", "comparisonMission": "both", "detail": detail}
