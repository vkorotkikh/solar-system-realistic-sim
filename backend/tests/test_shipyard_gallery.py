"""The Starship tab's figures for the two ships this backend models, against the models themselves."""

import json
from pathlib import Path

import pytest

from shipyard import drover, starship, viewer

ROOT = Path(__file__).resolve().parents[2]
FIGURES = json.loads((ROOT / "src/frontend/features/starship/modelFigures.json").read_text(encoding="utf-8"))
CATALOG = json.loads((ROOT / "backend/flight/catalog.json").read_text(encoding="utf-8"))


# Value: protects=true lengths and crews in the gallery; fails_when=a model changes and the front end keeps the old figure;
#   why_new=the page shows these before it can load a model; seam=none; no_claim=the models' own accuracy
def test_gallery_covers_every_served_ship_with_its_modelled_length_and_a_real_view():
    """One entry per served ship; its length to 0.1 m; and the view it opens on cuts the ship open."""
    assert FIGURES.keys() == viewer.SHIPS.keys()
    for ship, model in viewer.SHIPS.items():
        assert FIGURES[ship]["lengthM"] == pytest.approx(model.ship()[1]["length"], abs=0.05)
        views = {view["key"]: view for view in model.views()}
        assert views[FIGURES[ship]["cutaway"]]["cut"] is not None


def test_starship_figures_are_the_flown_ships():
    """The catalog says it flew on six engines, and the model has no crew section."""
    entry = CATALOG["vehicles"]["starship-block3-ship"]
    figures = FIGURES["starship"]
    assert figures["tier"] == entry["tier"]
    assert figures["engines"] == len(entry["engines"])
    assert figures["crew"] == 0
    assert "crew" not in {key for key, _label in starship.GROUPS}


def test_drover_figures_are_the_models():
    figures = FIGURES["drover"]
    assert (figures["crew"], figures["engines"], figures["starships"]) == (
        drover.CREW, drover.N_ENGINES, len(drover.PAIR))
