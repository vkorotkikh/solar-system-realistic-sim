# Focus view of the catalog Starship

**Question.** What does the app show when it is focused where the catalog Starship flies its
departure burn, and what does the flight code compute for that burn?

**Short answer.** There is no ship in the app to focus on yet: main has no flight route and no
flight code in the frontend, and drawing ships in 3D is its own planned effort. Focused on Earth,
where the ship's 200 km parking orbit is, the camera stops 637 km above the surface, above the
orbit. From there a 52.1 m ship directly below would be about 0.1 pixel tall in this viewport.
The flight code itself flies the burn: pictures 4 to 6.

## Pictures

| File | What it shows |
|---|---|
| `01-earth-focus.png` | The app, Focus on Earth, realistic scale: the focus distance, 20 Earth radii (app readout 127,420 km) |
| `02-earth-near.png` | 37 zoom presses later: about 3 Earth radii (19,099 km) |
| `03-earth-closest.png` | Zoomed until the camera stops: 1.1 Earth radii (7,008 km from the centre) |
| `01-`, `02-`, `03-...-nasa-earth.png` | The same three views on the newest Earth, branch `feat/earth-nasa-imagery` (retaken 2026-12-02) |
| `04-starship-burn-path.png` | The burn and the first three hours after it, in the parking-orbit plane, Earth to scale |
| `05-starship-burn-telemetry.png` | Speed, altitude, acceleration and propellant per tank through the burn |
| `06-starship-catalog-profile.png` | The ship as the catalog holds it, at ignition and at cutoff: a flat drawing, not a 3D model |

Pictures 1 to 3 are headless captures on the real GPU (`renderer` in `output-capture.txt`). Pictures 4
to 6 are drawn from the flight layer's own output; `output-figures.txt` holds their numbers.

## How to run

Start a dev stack of the checkout under test on spare ports (from that checkout, with the CI-pinned
venv first on `PATH` and Node 22):

```bash
SOLAR_CORS_ALLOWED_ORIGINS="http://127.0.0.1:5191,http://localhost:5191" \
  npm run dev:full -- --frontend-port 5191 --backend-port 8061
```

Then, from this branch's checkout:

```bash
APP_URL=http://127.0.0.1:5191/ APP_COMMIT=<sha> node measurements/2026-11-25-starship-focus/capture.mjs
cd measurements/2026-11-25-starship-focus
PYTHONPATH=<checkout>/backend uv run --offline --no-project --python 3.12.13 \
  --with-requirements <checkout>/ci/backend-test-requirements.txt --with matplotlib python -B flight_figures.py
```

The capture pauses the clock, turns on realistic scale and Earth's satellites, focuses Earth and
zooms with the app's own keyboard zoom (each press multiplies the distance by 0.95).

## Findings (main 2b9941a0, 2026-11-25)

- **Camera distances, from the app's own readout.** Focus puts the camera 20 radii from a planet's
  centre and stops it at 1.1 radii (`planetViewDistances`, `src/frontend/features/planetary/planetView.ts`).
  The app uses Earth's mean radius, 6,371 km: 127,420 km, then 7,008 km, which is 637 km above the
  surface. The ship's parking orbit is 200 km up, so the closest view is from above it.
- **A ship would be sub-pixel.** Viewport 900 px tall, field of view 58 degrees: the focal length is
  450 / tan(29 degrees) = 812 px. A 52.1 m ship 430 km below the closest camera spans
  812 x 52.1 / 430,000 = 0.10 px. From the focus distance it is 0.0004 px. [calculated]
- **Satellites fell back to sample orbits.** The browser fetches orbits from CelesTrak, which answered
  503 when checked by hand during the run. The app drew its sample orbits and said so in its status
  line: "sample orbits, not current data (Failed to fetch)". Not an app fault as far as this shows.
- **Earth's surface on main is the generated texture.** Real imagery is on `feat/earth-nasa-imagery`,
  not merged.
  Re-checked on 2026-12-02 against main 1a0ffaa0: still so. Main ships no Earth surface file and gives
  measured maps to the Moon and Mars only (`src/main.ts`, `createPlanetSurfaceMaps`). The newest Earth
  is that branch at 83c1a55a: pushed, no pull request, 142 commits behind main, and `git merge-tree`
  merges it into main with no conflict. The `-nasa-earth` pictures were taken on it
  (`output-capture-nasa-earth.txt`).
- **Even the newest Earth is soft at the closest view.** There one screen pixel covers about 0.78 km of
  ground (706 km of ground across 900 px). The colour map is 8,192 px around the equator, 4.9 km a
  pixel, and the cloud map 2,048 px, 19.6 km a pixel. [calculated]
- **The burn** (catalog Starship, full tanks, 200 km circular Earth orbit, 3 km/s left over):
  cutoff after 237.46 s and 2,375 steps of 0.1 s; 3,632.7 m/s spent against the planner's
  3,625.8 m/s instant burn, so 6.9 m/s lost to gravity; asymptote missed by 4.5e-13 m/s and
  1.2e-6 degrees. Mass 1,685.0 t to 609.7 t, speed 7.784 to 11.351 km/s, altitude 200 to 274 km,
  acceleration 0.98 to 2.71 g. Oxygen 1,252 t to 411 t, methane 348 t to 114 t. Three hours after
  cutoff the ship is 61,898 km from Earth's centre at 4.68 km/s.
- **Spread from the dry mass** (`dry_mass_spread.py`, `output-dry-mass-spread.txt`, main 1a0ffaa0). The same burn
  at the catalog's 75, 85 and 100 t dry mass lasts 236.0, 237.5 and 239.6 s and leaves 531.1, 524.7 and
  515.1 t of propellant. The speed change spent moves by 0.2 m/s (3,632.6 to 3,632.8).
- **What the catalog can draw.** Only the two tanks have a size. The hull is a mass, a centre and
  an inertia; its 9 m by 52.1 m outline comes from the notes behind those figures (Block 2's height
  and diameter). All six engines sit at one point, z = 4.0 m.

## What a real focus view needs

1. The flight route and the flight app: the first build's pull requests 2 and 3.
2. A way to draw the ship: the separate 3D effort the owner set up on 2026-11-22.
3. A camera that can come close to a ship: today `controls.minDistance` is 1.1 radii for a focused
   planet, and the near plane has a floor of 5e-9 AU (748 m) in realistic scale (`src/main.ts`,
   `updateCameraClipPlanes`).
