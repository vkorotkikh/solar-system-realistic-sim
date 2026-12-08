"""Ships as solids: every part a closed mesh at its real wall thickness, with its mass taken from its volume.

    solids.py    the builders (revolve a cross-section, walls, struts, plates, volume, OBJ export)
    sizing.py    wall, nozzle, stress and shielding formulas
    parts.py     what every ship shares: the part record, the materials table, the evidence tags
    drover.py    Drover, hydrogen only, of the pre-Budker-Tsander fleet; each new ship is one more file like it
    viewer.py    writes a ship as one page (three.js) with a parts list, a cut with filled faces and each
                 figure's evidence

From backend/:

    python -m shipyard.drover                       # the solids against the fleet design's masses
    python -m shipyard.viewer --out drover.html     # the page; open it in a browser (it loads three.js from a CDN)
"""
