"""Deck sheets from the actual floor, opening, partition and furniture meshes."""

from html import escape
from itertools import groupby

import numpy as np

COMMAND = range(14, 17)
ARMOUR = "#e3b370"
SCALE = 11.3  # pixels per metre, including room for the command belt
ORIGIN = (441, 536)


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
        # Each quadrant includes the long flat and its shorter corner plates.
        for *_, angle in part.places[1:]:
            yield f'<use href="#{part.key}" transform="rotate({angle:g})"/>'


def _sight_well(number, model, sill):
    """Trace the opening up to the receiving wall, leaving its two hatches clear."""
    start, front, half = model.WELL_START, model.RECEIVING_FRONT, model.RECEIVING_HALF_WIDTH
    yield (
        f'<polyline points="{front:g},{half} {start},{half} {start},{-half} {front:g},{-half}"'
        ' fill="none" stroke="#9db9ca" stroke-width=".08" stroke-dasharray=".32 .22"/>'
    )
    if number == 17:
        for y in (-model.RECEIVING_DOOR_Y, model.RECEIVING_DOOR_Y):
            yield (
                f'<rect x="{front - .3:g}" y="{y - model.RECEIVING_DOOR_WIDTH / 2:g}"'
                f' width=".6" height="{model.RECEIVING_DOOR_WIDTH:g}" fill="{sill}"/>'
            )


def _annotations(number, model):
    """Place labels in the same body frame as the projected deck modules."""
    def leader(top, radius, colour):
        # End on the centre of the short upper-left face, normal to that face.
        x, y = np.mean(model.pressure_outline(radius)[2:4], axis=0)
        px, py = ORIGIN[0] + x * SCALE, ORIGIN[1] - y * SCALE
        return (
            f'<path d="M50 {top}H{px - (py - top):.2f}L{px:.2f} {py:.2f}"'
            f' stroke="{colour}" stroke-width="1.5" fill="none"/>'
        )

    def mark(x, y, text, size=15, colour="#f2bb80", angle=0):
        px, py = ORIGIN[0] + x * SCALE, ORIGIN[1] - y * SCALE
        label = _label(px, py + size / 3, text, size, colour, "middle", 700)
        return f'<g transform="rotate({angle} {px} {py})">{label}</g>' if angle else label

    for side, letter in ((1, "A"), (-1, "B")):
        yield mark(side * model.LIFT_X, .72, "LIFT", 12)
        yield mark(side * model.LIFT_X, -.72, letter, 14)
        if number == 16 and letter == "B":
            x = (model.COMMAND_OFFSET + model.BRIDGE_START - model.HALL_HALF_LENGTH) / 2
            yield mark(x, 0, "LANDING", 12, angle=-90)
        elif number in COMMAND:
            x = side * (model.LIFT_DOOR_X + model.HALL_HALF_LENGTH) / 2
            yield mark(x, -5 if number == 15 else 5, "LANDING", 13, angle=-90)

    if number in COMMAND:
        yield _label(50, 175, "ARMOUR ACROSS FLATS", 16, ARMOUR, weight=700)
        yield _label(50, 200, f"{2 * model.BELT_PLATE:g} m at plates", 16)
        yield _label(50, 222, f"{2 * model.BELT_OUTER:g} m at frames", 16)
        yield leader(235, model.BELT_PLATE, ARMOUR)
        if number == 14:
            yield mark(0, 3, "OPEN WELL", 16, "#849aaa")
            yield '<g stroke="#223342" stroke-width="3" paint-order="stroke">'
            yield mark(model.COMMAND_OFFSET + 8.9, -8.4, "GALLERY", 12, angle=-90)
            yield "</g>"
        elif number == 15:
            gunnery = model.COMMAND_OFFSET + model.GUNNERY_FRONT
            gnc = model.COMMAND_OFFSET + model.GNC_FRONT
            rear = gunnery + model.ROOM_LENGTH
            yield mark(gunnery + model.ROOM_LENGTH / 2, -model.POD_OFFSET, "GUNNERY", 16)
            yield mark(gnc + model.ROOM_LENGTH / 2, model.POD_OFFSET, "GNC", 16)
            yield '<g stroke="#223342" stroke-width="3" paint-order="stroke">'
            yield mark((gnc + rear) / 2, 0, "BRIDGE", 13)
            yield mark(gnc - .95, model.POD_OFFSET, "CROSSING", 12, angle=-90)
            yield mark(gunnery - .95, -model.POD_OFFSET, "SPUR", 12, angle=-90)
            yield mark(rear + .95, 0, "CROSSING", 12, angle=-90)
            yield "</g>"
        else:
            approach = model.COMMAND_OFFSET + (model.BRIDGE_START + model.LANDING_START) / 2
            vestibule = model.COMMAND_OFFSET + (model.VESTIBULE_FRONT + model.ROOM_FRONT) / 2
            catwalk = model.COMMAND_OFFSET + (model.VESTIBULE_FRONT + model.RETURN_START) / 2
            yield mark(0, -11, f"HALL    {2 * model.HALL_HALF_LENGTH:g} × {2 * model.HALL_HALF_WIDTH:g} m", 13, "#849aaa")
            yield mark(0, 0, "CIC", 16)
            yield mark(vestibule, 9.2, "VESTIBULE", 13)
            x = ORIGIN[0] + vestibule * SCALE
            yield f'<path d="M{x} {ORIGIN[1] - 8.45 * SCALE}V{ORIGIN[1]}" stroke="#f2bb80" stroke-width="1.5"/>'
            yield mark(model.WELL_START - .8, -3.4, "D17 WELL", 12, "#9db9ca")
            yield '<g stroke="#223342" stroke-width="3" paint-order="stroke">'
            yield mark(approach, 0, "BRIDGE", 13)
            for side in (-1, 1):
                yield mark(catwalk, side * 5.75, "CATWALK", 13)
            yield "</g>"
    else:
        yield _label(50, 182, "PERIMETER WALK", 16, "#b3c7d6", weight=700)
        yield leader(198, model.DECK_APOTHEM - .9, "#b3c7d6")
        if number == 17:
            yield mark((model.WELL_START + model.RECEIVING_FRONT) / 2, 0, "OPEN ABOVE", 11, "#9db9ca")
            yield mark((model.RECEIVING_FRONT + model.RECEIVING_REAR) / 2, 0, "RECEIVING")
            yield mark(10, 0, "TRIAGE", 14)
            for side in (-1, 1):
                yield mark(0, side * 3.35, "AISLE", 11, "#9db9ca")
        else:
            yield mark(0, 0, "OPEN FLOOR")


def draw(folder, model):
    parts, dims = model.ship()
    decks = dims["decks"]
    palette = {k: c for k, (_, c) in model.FINISHES.items()}
    # Keep lift markings bright enough to read independently of the exterior paint.
    palette.update(deck="#223342", partition="#deebf5", carbon="#101a22", iron="#9eacb9", brass="#bc8559", oxide="#e96020")
    # Draw slabs and gratings beneath the armour and jambs, console faces above fittings.
    modules = [p for p in parts if p.group in ("decks", "rooms")]
    modules.sort(key=lambda p: (p.material.split()[1] != "deck", p.key in ("screens", "seats", "cic-consoles")))
    footprints = {p.key: _footprint(p) for p in modules}
    shell = " ".join(f"{x:.3f},{y:.3f}" for x, y in model.pressure_outline(model.SKIN_OUTER))
    dimensions = f"{2 * model.DECK_APOTHEM:g} m across flats inside hull    •    {model.DECK_CUT:g} m corner cuts"
    regular = "The open floor connects both lifts. Three hatches on each side lead to the other six sectors."
    landing_length = model.HALL_HALF_LENGTH + model.COMMAND_OFFSET + model.BRIDGE_START
    notes = {
        14: "The intelligence gallery crosses the ventral side of the open well between lifts B and A.",
        15: (
            f"Each room measures {model.ROOM_LENGTH:g} × {2 * model.ROOM_HALF_WIDTH:g} m."
            " From lift B, GNC is at the first crossing."
            f" The Gunnery spur is {model.GUNNERY_FRONT - model.GNC_FRONT:g} m farther on."
        ),
        16: (
            f"From the {landing_length:.2f} × {2 * model.BRIDGE_LANDING_HALF_WIDTH:g} m lift B landing,"
            f" cross the {model.LANDING_START - model.BRIDGE_START:.2f} m bridge to the CIC vestibule."
            " Either catwalk leads to lift A."
        ),
        17: (
            f"Two {model.RECEIVING_DOOR_WIDTH:g} m hatches facing lift B open into one"
            f" {model.RECEIVING_REAR - model.RECEIVING_FRONT:g} × {2 * model.RECEIVING_HALF_WIDTH:g} m receiving room."
            " The side aisles connect both lifts."
        ),
    }
    for deck in decks:
        number = deck["number"]
        elevation = f"{deck['floor_m']:.1f} m above nozzle plane    •    {model.PITCH:g} m floor spacing"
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
            _label(1448, 55, elevation, 21, align="end"),
            _label(1448, 97, dimensions, 19, "#b3c4d0", "end"),
            _label(441, 182, "DORSAL", 16, "#94aabc", "middle"),
            f'<g transform="translate({ORIGIN[0]} {ORIGIN[1]}) scale({SCALE} -{SCALE})">',
        ]
        if number in COMMAND:
            sheet.extend(_command_belt(parts, number))
        for p in modules:
            if not any(z == deck["floor_m"] for _, _, z, _ in p.places):
                continue
            colour = palette[p.material.split()[1]]
            # Show the same opening below the D16 grating and above the D17 floor.
            if p.key in ("command-bridges-16", "medical-walls"):
                sheet.extend(_sight_well(number, model, palette["oxide"]))
            if p.key.startswith("command-bridges-"):
                colour = "#577383"
            elif p.key == "cic-grate":
                colour = "#96b5c6"
            elif p.key == "command-armour" or p.key.startswith("command-entry-"):
                colour = ARMOUR
            sheet.append(
                f'<path id="{p.key}" fill="{colour}" stroke="{colour}" stroke-width=".045" d="{footprints[p.key]}"/>'
            )
        sheet.extend(
            [
                f'<polygon points="{shell}" fill="none" stroke="#b3c7d6" stroke-width=".15"/></g>',
                *_annotations(number, model),
                _label(441, 903, "VENTRAL", 16, "#94aabc", "middle"),
                (
                    f'<path d="M49 889v8h{10 * SCALE:g}v-8 M{49 + 5 * SCALE:g} 889v8"'
                    ' fill="none" stroke="#c7d7dd" stroke-width="2"/>'
                ),
                _label(49, 881, "0", 16),
                _label(49 + 10 * SCALE, 881, "10 m", 16, align="end"),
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
                    notes.get(number, regular),
                    19,
                ),
                _label(1448, 984, f"CONCEPT PLAN     /     {number:02d} OF {len(decks)}", 16, "#aec3d3", "end"),
                "</svg>",
            ]
        )
        (folder / f"deck-{number:02d}.svg").write_text("\n".join(sheet), encoding="utf-8")
