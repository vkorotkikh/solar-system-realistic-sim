---
title: Ship inventory and working state
date: 2026-12-28
target: 79909c8
status: final
---

# Ship inventory and working state

Which spacecraft exist in this repository, and which of them work. The tree was main `79909c8` plus PR #165 (`075a457`), which adds only the Starship and Drover pages. "Ran" means seen in headless Chromium or run as a test on 2026-12-28. "Read" means taken from the code only.

## Verdict

**The Martian ships are the most viable, and the gap is large.** They are the only ships that fly. All five loaded, burned, drew an orbit map, flew on autopilot and ended cleanly, with no page errors. Starship and Drover Heavy are detailed cutaway models with no flight.

| Rank | Ship | Fly | Autopilot | Go aboard | Cutaway page | Planner | Why here |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Hyperion (`arsia`) | yes | yes | yes, 32 decks | yes | yes | Also has the rear hangar that launches Kite, shoulder brakes, a gunnery range and a physics guide |
| 2 | Scirocco | yes | yes | yes, 20 decks | yes | no | Also launches three dropships and has a physics guide and gallery |
| 3 | Kite | yes | yes | not in its own flight | yes, on Hyperion's page | no | Its interior opens only from aboard Hyperion |
| 4 | Pavonis | yes | yes | no | yes | no | Mass and drive figures scaled from Hyperion |
| 5 | Acheron (`ascraeus`) | yes | yes | no | yes | no | Pavonis with 20% more dry mass and its own hull |
| 6 | Starship Block 3 | **no** | no | no | yes, backend URL only | listed, refused in all 14 tries | The only real ship with sourced figures |
| 7 | Drover Heavy | **no** | no | no | yes, backend URL only | no | 121 modelled parts with furnished decks, and no vehicle entry |

## What exists

Flight code is in `src/frontend/features/flight/`, models in `backend/shipyard/`.

| Craft | Data | Exterior | Interior | How a user reaches it on main |
| --- | --- | --- | --- | --- |
| Hyperion | `vehicles.ts:27` | `battlecruiser-heavy-v3.glb` | `interior/board.ts` | Spacecraft flight, `?flight=hyperion`, planner list |
| Pavonis | `vehicles.ts:50` | `pavonis.glb` | cutaway only | Spacecraft flight, `?flight=pavonis` |
| Acheron | `vehicles.ts:83` | `ascraeus.glb` | cutaway only | Spacecraft flight, `?flight=acheron` |
| Scirocco | `vehicles.ts:160` | `scirocco.glb` | `interior/carrierBoard.ts` | Spacecraft flight, `?flight=scirocco` |
| Kite | `kiteVehicle.ts:37` | `kite-corvette.glb` | `interior/cutter.ts` | Spacecraft flight, `?flight=kite`, or launched from Hyperion |
| Scirocco's dropships (3) | `dropshipDynamics.ts:22` | in Scirocco's model | none | Dropships button. They separate and coast. They cannot be steered |
| Starship Block 3 | `catalog.json:4`, `shipyard/starship.py` | 36 modelled parts | tanks and engines | Planner list (`index.html:653`). The model page is served by PR #165 only, with no link. On main it can only be exported by command (`python -m shipyard.viewer`) |
| Drover Heavy | `shipyard/drover.py` | 121 modelled parts | furnished crew decks | Same as Starship, and not in the planner list |
| Earth satellites | `satelliteSystem.ts` | dots, no models | none | Display, Earth satellites: the ISS plus geostationary satellites |

`backend/flight/catalog.json` holds one vehicle, Starship. Hyperion is added in code at `catalog.py:134`. The planner rejects every other ship id.

## What was run

- **Each Martian ship in the app.** Loaded in 13 to 24 s on software rendering. A 0.38 g burn moved the speed off 3.124 km/s in under half a second. The orbit map, autopilot to Jupiter, Take control and End flight all worked. Hyperion and Scirocco were boarded and burned from inside.
- **Autopilot to arrival, in the flight model without a browser.** Every ship reached orbit at Mercury, Venus, Earth, Jupiter, Saturn, Uranus and Neptune: 35 of 35, no impacts, 2.9 to 16.0 days. Kite ended the Neptune trip with 48% propellant.
- **Every ship page.** All 15 Martian pages and both PR #165 pages rendered with no page errors. No relative link is missing in the source tree or in a production build.
- **Kite's interior**, opened from aboard Hyperion.
- **Tests.** 354 flight unit tests, 158 backend ship and flight tests, and 111 tests kept beside the Hyperion, Pavonis, Acheron and Scirocco models pass.
- **14 browser spec files**, one at a time: 66 tests passed and 4 failed. Three of the four passed when given more time. The fourth (`earth-workspace`, the terrain probe test) was not seen passing here: it must reach a check within the app's own 15 s request limit (`terrainProbe.ts:17`), and software rendering took 32 s.

## Starship and Drover: what is missing to fly

1. **A flight entry and a hull file.** Flight accepts five fixed ids (`vehicles.ts:8`) and loads five GLB files (`flightView.ts:32`). Neither ship has either.
2. **An autopilot that can coast.** The present one burns all the way and holds back 250 km/s (`transfer.ts:8`). A full Starship has 10.7 km/s and Drover Heavy 8.5 km/s. The Martian ships have 26,680 km/s (Kite) to 150,000 km/s. Given Starship's catalog figures, the flight model performed a 0.38 g burn correctly, but the autopilot ran the tanks dry after 5.4 days at 0.88 AU from Earth. Drover ran dry in 9 hours. Drover's inertia in that trial was a rough guess.
3. **A start other than Mars.** Every flight begins 1,000 km above Mars (`marsFlight.ts:21`).
4. **Real propellants and heat.** The labels say CO₂, and the thermal model is a fusion drive (`thermal.ts`).
5. **For Drover, agreed figures.** The model weighs 1,252 t and the fleet design says 1,000 t. Its three engines give 0.018 g.

A departure-burn solver for Starship already exists and is tested (`backend/flight/guidance.py:135`), but nothing calls it. PR #164 plans a simpler first step: follow a solved trip, with no manual piloting.

## Defects

1. **Opening the Earth tab stops the ship without saying so.** Fly any ship, press Autopilot, choose the Earth tab, then return. The autopilot is off, thrust is 0.00 g and no message explains it. The ship coasted for the whole visit: 27 flight hours in this run. The cut is deliberate (`flightController.ts:646`), the silence is the defect. The speed slider is also locked at the flight rate on the Earth tab. A Starship tab will meet the same rule.
2. **The planner tells people to fly a ship that cannot be flown.** Choose Starship · Block 3 under Mission vehicle. The help text says "Fly the ship in Spacecraft flight" (`index.html:656`). Starship is not there.
3. **Every Starship mission plan tried was refused, with a raw code.** Choose Starship · Block 3, then Mission plan. The answer is "No feasible route was found in the configured search domain. no_verified_candidate". Seven Mars dates over two years, three other targets and lighter payloads gave the same, 14 tries in all. The planner's Default stages option was also refused on both dates tried. The likely reason is that the plan is a round trip without refuelling: Hyperion's plan for the same date needs 14.2 km/s. The page does not say this.
4. **An unknown ship in the address does nothing.** Open `?flight=starship`. No ship, no message, and the flight panel stays closed (`flightController.ts:505`).
5. **The side panels cover the ends of the ship on the PR #165 pages.** Open `/shipyard/drover` at 1440 × 900. In Whole ship, the engines are behind the left panel and the crew section is behind the right one. Starship's nose is clipped too. Hiding the panels shows the whole ship. The camera is fitted to the full window (`viewer_template.html:949`).

## Unreachable

Shown by searching for callers with `git grep`.

- `backend/flight/guidance.py`, `dynamics.py` and `integrators.py`: imported only by each other and by tests.
- `/shipyard/starship` and `/shipyard/drover` (PR #165): nothing in `src/` or `index.html` links to them.
- `vehicleId` on the Martian ships: read only by one unit test.
- Moon and Mars satellites (LRO, MRO) in `satelliteSystem.ts:355`: the app builds only the Earth layer (`main.ts:1221`).
- The `*.test.mjs` files beside the Martian models (export, physics, gunnery range): no CI workflow or npm script runs them.
- `viewer.py` names a `shipEngines.ts` and an option list in `index.html` for new ships. Neither exists yet.

## Open pull requests with more ship work

Read, not run: #164 trip drawing and the tab plan, #166 Drover landers, #168, #172, #173, #180 and #181 satellites and a detailed ISS, #174 impact physics, #175 Hyperion nacelle covers, #176 Kite's lift. All were open on 2026-12-28.

## Not covered

- The backend tests named `test_shipyard_arsia` and `test_arsia_*`.
- Real graphics hardware, frame rate, Firefox, WebKit and phones.
- Autopilot arrival in the browser. It was run only in the flight model.
- Live satellite data. The network here blocks CelesTrak, so the page showed its labelled sample orbits.
- The solar wind freeze, which another line of work owns. Seen in passing: the header changes from "+4.0 d/s" to "Flight 60×" at launch and back at End flight. "Hold flight & explore Sun" releases the clock, then returns to the held date.
