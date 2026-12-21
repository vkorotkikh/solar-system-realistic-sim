"""Independent Drover Heavy dispatch screens. Run python -m shipyard.heavy_dispatch.

The measured depot test is optional and isolated from the carried-return case.
A passing inventory check cannot authorize flight. See docs/drover-heavy/flightaudit.md
for assumptions, scope, and the entry-system mass reference.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from itertools import combinations
from math import atan2, ceil, degrees, exp, expm1, hypot, isfinite, log1p, pi, sqrt

import numpy as np

from . import heavy_airframe, heavy_carrier, heavy_shroud
from . import heavy_crew as crew
from . import heavy_flight as flight
from . import heavy_freight as freight
from .parts import placed

# Sizing assumptions, not operational limits. No post-landing production credit.
FLUIDS = ("lox", "methane")
STOCK_MARGIN = 0.10
TRANSFER_YIELD = 0.95
MAX_READING_AGE_H = 6
SERVICE_H = 8  # separate surface power / shelter needed for the transfer
PROXIMITY_S = 3600  # reserved within the cabin's free-flight limit
RELEASE_S = 3.0  # ignition delay used by heavy_flight
LATERAL_M = 6.0  # covers the 5.45 m bus radius plus separation margin


@dataclass(frozen=True, kw_only=True)
class Supply:
    """One fluid. Quantities and guaranteed flow are at the outlet, before line losses."""

    measured_kg: float
    uncertainty_kg: float
    reserved_kg: float
    withdrawable_kg: float
    flow_kg_s: float


@dataclass(frozen=True, kw_only=True)
class Station:
    """Independent equipment IDs. Route includes the worst landing miss and detours."""

    tanks: str
    power: str
    transfer: str
    verified: bool  # route surveyed, connections and cold transfer demonstrated
    age_h: float
    route_m: float
    reach_m: float
    setup_h: float
    lox: Supply
    methane: Supply


def _valid(*values):
    return all(type(v) in (float, int) and isfinite(v) and v >= 0 for v in values)


def depot_check(fill_kg, primary: Station | None = None, backup: Station | None = None):
    """Require two complete independent fills before deorbit. No pooling across sites or species."""
    if any(not _valid(fill_kg.get(f)) or fill_kg[f] == 0 for f in FLUIDS):
        raise ValueError("Both design fills must be finite and positive")
    need = {f: fill_kg[f] * (1 + STOCK_MARGIN) / TRANSFER_YIELD for f in FLUIDS}
    blockers, margins = [], {}
    hours = 0.0
    ids = set()
    for role, site in (("primary", primary), ("backup", backup)):
        if not isinstance(site, Station):
            blockers.append(f"{role} missing")
            continue
        for device in ("tanks", "power", "transfer"):
            name = getattr(site, device)
            if not isinstance(name, str) or not name.strip():
                blockers.append(f"{role} {device} unidentified")
            elif (device, name.strip()) in ids:
                blockers.append(f"shared {device}")
            else:
                ids.add((device, name.strip()))
        if site.verified is not True:
            blockers.append(f"{role} unverified")
        if not _valid(site.age_h, site.route_m, site.reach_m, site.setup_h):
            blockers.append(f"{role} invalid survey")
            continue
        if site.route_m > site.reach_m:
            blockers.append(f"{role} unreachable")
        if site.age_h > MAX_READING_AGE_H:
            blockers.append(f"{role} stale measurement")
        hours += site.setup_h
        margins[role] = {}
        for f in FLUIDS:
            supply = getattr(site, f)
            if (
                not isinstance(supply, Supply)
                or not _valid(
                    supply.measured_kg,
                    supply.uncertainty_kg,
                    supply.reserved_kg,
                    supply.withdrawable_kg,
                    supply.flow_kg_s,
                )
                or supply.flow_kg_s == 0
            ):
                blockers.append(f"{role} {f} invalid")
                continue
            stock = min(supply.measured_kg - supply.uncertainty_kg, supply.reserved_kg, supply.withdrawable_kg)
            margins[role][f] = stock - need[f]
            if stock < need[f]:
                blockers.append(f"{role} {f} short")
            # Sequential fluids, including contingency and a late switchover to a full backup.
            hours += need[f] / supply.flow_kg_s / 3600
    if hours > SERVICE_H:
        blockers.append("late switchover exceeds service window")
    if len(margins) != 2 or any(len(m) != len(FLUIDS) for m in margins.values()):
        hours = None
    return {
        "ready": not blockers,
        "blockers": blockers,
        "tank_fill_kg": fill_kg,
        "min_per_station_kg": need,
        "margin_kg": margins,
        "hours_including_backup": hours,
        "combined_stock_kg": 2 * sum(need.values()),
    }


def _return_window(shot, wet, prop, isp):
    """Recover the cutoff conic from state, then coast, phase and transfer to Drover."""
    if "cutoff_m" not in shot:
        return {"feasible": False, "failure": shot["failure"]}
    mu = flight.MARS
    r, u, w = flight.RM + shot["cutoff_m"], shot["cutoff_u_ms"], shot["cutoff_w_ms"]
    a = 1 / (2 / r - (u * u + w * w) / mu)
    ec, es = 1 - r / a, r * w / sqrt(mu * a)
    apsis = a * (1 + hypot(ec, es))
    coast = (pi - atan2(es, ec) + es) * sqrt(a**3 / mu)
    h = r * u
    coast_angle = pi - atan2(h * w / mu, h * h / (mu * r) - 1)
    target = flight.RM + shot["orbit_km"] * 1000
    n, n_target = sqrt(mu / apsis**3), sqrt(mu / target**3)
    transfer = pi * sqrt(((apsis + target) / 2) ** 3 / mu)
    intercept = shot["burn_s"] + coast + transfer
    # Launch lead = angle of carrier ahead of launch site. Insertion and transfer burns
    # are impulsive. Waiting in the lower circular orbit can only increase this lead.
    lead = degrees(shot["cutoff_sweep_rad"] + coast_angle + pi - n_target * intercept)
    time_left = crew.HOURS * 3600 - intercept - PROXIMITY_S
    wait = min(max(time_left, 0), 2 * pi / n)
    width = degrees((n - n_target) * wait)
    dry = wet - prop
    main = shot["powered_ms"] + shot["circularize_ms"] + shot["phasing_ms"] + shot["diversion_ms"]
    log_ratio = (main / isp + shot["docking_ms"] / shot["docking_isp_s"]) / flight.G0
    # Invert m0/mf = (dry+load)/(dry+trapped*load) with the full diversion spent.
    ratio = exp(log_ratio)
    load = dry * (ratio - 1) / (1 - flight.TRAPPED * ratio)
    return {
        "feasible": shot["feasible"] and time_left >= 0,
        "coast_s": coast,
        "apsis_m": apsis - flight.RM,
        "transfer_s": transfer,
        "wait_s": wait,
        "total_with_wait_h": (intercept + wait + PROXIMITY_S) / 3600,
        "min_lead_deg": lead,
        "max_lead_deg": lead + width,
        "window_s": width / degrees(n_target),
        "required_load_fixed_profile_kg": load,
        "dry_growth_fixed_profile_kg": dry * (prop / load - 1),
        "margin_kg": wet / ratio - dry - flight.TRAPPED * prop,
    }


def _terminal(parts, stage, ascent):
    """Axial approach and braking only. Determine thrust through the actual wet center of mass."""
    if "remaining_kg" not in ascent:
        return {"feasible": False, "failure": ascent["failure"]}
    jets = heavy_airframe.rcs()
    fraction = ascent["remaining_kg"] / stage["propellant_kg"]
    matrix = flight._stage_body(parts, flight._moments(parts), stage, stage["keys"], fraction)
    mass = float(matrix[3, 3])
    source = matrix[:2, 3] / mass
    thrust = []
    for sign in (-1, 1):
        xy = [j["origin"][:2] for j in jets["jets"] if j["axis"][2] == sign]
        # Nonnegative duty fractions must simultaneously meet force and both moment constraints.
        arms = np.vstack((np.ones(len(xy)), np.array(xy).T))
        target = np.r_[1.0, source]
        weights = np.linalg.lstsq(arms, target, rcond=None)[0]
        if min(weights) < 0 or not np.allclose(arms @ weights, target):
            return {"feasible": False, "failure": "No balanced axial pulse in this allocation"}
        thrust.append(float(jets["thrust_n"] / max(weights)))
    ve = jets["isp_s"] * flight.G0
    accessible = 0.8 * jets["propellant_kg"]
    # Two half-m/s pulses. Hold the full initial mass for the impulse time estimate.
    needed = -mass * expm1(-1 / ve)
    on_time = sum(0.5 * mass / f for f in thrust)
    return {
        "feasible": accessible >= needed and on_time <= PROXIMITY_S,
        "approach_kg": mass,
        "available_n2_kg": accessible,
        "needed_n2_kg": needed,
        "axial_only_ms": -ve * log1p(-accessible / mass),
        "balanced_thrust_n": thrust,
        "firing_s": on_time,
        "plume_qualified": False,
    }


def _peel(v, k, drop, kick):
    """Two impulses. First move the entire assembly ahead, then send halves out laterally.

    Constant local density and Cd, opposing drag proportional to speed squared.
    Gravity common to both bodies, zero wake drag on the bus. No credit for an
    initial gap at the release joints. Returns None on a bounding-volume conflict.
    """
    # v_shield(t) = (v+kick)/(1+k*(v+kick)*t). Find the first full axial clearance.
    hi = min(RELEASE_S, kick / (k * v * (v + kick)))
    lo = 0.0

    def gap(t):
        return log1p(k * (v + kick) * t) / k - v * t

    if gap(hi) < drop:
        return None
    for _ in range(40):
        mid = (lo + hi) / 2
        if gap(mid) < drop:
            lo = mid
        else:
            hi = mid
    axial = (v + kick) / (1 + k * (v + kick) * hi)
    # Drag anti-parallel to velocity leaves the direction constant after the second kick.
    speed = hypot(axial, kick)
    lateral_s = expm1(k * speed * LATERAL_M / kick) / (k * speed)
    final_gap = drop + axial * LATERAL_M / kick - v * lateral_s
    # Gap is concave. Its minimum over the lateral move is at one of the endpoints.
    if final_gap < drop or hi + lateral_s > RELEASE_S:
        return None
    return {"drop_s": hi, "clear_s": hi + lateral_s, "final_gap_m": final_gap}


def _release(trajectory, shield, drop):
    """Intact axial failure case and an optimistic, unqualified two-piece alternative."""
    v = trajectory["release_ms"]
    drag = trajectory["release_q_pa"] * trajectory["entry_kg"] / trajectory["beta_kg_m2"]
    k = drag / (shield * v * v)
    # To just stay ahead for three seconds, solve x_HIAD(t)=v*t, not a constant-g extrapolation.
    intact = expm1(k * v * RELEASE_S) / (k * RELEASE_S) - v
    lo, hi = 0.0, 100.0
    if _peel(v, k, drop, hi) is None:
        raise ArithmeticError("Outside HIAD alternative sizing range")
    for _ in range(32):
        kick = (lo + hi) / 2
        if _peel(v, k, drop, kick) is None:
            lo = kick
        else:
            hi = kick
    return dict(
        qualified=False,
        drag_n=drag,
        free_deceleration_ms2=drag / shield,
        intact_min_axial_ms=intact,
        axial_clearance_m=drop,
        equal_kicks_ms=hi,
        relative_energy_j=shield * hi**2,
        axial_impulse_ns=shield * hi,
        **_peel(v, k, drop, hi),
    )


def _entry(module, ledger, drop):
    parts, dims = module.build("docked")
    wet = sum(p.total_kg for p in parts)
    shield = sum(p.total_kg for p in parts if p.key in dims["entry_keys"])
    # NASA NTRS 20190033960 table 2. Compare one EDL shield, excluding the aerocapture shield.
    equivalent = 3762 * (dims["entry_diameter_m"] / 16.4) ** 2
    result = {}
    for orbit in ("200", "500"):
        cases = {}
        for case, lost in (("descent", 0), ("descent_fault", 2)):
            actual = ledger[orbit][case]
            # Higher entry mass also means more mass discarded at separation.
            heavier = flight._descent(wet + equivalent - shield, dict(dims, entry_kg=equivalent), int(orbit), lost)
            cases[case] = {
                "release": _release(actual, shield, drop),
                "heavier_margin_kg": heavier["margin_kg"],
                "heavier_thrust_ratio": heavier["thrust_ratio"],
                "heavier_feasible": heavier["feasible"],
            }
        result[orbit] = cases
    return dict(wet_kg=wet, shield_kg=shield, area_scaled_kg=equivalent, **result)


def _cargo(dims, carrier):
    """Offload useful articles only. Handling equipment and containers stay aboard."""
    cases = []
    for bags, crates, rover in ((False, 0, False), (True, 0, False), (True, 0, True), (True, 1, True), (True, 2, True)):
        useful = bags * dims["consumables_kg"] + crates * freight.MACHINE_KG + rover * dims["rover_kg"]
        removed = dims["useful_kg"] - useful
        # The integrated carrier gross limit includes the provisional LH2 floor.
        row = {
            "useful_kg": useful,
            "crates": crates,
            "rover": rover,
            "bags": bags,
            "carrier_growth_left_kg": carrier["max_wet_kg"] - carrier["both"]["wet_kg"] + removed,
        }
        for name, rho in (("reference", 0.016), ("thin", 0.010)):
            trial = flight._descent(dims["wet_kg"] - removed, dims, flight.ORBIT_KM, 2, rho)
            row[name] = {
                "margin_kg": trial["margin_kg"],
                "thrust_ratio": trial["thrust_ratio"],
                "feasible": trial["feasible"],
            }
        cases.append(row)
    return cases


def _reduced_fill(parts, dims, cargo, carrier):
    """Sensitivity only. Original tanks, propulsion hardware, occupants and useful goods."""
    up, down, goods = 33000.0, 17500.0, 12000.0
    saved = dims["propellant_kg"] + cargo["propellant_kg"] - up - down - goods
    wet = carrier["both"]["wet_kg"] - saved
    nominal = flight._transfer(wet, flight.ORBIT_KM)
    fault = flight._transfer(wet, flight.ORBIT_KM, 2)
    ascent, descent = dims["ascent"], dims["descent"]
    cases = {}
    for name, frac in (("retained", 1.0), ("loss", 0.9999 ** nominal["duration_days"])):
        m = ascent["mass_kg"] - ascent["propellant_kg"] + frac * up
        shot = flight._ascent(m, dict(ascent, propellant_kg=frac * up), flight.ORBIT_KM, 2)
        row = {"ascent_margin_kg": shot.get("margin_kg")}
        for key, model, fill, extra in (("crew", dims, down, up), ("freight", cargo, goods, 0)):
            d = dict(model, descent=dict(model["descent"], propellant_kg=fill * frac))
            mass = d["dry_kg"] + d["payload_kg"] + (fill + extra) * frac
            thin = flight._descent(mass, d, flight.ORBIT_KM, 2, 0.010)
            row[key] = {
                "margin_kg": thin["margin_kg"],
                "thrust_ratio": thin["thrust_ratio"],
                "feasible": thin["feasible"],
            }
        cases[name] = row

    # The lightest crew hover can fall below four engines' minimum combined thrust.
    # Rebuild the settled liquids at these fills, leaving the dry tanks intact.
    moments = flight._moments(parts)
    for p in parts:
        if p.key in ascent["propellant_keys"]:
            liquid = flight._settled(p, up / ascent["propellant_kg"])
            moments[p.key] = flight._copies(liquid, p.places)
    body = flight._stage_body(
        parts, moments, descent, set(moments) - set(dims["entry_keys"]), 0.08 * down / descent["propellant_kg"]
    )
    properties = flight._props(body)
    demand = properties["mass_kg"] * flight.GM
    engines = range(len(descent["engines"]))
    triples = [q for q in combinations(engines, 3) if flight._trim(properties, descent, q, demand)["feasible"]]
    return {
        "qualified": False,
        "ascent_kg": up,
        "crew_descent_kg": down,
        "freight_descent_kg": goods,
        "gross_kg": wet,
        "saved_kg": saved,
        "gross_margin_kg": carrier["max_wet_kg"] - wet,
        "hydrogen_margin_kg": nominal["margin_kg"],
        "fault_hydrogen_margin_kg": fault["margin_kg"],
        "paired_shutdown": cases,
        "crew_hover_n": demand,
        "four_motor_min_n": 4 * descent["thrust_n"] * descent["min_throttle"],
        "three_motor_choices_after_worst_failure": min(sum(i not in q for q in triples) for i in engines),
    }


def _egress(data, module, name, covers, port):
    """A 0.10 m/s separating impulse, with the other lander still aboard. No jet assistance."""
    parts, dims = module.build("docked")
    radius = max(float(np.hypot(*v[:, :2].T).max()) for p in parts for v, _ in placed(p))
    depth = max(float(v[:, 2].max()) for p in covers if p.key.startswith(f"sg-{name}-") for v, _ in placed(p))
    speed = 0.10
    coast = depth / speed
    margin = 5.50 - radius
    wet = data[name]["docked_local"]
    other = data["controls"][f"depart-{name}"][str(int(flight.ALLOWANCE))]
    impulse = speed / (1 / wet["mass_kg"] + 1 / other["mass_kg"])
    # In lander coordinates an axial pusher acts toward -z. A centered ring can miss the mass center.
    center = wet["center_m"]
    arm = np.array([0.0, 0.0, dims["height"]]) - center
    omega = np.linalg.solve(wet["inertia_kg_m2"], np.cross(arm, [0.0, 0.0, -impulse]))
    # Separate sensitivity: for an inertially held sleeve at 45 degrees to the local radial,
    # the first-order transverse gravity gradient across the axial CG separation is 1.5 n².
    span = port + dims["height"] - center[2] - other["center_m"][2]
    n2 = flight.MARS / (flight.RM + 1000 * flight.ORBIT_KM) ** 3
    drift = 0.75 * n2 * span * coast**2
    # Ray-test the actual inner wall in the local berth frame with both covers open.
    # Crew origins are mounts. Freight origins already lie at the exits.
    wall = next(p for p in covers if p.key == f"sg-{name}-side-inner")
    solid = heavy_carrier._solid(wall.mesh)
    exits = []
    for jet in (heavy_airframe if module is crew else freight).rcs()["jets"]:
        if jet["axis"][2]:
            continue
        axis = np.asarray(jet["axis"]) * [1, -1, -1]
        origin = np.asarray(jet["origin"]) * [1, -1, -1] + [0, 0, dims["height"]]
        if module is crew:
            origin += jet["length"] * axis
        exits.append(min(hit.distance for hit in solid.ray_cast(origin, origin + 10 * axis)) * 10)
    return {
        "qualified": False,
        "radius_m": radius,
        "radial_margin_m": margin,
        "depth_m": depth,
        "ideal_coast_s": coast,
        "impulse_ns": impulse,
        "lateral_drift_budget_ms": margin / coast,
        "cg_offset_m": hypot(*center[:2]),
        "centered_push_deg_s": degrees(hypot(*omega[:2])),
        "transverse_tide_45deg_m": drift,
        "shortest_jet_to_wall_m": min(exits),
        "transverse_hits_within_1_5m": sum(d <= 1.5 for d in exits),
    }


def _enclosures(data, carrier):
    covers = heavy_shroud.build(0.0, 1.0, 1.0)
    port = heavy_carrier.build()[1]["port_z"]
    retained = sum(p.total_kg for p in covers) + data["baseline"]["shroud_wiring_kg"]
    before = flight._transfer(carrier["both"]["wet_kg"] - retained, flight.ORBIT_KM)
    return {
        "retained_kg": retained,
        "extra_hydrogen_kg": before["hydrogen_kg"] - carrier["both"]["hydrogen_kg"],
        "crew": _egress(data, crew, "crew", covers, port),
        "freight": _egress(data, freight, "freight", covers, port),
    }


def report():
    """Ledger derived from modeled fluid solids and the same launch and entry shots as flight."""
    data = flight.report()
    parts, dims = crew.build("docked")
    cargo = freight.build("docked")[1]
    up = dims["ascent"]
    stage_kg = sum(p.total_kg for p in parts if p.key in up["keys"])
    mass = {p.key: p.total_kg for p in parts}
    fill = {f: mass[up["tanks"][key]["key"]] for f, key in zip(FLUIDS, ("o2", "ch4"))}
    prop = sum(fill.values())
    depot = depot_check(fill)
    depot["minimum_fluid_only_sorties"] = ceil(depot["combined_stock_kg"] / cargo["useful_kg"])
    returns = {}
    for orbit in ("200", "500"):
        cases = {
            k: _return_window(data["crew"][orbit][k], stage_kg, prop, up["isp_s"]) for k in ("ascent", "ascent_fault")
        }
        if all("min_lead_deg" in x for x in cases.values()):
            lo = max(x["min_lead_deg"] for x in cases.values())
            hi = min(x["max_lead_deg"] for x in cases.values())
            n = sqrt(flight.MARS / (flight.RM + int(orbit) * 1000) ** 3)
            cases["common_window_s"] = max(0, hi - lo) / degrees(n)
        returns[orbit] = cases

    selected = str(flight.ORBIT_KM)
    carrier = data["carrier"][selected]
    days = carrier["crew"]["duration_days"]
    # A hypothetical 0.01 percent lost each day per species. Reintegrate the faulted climb.
    retained = prop * (1 - 0.0001) ** days
    loss = flight._ascent(stage_kg - prop + retained, dict(up, propellant_kg=retained), flight.ORBIT_KM, 2)
    terminal = {case: _terminal(parts, up, data["crew"][selected][case]) for case in ("ascent", "ascent_fault")}
    return {
        "orbit_km": flight.ORBIT_KM,
        "seats": dims["seats"],
        "ascent_kg": stage_kg,
        "terminal": terminal,
        "enclosures": _enclosures(data, carrier),
        "carried_kg": prop,
        "returns": returns,
        "depot": depot,
        "cruise_loss": {
            "days": days,
            "retained_kg": retained,
            "feasible": loss["feasible"],
            "margin_kg": loss.get("margin_kg"),
        },
        "crew": _entry(crew, data["crew"], 2.20),
        "freight": _entry(freight, data["freight"], 1.80),
        "cargo_fault_trials": _cargo(cargo, carrier),
        "reduced_fill_option": _reduced_fill(parts, dims, cargo, carrier),
    }


if __name__ == "__main__":
    print(json.dumps(report(), indent=2, allow_nan=False))
