"""Write a ship's solids as one page: the three.js viewer with the model's data inside it.

The page lists every part with its material, thickness, mass and evidence, cuts the ship open on a plane and
fills the cut faces, so a wall shows at its real thickness. After the viewer of the owner's Oscar II model.

GET /shipyard/{ship} serves a sandboxed page for each model in SHIPS.
render(data) fills the viewer template with an existing data dictionary.
page(model) generates a page directly from a ship module.
build(data, out) writes the rendered page to disk.

  python -m shipyard.viewer [--ship drover] --out /path/drover.html [--obj /path/drover.obj]     (run from backend/)
"""

from __future__ import annotations

import argparse
import importlib
import json
from pathlib import Path

import numpy as np

from . import drover, starship
from . import solids as S
from .parts import TAGS, placed

TEMPLATE = Path(__file__).with_name("viewer_template.html")

# Each model supplies NAME, SUBTITLE, R_HULL, GROUPS, MATERIALS, FIG, ship(), summary(), views()
# and optionally SURFACES and HOLES. Add new ships here, to the <option> list in index.html,
# to SHIPYARD_PAGE_PATHS in backend/server.py, to NOZZLES in viewer_template.html for flames,
# and to the mass and engine figures in shipEngines.ts.
SHIPS = {"starship": starship, "drover": drover}


def ship_data(model) -> dict:
    """Everything the page needs of one ship: parts with their meshes, the summary, the figures and the views."""
    parts, d = model.ship()
    return dict(
        name=model.NAME,
        subtitle=model.SUBTITLE,
        length=d["length"],
        radius=model.R_HULL,
        tags=TAGS,
        groups=model.GROUPS,
        materials={k: dict(density=v[0], colour=v[1], note=v[2]) for k, v in model.MATERIALS.items()},
        parts=[
            dict(
                key=p.key,
                label=p.label,
                group=p.group,
                material=p.material,
                tag=p.tag,
                claims=p.claims,
                thickness_mm=p.thickness_mm,
                mass_kg=p.copy_kg,
                places=p.places,
                shown=p.shown,
                opacity=p.opacity,
                v=np.round(p.mesh[0], 5).ravel().tolist(),
                f=p.mesh[1].ravel().tolist(),
            )
            for p in parts
        ],
        summary=model.summary(),
        figures=[dict(key=k, **v) for k, v in model.FIG.items()],
        views=model.views(),
        surfaces=getattr(model, "SURFACES", {}),  # optional per-part skin, see viewer_template.html
        holes=getattr(model, "HOLES", {}),  # optional openings cut through parts, see viewer_template.html
    )


def render(data: dict) -> str:
    """Fill the template's slots, escaping closing tags in the inline script."""
    html = TEMPLATE.read_text(encoding="utf-8")
    html = html.replace("__TITLE__", f"{data['name']}: ship solids")
    return html.replace("/*__DATA__*/", "window.DATA = " + json.dumps(data).replace("</", "<\\/") + ";")


def page(model) -> str:
    """Render the ship module's solids as a standalone page."""
    return render(ship_data(model))


def build(data: dict, out) -> None:
    """Write the rendered page to disk."""
    Path(out).write_text(render(data), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ship", default="drover", help="the ship's module in this package (default: drover)")
    ap.add_argument("--out", required=True, help="the page to write")
    ap.add_argument("--obj", help="also write the ship as a Wavefront OBJ, one group per part copy")
    a = ap.parse_args()
    model = importlib.import_module(f"{__package__}.{a.ship}")
    build(ship_data(model), a.out)
    print(f"wrote {a.out}")
    if a.obj:
        parts, _ = model.ship()
        S.write_obj(a.obj, {f"{p.key}-{i + 1}": m for p in parts for i, m in enumerate(placed(p))})
        print(f"wrote {a.obj}")


if __name__ == "__main__":
    main()
