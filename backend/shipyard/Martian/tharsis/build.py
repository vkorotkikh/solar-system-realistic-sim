"""Run with the project's Python and npm dependencies to rebuild all Tharsis assets."""

import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))

from shipyard import tharsis, viewer


def build():
    layout = tharsis.flight_layout()
    (HERE / "layout.json").write_text(json.dumps(layout, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    data = viewer.ship_data(tharsis)
    # The shipyard registry is shared by all ships imported in this Python process.
    data["materials"] = {k: data["materials"][k] for k in sorted({p["material"] for p in data["parts"]})}
    viewer.build(data, HERE / "index.html")
    subprocess.run(["node", "build.mjs"], cwd=HERE, check=True, text=True, input=json.dumps(data, allow_nan=False))


if __name__ == "__main__":
    build()
