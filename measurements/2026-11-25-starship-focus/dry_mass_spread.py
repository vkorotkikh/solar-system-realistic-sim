"""The catalog Starship's departure burn at the low, central and high dry mass.

The catalog gives the dry mass as 85 t in a range of 75 to 100 t. This re-flies the same
burn at each end, so results quoted for the central value can carry their spread. The
structure's centre of mass and inertia are left as they are: the point-mass burn does not
use them.

Run from this folder with the backend of the checkout under test importable:
  PYTHONPATH=<checkout>/backend uv run --offline --no-project --python 3.12.13 \
    --with-requirements <checkout>/ci/backend-test-requirements.txt python -B dry_mass_spread.py
"""

from __future__ import annotations

import platform
import subprocess
from dataclasses import replace
from pathlib import Path

import numpy as np

import flight
from flight.catalog import get_vehicle
from flight.dynamics import LOADS
from flight.guidance import solve_departure
from flight.vehicle import G0, MassModel, net_thrust_n

MU = 3.986004418e14
RADIUS = 6_378_137.0 + 200_000.0
V_INF = 3_000.0 * np.array([0.6, 0.0, 0.8])

ship = get_vehicle("starship-block3-ship")
record = ship.sources["starship-block3-ship.structures[0].mass_kg"]
full = np.array([tank.capacity_kg for tank in ship.tanks])
checkout = Path(flight.__file__).resolve().parents[2]
commit = subprocess.run(["git", "-C", str(checkout), "rev-parse", "--short=8", "HEAD"], capture_output=True,
                        text=True).stdout.strip()
lines = [
    f"checkout under test: {commit} | python {platform.python_version()} | numpy {np.__version__}",
    f"catalog dry mass: value {record['value']:,.0f} kg, low {record['low']:,.0f}, high {record['high']:,.0f} "
    f"(source kind: {record['source']['kind']})",
    "same burn at each: full tanks, 200 km circular Earth orbit, 3 km/s left over",
    "",
    "dry mass (t)   burn (s)   spent (m/s)   peak (g)   propellant left (t)   share left",
]
for dry_kg in (record["low"], record["value"], record["high"]):
    structure = replace(ship.structures[0], mass_kg=float(dry_kg))
    vehicle = replace(ship, structures=(structure,))
    burn = solve_departure(vehicle, full, mu=MU, radius_m=RADIUS, v_inf_m_s=V_INF)
    assert burn.stop == "cutoff", burn.stop
    left = float(burn.run.y[-1][LOADS].sum())
    peak_g = net_thrust_n(vehicle) / (MassModel(vehicle).dry_mass + left) / G0
    lines.append(f"{dry_kg / 1e3:12.0f} {burn.burn_s:10.1f} {burn.dv_spent_m_s:13.1f} {peak_g:10.2f} "
                 f"{left / 1e3:21.1f} {100 * left / full.sum():11.1f}%")
(Path(__file__).resolve().parent / "output-dry-mass-spread.txt").write_text("\n".join(lines) + "\n")
print("\n".join(lines))
