"""Write a ship's solids as one page: the three.js viewer with the model's data inside it.

The page lists every part with its material, thickness, mass and evidence, cuts the ship open on a plane and
fills the cut faces, so a wall shows at its real thickness. After the viewer of the owner's Oscar II model.

GET /shipyard/{ship} serves a sandboxed page for each model in SHIPS.
render(data) fills the viewer template with an existing data dictionary.
page(model) generates a page directly from a ship module.
build(data, out) writes the rendered page to disk.

  python -m shipyard.viewer [--ship drover] --out /path/drover.html [--obj /path/drover.obj] [--offline]

Run from backend/. For --offline install dependencies with npm ci at the repository root first.
"""

from __future__ import annotations

import argparse
import html
import importlib
import json
import math
import subprocess
from pathlib import Path

import numpy as np

from . import drover, starship
from . import solids as S
from .parts import TAGS, placed

TEMPLATE = Path(__file__).with_name("viewer_template.html")
ROOT = TEMPLATE.resolve().parents[2]
THREE_VERSION = "0.182.0"

# Each model supplies NAME, SUBTITLE, R_HULL, GROUPS, MATERIALS, FIG, ship(), summary(), views()
# and optionally SURFACES and HOLES. Add new ships here, to the <option> list in index.html,
# to SHIPYARD_PAGE_PATHS in backend/server.py, to NOZZLES in viewer_template.html for flames,
# and to the mass and engine figures in shipEngines.ts.
SHIPS = {"starship": starship, "drover": drover}


def _validate_missions(data: dict) -> None:
    """Fail at export on a dangling key or ambiguous pose, before hardware can silently disappear."""
    parts = {p["key"] for p in data["parts"]}
    views = {v["key"]: v for v in data["views"]}
    missions = {m["key"] for m in data["missions"]}
    if len(parts) != len(data["parts"]) or len(views) != len(data["views"]) or len(missions) != len(data["missions"]):
        raise ValueError("mission models require unique part, camera and mission keys")
    if data["defaultMission"] not in missions:
        raise ValueError("unknown default mission")
    if data.get("comparisonMission", data["defaultMission"]) not in missions:
        raise ValueError("unknown comparison mission")
    for view in views.values():
        if not set(view.get("missions", ())) <= missions:
            raise ValueError(f"unknown mission for camera {view['key']}")
        if not set(view.get("steps", ())) <= set(view.get("missions", missions)):
            raise ValueError(f"incompatible sequence for camera {view['key']}")
    for m in data["missions"]:
        key = m["key"]
        if m["view"] not in views or key not in views[m["view"]].get("missions", missions):
            raise ValueError(f"invalid camera for mission {key}")
        for part, places in m["poses"].items():
            if part not in parts:
                raise ValueError(f"unknown part {part} in mission {key}")
            for pose in places:
                if len(pose) != 5 or not all(math.isfinite(x) for x in pose[:4]) or pose[4] not in (0, 1):
                    raise ValueError(f"invalid pose for {part} in mission {key}")


def ship_data(model) -> dict:
    """Everything the page needs of one ship: parts with their meshes, the summary, the figures and the views."""
    parts, d = model.ship()
    # A mission model may carry single-use hardware or differently shaped parts absent at departure.
    # Serialize its local meshes once. Each mission places only its own active copies in the page.
    if hasattr(model, "viewer_parts"):
        parts = model.viewer_parts()
    data = {
        "name": model.NAME,
        "subtitle": model.SUBTITLE,
        "length": d["length"],
        "radius": model.R_HULL,
        "tags": TAGS,
        "groups": model.GROUPS,
        "materials": {k: {"density": v[0], "colour": v[1], "note": v[2]} for k, v in model.MATERIALS.items()},
        "parts": [
            {
                "key": p.key,
                "label": p.label,
                "group": p.group,
                "material": p.material,
                "tag": p.tag,
                "claims": p.claims,
                "thickness_mm": p.thickness_mm,
                "mass_kg": p.copy_kg,
                "places": p.places,
                "shown": p.shown,
                "opacity": p.opacity,
                "v": np.round(p.mesh[0], 5).ravel().tolist(),
                "f": p.mesh[1].ravel().tolist(),
            }
            for p in parts
        ],
        "summary": model.summary(),
        "figures": [dict(key=k, **v) for k, v in model.FIG.items()],
        "views": model.views(),
        "surfaces": getattr(model, "SURFACES", {}),  # optional per-part skin, see viewer_template.html
        "holes": getattr(model, "HOLES", {}),  # optional openings cut through parts, see viewer_template.html
    }

    if hasattr(model, "viewer_data"):
        data.update(model.viewer_data())
        _validate_missions(data)
    return data


def _offline_template(page: str) -> str:
    """Bundle the application module only. Ship data never passes through esbuild."""
    modules = ROOT / "node_modules"
    three = modules / "three"
    esbuild = modules / "esbuild" / "bin" / "esbuild"
    if not esbuild.is_file() or not (three / "package.json").is_file():
        raise RuntimeError("offline viewer needs the repository dependencies. Run npm ci from the repository root.")
    if json.loads((three / "package.json").read_text(encoding="utf-8"))["version"] != THREE_VERSION:
        raise RuntimeError(f"offline viewer requires three {THREE_VERSION}. Run npm ci from the repository root.")
    before, scripts = page.split('<script type="importmap">', 1)
    # Standalone files skip the CDN watchdog and app protocol between the import map and the module.
    source, after = scripts.split('<script type="module">', 1)[1].split("</script>", 1)
    source = "const shipyard = { embedded: false, started() {} };\n" + source
    bundle = subprocess.run(
        [
            esbuild,
            "--bundle",
            "--format=iife",
            "--minify",
            "--legal-comments=inline",
            "--supported:inline-script=false",
        ],
        cwd=ROOT,
        input=source,
        check=False,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if bundle.returncode:
        raise RuntimeError(f"offline viewer bundling failed. {bundle.stderr}")
    license_text = (three / "LICENSE").read_text(encoding="utf-8")
    return f"{before}<!-- three {THREE_VERSION}\n{license_text}-->\n<script>{bundle.stdout}</script>{after}"


def render(data: dict, *, offline: bool = False, detail_script: str = "") -> str:
    """Render an inspector page. Escape HTML and JS slots separately, including embedded script end tags."""
    page = TEMPLATE.read_text(encoding="utf-8")
    # Only a trusted Python ship module may supply code, independently of the JSON manifest.
    if "</script" in detail_script.lower():
        raise ValueError("invalid script end tag in detail source")
    page = page.replace("/*__SHIP_DETAIL__*/", detail_script or "const detailLayer = null;")
    if offline:
        page = _offline_template(page)
    prefix, suffix = page.split("/*__DATA__*/")
    prefix = prefix.replace("__TITLE__", html.escape(f"{data['name']}: ship solids"))
    payload = json.dumps(data, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
    return f"{prefix}window.DATA = {payload};{suffix}"


def page(model, *, offline: bool = False) -> str:
    """Render the ship module's solids and any model-specific detail layer."""
    detail = model.detail_script() if hasattr(model, "detail_script") else ""
    return render(ship_data(model), offline=offline, detail_script=detail)


def build(data: dict, out, *, offline: bool = False, detail_script: str = "") -> None:
    """Write the rendered page to disk."""
    Path(out).write_text(render(data, offline=offline, detail_script=detail_script), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument(
        "--ship",
        default="drover",
        help="the ship's module in this package (default: drover)",
    )
    ap.add_argument("--out", required=True, help="the page to write")
    ap.add_argument(
        "--offline",
        action="store_true",
        help="embed the installed three.js so the page needs no network",
    )
    ap.add_argument("--obj", help="also write the ship as a Wavefront OBJ, one group per part copy")
    a = ap.parse_args()
    model = importlib.import_module(f"{__package__}.{a.ship}")
    Path(a.out).write_text(page(model, offline=a.offline), encoding="utf-8")
    print(f"wrote {a.out}")
    if a.obj:
        parts, _ = model.ship()
        S.write_obj(
            a.obj,
            {f"{p.key}-{i + 1}": m for p in parts for i, m in enumerate(placed(p))},
        )
        print(f"wrote {a.obj}")


if __name__ == "__main__":
    main()
