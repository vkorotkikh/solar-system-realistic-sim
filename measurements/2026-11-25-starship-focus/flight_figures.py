"""Pictures of the catalog Starship's departure burn, as the flight layer (backend/flight) flies it.

The app cannot draw a ship yet, so these show what the flight code computes: the burn and the
first hours after it around Earth, the burn's telemetry, and the ship as the catalog holds it.

Run with the backend of the checkout under test importable, from this folder:
  PYTHONPATH=<checkout>/backend uv run --offline --no-project --python 3.12.13 \
    --with-requirements <checkout>/ci/backend-test-requirements.txt --with matplotlib \
    python -B flight_figures.py
"""

from __future__ import annotations

import os
import platform
import subprocess
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.patches import Circle, Rectangle  # noqa: E402

import flight  # noqa: E402
from flight.catalog import get_vehicle  # noqa: E402
from flight.dynamics import LOADS, POSITION, VELOCITY, point_mass_derivative  # noqa: E402
from flight.guidance import parking_basis, prograde, solve_departure  # noqa: E402
from flight.integrators import integrate  # noqa: E402
from flight.vehicle import G0, MassModel, net_thrust_n  # noqa: E402
from mission.propulsion import circular_parking_burn_km_s  # noqa: E402

HERE = Path(__file__).resolve().parent
MU = 3.986004418e14                          # Earth, m^3/s^2
EARTH_R = 6_378_137.0                        # equatorial radius, m
RADIUS = EARTH_R + 200_000.0                 # 200 km circular parking orbit
V_INF = 3_000.0 * np.array([0.6, 0.0, 0.8])  # 3 km/s excess speed: a Mars-like departure
COAST_S = 3 * 3600.0                         # drawn after cutoff, engines off

# Dark chart chrome and the two series colours (dataviz reference palette, dark column; validated pair).
SURFACE, INK, INK2, MUTED, GRID, AXIS = "#1a1a19", "#f0efec", "#c3c2b7", "#898781", "#2c2c2a", "#383835"
BLUE, ORANGE, EARTH_FILL = "#3987e5", "#d95926", "#26313b"
plt.rcParams.update({
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
    "text.color": INK, "axes.labelcolor": INK2, "axes.edgecolor": AXIS, "axes.titlecolor": INK,
    "xtick.color": MUTED, "ytick.color": MUTED, "axes.titlesize": 11, "axes.titleweight": "bold",
    "font.size": 9.5, "axes.titlelocation": "left", "legend.frameon": False, "lines.linewidth": 1.5,
})
DOT = dict(marker="o", markersize=7, markeredgecolor=SURFACE, markeredgewidth=1.5, linestyle="none")

# ---- the flight ------------------------------------------------------------------------------
ship = get_vehicle("starship-block3-ship")
full = np.array([tank.capacity_kg for tank in ship.tanks])
burn = solve_departure(ship, full, mu=MU, radius_m=RADIUS, v_inf_m_s=V_INF)
assert burn.stop == "cutoff", burn.stop
t, y = burn.run.t, burn.run.y
coast = integrate(point_mass_derivative(ship, mu=MU, steer=prograde, throttle=0.0), 0.0, y[-1], 10.0,
                  t_end=COAST_S, max_steps=int(COAST_S / 10.0) + 2)
e1, e2, normal = parking_basis(V_INF)


def plane_km(states: np.ndarray) -> np.ndarray:
    """Positions in the parking-orbit plane, km: x along the outgoing direction, y a quarter turn on."""
    return states[:, POSITION] @ np.stack([e1, e2]).T / 1e3


burn_xy, coast_xy = plane_km(y), plane_km(coast.y)
off_plane_km = float(np.max(np.abs(np.concatenate([y, coast.y])[:, POSITION] @ normal))) / 1e3
model = MassModel(ship)
mass = model.dry_mass + y[:, LOADS].sum(axis=1)
speed = np.linalg.norm(y[:, VELOCITY], axis=1) / 1e3
altitude = np.linalg.norm(y[:, POSITION], axis=1) / 1e3 - EARTH_R / 1e3
accel_g = net_thrust_n(ship) / mass / G0
tank_names = [tank.name for tank in ship.tanks]
tonnes = y[:, LOADS] / 1e3
instant = 1_000.0 * circular_parking_burn_km_s(np.linalg.norm(V_INF) / 1e3, MU / 1e9, RADIUS / 1e3)
TANK_LABEL = {"lox": "oxygen (lox)", "ch4": "methane (ch4)"}
TANK_COLOUR = {"lox": BLUE, "ch4": ORANGE}


def earth(ax, label: bool) -> None:
    ax.add_patch(Circle((0, 0), EARTH_R / 1e3, facecolor=EARTH_FILL, edgecolor=AXIS, linewidth=0.8, zorder=1))
    ax.add_patch(Circle((0, 0), RADIUS / 1e3, fill=False, edgecolor=MUTED, linewidth=0.75, zorder=2))
    if label:
        ax.text(0, 0, "Earth\n(to scale)", ha="center", va="center", color=INK2, fontsize=9)


def frame(ax, half: float, centre=(0.0, 0.0)) -> None:
    ax.set_aspect("equal")
    ax.set_xlim(centre[0] - half, centre[0] + half)
    ax.set_ylim(centre[1] - half, centre[1] + half)
    ax.grid(color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.tick_params(length=0)
    for side in ax.spines.values():
        side.set_visible(False)
    ax.set_xlabel("km, along the outgoing direction")
    ax.set_ylabel("km, in the orbit plane")


def leader(ax, xy, text, offset, ha="left") -> None:
    ax.annotate(text, xy=xy, xytext=offset, textcoords="offset points", ha=ha, va="center", color=INK,
                fontsize=9, arrowprops=dict(arrowstyle="-", color=MUTED, linewidth=0.75))


# ---- figure 4: where it flies ----------------------------------------------------------------
fig, (near, wide) = plt.subplots(1, 2, figsize=(13, 6.4), dpi=150)
earth(near, label=True)
near.plot(*burn_xy.T, color=BLUE, linewidth=2.2, zorder=4, label=f"burn, {burn.burn_s:.1f} s")
near.plot(*coast_xy.T, color=ORANGE, zorder=3, label="coast after cutoff, engines off")
near.plot(*burn_xy[0], color=BLUE, zorder=5, **DOT)
near.plot(*burn_xy[-1], color=BLUE, zorder=5, **DOT)
leader(near, burn_xy[0], "ignition", (-14, -18), ha="right")
leader(near, burn_xy[-1], f"cutoff, {burn.burn_s:.1f} s later", (22, 16))  # over Earth, clear of the coast
orbit_label = np.array([0.0, -RADIUS / 1e3])
leader(near, orbit_label, "200 km parking orbit", (30, -26))
frame(near, 9_500.0)
near.set_title("The burn, seen from above the orbit plane")
near.legend(loc="upper left", labelcolor=INK2, fontsize=8.5, handlelength=1.6)

earth(wide, label=False)
wide.plot(*coast_xy.T, color=ORANGE, zorder=3)
wide.plot(*burn_xy.T, color=BLUE, linewidth=2.2, zorder=4)
wide.plot(*coast_xy[-1], color=ORANGE, zorder=5, **DOT)
end_km = float(np.linalg.norm(coast.y[-1][POSITION])) / 1e3
end_speed = float(np.linalg.norm(coast.y[-1][VELOCITY])) / 1e3
leader(wide, coast_xy[-1], f"3 h after cutoff\n{end_km:,.0f} km from Earth's centre\n{end_speed:.2f} km/s",
       (-12, 30), ha="right")
lo, hi = coast_xy.min(axis=0), coast_xy.max(axis=0)
half = 0.58 * float(max(hi - lo))
frame(wide, half, centre=tuple((lo + hi) / 2))
x0 = (lo[0] + hi[0]) / 2 - 0.9 * half
y_arrow = (lo[1] + hi[1]) / 2 + 0.88 * half
wide.annotate("", xy=(x0 + 0.5 * half, y_arrow), xytext=(x0, y_arrow),
              arrowprops=dict(arrowstyle="-|>", color=INK2, linewidth=1.0))
wide.text(x0, y_arrow - 0.07 * half, "outgoing direction (3.0 km/s left over: a Mars-like departure)",
          color=INK2, fontsize=8.5, va="top")
wide.set_title("The first three hours")
fig.suptitle("Starship ship, Block 3: Mars-like departure from a 200 km Earth orbit, flown by backend/flight",
             x=0.012, ha="left", fontsize=12.5, fontweight="bold")
fig.text(0.012, 0.012, "Point-mass flight: no rotation or attitude yet. The coast uses the same integrator with "
         "the engines off; the flight layer's own coast module is not built yet. Earth's gravity only.",
         color=MUTED, fontsize=8.5)
fig.tight_layout(rect=(0, 0.06, 1, 0.95))
fig.savefig(HERE / "04-starship-burn-path.png")
plt.close(fig)

# ---- figure 5: the burn's telemetry ----------------------------------------------------------
fig, axes = plt.subplots(2, 2, figsize=(12, 6.8), dpi=150, sharex=True)
panels = [
    (axes[0, 0], speed, "Speed relative to Earth", "km/s", "{:.2f} km/s"),
    (axes[0, 1], altitude, "Altitude", "km", "{:,.0f} km"),
    (axes[1, 0], accel_g, "Acceleration from the engines", "g", "{:.2f} g"),
]
for ax, values, title, unit, fmt in panels:
    ax.plot(t, values, color=BLUE)
    ax.plot([t[0], t[-1]], [values[0], values[-1]], color=BLUE, **DOT)
    # Every curve rises, so the first value sits below and right of its dot, clear of the line.
    ax.annotate(fmt.format(values[0]), (t[0], values[0]), xytext=(8, -6), textcoords="offset points", va="top",
                color=INK)
    ax.annotate(fmt.format(values[-1]), (t[-1], values[-1]), xytext=(-6, 8), textcoords="offset points",
                ha="right", color=INK)
    ax.set_title(f"{title} ({unit})")
prop = axes[1, 1]
for index, name in enumerate(tank_names):
    colour = TANK_COLOUR.get(name, MUTED)
    prop.plot(t, tonnes[:, index], color=colour, label=TANK_LABEL.get(name, name))
    prop.plot([t[0], t[-1]], [tonnes[0, index], tonnes[-1, index]], color=colour, **DOT)
    prop.annotate(f"{tonnes[0, index]:,.0f} t", (t[0], tonnes[0, index]), xytext=(6, 8),
                  textcoords="offset points", color=INK)
    # Both lines fall, so the last value sits below and left of its dot, clear of the line.
    prop.annotate(f"{TANK_LABEL.get(name, name)}: {tonnes[-1, index]:,.0f} t left", (t[-1], tonnes[-1, index]),
                  xytext=(-8, -8), textcoords="offset points", ha="right", va="top", color=INK)
prop.set_title("Propellant in each tank (t)")
prop.legend(loc="upper right", labelcolor=INK2, fontsize=8.5)
for ax in axes.flat:
    ax.grid(axis="y", color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.tick_params(length=0)
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.margins(x=0.02, y=0.18)
for ax in axes[1]:
    ax.set_xlabel("seconds since ignition")
fig.suptitle(f"Starship ship, Block 3: the {burn.burn_s:.1f} s departure burn, step by step "
             f"({burn.run.steps:,} steps of 0.1 s)", x=0.012, ha="left", fontsize=12.5, fontweight="bold")
fig.text(0.012, 0.012, f"Speed change spent {burn.dv_spent_m_s:,.1f} m/s against the planner's instant-burn "
         f"{instant:,.1f} m/s: {burn.dv_spent_m_s - instant:.1f} m/s lost to gravity. Six engines at full "
         f"thrust, {net_thrust_n(ship) / 1e6:.2f} MN, steered along the velocity.", color=MUTED, fontsize=8.5)
fig.tight_layout(rect=(0, 0.03, 1, 0.95))
fig.savefig(HERE / "05-starship-burn-telemetry.png")
plt.close(fig)

# ---- figure 6: the ship as the catalog holds it ----------------------------------------------
HULL_R, HULL_H = 4.5, 52.1      # only in the notes behind the structure's centre of mass and inertia
engine_z = sorted({float(engine.position_m[2]) for engine in ship.engines})
states = [("At ignition", full), (f"At cutoff, {burn.burn_s:.1f} s later", y[-1][LOADS])]
fig, axes = plt.subplots(1, 2, figsize=(11.5, 8.2), dpi=150, sharey=True)
for ax, (title, loads) in zip(axes, states):
    ax.add_patch(Rectangle((-HULL_R, 0), 2 * HULL_R, HULL_H, fill=False, edgecolor=MUTED, linewidth=0.9,
                           linestyle=(0, (4, 3))))
    for tank, load in zip(ship.tanks, loads):
        aft = float(tank.aft_end_m[2])
        height = tank.length_m * load / tank.capacity_kg
        ax.add_patch(Rectangle((-tank.radius_m, aft), 2 * tank.radius_m, height,
                               facecolor=TANK_COLOUR.get(tank.name, MUTED), alpha=0.85, linewidth=0))
        ax.add_patch(Rectangle((-tank.radius_m, aft), 2 * tank.radius_m, tank.length_m, fill=False,
                               edgecolor=INK2, linewidth=0.9))
        ax.annotate(f"{TANK_LABEL.get(tank.name, tank.name)}\n{load / 1e3:,.0f} of {tank.capacity_kg / 1e3:,.0f} t",
                    (tank.radius_m, aft + tank.length_m / 2), xytext=(14, 0), textcoords="offset points",
                    va="center", color=INK, fontsize=9, arrowprops=dict(arrowstyle="-", color=MUTED, linewidth=0.75))
    props = model.at(np.asarray(loads, dtype=float))
    ax.plot(0, props.com_m[2], marker="o", markersize=9, markerfacecolor=SURFACE, markeredgecolor=INK,
            markeredgewidth=1.5, linestyle="none")
    ax.plot(0, props.com_m[2], marker="+", markersize=9, color=INK, markeredgewidth=1.2, linestyle="none")
    ax.annotate(f"centre of mass\nz = {props.com_m[2]:.1f} m, {props.mass_kg / 1e3:,.0f} t",
                (0, props.com_m[2]), xytext=(-62, 0), textcoords="offset points", ha="right", va="center",
                color=INK, fontsize=9, arrowprops=dict(arrowstyle="-", color=MUTED, linewidth=0.75))
    for z in engine_z:
        ax.plot(0, z, marker="v", markersize=8, color=INK2, linestyle="none")
        ax.annotate(f"all {len(ship.engines)} engines\nat one point, z = {z:.1f} m", (0, z), xytext=(-62, -14),
                    textcoords="offset points", ha="right", va="center", color=INK, fontsize=9,
                    arrowprops=dict(arrowstyle="-", color=MUTED, linewidth=0.75))
    ax.set_title(title)
    ax.set_aspect("equal")
    ax.set_xlim(-24, 24)
    ax.set_ylim(-3, HULL_H + 3)
    ax.set_xticks([-HULL_R, 0, HULL_R])
    ax.tick_params(length=0)
    ax.grid(axis="y", color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    for side in ax.spines.values():
        side.set_visible(False)
    ax.set_xlabel("m across")
axes[0].set_ylabel("m above the aft end, nose up")
axes[0].annotate("hull outline, 9 m by 52.1 m", (-HULL_R, HULL_H - 4), xytext=(-12, 0),
                 textcoords="offset points", ha="right", va="center", color=INK2, fontsize=9,
                 arrowprops=dict(arrowstyle="-", color=MUTED, linewidth=0.75))
fig.suptitle("Starship ship, Block 3, as the flight catalog holds it (starship-block3-ship, tier flown)",
             x=0.012, ha="left", fontsize=12.5, fontweight="bold")
fig.text(0.012, 0.012,
         "A flat drawing of the catalog's numbers, not a 3D model. Only the two tanks have a size. The hull is a mass, "
         "a centre and an inertia;\nits outline comes from the notes behind those figures (Block 2's height and "
         "diameter). The six engines share one position. Propellant settles at each tank's aft end.",
         color=MUTED, fontsize=8.5)
fig.tight_layout(rect=(0, 0.05, 1, 0.95))
fig.savefig(HERE / "06-starship-catalog-profile.png")
plt.close(fig)

# ---- the numbers behind the pictures ---------------------------------------------------------
checkout = Path(flight.__file__).resolve().parents[2]
commit = subprocess.run(["git", "-C", str(checkout), "rev-parse", "--short=8", "HEAD"], capture_output=True,
                        text=True).stdout.strip()
lines = [
    f"checkout under test: {commit} | python {platform.python_version()} | numpy {np.__version__} | "
    f"matplotlib {matplotlib.__version__} | load average {os.getloadavg()[0]:.2f}",
    f"inputs: mu {MU:.10g} m^3/s^2, parking radius {RADIUS:,.0f} m (200 km), v_inf {V_INF.tolist()} m/s, full tanks",
    f"burn: {burn.stop}, {burn.burn_s:.2f} s, {burn.run.steps} steps, {burn.iterations} solve passes",
    f"speed change spent {burn.dv_spent_m_s:.2f} m/s, instant burn {instant:.2f} m/s, "
    f"gravity loss {burn.dv_spent_m_s - instant:.2f} m/s",
    f"miss: speed {burn.speed_miss_m_s:.3e} m/s, direction {burn.direction_miss_deg:.3e} deg",
    "",
    "                       ignition      cutoff",
    f"mass (t)             {mass[0] / 1e3:9.1f}   {mass[-1] / 1e3:9.1f}",
    f"speed (km/s)         {speed[0]:9.3f}   {speed[-1]:9.3f}",
    f"altitude (km)        {altitude[0]:9.1f}   {altitude[-1]:9.1f}",
    f"acceleration (g)     {accel_g[0]:9.3f}   {accel_g[-1]:9.3f}",
] + [f"{name} (t)             {tonnes[0, i]:9.1f}   {tonnes[-1, i]:9.1f}".replace(f"{name} (t)    ", f"{name} (t)" + " " * 4)
     for i, name in enumerate(tank_names)] + [
    f"centre of mass z (m) {model.at(full).com_m[2]:9.2f}   {model.at(y[-1][LOADS]).com_m[2]:9.2f}",
    "",
    f"coast after cutoff, engines off: {COAST_S / 3600:.0f} h, ends {end_km:,.0f} km from Earth's centre "
    f"at {end_speed:.3f} km/s",
    f"largest distance from the orbit plane, burn and coast: {off_plane_km:.2e} km",
    f"engine positions: {len(ship.engines)} engines at z = {engine_z} m",
]
(HERE / "output-figures.txt").write_text("\n".join(lines) + "\n")
print("\n".join(lines))
