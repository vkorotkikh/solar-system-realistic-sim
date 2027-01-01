# Drover Heavy · Revision 1

The local design review starts from `f8d2c4eab81e59cb6221f86f8626031d5899bae1`, the fetched main and the reviewed revision. The study keeps the original `drover` and standalone `starship` models available. Choose `heavy` for the new configuration. The two berth covers, shutters, vehicle poses and cargo movements are part of the hardware manifest. Camera presets only change how that configuration is inspected.

**Dispatch is blocked.** One crew vehicle carries 16 people including two pilots and the propellant to bring all 16 back in the ascent calculation. The descent base stays on Mars. The uncrewed freight vehicle carries 20 t of useful articles in 23.63 t of gross payload. A strict 20 t gross allowance leaves 16.37 t if the design's handling and containment masses are unchanged. The combined transfer falls below the hydrogen allowance. Separate freight delivery clears the nominal crew transfer, with an engine-out shortfall remaining. No crew return or freight delivery is qualified. No new surface propellant production is assumed.

## Protecting both vehicles

The permanent outer sleeves stay on the carrier. Each protects the landing feet and surrounds the sides. The annular aft closure meets the existing berth armor, with a separate internal door over each empty transfer port. The four front leaves slide 5.82 m apiece and stay captive. This avoids disposable panels near departure and recovery trajectories.

| Transit quantity | Result |
|---|---:|
| Hardware including rails and drives | 16.122 t |
| Additional wiring allowance | 0.403 t |
| Extra carrier hydrogen demand at 500 km | 8.630 t |
| Loaded transfer mass with both landers | 1,535.221 t |
| Remaining hydrogen at 500 km | 15.634 t |
| Provisional hydrogen allowance | 43.540 t |
| Crew / freight radial clearance on axis | 85.6 / 247.3 mm |

All 613,076 sampled paths met solid material. At the rim, 2,700 targeted grazing paths bypassed the outer bumper and fabric. These paths reach both the inner sheet and the curved reinforcement. An intersection only establishes coverage. It gives no ballistic limit. A bent rail could strand a lander. The open-sleeve positions assume a guided exit with jets inhibited, and the centered cargo push fails the rotation screen. See [the mechanical design](protection.md), [impact review](impact.md) and [dispatch checks](flightaudit.md). The sleeves are carried even when the cargo travels separately. The quantities in [the barrel and berth report](carrier.md) are upstream of this additional protection.

## Inspection

Open the offline HTML in a WebGL 2 browser. It opens on Mars. Select **Both docked** for the transfer arrangement or **Carrier alone** to see the sealed berths inside their open sleeves. **Inside the shields** cuts both enclosures on the centreline. **Move panels** shows the doors closed, halfway and at their open stops. **Open crew sleeve** and **Open freight sleeve** isolate the two release sequences. **Crew clear** and **Freight clear** show the corresponding vehicle 12 m off its docking plane. **Unload freight** advances through eight stops, including the rover's powered lift. **Exhaust clearance** in **Crew liftoff** draws the assumed 15° exhaust boundary at zero gimbal. The boundary reaches the liner, a heat and ejecta hazard. Press P to toggle panels and L for callouts. Drag to orbit and use the wheel to move closer. Click hardware or a cut face for its evidence and mass.

The viewer reports a reference comparison for departure with both vehicles. The parts list follows the selected state. The carrier's main hydrogen load stays at departure fill in the geometric configurations. In-flight drain, inertias, control, nominal terminal residuals and contingency loads are in the flight ledger. The displayed lander fills represent screening reserve states. The site is a flat, synthetic reference, excluded from the hardware dimensions and mass.

## Reproduce

Use Python 3.12, the repository's Node dependencies and a Chromium installation managed by Playwright. Set `REVIEW` to an absolute output folder. The exporter embeds the installed Three.js build, its license, geometry and procedural finishes in the page. No CDN is needed to inspect it.

The combined suite uses the backend test requirements because it also checks the HTTP viewer routes. For geometry checks alone, use `backend/shipyard/requirements-heavy.txt`.

```bash
set -eo pipefail
npm ci
npx playwright install chromium
python -m pip install -r ci/backend-test-requirements.txt
cd backend
mkdir -p "$REVIEW/result"
python -m pytest -q tests/test_shipyard*.py tests/test_heavy*.py | tee "$REVIEW/result/tests.txt"
python -m shipyard.viewer --ship heavy --offline --out "$REVIEW/result/heavy.html"
python -m shipyard.heavy_review --out "$REVIEW/result"
python -m shipyard.heavy_intersections --out "$REVIEW/result/intersections.json"
cd ..
node scripts/shipyard-review.mjs "$REVIEW/result/heavy.html" "$REVIEW/result" --gpu --shots
node scripts/shipyard-review.mjs "$REVIEW/result/heavy.html" "$REVIEW/result"
```

For the original baseline use a separate checkout of the SHA above. From its backend run `python -m pytest -q tests/test_shipyard.py tests/test_shipyard_starship.py` and `python -m shipyard.viewer --ship drover --out "$REVIEW/baseline/drover.html"`. Save the SHA in `baseline/base.txt`. From the new backend, `python -m shipyard.heavy_review --baseline --out "$REVIEW/baseline"` regenerates the original model dimensions and ledger. Run both Node commands with the original page, its output folder and the additional `--baseline` switch to intercept the three original CDN imports locally using the lockfile version. Run `python -m shipyard.heavy_book "$REVIEW"` from the new backend to generate the linked review index after all captures and tests.

The browser probe uses hidden panels, a 1× pixel ratio, a real OrbitControls drag and requests one exterior or cut redraw per animation frame. It measures 36 inputs per hardware case and nine on SwiftShader. The motion preview restores full resolution and caps when input ceases. The cut slider timer includes queued outline work. A 1.2 s idle interval counts repeated draws. Heap is JavaScript heap, not GPU residency. Main-thread task time comes from Chromium's Performance domain. The GPU run requires an actual hardware-backed display. The script rejects a software fallback.

## Evidence

- [Carrier and stowage](carrier.md) covers storage depletion, shoulder checks and protection.
- [Crew](crew.md) and [freight](freight.md) describe the independently detachable vehicles.
- [Flight](flight.md) compares 200 and 500 km and the missing systems allowances. [Dispatch review](flightaudit.md) checks the return window and alternate infrastructure.
- [Intersections](intersections.md) documents the distinction between new and inherited overlap volumes. The original array, tank and service model contains unresolved intersections. Geometry checks do not establish fatigue, pressure safety, heat tolerance or operational clearance.
