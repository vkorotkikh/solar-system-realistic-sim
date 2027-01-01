# Next · A development outline after Phase 1 Alpha

December 17, 2026 · [Alpha exit criteria](2026-12-17-simulation-now.md) · [Roadmap](2026-12-17-simulation-now.md#origins-and-merge-order) · [Original task descriptions](2026-12-16-simulation-backlog.csv)

**December 28 revision** Manual Mars flight, steering, thrust in g, autopilot, the onboard controls and ship-specific estimates belong to [Alpha’s Starship workspace](2026-12-28-simulation-starship.md). F01–F05 below extend that foundation. Continue to place ship content in the same tab.

**Recommendation** First let visitors compare Earth and the Moon and recover the same view. In parallel, evaluate a new Earth orbit start against the accepted Alpha flight system. Can the simulator teach a measurable concept in one minute? Can the visitor explain how the burn changed the orbit?

The 19 items below are options to develop and test. Keep the original IDs so they remain traceable. The examples are starting points for demonstrations. Decide the controls, technical design, exact breadth and release order after Alpha’s results and a first user trial.

## Suggested order

| Pass | What to try | Decision before expanding |
|---|---|---|
| First evidence | X04 + X06 with Earth and Moon. F01 + F02 with one candidate for a new Earth start. Assess P03 path coverage and S01 compatibility in parallel. | Can the same view be reproduced? Does the orbit conserve what it should? Which routes and solar data can be represented honestly? |
| First experiences | Try one offline X07 scene backed by X05, a short F03 flight, one P03 plotted itinerary and one S02 observation with its time visible. | Ask a new visitor to explain a measurement, an orbit change, the source of a route and the age of a reading. Improve the confusing example before multiplying it. |
| Expand what works | Extend the tours with O01 and C02–C04. Try F04 and F05, P04 and P05, and S03. Complete the supported set of X05 and X07 examples. | Expand only where data coverage, controls and performance hold up. Keep unfinished examples out of the supported list. |

The passes can overlap. A missing spacecraft asset need not delay an astronomy lesson. A gap in one ephemeris can narrow the available dates for that example.

## 1. Measure a system and revisit it

**First demonstration** Pin Earth and the Moon, pause, compare their sizes, read the separation, switch drawing scale and reopen the same moment. A second person should be able to recover the measurement without reconstructing the camera by hand.

| Work | Direction | What would make it worth keeping |
|---|---|---|
| **X04 · Compare two bodies** | Build on Alpha’s date controls. Try center-to-center distance in km and AU, relative speed, geometric light time and a true-size comparison. | Swapping the pair or changing the display scale preserves the physical quantities. Explain any approximate or unavailable value. Start with distance if the rest obscures the lesson. |
| **X06 · Save a view** | Start with a local bookmark of the instant, target, camera relative to it, scale and guides. Explore a portable link once restoration works. | Reopening is predictable even after a catalog change. Invalid links leave the current session usable. Exclude credentials, service addresses, live switches, prompts and active flights. |
| **X05 · Give objects context** | Use the object identities and provenance from Alpha. Try short profiles for Quaoar, Orcus, Haumea and Psyche. Include the parent, size basis, spin, orbit, mass where known, source dates and planner availability. | Readers can tell an estimate from a measurement and a system mass from a primary mass. Start with the best sourced objects. Leave unknowns visible. |
| **O01 · Watch the Moon change phase** | Once pair geometry is trustworthy, try an Earth-centered view relating illumination and angular separation to the date. | A learner can predict which way the illuminated fraction changes and check quarter and near-full examples against independent geometric references. Withhold precise timing outside reliable coverage. |

## 2. Make exploration teachable

**First demonstration** Reuse a saved view as a tour stop. Give the visitor one question, a small action and a way back. Check whether the question can be answered from the simulation itself.

| Work | Direction | What would make it worth keeping |
|---|---|---|
| **X07 · Guided exploration** | Combine comparison and saved views. Try Earth–Moon separation, the fastest Galilean moon and the motion of Pluto and Charon about their common center. | All three scenes can run offline by keyboard with Back, Next and Return. The original date and view come back. Use the existing moons while new artwork is being evaluated. |
| **C02 · Jupiter and the four large moons** | Start from Alpha’s guide modes and rendering measurements. Highlight Io, Europa, Ganymede and Callisto. Compare a dated cloud map with clearly described illustrative bands and a flattened globe. | The four moons are recognizable, orientation is correct and the orbits stay unchanged. Prefer a comprehensible system view if cloud detail costs too much. |
| **C03 · Saturn from Earth** | Revisit Alpha’s rings at two independently checked dates from Earth. Relate the apparent width and illuminated face to the signed ring opening. Explore shadows in each direction. | The pair of saved views explains an edge-on appearance. Keep the angle demonstration independently useful while checking shadows against reference views. |
| **C04 · Landmark tour** | Try Tycho on the Moon and Jezero on Mars. Give each stop a north indicator, documented coordinates and a great-circle measurement. | The landmark stays registered as the body turns, including at the map seam. Limit a first tour to one world if the other map is uncertain. Avoid measured elevation claims on procedural Mars terrain. |

## 3. Expand live flight beyond the Alpha Mars starts

**First demonstration** Starting in a low Earth orbit, burn briefly along the direction of travel. Watch the high point rise and propellant fall. Pause, look at Earth and return to the craft. On exit, restore the sky. The person flying should be able to explain what the burn did.

Use the [Starship flight scenarios](2026-12-28-simulation-starship.md) as the starting point for extra scenarios. Start with Alpha’s accepted controller and clock. Reuse already supported manual flight and guidance. For Starship Block 3 or Drover Heavy, validate the specific dynamics and flight assets before enabling Fly. Inspection or a solved replay alone establishes neither propulsion nor feasibility.

| Work | Direction | What would make it worth keeping |
|---|---|---|
| **F01 · Validate additional flight models** | Reconcile the two inspection models with dimensions, axes, dry and wet masses, propellant assumptions and credits. Identify missing sources for Shuttle and the trainer. | At least one craft has defensible inputs. Keep the brief’s 150,000-triangle and 6 MB limits per ship under review and measure loading after the sky appears. |
| **F02 · Validate a new Earth start** | Test an Earth-only circular orbit at 400 km altitude before adding more forces. Compare with an independent calculation and the existing flight model. | Evaluate the brief’s one-meter closure test at a full unrounded period. Check repeatability, cutoff, empty tanks, attitude holds, impact and reference-frame changes. Keep the test independent of model artwork. |
| **F03 · Fly from low Earth orbit** | Join F01 and F02 once the Alpha measurements are available. Try an offline, true-size start at 400 km and about 7.67 km/s with a short burn and a reset. | The craft is visible at real scale. Fuel, orbit, pause, inspection, high-speed thrust restrictions and exit make sense. Resolve loss of control or camera drift before expanding. |
| **F04 · Extend the starts** | If F03 works, explore Earth, Moon and Mars starts across four craft. Include transitions near lunar influence, accelerated time, crash and restart. | Report supported combinations separately. Claim a complete fleet only with sourced assets, keyboard and reduced-motion checks, production verification and real-device captures. |
| **F05 · Practice maneuvers** | Try three restartable lessons using the first reliable craft. Raise the high point, circularize there, then recover from a missed burn. | Show target, achieved orbit, fuel cost and a useful reason for a miss. Repeat recorded controls within a declared tolerance. The lessons can progress while other ships wait. |

## 4. Turn a comparison into a mission

**First demonstration** Choose one of Alpha’s comparison cards, trace the trip at several dates and identify where a stay begins. Then change payload or reserve and explain why a low-cost trajectory may still be impractical.

| Work | Direction | What would make it worth keeping |
|---|---|---|
| **P03 · Plot solved itineraries** | Start with a supported heliocentric leg from the manual comparisons. Follow solver samples, check the endpoints and frame, then try a local Earth–Moon segment that moves with its parent. | Visitors can distinguish a solved segment, a schematic connection and missing coverage. Replacing a trip removes its old drawing. Hold back more complex paths until both scales agree. |
| **P04 · Scrub a timeline** | Once plotting and UTC navigation agree, show a stay and then a linked cargo and crew departure. Try a 30-day stay and at least 60 days between cargo arrival and crew departure. | Scrubbing preserves the submitted plan. Show both paths, explain cycles and partial searches and support keyboard navigation. Explore up to six trips after two are legible. |
| **P05 · Check each maneuver** | Extend V04’s full-tank reference estimate inside Starship. Use Alpha’s compared trips to ask whether the chosen ship can perform each burn with payload, reserves and staging. Reconcile vehicle identities when the catalog changes. | Identify propellant by burn or the first infeasible stage. Missing inputs give an unknown result. This check can precede a full timeline. |

## 5. Connect the Sun to the selected date

**First demonstration** Compare two saved solar views and explain which features come from a record, a forecast or a model. Change the date until an observation becomes stale and see whether the label makes that obvious.

| Work | Direction | What would make it worth keeping |
|---|---|---|
| **S01 · Reconcile solar-cycle work** | Compare the cycle branch at `ce39760e` with Alpha, ongoing [Sun model work](../../prompts/sun-model/tracker.md), the optional GONG layer and measured rendering costs. | Revisit the 48 historical comparisons, refusal cases and eight visual dates. Keep the existing display available if the cycle input is missing. Separate recorded indices, forecasts and synthetic geometry. |
| **S02 · Put observations beside the model** | Use Alpha’s clock to show a timestamped wind, density or magnetic field sample. Include units and age relative to the simulation. Consider a separate pane for validated imagery. | A visitor can identify stale, rejected, offline and out-of-window data. Start with one reliable series. A live sample cannot quietly stand in for a historical one. |
| **S03 · Compare quiet and active periods** | Once S01 and saved views work, try December 2019 and October 2024 with an activity record, modeled regions and latitude information. | Repeated visits explain the activity contrast and the forecast boundary. A viewer can distinguish an individual simulated flare from an observed event. |

## When to write the next detailed spec

Promote a candidate when there is one reproducible demonstration, a named source or physical reference, a failure case and a way back to the original sky. Record what the trial taught, which device it ran on and the smallest useful version. Revisit scope after the first comparison and first controlled burn. Historical mission replays, eclipse prediction, satellite tracking and the research sandbox stay in their [later roadmap groups](2026-12-17-simulation-now.md#origins-and-merge-order).
