# Earth satellite models and physics

What the **Satellite physics** panel draws and computes, the equations behind it,
how each part was checked, and what it leaves out. Code lives in
[`src/frontend/features/satellites/`](../src/frontend/features/satellites/).

## What you get

- **Orbits** for several hundred objects from seven CelesTrak groups (stations, a
  geostationary sample, the 100 brightest, navigation, weather, science and
  geodetic satellites), loaded when the Earth satellites switch is turned on.
- **44 spacecraft models** built in code from published masses and dimensions:
  stations, observatories, navigation, weather, Earth-observation, geodesy,
  constellation and relay satellites, CubeSats, rocket bodies and debris. A
  catalogue name picks its model (`ISS`, `HST`, `NAVSTAR`, `GOES`, `LAGEOS`,
  `R/B` and so on); an unrecognized name gets a generic satellite sized by its
  orbit. The panel says which model stands for the selected object and what
  was assumed where no source gave a figure.
- **Follow 3D model**: the camera holds on one satellite at true scale. The
  model keeps its steering law (Earth-pointing, yaw-steering, inertial,
  spinning or tumbling), its arrays track the Sun, and it goes dark in Earth's
  shadow.
- **Readouts**: altitude, speed, period, sunlight, air density, ballistic
  coefficient, each acceleration by source, and the modelled rate of change of
  the semi-major axis beside the rate the tracking data shows.
- **Two orbit modes.** *Catalogue orbits* (the default) follow the published
  elements with J2 precession; reboosts and station-keeping are already in
  those elements. *Free drift from now* releases every satellite at the current
  sim date to coast under all the forces below with no thrust at all.

## Forces

Accelerations in the equatorial J2000 frame, Earth-centred
([`physics/forceModel.ts`](../src/frontend/features/satellites/physics/forceModel.ts)):

| Force | Model |
|---|---|
| Earth's gravity | EGM96 to degree and order 4, fully normalized, by Cunningham's recursion in the Earth-fixed frame |
| Sun and Moon | Point masses, `a = μ ((s − r)/|s − r|³ − s/|s|³)`, positions from Montenbruck & Gill's low-precision series |
| Sunlight pressure | Cannonball: `a = ν P (1 AU/d)² C_R A/m` away from the Sun, `P = 4.54 × 10⁻⁶ N/m²`, `ν` the sunlit fraction of the solar disc behind a spherical Earth (umbra and penumbra) |
| Drag | `a = −½ ρ (C_D A/m) |v_rel| v_rel`, with `v_rel = v − ω⊕ × r` (the air turns with the Earth) |
| Air density `ρ` | NRLMSISE-00 (Picone et al. 2002) at the satellite's geodetic position and local solar time, for a chosen solar activity (F10.7 and Ap). A static CIRA-72 exponential table is the fallback model in code |

Drag is computed below 2,000 km. Typical magnitudes at moderate solar activity,
averaged around the orbit, in m/s²:

| | ISS, 415 km | Sentinel-2, 786 km | GPS, 20,180 km | Geostationary |
|---|---|---|---|---|
| Earth as a point | 8.64 | 7.77 | 0.565 | 0.224 |
| J2 | 1.3 × 10⁻² | 1.3 × 10⁻² | 5.7 × 10⁻⁵ | 8.3 × 10⁻⁶ |
| Higher terms to 4 × 4 | 1.7 × 10⁻⁴ | 1.0 × 10⁻⁴ | 3.7 × 10⁻⁷ | 7.1 × 10⁻⁸ |
| Moon | 1.0 × 10⁻⁶ | 8.6 × 10⁻⁷ | 4.0 × 10⁻⁶ | 6.6 × 10⁻⁶ |
| Sun | 4.3 × 10⁻⁷ | 4.1 × 10⁻⁷ | 1.7 × 10⁻⁶ | 2.6 × 10⁻⁶ |
| Sunlight pressure | 4.0 × 10⁻⁸ | 5.8 × 10⁻⁸ | 1.1 × 10⁻⁷ | 1.9 × 10⁻⁷ |
| Drag | 6.5 × 10⁻⁷ | 8.1 × 10⁻⁹ | 0 | 0 |

**Low orbit.** Drag is a millionth of gravity or less, but it is the only force
that removes energy, so it sets the lifetime. The modelled ISS loses about
14, 100 and 370 m of semi-major axis a day at low, moderate and high solar
activity; density at 400 km changes about twentyfold between those levels. J2
turns the orbit plane (−5.0° a day for the ISS) and is why Sun-synchronous
orbits exist (+0.9856° a day).

**Geostationary orbit.** There is no air, but the orbit is not quiet. The Sun's
and Moon's pull is as large as J2 there and tilts the orbit by 0.75° to 0.95° a
year depending on the lunar node (to 15° after 27 years, then back). The
Earth's equatorial ellipticity (C22, S22) resonates with the 24-hour orbit and
pushes the satellite along the belt toward the stable longitudes near 75° E
and 105° W. Sunlight pressure makes the eccentricity vector circle once a year.
Station-keeping exists to cancel all three.

## Carrying orbits forward

Two propagators share the force model.

1. **Cowell** ([`physics/cowell.ts`](../src/frontend/features/satellites/physics/cowell.ts)):
   direct integration of position and velocity with Dormand–Prince 5(4). It is
   the reference in tests, not what the page runs.
2. **Mean elements** ([`physics/averaged.ts`](../src/frontend/features/satellites/physics/averaged.ts)):
   the page's free-drift mode. Equinoctial elements `(a, h, k, p, q, λ)` change
   at the rate given by Gauss's equations averaged over one revolution,
   `⟨ẋ⟩ = (1/2π) ∮ (∂x/∂v · a_pert)(1 − h sin F − k cos F) dF`, by quadrature in
   the eccentric longitude `F`, then RK4 in time with steps of half a day or
   less. Sun, Moon and air are held at the step's time within one revolution.
   Earth-fixed gravity terms are averaged only on orbits that repeat their
   ground track daily (within 2 % of a whole number of revolutions per sidereal
   day), where they do not cancel. Drag is evaluated on the path J2 actually
   bends the satellite onto, not on the mean ellipse. An orbit is called decayed
   when its perigee drops under 120 km or drag takes more than 10 km off the
   axis in one revolution.

Free drift runs on the main thread within about 3 ms a frame, the satellite
furthest behind first. At a fast clock the panel reports how far the drift is
behind instead of freezing the page.

### Element sets

A two-line element set prints Kozai's mean motion, which already contains J2's
share of the mean-anomaly rate. The loader now recovers Brouwer's semi-major
axis from it as SGP4 does, and no longer adds that share a second time. Against
SGP4 on an ISS-like set the old treatment was 82 km out after a day and 532 km
after a week; the new one stays within 8 to 17 km, which is the size of the
short-period terms mean elements leave out.

## Spacecraft

Each model is a set of boxes, cylinders, spheres and dishes in a body frame
(+X along the flight direction, +Z to the Earth, +Y against the orbit normal),
with array joints that turn about one axis
([`models/spacecraftCatalog.ts`](../src/frontend/features/satellites/models/spacecraftCatalog.ts)).
From the parts the code derives the mass properties (centre of mass and inertia
tensor, mass spread by volume), the area facing the air averaged over an orbit
for the model's steering law, the sunlit area, and so `C_D A/m` and `C_R A/m`.
For the ISS that gives 1,817 m² and a ballistic coefficient of 105 kg/m².

Attitude is a steering law, not rigid-body dynamics: an active spacecraft holds
the attitude its control system aims for; a dead one turns steadily about a
fixed axis.

## Checks

Unit tests under `src/frontend/features/satellites/` (run by `npm test`):

| Check | Result |
|---|---|
| NRLMSISE-00 port against the 17 reference cases shipped with the C code | all 187 printed numbers reproduced, worst relative difference 4.8 × 10⁻⁷ |
| J2 nodal regression, ISS-like orbit | −4.97° a day; Cowell on the same forces gives −4.99° |
| Sun-synchronous orbit (7,078 km, 98.19°) | +0.9856° a day |
| Geostationary longitude acceleration from C22/S22 | peak 1.70 × 10⁻³ °/day²; stable points 75.1° E and 104.9° W |
| Geostationary inclination drift | 0.95° in the first year from 2025, 0.76° from late 2015; maximum 14.9° after 27.5 years |
| Circular-orbit decay under drag against King-Hele's formula | within 0.3 % |
| Mean elements against Cowell, low orbit, all forces, three days | decay 0.2 % apart, node drift 0.07 % apart |
| Eclipses | 39 % of a low orbit; 67 to 68 minutes of umbra at a geostationary equinox |
| Element sets against SGP4 (python-sgp4 2.27) | within 20 km over a week |

## Limits

- Mean elements have no short-period terms: positions are good to 10 or 20 km
  in low orbit, not to SGP4's accuracy, and far from a precision orbit.
- The element set's frame (TEME of date) is treated as J2000; the difference,
  precession since 2000, is about 0.4°.
- Solar activity is one of three fixed levels, not the day's measured indices.
- Drag and sunlight areas are orbit averages. Parts do not shade each other,
  there is no lift, and `C_D` is a constant 2.2 (2.1 for the laser-ranging
  spheres).
- Starlink arrays are held edge-on to the flight direction, as in orbit raising
  and low-drag flight. Operational Starlinks also thrust, which nothing here
  models: in free drift every satellite is dead.
- Not modelled: Earth's albedo and infrared, solid and ocean tides, relativity,
  thermospheric winds, thermal recoil (the LAGEOS drag), attitude dynamics.
- Unpublished shapes are labelled "representative" in the panel. Masses are
  launch, dry or mid-life figures as the source gave them; the panel says which.
- Element sets are read in CelesTrak's CSV form, which holds catalogue numbers
  above 99,999. Two-line sets are still read where a source serves them.
- Each group's download is kept in the browser's local storage and reused for
  two hours, because CelesTrak looks for new data that often and refuses a
  second download of the same data. After a refusal the page waits two hours
  before it asks again and draws the copy it has; the status bar gives its age.

## Sources

- Lemoine et al., *The Development of the Joint NASA GSFC and NIMA Geopotential
  Model EGM96*, NASA/TP-1998-206861.
- Picone, Hedin, Drob and Aikin, "NRLMSISE-00 empirical model of the
  atmosphere", *J. Geophys. Res.* 107(A12), 2002; C translation by Dominik
  Brodowski. See [NOTICE](../NOTICE.md) for provenance.
- Montenbruck and Gill, *Satellite Orbits*, Springer 2000 (forces, Cunningham
  recursion, Sun and Moon series, shadow).
- Vallado, *Fundamentals of Astrodynamics and Applications* (exponential
  atmosphere table, Kozai to Brouwer mean motion).
- King-Hele, *Satellite Orbits in an Atmosphere*, 1987 (decay check).
- Broucke and Cefola, "On the equinoctial orbit elements", *Celestial
  Mechanics* 5, 1972.
- CelesTrak general perturbations element sets, https://celestrak.org/NORAD/elements/.
- Spacecraft masses and dimensions: operator and agency pages listed beside each
  model in `models/spacecraftCatalog.ts`, retrieved 2026-12-25.
