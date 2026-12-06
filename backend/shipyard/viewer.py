"""Write a ship's solids as one page: the three.js viewer with the model's data inside it.

The page lists every part with its material, thickness, mass and evidence, cuts the ship open on a plane and
fills the cut faces, so a wall shows at its real thickness. After the viewer of the owner's Oscar II model.

  python -m shipyard.viewer --out /path/drover.html [--obj /path/drover.obj]     (run from backend/)
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from . import drover
from . import solids as S

TEMPLATE = Path(__file__).with_name("viewer_template.html")
TAGS = {
    "sourced": "read in the named document",
    "summary": "from a search summary; the document was not opened",
    "derived": "calculated from the inputs named",
    "assumed": "our choice; no source",
    "illustrative": "a shape for display; not sized",
}


def ship_data(model=drover) -> dict:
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
    )


def build(data: dict, out) -> None:
    """Fill the template's slots and write the page."""
    html = TEMPLATE.read_text(encoding="utf-8")
    html = html.replace("__TITLE__", f"{data['name']}: ship solids")
    html = html.replace("/*__DATA__*/", "window.DATA = " + json.dumps(data).replace("</", "<\\/") + ";")
    Path(out).write_text(html, encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", required=True, help="the page to write")
    ap.add_argument("--obj", help="also write the ship as a Wavefront OBJ, one group per part copy")
    a = ap.parse_args()
    build(ship_data(), a.out)
    print(f"wrote {a.out}")
    if a.obj:
        parts, _ = drover.ship()
        S.write_obj(a.obj, {f"{p.key}-{i + 1}": m for p in parts for i, m in enumerate(drover.placed(p))})
        print(f"wrote {a.obj}")


if __name__ == "__main__":
    main()
