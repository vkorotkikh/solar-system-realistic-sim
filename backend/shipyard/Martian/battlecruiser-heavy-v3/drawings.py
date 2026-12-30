"""Deck sheets from the actual floor, opening, partition and furniture meshes."""

from html import escape
from itertools import groupby

import numpy as np

COMMAND = range(14, 17)
ARMOUR = "#e3b370"


def _footprint(part):
    """Top faces of a deck module projected down the thrust axis in local metres."""
    v, f = part.mesh
    a, b, c = v[f].transpose(1, 0, 2)
    top = f[np.cross(b - a, c - a)[:, 2] > 1e-7]
    return "".join("M" + " ".join(f"{x:.3f},{y:.3f}" for x, y, _ in v[t]) + "Z" for t in top)


def _label(x, y, text, size=18, color="#eef3f5", align="start", weight=400):
    return (
        f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{align}" '
        f'fill="{color}" font-weight="{weight}">{escape(text)}</text>'
    )


def _command_belt(parts, number):
    """Project the continuous backing and plates on all eight flats."""
    colours = {"citadel-liner": "#523d30", "citadel-belt": "#ac7440", "citadel-plates": ARMOUR}
    if number in (14, 16):
        colours["citadel-ends"] = "#b44e28"
    for part in parts:
        if part.key not in colours:
            continue
        yield f'<path id="{part.key}" fill="{colours[part.key]}" d="{_footprint(part)}"/>'
        # All three courses share a footprint. Repeat it at each panel bearing.
        for *_, angle in part.places[1:]:
            yield f'<use href="#{part.key}" transform="rotate({angle:g})"/>'


def _annotations(number, model):
    """Labels in ship metres. Keep the letters upright above the projected faces."""
    def mark(x, y, text, size=15, colour="#f2bb80"):
        return _label(441 + x * 14.7, 536 - y * 14.7 + size / 3, text, size, colour, "middle", 700)

    if number in COMMAND:
        yield _label(50, 182, "ARMOUR ACROSS FLATS", 16, ARMOUR, weight=700)
        yield _label(50, 207, f"{2 * model.BELT_PLATE:g} m at plates", 17)
        yield _label(50, 230, f"{2 * model.BELT_OUTER:g} m at end frames", 17)
        yield f'<path d="M50 244h43l82 82" stroke="{ARMOUR}" stroke-width="1.5" fill="none"/>'
        for side, letter in ((1, "A"), (-1, "B")):
            yield mark(-4.405, side * 17.05 + .62, "LIFT", 13)
            yield mark(-4.405, side * 17.05 - .62, letter)
        if number == 14:
            yield mark(6.5, 3, "OPEN WELL", 16, "#849aaa")
            yield mark(3.25, -1.9, "GALLERY", 14)
        elif number == 15:
            yield mark(6.35, -6.35, "GUNNERY", 11)
            yield mark(12.925, 3.05, "GNC", 13)
        else:
            yield mark(8.15, 0, "CIC", 16)
    else:
        yield _label(50, 182, "PERIMETER WALK", 16, "#b3c7d6", weight=700)
        yield '<path d="M50 198h26l132 132" stroke="#b3c7d6" stroke-width="1.5" fill="none"/>'
        yield mark(0, 0, "LIFTS")
        if number == 17:
            yield mark(17.1, 0, "TRIAGE", 14)


def draw(folder, model):
    parts, dims = model.ship()
    decks = dims["decks"]
    palette = {k: c for k, (_, c) in model.FINISHES.items()}
    # Keep lift markings bright enough to read independently of the exterior paint.
    palette.update(deck="#223342", partition="#deebf5", carbon="#101a22", iron="#9eacb9", brass="#bc8559", oxide="#e96020")
    # Draw slabs and gratings beneath the armour and jambs, console faces above fittings.
    modules = [p for p in parts if p.group in ("decks", "rooms")]
    modules.sort(key=lambda p: (p.material.split()[1] != "deck", p.key in ("screens", "seats")))
    footprints = {p.key: _footprint(p) for p in modules}
    shell = " ".join(f"{x:.3f},{y:.3f}" for x, y in model.pressure_outline(model.SKIN_OUTER))
    dimensions = f"{2 * model.DECK_APOTHEM:g} m across flats inside hull    •    {model.PITCH:g} m floor spacing"
    notes = {
        14: "Intelligence gallery above the open command hall. The two lifts serve the opposite ends of the lobby.",
        15: "Two crossings serve Gunnery and GNC (guidance, navigation and control). The dorsal walkway links them.",
        16: "Grated walkways wrap around the combat information center. Both hatches lead to the central aisle.",
    }
    for deck in decks:
        number = deck["number"]
        sheet = [
            (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 1020" width="1500" height="1020" '
                'font-family="Arial, sans-serif">'
            ),
            f"<title>Hyperion • Deck {number:02d} • {escape(deck['use'])}</title>",
            '<rect width="1500" height="1020" fill="#0b1119"/>',
            '<path d="M50 138H1450 M50 938H1450 M850 165V912" stroke="#394651"/>',
            _label(52, 50, "HYPERION    /    MARTIAN BATTLECRUISER    •    HEAVY V3", 17, "#ff9156", weight=700),
            _label(50, 108, f"Deck {number:02d}    /    {deck['use']}", 42, weight=700),
            _label(1448, 55, f"{deck['floor_m']:.1f} m above nozzle plane", 21, align="end"),
            _label(1448, 97, dimensions, 19, "#b3c4d0", "end"),
            _label(441, 182, "DORSAL", 16, "#94aabc", "middle"),
            '<g transform="translate(441 536) scale(14.7 -14.7)">',
        ]
        if number in COMMAND:
            sheet.extend(_command_belt(parts, number))
        for p in modules:
            if not any(z == deck["floor_m"] for _, _, z, _ in p.places):
                continue
            colour = palette[p.material.split()[1]]
            if p.key.startswith("command-bridges-"):
                colour = "#577383"
            elif p.key == "cic-armour":
                colour = ARMOUR
            sheet.append(f'<path fill="{colour}" stroke="{colour}" stroke-width=".045" d="{footprints[p.key]}"/>')
        sheet.extend(
            [
                f'<polygon points="{shell}" fill="none" stroke="#b3c7d6" stroke-width=".15"/></g>',
                *_annotations(number, model),
                _label(441, 903, "VENTRAL", 16, "#94aabc", "middle"),
                '<path d="M49 889v8h147v-8 M122.5 889v8" fill="none" stroke="#c7d7dd" stroke-width="2"/>',
                _label(49, 881, "0", 16),
                _label(196, 881, "10 m", 16, align="end"),
                _label(898, 188, "↑   BOW    /    THRUST", 17, "#ff9156", weight=700),
                _label(1448, 188, "D14–16   /   ARMOURED COMMAND", 17, ARMOUR, "end", 700),
            ]
        )
        y = 212
        for use, group in groupby(decks, key=lambda d: d["use"]):
            levels = list(group)
            start, end = levels[0]["number"], levels[-1]["number"]
            # Reserve extra leading for the four single-deck departments.
            spacing = 26 if start == end else 18
            h = spacing * len(levels)
            colour = palette[levels[0]["kind"]]
            for i, level in enumerate(levels):
                fill = "#ff8049" if number == level["number"] else colour
                top, height = y + i * spacing, spacing - 3
                sheet.append(f'<rect x="900" y="{top}" width="116" height="{height}" fill="{fill}"/>')
                if level["number"] in COMMAND:
                    sheet.append(
                        f'<path d="M893 {top}v{height} M1023 {top}v{height}" stroke="{ARMOUR}" stroke-width="7"/>'
                    )
            if start <= number <= end:
                sheet.append(f'<rect x="1029" y="{y}" width="419" height="{h - 3}" fill="#37231d"/>')
            label_y = y + h / 2 + 5
            sequence = f"{start:02d}" if start == end else f"{start:02d}–{end:02d}"
            sheet.append(_label(1046, label_y, sequence, 17, "#aec3d3"))
            sheet.append(_label(1130, label_y, use, 20, weight=600))
            y += h
        sheet.extend(
            [
                _label(898, 860, "↓   DRIVES    /    DOWN UNDER THRUST", 17, "#ff9156", weight=700),
                _label(898, 898, "During an unpowered coast the crew is in free fall.", 19, "#aec3d3"),
                _label(
                    50,
                    984,
                    notes.get(number, "Looking aft from the bow. Orange thresholds connect eight sectors to the lifts."),
                    19,
                ),
                _label(1448, 984, f"CONCEPT PLAN     /     {number:02d} OF {len(decks)}", 16, "#aec3d3", "end"),
                "</svg>",
            ]
        )
        (folder / f"deck-{number:02d}.svg").write_text("\n".join(sheet), encoding="utf-8")
