"""Build local, offline design files. Run here with the simulator's Python and npm dependencies."""

import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(ROOT / "backend"))

from drawings import draw
from shipyard import solids, viewer
from shipyard.Martian import arsia
from shipyard.parts import placed


def build():
    for directory in ("models", "plans", "views"):
        (HERE / directory).mkdir(exist_ok=True)
    parts, dims = arsia.ship()
    (HERE / "flight.json").write_text(json.dumps(arsia.flight_spec(), indent=2, allow_nan=False) + "\n")
    draw(HERE / "plans", arsia)
    data = viewer.ship_data(arsia)
    data.update(dims, pitch=arsia.PITCH, g0=arsia.G0, impulsePerKg=arsia.IMPULSE_PER_KG)
    solids.write_obj(
        HERE / "models/battlecruiser-heavy-v3.obj",
        {f"{p.key}-{i + 1}": m for p in parts for i, m in enumerate(placed(p))},
    )
    # Keep the regular shipyard part inspector available alongside the presentation.
    viewer.build(data, HERE / "views/shipyard.html")
    subprocess.run(
        ["node", "build.mjs"],
        cwd=HERE,
        check=True,
        input=json.dumps(data, separators=(",", ":"), allow_nan=False),
        text=True,
    )


if __name__ == "__main__":
    build()
