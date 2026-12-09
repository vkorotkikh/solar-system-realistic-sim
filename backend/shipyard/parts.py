"""What every ship model shares: the part record, the materials table and the evidence tags.

A ship is a module shaped like drover.py: NAME, SUBTITLE, R_HULL, GROUPS and FIG at the top, and the functions
ship() -> (parts, dimensions), summary() and views(). viewer.py turns any such module into a page.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import solids as S

# One tag per figure, and per part the weakest tag behind its size.
TAGS = {
    "sourced": "read in the named document",
    "summary": "from a search summary; the document was not opened",
    "derived": "calculated from the inputs named",
    "assumed": "our choice; no source",
    "illustrative": "a shape for display; not sized",
}

# name: (density kg/m3, colour, what the density rests on). One table for every ship, so a name always means the
# same material; a ship module adds the materials it uses with MATERIALS.update({...}).
MATERIALS: dict = {}


@dataclass
class Part:
    key: str
    label: str
    group: str
    material: str
    mesh: tuple
    tag: str  # the weakest evidence behind this part's size
    claims: list  # (what, value, tag, source or working)
    thickness_mm: float | None = None
    places: list = field(default_factory=lambda: [(0.0, 0.0, 0.0, 0.0)])  # each copy: x, y, z, turn about z [deg]
    mass_kg: float | None = None  # one copy; None means volume x density
    shown: bool = True
    opacity: float = 1.0

    @property
    def copy_kg(self) -> float:
        return self.mass_kg if self.mass_kg is not None else S.volume(self.mesh) * MATERIALS[self.material][0]

    @property
    def total_kg(self) -> float:
        return self.copy_kg * len(self.places)


def placed(part: Part):
    """The part's mesh once per copy, in the body frame."""
    return [S.place(part.mesh, (x, y, z), turn_deg=a) for x, y, z, a in part.places]
