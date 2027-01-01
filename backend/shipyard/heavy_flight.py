"""Reproducible mass, control and mission screens for Drover's two independent Mars vehicles.

Run `python -m shipyard.heavy_flight` from backend for the complete JSON ledger.
Inputs, scope and limitations in docs/drover-heavy/flight.md. All calculations use SI.
"""

from __future__ import annotations

import json
from dataclasses import replace
from functools import lru_cache
from math import atan2, cos, degrees, exp, hypot, log, pi, radians, sin, sqrt, tan

import numpy as np

from . import drover as D

# JPL DE440 (https://ssd.jpl.nasa.gov/astro_par.html), mean radii as in data/bodies.py.
AU, SUN = 149597870700, 1.3271244004127942e20
EARTH, MARS = 398600.435507e9, 42828.375816e9
RE, RM = 6371e3, 3389.5e3
G0, GM = 9.80665, MARS / RM**2
ORBIT_KM = 500
VE = D.ENGINE_ISP * G0
ALLOWANCE = 43540.0  # user-supplied provisional floor, kg LH2 left after insertion
TRAPPED = 0.015  # assumed inaccessible fraction of each lander propellant load
HARNESS_FRACTION = 0.025
# The sleeves and shutters remain with the carrier even after both departures.
# Each pose maps to the attached loads and two independent door fractions.
BOTH = ("crew", "freight")
ATTACHMENTS = {
    "both": (BOTH, 0, 0),
    "parting": (BOTH, 0.5, 0.5),
    "release-crew": (BOTH, 1, 0),
    "release-freight": (BOTH, 0, 1),
    # Vehicles already 12 m clear of a port in these views no longer load the carrier.
    "depart-crew": (("freight",), 1, 0),
    "depart-freight": (("crew",), 0, 1),
    "exposed": (BOTH, 1, 1),
    "crew": (("crew",), 0, 0),
    "freight": (("freight",), 0, 0),
    "empty": ((), 1, 1),
    "sealed": ((), 0, 0),
    "recover": (("redocked",), 1, 0),
    "redocked": (("redocked",), 0, 0),
}

# Circular coplanar transfer. The planetary asymptote speeds drive *both* finite and impulsive cases.
TRANSFER_A = (1 + D.MARS_AU) * AU / 2
TRANSFER_DAYS = pi * sqrt(TRANSFER_A**3 / SUN) / 86400


def _excess(radius):
    return abs(sqrt(SUN * (2 / radius - 1 / TRANSFER_A)) - sqrt(SUN / radius))


def _step(rate, state, dt):
    """RK4. State begins with (radius, transverse speed, radial speed, mass)."""
    a = rate(*state)
    b = rate(*(x + dt * y / 2 for x, y in zip(state, a)))
    c = rate(*(x + dt * y / 2 for x, y in zip(state, b)))
    d = rate(*(x + dt * y for x, y in zip(state, c)))
    return tuple(x + dt * (i + 2 * j + 2 * k + l) / 6 for x, i, j, k, l in zip(state, a, b, c, d))


def _energy(mu, r, u, w, m):
    return (u * u + w * w) / 2 - mu / r


def _coast(mu, state, lead):
    """Analytic elliptic coast to lead seconds before the next periapsis."""
    r, u, w, m = state
    a = -mu / (2 * _energy(mu, *state))
    n = sqrt(mu / a**3)
    ec, es = 1 - r / a, r * w / sqrt(mu * a)
    e = hypot(ec, es)
    since = (atan2(es, ec) - es) % (2 * pi) / n
    coast = (2 * pi / n - lead - since) % (2 * pi / n)
    anomaly = -lead * n
    for _ in range(12):
        anomaly -= (anomaly - e * sin(anomaly) + lead * n) / (1 - e * cos(anomaly))
    radius = a * (1 - e * cos(anomaly))
    return (radius, r * u / radius, sqrt(mu * a) * e * sin(anomaly) / radius, m), coast, a * (1 - e)


def _arcs(mass, mu, radius, altitude, vinf, thrust, steps, reverse, dt, assist_ms=0):
    """Prograde pericentre arcs. Capture runs back from the target circle, adding propellant."""
    flow = thrust / VE * (1 if reverse else -1)

    def rate(r, u, w, m):
        accel = thrust / (m * hypot(u, w))
        return w, u * (accel - w / r), w * accel + u * u / r - mu / r**2, flow

    r0 = radius + altitude
    state = (r0, sqrt(mu / r0), 0.0, mass)
    # Test a separate finite tug burn before the first elliptic coast. Do not debit the
    # carrier tanks or assume the tug stays attached through nuclear-engine ignition.
    tug = None
    if assist_ms:
        dv, tug_ve, dry, force = assist_ms, 450 * G0, 30000, 500000
        prop = (mass + dry) * (exp(dv / tug_ve) - 1)
        duration = prop * tug_ve / force

        def boost(r, u, w, m):
            along = force / (m * hypot(u, w))
            return w, u * (along - w / r), w * along + u * u / r - mu / r**2, -force / tug_ve

        steps_tug = int(duration / dt) + 1
        state = (*state[:3], mass + dry + prop)
        for _ in range(steps_tug):
            state = _step(boost, state, duration / steps_tug)
        state = (*state[:3], mass)
        tug = {
            "dry_kg": dry,
            "propellant_kg": prop,
            "thrust_n": force,
            "burn_s": duration,
            "dv_ms": dv,
            "isp_s": tug_ve / G0,
            "acceleration_ms2": force / (mass + dry),
        }
    e0 = _energy(mu, *state)
    # Equal specific-energy steps to a staging ellipse of bounded period. One final arc to escape.
    period = 48 * 3600
    e1 = -0.5 * (mu * (2 * pi / period)) ** (2 / 3)
    targets = [e0 + (e1 - e0) * i / steps for i in range(1, steps + 1)] + [vinf**2 / 2]
    durations, coasts, lowest = [], [], r0
    for goal in targets:
        if durations or assist_ms:
            lead = (goal - _energy(mu, *state)) * state[3] / (2 * thrust * sqrt(2 * (_energy(mu, *state) + mu / r0)))
            state, wait, peri = _coast(mu, state, lead)
            lowest = min(lowest, peri)
            coasts.append(wait)
        duration = 0.0
        while goal - _energy(mu, *state) > 1e-4:
            # dE/dt = v F/m. Refine the last step so the next arc starts on the intended conic.
            step = min(dt, (goal - _energy(mu, *state)) * state[3] / (hypot(state[1], state[2]) * thrust))
            trial = _step(rate, state, step)
            if _energy(mu, *trial) > goal:
                step *= (goal - _energy(mu, *state)) / (_energy(mu, *trial) - _energy(mu, *state))
                trial = _step(rate, state, step)
            duration += step
            state = trial
            lowest = min(lowest, state[0])
            if duration > 86400 or state[3] <= 0:
                raise ArithmeticError("Carrier burn outside simulation envelope")
        durations.append(duration)
    if reverse:
        durations.reverse()
        coasts.reverse()
    return {
        "mass_kg": state[3],
        "burns_s": durations,
        "coasts_s": coasts,
        "lowest_m": lowest - radius,
        "dv_ms": abs(VE * log(state[3] / mass)),
        "ideal_ms": sqrt(2 * mu / r0 + vinf**2) - sqrt(mu / r0),
        "vinf_ms": sqrt(2 * _energy(mu, *state)),
        "tug": tug,
        "elapsed_s": sum(durations) + sum(coasts) + (tug["burn_s"] if tug else 0),
    }


@lru_cache(None)
def _departure(mass, engines, dt, assist_ms):
    return _arcs(mass, EARTH, RE, 400e3, _excess(AU), engines * D.THRUST_N, 18, False, dt, assist_ms)


def _transfer(mass, orbit_km, engines=D.N_ENGINES, dt=20.0, assist_ms=0):
    """Unconstrained LH2 demand. A negative balance is a shortfall, never negative actual fuel."""
    departure = _departure(mass, engines, dt, assist_ms)
    incoming = departure["mass_kg"]
    final = incoming * exp(-2100 / VE)
    for _ in range(12):
        insertion = _arcs(final, MARS, RM, orbit_km * 1e3, _excess(AU * D.MARS_AU), engines * D.THRUST_N, 10, True, dt)
        if abs(insertion["mass_kg"] - incoming) < 0.01:
            break
        final *= incoming / insertion["mass_kg"]
    else:
        raise ArithmeticError("Capture mass did not converge")
    ideal = departure["ideal_ms"] + insertion["ideal_ms"] - (departure["tug"]["dv_ms"] if assist_ms else 0)
    burns = departure["burns_s"] + insertion["burns_s"]
    balance = D.HYDROGEN_KG - (mass - final)
    return {
        "orbit_km": orbit_km,
        "wet_kg": mass,
        "engines": engines,
        "thrust_n": engines * D.THRUST_N,
        "departure": departure,
        "insertion": insertion,
        "final_kg": final,
        "ideal_hydrogen_kg": D.HYDROGEN_KG - mass * (1 - exp(-ideal / VE)),
        "hydrogen_kg": balance,
        "margin_kg": balance - ALLOWANCE,
        "finite_loss_ms": departure["dv_ms"] + insertion["dv_ms"] - ideal,
        "burn_s": sum(burns),
        "longest_burn_s": max(burns),
        "starts": len(burns),
        "duration_days": TRANSFER_DAYS + (departure["elapsed_s"] + insertion["elapsed_s"]) / 86400,
    }


def _approach(r, u, w):
    """Retropropulsion demand following HIAD separation. No credit for drag after release.

    Allow three seconds of free fall for separation/ignition. Trim vertical rate linearly to
    2 m/s at 10 m AGL. Horizontal acceleration tapers over the last 40% to level the vehicle.
    """
    w = abs(w)
    height = r - RM - 3 * w - 4.5 * GM
    w += 3 * GM
    duration = 2 * (height - 10) / (w + 2)
    ax = u / (0.8 * duration)
    az = GM + (w - 2) / duration
    peak = hypot(ax, az)
    # Integrate |a| over the pitch manoeuvre. Last 10 m at 2 m/s under hover thrust.
    ramp = sum(hypot(ax * (i + 0.5) / 20, az) for i in range(20)) / 20
    return {
        "ignition_m": height,
        "horizontal_ms": u,
        "down_ms": w,
        "duration_s": duration + 5,
        "peak_ms2": peak,
        "tilt_deg": degrees(atan2(ax, az)),
        "dv_ms": duration * (0.6 * peak + 0.4 * ramp) + 5 * GM,
    }


def _descent(mass, dims, orbit_km, lost=0, surface_density=0.016, dt=1.0):
    """Ballistic entry from the common orbit. No lift or planetary rotation credit."""
    stage = dims["descent"]
    ve = stage["isp_s"] * G0
    count = len(stage["engines"]) - lost
    # Nominal full throttle cannot be assumed after offset trim and gimbal losses.
    thrust = count * stage["thrust_n"] * 0.95 * cos(radians(stage["gimbal_deg"]))
    apo, peri = RM + orbit_km * 1000, RM - 40e3
    angular_momentum = sqrt(2 * MARS * apo * peri / (apo + peri))
    deorbit = sqrt(MARS / apo) - angular_momentum / apo
    entry_mass = mass * exp(-deorbit / ve)
    beta = entry_mass / (1.5 * pi * (dims["entry_diameter_m"] / 2) ** 2)
    braking_mass = entry_mass - dims["entry_kg"]
    interface = RM + 125e3
    speed = sqrt(2 * MARS * (1 / interface - 1 / (apo + peri)))
    transverse = angular_momentum / interface
    radial = -sqrt(speed**2 - transverse**2)
    state = (interface, transverse, radial, entry_mass)

    def density(r):
        return surface_density * exp((RM - r) / 11e3)

    def rate(r, u, w, m):
        drag = density(r) * hypot(u, w) / (2 * beta)
        return w, -drag * u - u * w / r, -drag * w + u * u / r - MARS / r**2, 0

    best, score = None, None
    peak_flux = peak_q = heat = seconds = 0.0
    while state[0] > RM + 3500:
        r, u, w, _ = state
        speed = hypot(u, w)
        peak_q = max(peak_q, 0.5 * density(r) * speed**2)
        # Sutton–Graves stagnation convection for Mars, 2 m effective nose radius assumed.
        flux = 1.9027e-4 * sqrt(density(r) / 2) * speed**3
        peak_flux = max(peak_flux, flux)
        heat += dt * flux
        if r < RM + 20000:
            burn = _approach(r, u, w)
            ratio = braking_mass * burn["peak_ms2"] / thrust
            # Minimise propellant on a reachable trajectory. If none fits, report the smallest thrust deficit.
            trial = (max(0.0, ratio - 1), burn["dv_ms"])
            if score is None or trial < score:
                score = trial
                best = dict(
                    burn,
                    entry_s=seconds,
                    release_m=r - RM,
                    release_ms=speed,
                    release_q_pa=0.5 * density(r) * speed**2,
                    thrust_ratio=ratio,
                    required_n=braking_mass * burn["peak_ms2"],
                    peak_q_pa=peak_q,
                    peak_g=peak_q / beta / G0,
                    peak_flux_w_m2=peak_flux,
                    heat_j_m2=heat,
                )
        state = _step(rate, state, dt)
        seconds += dt
        if seconds > 3600:
            raise ArithmeticError("No descent corridor within one hour")
    prop = stage["propellant_kg"]
    touchdown = braking_mass * exp(-best["dv_ms"] / ve)
    remaining = touchdown - (mass - dims["entry_kg"] - prop)
    # Hold 8% for the parked visual mass, or the diversion plus inaccessible volume, whichever is larger.
    floor = max(0.08 * prop, TRAPPED * prop + touchdown * (1 - exp(-150 / ve)))
    return dict(
        best,
        engines=count,
        surface_density=surface_density,
        beta_kg_m2=beta,
        atmosphere_angle_deg=degrees(atan2(radial, transverse)),
        deorbit_ms=deorbit,
        entry_kg=entry_mass,
        braking_kg=braking_mass,
        available_n=thrust,
        deorbit_burn_s=(mass - entry_mass) * ve / thrust,
        hover_throttle_4=touchdown * GM / (4 * stage["thrust_n"]),
        touchdown_kg=touchdown,
        remaining_kg=remaining,
        reserve_kg=floor,
        margin_kg=remaining - floor,
        feasible=remaining >= floor and best["thrust_ratio"] <= 1,
    )


def _ascent(mass, stage, orbit_km, lost=0, dt=1.0):
    """Shoot an ascent to the apoapsis of a parking orbit 30 km below the rendezvous."""
    count = len(stage["engines"]) - lost
    ve = G0 * stage["isp_s"]
    thrust = count * stage["thrust_n"]
    # 5% trim headroom. Integrate propellant flow at the commanded thrust before gimbal loss.
    cosine = cos(radians(stage["gimbal_deg"]))
    target = RM + orbit_km * 1000
    apo = target - 30e3
    prop = stage["propellant_kg"]
    empty = mass - prop
    radius = stage.get("ascent_diameter_m", 6.6) / 2
    parking = sqrt(MARS / apo)
    circular = sqrt(MARS / target)
    phasing = parking * (sqrt(2 * target / (target + apo)) - 1) + circular * (1 - sqrt(2 * apo / (target + apo)))
    minimum_dv = sqrt(2 * MARS * target / RM / (target + RM)) + circular * (1 - sqrt(2 * RM / (target + RM)))

    def shot(tip):
        def rate(r, u, w, m, t, drag, sweep):
            pitch = pi / 2 * (1 - min(1, max(0, (t - 10) / tip)))
            accel = min(thrust * 0.95 / m, 2.5 * G0)
            v = hypot(u, w)
            # Default 6.6 m reference diameter, Cd=0.6 throughout climb.
            d = 0.5 * 0.016 * exp((RM - r) / 11e3) * pi * radius**2 * 0.6 * v / m
            return (
                w,
                cos(pitch) * accel * cosine - d * u - u * w / r,
                sin(pitch) * accel * cosine - d * w + u * u / r - MARS / r**2,
                -m * accel / ve,
                1,
                d * v,
                u / r,
            )

        state = (RM, 0, 0, mass, 0, 0, 0)
        peak_q = 0.0

        # Stop when the osculating conic first reaches the phasing radius.
        def residual(r, u, w, *_):
            return _energy(MARS, r, u, w, 0) + MARS / apo - 0.5 * (u * r / apo) ** 2

        while state[4] < 600 and state[0] >= RM and state[3] > empty:
            nxt = _step(rate, state, dt)
            r, u, w = nxt[:3]
            peak_q = max(peak_q, 0.5 * 0.016 * exp((RM - r) / 11e3) * (u * u + w * w))
            if residual(*nxt) >= 0:
                frac = -residual(*state) / (residual(*nxt) - residual(*state))
                r, u, w, m, t, drag, sweep = _step(rate, state, dt * frac)
                if w < 0 or r - RM < 85e3 or r >= apo:
                    break
                circularize = abs(parking - u * r / apo)
                burn = ve * log(mass / m)
                # Reserve a 65 m/s proximity/docking package at a lower auxiliary Isp plus 150 m/s diversion.
                dock_isp = 300
                final = m * exp(-(circularize + phasing) / ve - 65 / (G0 * dock_isp))
                floor = TRAPPED * prop + final * (1 - exp(-150 / ve))
                margin = final - empty - floor
                return {
                    "tip_s": tip,
                    "burn_s": t,
                    "cutoff_m": r - RM,
                    "peak_q_pa": peak_q,
                    "cutoff_u_ms": u,
                    "cutoff_w_ms": w,
                    "cutoff_sweep_rad": sweep,
                    "powered_ms": burn,
                    "circularize_ms": circularize,
                    "circularize_s": m * (1 - exp(-circularize / ve)) * ve / thrust,
                    "drag_ms": drag,
                    "losses_ms": burn + circularize + phasing - minimum_dv,
                    "phasing_ms": phasing,
                    "docking_ms": 65,
                    "docking_isp_s": dock_isp,
                    "diversion_ms": 150,
                    "remaining_kg": final - empty,
                    "reserve_kg": floor,
                    "margin_kg": margin,
                    "feasible": margin >= 0,
                    "engines": count,
                }
            state = nxt
        return None

    # Search the duration of a linear pitch-over from vertical. Require an ascending cutoff
    # above the dense atmosphere to use two-body coast and short impulsive circularization.
    candidates = [s for tip in range(65, 246, 5) if (s := shot(tip))]
    if not candidates:
        return {"feasible": False, "engines": count, "failure": "No ascending cutoff above 85 km"}
    best = max(candidates, key=lambda s: s["margin_kg"])
    best.update(
        orbit_km=orbit_km,
        mass_kg=mass,
        ideal_ms=minimum_dv,
        parking_period_s=2 * pi * apo / parking,
        phase_gain_deg=360 * (1 - (apo / target) ** 1.5),
    )
    return best


# The symmetric 4x4 matrix is the integral of [x,y,z,1] [x,y,z,1]^T dm.
# Affine placement is A H A^T. Addition gives exact masses, first and second moments.
def _place(matrix, xyz, rotation=None):
    a = np.eye(4)
    if rotation is not None:
        a[:3, :3] = rotation
    a[:3, 3] = xyz
    return a @ matrix @ a.T


def _solid(mesh, kg):
    """Signed tetrahedra about a nearby reference to limit cancellation on thin skins."""
    v, f = mesh
    ref = (v.min(axis=0) + v.max(axis=0)) / 2
    a, b, c = (v - ref)[f].transpose(1, 0, 2)
    vol6 = np.einsum("ij,ij->i", a, np.cross(b, c))
    if vol6.sum() <= 0:
        raise ValueError("Positive outward volume required for mass integration")
    w = vol6 * (kg / vol6.sum())
    total = a + b + c
    h = np.zeros((4, 4))
    h[3, 3] = kg
    h[:3, 3] = h[3, :3] = np.einsum("i,ij->j", w, total) / 4
    h[:3, :3] = sum(np.einsum("i,ij,ik->jk", w, p, p) for p in (a, b, c, total)) / 20
    return _place(h, ref)


def _copies(matrix, places):
    total = np.zeros((4, 4))
    for x, y, z, angle in places:
        a = radians(angle)
        total += _place(matrix, (x, y, z), ((cos(a), -sin(a), 0), (sin(a), cos(a), 0), (0, 0, 1)))
    return total


def _moments(parts):
    return {p.key: _copies(_solid(p.mesh, p.copy_kg), p.places) for p in parts if p.copy_kg}


def _props(matrix):
    m = matrix[-1, -1]
    center = matrix[:3, 3] / m
    central = matrix[:3, :3] - m * np.outer(center, center)
    inertia = np.trace(central) * np.eye(3) - central
    return {
        "mass_kg": float(m),
        "center_m": center.tolist(),
        "first_kg_m": matrix[:3, 3].tolist(),
        "inertia_kg_m2": inertia.tolist(),
        "principal_kg_m2": np.linalg.eigvalsh(inertia).tolist(),
    }


def _settled(part, fraction, ullage=0):
    """Clip a coaxial, faceted fill to a horizontal free surface using frustum volumes.

    The Drover hydrogen mesh depicts the full cavity including ullage. Both landers
    supply actual filled meshes. Integrate the retained solid after finding the liquid line.
    """
    if not 0 <= fraction <= 1:
        raise ValueError("Liquid fraction outside [0,1]")
    if fraction == 0:
        return np.zeros((4, 4))
    from . import solids as S

    v = part.mesh[0]
    z, indices = np.unique(v[:, 2], return_inverse=True)
    radial = np.zeros(len(z))
    np.maximum.at(radial, indices.ravel(), np.hypot(v[:, 0], v[:, 1]))
    n = int(np.bincount(indices.ravel()[np.hypot(v[:, 0], v[:, 1]) > 1e-10]).max())
    # S.revolve corrects vertices for the polygonal loss of area.
    step = 2 * pi / n
    radial *= sqrt(sin(step) / step)
    lower, upper = radial[:-1], radial[1:]
    volume = pi * np.diff(z) * (lower**2 + lower * upper + upper**2) / 3
    cumulative = np.cumsum(volume)
    wanted = fraction * cumulative[-1] / (1 + ullage)
    i = np.searchsorted(cumulative, wanted)
    remainder = wanted - (cumulative[i - 1] if i else 0)
    lo, hi = 0.0, 1.0
    for _ in range(42):
        t = (lo + hi) / 2
        radius = lower[i] + t * (upper[i] - lower[i])
        dz = t * (z[i + 1] - z[i])
        if pi * dz * (lower[i] ** 2 + lower[i] * radius + radius**2) / 3 < remainder:
            lo = t
        else:
            hi = t
    top = z[i] + dz
    profile = [*zip(radial[: i + 1], z[: i + 1]), (radius, top), (0, top)]
    if radial[0] > 0:
        profile.insert(0, (0, z[0]))
    return _solid(S.revolve(profile, n), fraction * part.copy_kg)


def _fuel(part, remaining):
    """Crossfeed toward the aft tank. Empty the forward tank first."""
    full = part.copy_kg
    total = np.zeros((4, 4))
    for place in sorted(part.places, key=lambda p: p[2]):
        if remaining <= 0:
            break
        total += _copies(_settled(part, min(remaining / full, 1.0), D.ULLAGE), [place])
        remaining -= full
    return total


def _stage_body(parts, moments, stage, keys, fraction):
    propellant = stage["propellant_keys"]
    fixed = sum(m for k, m in moments.items() if k in keys and k not in propellant)
    return fixed + sum(_copies(_settled(p, fraction), p.places) for p in parts if p.key in propellant)


def _ground(matrix, feet):
    """Distance to the worst edge and net restoring torque at a 5 degree cross-slope."""
    points = np.asarray(feet)[:, :2]
    center = matrix[:3, 3] / matrix[3, 3]
    points = points[np.argsort(np.arctan2(*points.T[::-1]))]
    sides = np.roll(points, -1, axis=0) - points
    normals = sides[:, ::-1] * [-1, 1] / np.linalg.norm(sides, axis=1)[:, None]
    margin = np.min(np.sum((center[:2] - points) * normals, axis=1))
    slope = radians(5)
    arm = margin * cos(slope) - center[2] * sin(slope)
    return {
        "edge_m": float(margin),
        "tip_deg": degrees(atan2(margin, center[2])),
        "arm_5deg_m": float(arm),
        "restoring_nm": float(arm * matrix[3, 3] * GM),
    }


def _trim(properties, stage, indices, demand):
    """Bias individual throttles to centre the resultant, then trim residual offset by gimbal.

    The minimum-norm throttle correction is scaled back uniformly until every valve is
    within limits. Cant the body to align the parallel forces with the desired acceleration.
    """
    engines = np.asarray(stage["engines"])[list(indices)]
    center = np.asarray(properties["center_m"])
    count = len(engines)
    throttle = demand / (count * stage["thrust_n"])
    arm = engines[:, :2] - engines[:, :2].mean(axis=0)
    # Solve for the weighted centre of thrust in the pivot plane. Arm columns sum to zero.
    shift = center[:2] - engines[:, :2].mean(axis=0)
    correction = throttle * count * np.linalg.lstsq(arm.T, shift, rcond=None)[0]
    lower = throttle - stage["min_throttle"]
    upper = 1 - throttle
    fraction = max(0, min(1, upper / max(1e-10, correction.max()), lower / max(1e-10, -correction.min())))
    throttles = throttle + fraction * correction
    weights = throttles / throttles.sum()
    pivot = weights @ engines
    lever = center - pivot
    direction = lever / np.linalg.norm(lever)
    angle = degrees(atan2(hypot(*lever[:2]), lever[2]))
    spare = max(0, stage["gimbal_deg"] - angle)
    # Separate single-axis estimates. Common gimbal for pitch/yaw, tangential pairs for roll.
    normal = demand * sin(radians(spare))
    arm = engines[:, :2] - pivot[:2]
    moment = np.cross(engines.mean(axis=0) - center, [0, 0, demand])
    authority = normal * lever[2]
    roll = normal * float(weights @ np.sum(arm**2, axis=1)) / np.linalg.norm(arm, axis=1).max()
    return {
        "engines": list(indices),
        "thrust_n": float(demand),
        "throttle": float(throttle),
        "throttles": throttles.tolist(),
        "pivot_m": pivot.tolist(),
        "thrust_vector_n": (direction * demand).tolist(),
        "untrimmed_nm": moment.tolist(),
        "trim_deg": angle,
        "gimbal_margin_deg": stage["gimbal_deg"] - angle,
        "reserve_nm": [float(authority), float(authority), float(roll)],
        "feasible": bool(spare > 0 and stage["min_throttle"] <= throttle <= 1),
    }


def _control(matrix, stage, demand, fault_demand, carrier=False, hover=False):
    """Lose any one engine. Landers isolate the opposite motor too. Relight a spare pair at hover."""
    from itertools import combinations

    properties = _props(matrix)
    engines = np.asarray(stage["engines"])
    indices = tuple(range(len(engines)))

    def quartet(target, failed=None):
        # Four motors can throttle down to hover. Permit asymmetric quartets on offset loads.
        candidates = (_trim(properties, stage, q, target) for q in combinations(indices, 4) if failed not in q)
        return max(candidates, key=lambda case: (case["feasible"], -round(case["trim_deg"], 4), case["reserve_nm"][2]))

    nominal = quartet(demand) if hover else _trim(properties, stage, indices, demand)
    active = nominal["engines"]
    cases = []
    worst_rate = 0.0
    for i in active:
        if hover:
            remaining = quartet(fault_demand, i)["engines"]
        elif carrier:
            remaining = [j for j in indices if j != i]
        else:
            opposite = int(np.argmin(np.linalg.norm(engines[:, :2] + engines[i, :2], axis=1)))
            remaining = [j for j in indices if j not in (i, opposite)]
        result = _trim(properties, stage, remaining, fault_demand)
        # Moment step from losing one of the trimmed engines for an assumed 0.25 s.
        share = nominal["throttles"][active.index(i)] / sum(nominal["throttles"])
        impulse = np.cross(engines[i] - properties["center_m"], np.asarray(nominal["thrust_vector_n"]) * share)
        accel = np.linalg.solve(properties["inertia_kg_m2"], impulse)
        rate = degrees(float(np.linalg.norm(accel))) * 0.25
        worst_rate = max(worst_rate, rate)
        cases.append(dict(result, lost=i, upset_nm=impulse.tolist(), rate_deg_s=rate))
    worst = min(cases, key=lambda s: (s["feasible"], s["gimbal_margin_deg"], s["reserve_nm"][2]))
    return dict(
        **properties,
        nominal=nominal,
        fault=worst,
        fault_cases=len(cases),
        worst_drift_deg=0.125 * worst_rate,
        worst_rate_deg_s=worst_rate,
        feasible=nominal["feasible"] and all(c["feasible"] for c in cases),
    )


def _controls(parts, moments, dims, results, name):
    stage = dims[name]
    ascent = name == "ascent"
    keys = stage["keys"] if ascent else set(moments) - set(dims["entry_keys"])
    count = len(stage["engines"])
    loaded = sum(m[3, 3] for k, m in moments.items() if k in keys)
    dry = loaded - stage["propellant_kg"]
    result, fault = results[name], results[name + "_fault"]
    full = 1.0 if ascent else (result["braking_kg"] - dry) / stage["propellant_kg"]
    floor = TRAPPED if ascent else 0.08
    samples = {"start": full, "halfway": (full + floor) / 2, "reserve": floor}
    if not ascent:
        for tag, landing in (("nominal_hover", result), ("fault_hover", fault)):
            if landing["remaining_kg"] >= 0:
                samples[tag] = landing["remaining_kg"] / stage["propellant_kg"]
    cases = {}
    for tag, fraction in samples.items():
        body = _stage_body(parts, moments, stage, keys, float(fraction))
        mass = float(body[3, 3])
        hover = not ascent and (tag.endswith("hover") or tag == "reserve")
        if ascent:
            force = min(0.95 * count * stage["thrust_n"], 2.5 * G0 * mass)
            backup = min(0.95 * (count - 2) * stage["thrust_n"], 2.5 * G0 * mass)
        elif hover:
            force = backup = GM * mass
        else:
            force = result["peak_ms2"] * mass
            backup = fault["peak_ms2"] * mass
        row = _control(body, stage, force, backup, hover=hover)
        if hover:
            row["ground"] = _ground(body, dims["feet"])
        cases[tag] = dict(row, fill_fraction=float(fraction))
    return cases


def _allowances(parts, dims):
    """Book omitted systems without double-counting fitted hardware or filling empty waste bins."""

    def group(*names):
        return sum(p.total_kg for p in parts if p.group in names)

    main = dims["main_kg"]
    gaps = {
        "engines": max(0, D.N_ENGINES * D.ENGINE_KG - group("engines")),
        "tanks": max(0, D.TANK_BUDGET_KG - group("tanks", "structure")),
        "shield": max(0, D.SHIELD_KG - group("shield")),
    }
    # Approximate full barrel volume including extension + 1,000 m³ for links, haven and nodes.
    pressure_volume = 2 * pi * D.R_HULL**2 * (dims["stores_z"][1] - dims["z_crew"]) + 1000
    gas = pressure_volume * D.CABIN_PA / (287 * 295)
    radiator_area = D.POWER_NEED_W / (0.7 * 0.85 * 5.670374419e-8 * 335**4)
    added = {
        "cabin_gas": gas,
        "life_support": 250 * D.CREW,
        "radiators": 10 * radiator_area,
        "harness_avionics": HARNESS_FRACTION
        * (dims["carrier_kg"] - group("tanks", "structure", "engines", "shield", "propellant")),
        "attitude_fluids": 2000,
    }
    ledger = {
        "main_kg": main,
        "retained_budget_kg": main + sum(gaps.values()),
        "gaps_kg": gaps,
        "carrier_kg": dims["carrier_kg"],
        "shroud_kg": dims["shroud_kg"],
        "shroud_wiring_kg": dims["shroud_kg"] * HARNESS_FRACTION,
        "removed_kg": dims["removed_kg"],
        "added_kg": dims["added_kg"],
        "omitted_kg": added,
        "pressure_volume_m3": pressure_volume,
        "radiator_area_m2": radiator_area,
    }
    return ledger


def _budget_body(parts, moments, ledger, dims, residents_kg):
    # Keep the inherited tank and engine allocation at the corresponding assembly's own distribution.
    body = sum(m for k, m in moments.items() if k != "hydrogen")
    for key, names in (("engines", ("engines",)), ("shield", ("shield",)), ("tanks", ("tanks", "structure"))):
        component = sum(moments[p.key] for p in parts if p.group in names and p.key in moments)
        body += component * (ledger["gaps_kg"][key] / component[3, 3])
    added = ledger["omitted_kg"]
    for keys, kg in (
        (("pair-ring",), residents_kg + added["cabin_gas"] + added["life_support"]),
        (("pair-ring", "pwr-truss"), added["harness_avionics"] - ledger["shroud_wiring_kg"]),
        (("pwr-truss",), added["radiators"]),
        (("pair-thrusters",), added["attitude_fluids"]),
    ):
        reference = sum(moments[k] for k in keys)
        body += reference * (kg / reference[3, 3])
    # Allocate the new door and enclosure wiring where the structure actually moves.
    body += HARNESS_FRACTION * sum(m for key, m in moments.items() if key.startswith("sg-"))
    return body


def _limit(orbit_km, engines=D.N_ENGINES):
    """Maximum gross to leave the provisional screening allowance with the existing tank set."""
    left, right = 1.25e6, 1.6e6
    a = _transfer(left, orbit_km, engines)["margin_kg"]
    b = _transfer(right, orbit_km, engines)["margin_kg"]
    if not a > 0 > b:
        raise ArithmeticError("Reserve boundary outside mass bracket")
    for _ in range(5):
        new = left - a * (right - left) / (b - a)
        err = _transfer(new, orbit_km, engines)["margin_kg"]
        if abs(err) < 0.02:
            return new
        left, a, right, b = right, b, new, err
    raise ArithmeticError("Could not locate reserve boundary")


def _trade(bodies, baseline, ascent_prop, absent_crew_kg):
    """Mass manifest alternatives. Depot case carries the same empty return tanks and a wet landing base."""
    wet = {key: float(bodies[key][3, 3] + D.HYDROGEN_KG) for key in ("both", "crew", "freight", "empty")}
    for name in ("freight", "empty"):
        wet[name] += absent_crew_kg  # 32 travellers on dedicated transfers
    wet.update(
        depot=wet["crew"] - ascent_prop,
        main=baseline["retained_budget_kg"],
        plus140=baseline["main_kg"] + 140e3,
        plus160=baseline["main_kg"] + 160e3,
    )
    result = {}
    for orbit in (200, 500):
        cases = {key: _transfer(kg, orbit) for key, kg in wet.items()}
        cases.update(
            {key + "_fault": _transfer(wet[key], orbit, D.N_ENGINES - 1) for key in ("both", "crew", "freight")}
        )
        for label, dv in (("assisted", 600), ("boost800", 800)):
            cases[label] = _transfer(wet["both"], orbit, assist_ms=dv)
            cases[label + "_fault"] = _transfer(wet["both"], orbit, 2, assist_ms=dv)
        gross = _limit(orbit)
        cases.update(
            max_wet_kg=gross,
            max_growth_kg=gross - baseline["main_kg"],
            max_freight_wet_kg=max(0, gross - wet["crew"]),
            max_fault_wet_kg=_limit(orbit, 2),
        )
        result[str(orbit)] = cases
    return result


def _carrier_controls(parts, dims, bodies, docked, enclosures):
    """At matched LH2 levels isolate the change when either load leaves, including closed shutters."""
    stage = {
        "engines": [(x, y, D.ENGINE_LEN) for x, y, _, _ in dims["mounts"]],
        "gimbal_deg": 0.60,
        "min_throttle": 1.0,
        "thrust_n": D.THRUST_N,
    }
    h2 = next(p for p in parts if p.key == "hydrogen")
    fuel = {kg: _fuel(h2, kg) for kg in (D.HYDROGEN_KG, D.HYDROGEN_KG / 2, ALLOWANCE, 0.0)}
    rows = {}
    for name, body in bodies.items():
        rows[name] = {}
        # Compare at the same fuel levels, retaining only the residents when the crew vehicle leaves.
        for kg, remaining in fuel.items():
            total = body + remaining
            thrust = D.N_ENGINES * D.THRUST_N
            backup = (D.N_ENGINES - 1) * D.THRUST_N
            control = _control(total, stage, thrust, backup, carrier=True)
            mounts = {}
            for key in ATTACHMENTS[name][0]:
                attached = _props(docked[key])
                datum = [0, (-1 if key == "freight" else 1) * D.Y_PAIR, dims["port_z"]]
                arm = np.asarray(attached["center_m"]) - datum
                # Axial and bending reactions at the interface and about the common thrust line.
                reaction = np.asarray(control["nominal"]["thrust_vector_n"]) * attached["mass_kg"] / control["mass_kg"]
                fault = np.asarray(control["fault"]["thrust_vector_n"]) * attached["mass_kg"] / control["mass_kg"]
                mounts[key] = {
                    "force_n": reaction.tolist(),
                    "interface_nm": np.cross(arm, reaction).tolist(),
                    "spine_nm": np.cross(arm + [0, datum[1], 0], reaction).tolist(),
                    "fault_force_n": fault.tolist(),
                    "fault_interface_nm": np.cross(arm, fault).tolist(),
                }
            enclosure_loads = {}
            for key, frame in enclosures[name].items():
                force = np.asarray(control["nominal"]["thrust_vector_n"]) * frame[3, 3] / control["mass_kg"]
                datum = [0, D.Y_PAIR if key == "crew" else -D.Y_PAIR, dims["port_z"]]
                enclosure_loads[key] = {
                    "kg_incl_wiring": float(frame[3, 3]),
                    "force_n": force.tolist(),
                    "interface_nm": np.cross(frame[:3, 3] / frame[3, 3] - datum, force).tolist(),
                }
            # Active doors inhibit actual thrust. Compare identical static load cases for every pose.
            rows[name][str(int(kg))] = dict(
                control,
                mounts=mounts,
                enclosures=enclosure_loads,
                doors_closed=not any(ATTACHMENTS[name][1:]),
                acceleration_ms2=thrust / control["mass_kg"],
            )
    return rows


def _power_and_reserve(dims, case):
    """Check every rolled-up burn against battery capacity. Charge between arcs at Mars flux."""
    capacity = dims["svc"]["n_batt"] * D.BATTERY_KWH * D.BATTERY_DOD
    peak_draw = D.POWER_NEED_W * case["longest_burn_s"] / 3.6e6
    recharge = (D.ARRAY_AREA * D.ARRAY_W_M2_MARS - D.POWER_NEED_W) * 0.7
    shortest = min(case["departure"]["coasts_s"] + case["insertion"]["coasts_s"])
    # Pair a coast with the burn it actually follows. The outbound tug is followed
    # by one extra coast before the first nuclear start. Assume full recharge in cruise.
    minimum = capacity
    for arc in (case["departure"], case["insertion"]):
        burns = list(arc["burns_s"])
        if arc["tug"]:
            burns.insert(0, arc["tug"]["burn_s"])
        available = capacity
        for duration, wait in zip(burns, arc["coasts_s"] + [0]):
            available -= duration * D.POWER_NEED_W / 3.6e6
            minimum = min(minimum, available)
            available = min(capacity, available + wait * recharge / 3.6e6)
    reserve = {
        "trapped": 0.015 * D.HYDROGEN_KG,
        "transit": 0.00005 * case["duration_days"] * D.HYDROGEN_KG,
        "starts": 300 * case["starts"],
        "correction": case["final_kg"] * (1 - exp(-120 / VE)),
    }
    return {
        "battery_kwh": capacity,
        "longest_burn_kwh": peak_draw,
        "recharge_w": recharge,
        "recharge_s": peak_draw * 3.6e6 / recharge,
        "shortest_coast_s": shortest,
        "reserve_kg": reserve,
        "minimum_kg": max(ALLOWANCE, sum(reserve.values())),
        "battery_floor_kwh": minimum,
        "power_feasible": bool(minimum >= 0),
    }


def _lander(module, crew):
    parts, dims = module.build("docked")
    moments = _moments(parts)
    wet = sum(moments.values())
    wet_mass = float(wet[3, 3])
    data = {
        "wet_kg": wet_mass,
        "payload_kg": dims["payload_kg"],
        "propellant_kg": dims["propellant_kg"],
        "entry_kg": dims["entry_kg"],
        "entry_diameter_m": dims["entry_diameter_m"],
    }
    if crew:
        up = dims["ascent"]
        keys = up["keys"]
        ascent_mass = sum(float(m[3, 3]) for key, m in moments.items() if key in keys)
        returned = sum(_moments(module.build("redocked")[0]).values())
        data.update(ascent_kg=ascent_mass, redocked_kg=float(returned[3, 3]), seats=dims["seats"])
    else:
        data.update(useful_kg=dims["useful_kg"], gross_payload_kg=dims["gross_payload_kg"])
    for orbit in (200, 500):
        burns = {"descent": _descent(wet_mass, dims, orbit), "descent_fault": _descent(wet_mass, dims, orbit, 2)}
        failed, nominal = burns["descent_fault"], burns["descent"]
        burns["descent"]["late_failure_thrust_ratio"] = nominal["required_n"] / failed["available_n"]
        burns["descent"]["allow_fault_release_m"] = failed["release_m"]
        if crew:
            burns.update(
                ascent=_ascent(ascent_mass, up, orbit),
                ascent_fault=_ascent(ascent_mass, up, orbit, 2),
                depot_descent=_descent(wet_mass - up["propellant_kg"], dims, orbit),
            )
        data[str(orbit)] = burns
    data["atmosphere"] = {
        str(rho): {
            "nominal": _descent(wet_mass, dims, ORBIT_KM, 0, rho),
            "fault": _descent(wet_mass, dims, ORBIT_KM, 2, rho),
        }
        for rho in (0.010, 0.022)
    }
    data["controls"] = {
        name: _controls(parts, moments, dims, data[str(ORBIT_KM)], name)
        for name in (("descent", "ascent") if crew else ("descent",))
    }
    surface = {}
    phases = (
        ("landed", "unloading", "unloaded")
        if crew
        else (
            "landed",
            "unloading",
            "extended",
            "lowered",
            "clear",
            "crates-0-aboard",
            "crates-1-aboard",
            "bags",
            "unloaded",
        )
    )
    for phase in phases:
        vehicle = module.build(phase)[0]
        if not crew:
            # Grounded goods are outside the load path. Their individual copy origins are on z=0.
            vehicle = [
                replace(p, places=[a for a in p.places if a[2] > 0])
                if p.group in ("fr-bags", "fr-crates", "fr-rover")
                else p
                for p in vehicle
            ]
        local = sum(_moments(vehicle).values())
        surface[phase] = dict(**_props(local), ground=_ground(local, dims["feet"]))
    data["surface"] = surface
    # In a carrier burn each upside-down lander settles toward its roof. Reflect only the
    # liquid in its own symmetric tank. The viewer uses upright, surface-settled contents.
    for name in ("ascent", "descent") if crew else ("descent",):
        stage = dims[name]
        for key in stage["propellant_keys"]:
            part = next(p for p in parts if p.key == key)
            if crew:
                height = next(t["height_m"] for t in stage["tanks"].values() if t["key"] == key)
            else:
                height = module.BOTTOM + module.TOP
            inverted = _place(_solid(part.mesh, part.copy_kg), (0, 0, height), np.diag([1, 1, -1]))
            wet += _copies(inverted, part.places) - moments[key]
    data["docked_local"] = _props(wet)
    return data, dims, wet, returned if crew else None


def _dispatch(ledger, carrier, crew, freight):
    selected = carrier[str(ORBIT_KM)]
    both, split = selected["both"], selected["crew"]
    common = [
        "Prove enclosure impact resistance, seam protection and jam recovery. Lock both shields before burns.",
        "Validate restart life, decay heat, radiation, cryogenic storage and carrier power.",
        "Demonstrate entry shield inflation, thermal protection and clean separation without recontact.",
        "Verify retropropulsion, engine isolation and landing control through touchdown.",
        "Select the earlier engine-out ignition corridor before releasing the shield.",
    ]
    if both["margin_kg"] < 0:
        common.append("Combined transfer falls below reserve. Provide an independent departure boost.")
    if selected["assisted_fault"]["margin_kg"] < 0:
        common.append("With a carrier engine unavailable, a 600 m/s departure boost falls below reserve.")
    if selected["freight"]["margin_kg"] < 0 or selected["freight_fault"]["margin_kg"] < 0:
        common.append("A separate freight transfer misses a carrier reserve case.")
    if split["margin_kg"] < 0:
        common.append("Separate freight delivery alone cannot close the crew transfer reserve.")
    if selected["crew_fault"]["margin_kg"] < 0:
        common.append("The carrier misses crew-transfer reserve with an engine out.")
    blockers = common + [
        "Demonstrate occupied return, surface services, seal integrity and final nitrogen jet docking.",
        "Qualify freight restraints, hoist, soil capacity and egress.",
    ]
    for label, data in (("Crew", crew), ("Freight", freight)):
        for key, result in data[str(ORBIT_KM)].items():
            if key != "depot_descent" and not result["feasible"]:
                blockers.append(f"{label} {key.replace('_', ' ')} misses trajectory or propellant limits.")
        if not data["atmosphere"]["0.01"]["fault"]["feasible"]:
            blockers.append(f"{label} descent with a paired shutdown fails in the thin atmosphere case.")
        if any(not row["feasible"] for rows in data["controls"].values() for row in rows.values()):
            blockers.append(f"{label} fails a throttle or vector control case.")
    # This is a geometry and performance review. Open common qualification gates prohibit both flights.
    return {
        "crew_available": False,
        "freight_available": False,
        "seats": crew["seats"],
        "return_count": 0,
        "useful_kg": freight["useful_kg"],
        "delivered_kg": 0,
        "orbit_km": ORBIT_KM,
        "growth_kg": both["wet_kg"] - ledger["main_kg"],
        "shroud_kg": ledger["shroud_kg"],
        "crew_growth_kg": split["wet_kg"] - ledger["main_kg"],
        "hydrogen_kg": both["hydrogen_kg"],
        "crew_hydrogen_kg": split["hydrogen_kg"],
        "allowance_kg": ALLOWANCE,
        "blockers": blockers,
    }


@lru_cache(maxsize=1)
def report():
    """JSON-safe measured loads and explicit assumption budgets for the offline review."""
    from . import heavy_carrier, heavy_crew, heavy_freight, heavy_shroud

    crew, cd, c_body, returned = _lander(heavy_crew, True)
    freight, fd, f_body, _ = _lander(heavy_freight, False)
    carrier_parts, dims = heavy_carrier.build()
    covers = heavy_shroud.build(dims["port_z"])
    shroud_kg = sum(p.total_kg for p in covers)
    dims = {
        **dims,
        "shroud_kg": shroud_kg,
        "added_kg": dims["added_kg"] + shroud_kg,
        "carrier_kg": dims["carrier_kg"] + shroud_kg,
    }
    parts = [*carrier_parts, *covers]
    ledger = _allowances(parts, dims)
    # These 16 occupants are in the crew lander manifest. Count each remaining suited resident once.
    ledger["residents_kg"] = residents = (D.CREW - cd["seats"]) * heavy_crew.SUITED

    def dock(body, side, height):
        return _place(body, (0, side * D.Y_PAIR, dims["port_z"] + height), np.diag([1, -1, -1]))

    docked = {
        "crew": dock(c_body, 1, cd["height"]),
        "freight": dock(f_body, -1, fd["height"]),
        "redocked": dock(returned, 1, cd["height"]),
    }
    bodies, enclosures = {}, {}
    fixed_moments = _moments(parts)
    unchanged = {p.key: p.places for p in parts}
    for mode, (attached, crew_gate, freight_gate) in ATTACHMENTS.items():
        core, _ = heavy_carrier.build("crew" in attached or "redocked" in attached, "freight" in attached)
        fixed = [*core, *heavy_shroud.build(dims["port_z"], crew_gate, freight_gate)]
        moved = [p for p in fixed if p.places != unchanged[p.key]]
        moments = {**fixed_moments, **_moments(moved)}
        enclosures[mode] = {
            key: (1 + HARNESS_FRACTION) * sum(m for k, m in moments.items() if k.startswith(f"sg-{key}-"))
            for key in BOTH
        }
        bodies[mode] = _budget_body(fixed, moments, ledger, dims, residents) + sum(docked[k] for k in attached)
    carrier = _trade(bodies, ledger, cd["ascent"]["propellant_kg"], crew["payload_kg"])
    chosen = carrier[str(ORBIT_KM)]
    power = {
        key: _power_and_reserve(dims, chosen[key])
        for key in (
            "both",
            "both_fault",
            "crew",
            "crew_fault",
            "freight",
            "freight_fault",
            "assisted",
            "assisted_fault",
            "boost800",
            "boost800_fault",
        )
    }
    controls = _carrier_controls(parts, dims, bodies, docked, enclosures)
    # Original shield through-bore radius 130 mm, thrust column radius 110 mm.
    ledger["gimbal_clearance_m"] = (
        0.13 - 0.11 / cos(radians(0.60)) - (D.ENGINE_LEN - dims["shield"]["z"]) * tan(radians(0.60))
    )
    return {
        "baseline": ledger,
        "allowance": power,
        "carrier": carrier,
        "crew": crew,
        "freight": freight,
        "controls": controls,
        "dispatch": _dispatch(ledger, carrier, crew, freight),
    }


def findings():
    """Short inspector captions. Numerical screening and operational release remain separate."""
    r = report()
    d, crew, freight = r["dispatch"], r["crew"], r["freight"]
    cases = r["carrier"][str(ORBIT_KM)]
    up = crew[str(ORBIT_KM)]["ascent_fault"]
    return [
        (
            f"Dispatch blocked. {d['seats']} seats and {freight['useful_kg'] / 1000:g} t useful freight are modelled. "
            "No qualified return or delivery. Both entry shields need deployment, heating and recontact tests."
        ),
        (
            f"Both attached add {d['growth_kg'] / 1000:.1f} t including missing hardware against a +140 t target. "
            f"{ORBIT_KM} km Mars orbit leaves {d['hydrogen_kg'] / 1000:.1f} t hydrogen against {ALLOWANCE / 1000:.2f} t held back."
        ),
        (
            f"Both permanent enclosures weigh {r['baseline']['shroud_kg'] / 1000:.2f} t before wiring. "
            "Keep closed for burns. Impact resistance, oblique seam protection and jam recovery are unverified."
        ),
        (
            f"Separate freight leaves {d['crew_hydrogen_kg'] / 1000:.1f} t on the crew transfer, "
            f"{cases['crew_fault']['hydrogen_kg'] / 1000:.1f} t with a carrier engine out. "
            "Each transfer assumes 30 burns and a separate loaded carrier."
        ),
        (
            f"With one carrier engine out and both landers attached, a 600 m/s boost leaves "
            f"{cases['assisted_fault']['hydrogen_kg'] / 1000:.1f} t and 800 m/s leaves "
            f"{cases['boost800_fault']['hydrogen_kg'] / 1000:.1f} t. The tug and load path are unbuilt."
        ),
        f"Carried return propellant. {crew['ascent_kg'] / 1000:.2f} t at launch with all {d['seats']} people. "
        + (
            f"Paired shutdown leaves {up['margin_kg'] / 1000:.2f} t beyond planned reserves. "
            if "margin_kg" in up
            else "The paired shutdown case misses orbit. "
        )
        + "Final nitrogen jet approach, crew endurance and redocking require validation. No new fuel production credited.",
        (
            f"Freight gross payload {freight['gross_payload_kg'] / 1000:.2f} t including containment and handling. "
            "A separate delivery needs its own transfer, capture, offload and commissioning before crew descent."
        ),
    ]


if __name__ == "__main__":
    print(json.dumps(report(), indent=2, allow_nan=False))
