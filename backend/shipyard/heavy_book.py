"""Write a local review index from the two evidence folders, without a server or JS dependency."""

from __future__ import annotations

import json
import sys
from html import escape
from pathlib import Path

STYLE = """
:root{color-scheme:dark;--paper:#10151b;--line:#35414c;--dim:#b3bec9;--cyan:#75ddd2}
body{margin:0;background:var(--paper);color:#f5f6f2;font:16px/1.55 system-ui,sans-serif}
main{max-width:1180px;margin:auto;padding:36px 4vw 72px}
header{display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding-bottom:16px}
small,h3{font:600 12px/1.6 ui-monospace,monospace;letter-spacing:.11em;color:var(--cyan);text-transform:uppercase}
h1,h2{letter-spacing:-.04em;line-height:1.12;margin:.8em 0 .4em}h1{font-size:clamp(40px,6vw,78px)}h2{font-size:32px;margin-top:1.6em}
a{color:var(--cyan);text-decoration:none}a:hover{text-decoration:underline}.launch{background:var(--cyan);padding:10px 18px;color:#0b1f25;font-weight:700;border-radius:6px}
p{max-width:84ch;color:var(--dim)}strong{color:#ffbf75}img{display:block;width:100%;aspect-ratio:16/9;object-fit:contain;background:#080c12}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:22px;margin:20px 0}
figure{margin:0}figcaption{padding-top:6px}section{overflow-x:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;margin:14px 0 24px;font-variant-numeric:tabular-nums}
th,td{border-bottom:1px solid var(--line);text-align:right;padding:8px}th:first-child,td:first-child{text-align:left}th{font-size:13px;color:var(--dim)}
hr{border:0;border-top:1px solid var(--line);margin:28px 0}details{margin:15px 0}summary{cursor:pointer;color:var(--cyan)}
"""


def _read(folder, file):
    return json.loads((folder / file).read_text(encoding="utf-8"))


def _table(header, rows):
    def row(values, tag):
        return "<tr>" + "".join(f"<{tag}>{escape(str(v))}</{tag}>" for v in values) + "</tr>"

    return "<section><table>" + row(header, "th") + "".join(row(v, "td") for v in rows) + "</table></section>"


def _performance(base, result, engine):
    old, new = (_read(path, engine + ".json") for path in (base, result))
    if old["renderer"] != new["renderer"] or old["cpu"] != new["cpu"]:
        raise ValueError("Use the same hardware for both samples")

    def value(r, k):
        return "–" if r.get(k) is None else f"{r[k]:,.1f}" if k.endswith("Ms") else f"{r[k]:,.0f}"

    def pair(a, b, k):
        return f"{value(a, k)} → {value(b, k)}"

    rows = []
    for a, b in zip(old["runs"], new["runs"], strict=True):
        assert (a["width"], a["scenario"]) == (b["width"], b["scenario"])
        rows.append(
            [
                f"{b['height']}p · {b['scenario']}",
                *(
                    pair(a, b, k)
                    for k in (
                        "draws",
                        "frameMs",
                        "medianWorkMs",
                        "calls",
                        "triangles",
                        "caps",
                        "heapMiB",
                        "threadTaskMs",
                    )
                ),
            ]
        )
    table = _table(
        ["Scenario", "Draws", "Frame ms", "Input ms", "Calls", "Triangles", "Caps", "Heap MiB", "Task ms"], rows
    )
    return f"<h3>{escape(engine)}</h3><p>{escape(new['renderer'])} · {escape(new['cpu'])} · Chromium {new['browser']}</p>{table}"


def write(root):
    result, base = root / "result", root / "baseline"
    data = _read(result, "manifest.json")
    flight = _read(result, "flight.json")
    coverage = _read(result, "coverage.json")
    static = _read(result, "intersections.json")
    d = flight["dispatch"]
    b = flight["baseline"]
    dims = data["dimensions"]
    c, f = dims["crew_vehicle"], dims["freight_vehicle"]
    original = _read(base, "baseline.json")
    current = data["states"][0]
    tests = (result / "tests.txt").read_text().strip().splitlines()[-1]
    results = [
        (
            v["state"],
            f"{v['mass_kg'] / 1000:,.2f}",
            *(f"{v[a + 'max'] - v[a + 'min']:.2f}" for a in "xyz"),
            f"{v['placements']:,}",
            f"{v['placed_triangles']:,}",
        )
        for v in data["states"]
    ]

    def gallery(*entries):
        return (
            '<div class="grid">'
            + "".join(
                f'<figure><a href="result/heavy.html#{mission}/{key}"><img loading="lazy" src="result/{key}.png" alt="{label}">'
                f"<figcaption>{label} ↗</figcaption></a></figure>"
                for label, mission, key in entries
            )
            + "</div>"
        )

    rows = []
    for orbit in ("200", "500"):
        for case in (
            "both",
            "crew",
            "crew_fault",
            "freight",
            "assisted",
            "assisted_fault",
            "boost800",
            "boost800_fault",
        ):
            a = flight["carrier"][orbit][case]
            rows.append(
                [
                    orbit + " km",
                    case.replace("_", " "),
                    f"{a['wet_kg'] / 1000:,.2f}",
                    f"{a['burn_s'] / 60:.1f}",
                    f"{a['hydrogen_kg'] / 1000:.2f}",
                    f"{a['margin_kg'] / 1000:+.2f}",
                ]
            )
    links = " · ".join(
        f'<a href="result/{file.name}">{file.stem.replace("-", " ")}</a>'
        for file in sorted(result.iterdir())
        if file.suffix in {".csv", ".json", ".txt"}
    )
    with (root / "index.html").open("w", encoding="utf-8") as page:
        print(
            f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Drover Heavy · Revision 1</title><style>{STYLE}</style><main>
<header><small>Shipyard &nbsp;/&nbsp; Drover Heavy &nbsp;/&nbsp; Revision 1</small>
<a class="launch" href="result/heavy.html">Open the 3D inspector ↗</a></header>
<h1>Two landers for Mars</h1>
<p><strong>Dispatch on hold.</strong> The ascent calculation carries {c["seats"]} people, including two pilots.
The freight design carries {f["useful_kg"] / 1000:g} t of useful goods. The complete mission is unverified.
No crew return or freight delivery is cleared. Choose an image to inspect its model. Press P to hide the panels and L to toggle labels.</p>
<a href="result/heavy.html#deployed/surface"><img src="result/surface.png" alt="Both vehicles on the same ground datum"></a>
<h2>Protection in transit</h2>
<p>The crew and freight vehicles face forward with their landing gear exposed to the direction of travel.
Two captive sleeves add {dims["shroud_kg"] / 1000:.2f} t. Each surrounds one vehicle from the armored aft shoulder
to its sliding front doors. Staggered seams interrupt direct paths through the facing joints. The other vehicle stays enclosed during release.
{coverage["rays"]:,} sampled directions yielded {
                coverage[
                    "missed"
                ]:,} unobstructed paths. Grazing rays can reach the liner and edge webs while missing the fabric and outer plate. Clearances for a centred axial departure are {
                coverage["crew"]["opening"]["axial_path_margin_m"] * 1000:.1f} mm for crew and {
                coverage["freight"]["opening"]["axial_path_margin_m"] * 1000:.1f} mm for freight.
A damaged guide could trap a lander. Impact survival, guide reliability and the jet-free approach remain unverified.
<a href="result/heavy.html#both/door-sweep">Step through panel motion ↗</a></p>
{
                gallery(
                    ("Closed for transfer", "both", "armored"),
                    ("Layered enclosure in section", "both", "shield-cut"),
                    ("Forward faces", "both", "bow"),
                    ("Doors at half travel", "parting", "door-sweep"),
                    ("Crew aperture", "release-crew", "crew-gate"),
                    ("Freight aperture", "release-freight", "freight-gate"),
                    ("Crew vehicle clear", "depart-crew", "crew-away"),
                    ("Freight vehicle clear", "depart-freight", "freight-away"),
                    ("Open for inspection", "exposed", "open-gates"),
                    ("Crew recovery", "recover", "capture"),
                )
            }
<h2>One crew sortie</h2>
<p>The loaded crew vehicle weighs {c["mass_kg"] / 1000:.2f} t. Its cabin provides {
                c["cabin"]["net_m3"]:.1f} m³ of estimated free space and
{c["suit_lockers"]} lockers for up to {
                c["hours"]:g} hours per independent leg. It brings the ascent propellants with it.
A second landing needs a new descent stage. Mars must provide inspection, charging, air, cooling water,
potable water, scrubber service and cryogenic conditioning before launch.</p>
{
                gallery(
                    ("Aisle and restraints", "deployed", "cr-aisle"),
                    ("All seats", "deployed", "cr-seats"),
                    ("Medical lift", "unloaded", "cr-ground"),
                    ("Entry shield", "entry", "cr-entry"),
                    ("Separation", "ascent", "cr-ascent"),
                    ("Exhaust clearance", "ascent", "plume"),
                )
            }
<h2>Freight transfer</h2><p>{f["gross_payload_kg"] / 1000:.2f} t gross includes {
                f["containers_kg"] / 1000:.2f} t of containers
and {f["handling_kg"] / 1000:.2f} t of handling gear. The useful load comprises a {f["rover_kg"] / 1000:g} t rover,
{f["machinery_kg"] / 1000:g} t of machinery and {f["consumables_kg"] / 1000:g} t of supplies. The {
                f["bags"]
            } bags require
{f["bag_trips"]} lift trips. <a href="result/heavy.html#deployed/fr-route">Step through the transfer ↗</a></p>
{
                gallery(
                    ("Inside the bay", "deployed", "fr-loaded"),
                    ("Halfway out", "unloading", "fr-unloading"),
                    ("On the ground", "unloaded", "fr-unloaded"),
                )
            }
<h2>The permanent carrier</h2><p>Each original steel barrel ends at {dims["cutoff_z"]:.3f} m.
The two docking planes are at {dims["port_z"]:.3f} m and the permanent protection reaches {
                dims["length"]:.3f} m. The two storage sections hold {dims["goods_m3"]:.2f} m³ clean and
{dims["waste_m3"]:.2f} m³ of initially empty waste capacity. Service and shelter reserves are accounted separately.</p>
{
                gallery(
                    ("Whole assembly", "both", "ship"),
                    ("Docks", "both", "paired"),
                    ("After release", "empty", "berths"),
                    ("Upper stores", "empty", "stores-upper"),
                    ("Lower stores", "empty", "stores-lower"),
                    ("Redocked cabin", "redocked", "return"),
                )
            }
<p>Original modeled mass {b["main_kg"] / 1000:,.2f} t. The refit removes {b["removed_kg"] / 1000:.2f} t and adds {
                b["added_kg"] / 1000:.2f} t
before loading vehicles. Both attached add {
                d["growth_kg"] / 1000:.2f} t over main after missing equipment and personnel allowances,
against the initial +140 t target. Empty or single-vehicle states are independent configurations, not a chronological fuel ledger.</p>
<details><summary>Physical masses and hardware extents by state</summary>
{_table(["Scene", "Parts t", "X m", "Y m", "Z m", "Copies", "Triangles"], results)}</details>
<h2>Flight decision</h2><p>Common orbit {d["orbit_km"]} km. All figures are screening calculations.
Margins use a provisional {
                d["allowance_kg"] / 1000:.2f} t hydrogen allowance. “Crew fault” assumes a lost carrier engine.
Assisted cases require a departure tug contributing 600 m/s or 800 m/s for boost800. No tug or verified surface depot is credited at baseline.</p>
{_table(["Orbit", "Transfer", "Wet t", "Thrust min", "Hydrogen t", "Margin t"], rows)}
<ul>{"".join("<li>" + escape(x) + "</li>" for x in d["blockers"])}</ul>
<p>Other open items include blast impingement on the expendable base, capture jet interlocks, medical transfer,
soil stability, pressure-cycle life and radiation. The sealed cover has unverified impact and dose performance.</p>
<h2>Verification</h2><p>{escape(tests)}. The static audit found {sum(x["new"] for x in static["states"].values()):,}
new overlaps across {len(static["states"])} configurations. The attached carrier retains {
                static["states"]["both"]["inherited"]:,}
original shell overlaps, including array mast joints. The full model is not interference-free.</p>
<p>Original model at <code>{escape((base / "base.txt").read_text().strip())}</code> · {
                original["placements"]:,} copies and
{original["placed_triangles"]:,} triangles. With both landers the design has {current["placements"]:,} copies and
{
                current[
                    "placed_triangles"
                ]:,} triangles. Rendered triangle counts also include extra material passes, stencils and caps.</p>
<div class="grid">{
                "".join(
                    f'<a href="baseline/{k}.png"><img loading="lazy" src="baseline/{k}.png" alt="{k}">Original · {k}</a>'
                    for k in ["ship", "crew-cutaway", "comms"]
                )
            }</div>
<h2>Rendering</h2><p>Original → Revision 1. Medians for draw intervals, input work, calls, triangles and caps.
Heap is sampled JavaScript memory. Task time is the total Chromium main thread cost over each run.
Scroll the tables horizontally for more columns. Idle uses a 1.2 s observation. A dash indicates no draws or input.
Raw logs include the 95th percentiles and geometry and texture counts.</p>
{_performance(base, result, "gpu")}{_performance(base, result, "software")}
<hr><h3>Ledgers and evidence</h3><p>{links}</p></main></html>""",
            file=page,
        )


if __name__ == "__main__":
    write(Path(sys.argv[1]))
