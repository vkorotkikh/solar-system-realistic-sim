# Earth satellite models and physics

What the **Satellite physics** panel draws and computes, the equations behind it,
how each part was checked, and what it leaves out. Code lives in
[`src/frontend/features/satellites/`](../src/frontend/features/satellites/).

## What you get

- **Orbits** for several hundred objects from seven CelesTrak groups (stations, a
  geostationary sample, the 100 brightest, navigation, weather, science and
  geodetic satellites), loaded when the Earth satellites switch is turned on.
- **45 spacecraft models** built in code from published masses and dimensions:
  stations, observatories, navigation, weather, Earth-observation, geodesy,
  constellation and relay satellites, CubeSats, rocket bodies and debris. A
  catalogue name picks its model (`ISS`, `HST`, `NAVSTAR`, `GOES`, `LAGEOS`,
  `R/B` and so on); an unrecognized name gets a generic satellite sized by its
  orbit. The panel says which model stands for the selected object and what
  was assumed where no source gave a figure.
- **Three space stations in detail**: the International Space Station, Mir as
  it stood from 1996 to 2001, and Tiangong, module by module, with arrays that
  turn on two axes, radiators, docked ships and folding masts. See
  [Stations](#stations).
- **Follow 3D model**: the camera holds on one satellite at true scale. Its
  arrays track the Sun and it goes dark in Earth's shadow.
- **Attitude control**: every model drawn is turned by its own hardware, as a
  rigid body under the Earth's gravity gradient: reaction wheels or control
  moment gyros that fill and are unloaded, thrusters with positions, thrust
  and propellant, and magnetic torquers. The panel can knock the spacecraft,
  turn it, unload its momentum, reboost it, switch its control off and run its
  arrays out. A plume is drawn at each thruster that fires. See
  [Attitude control](#attitude-control).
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

A model's moving structure is a tree of assemblies
([`models/assembly.ts`](../src/frontend/features/satellites/models/assembly.ts)).
Each assembly has a mount and may have a drive: a turn toward the Sun, a turn
edge-on to it (radiators), a hinge, or a mast that draws out. Drives nest, so
a station's wing turns on its alpha joint and again on its own beta joint.
The mass properties are recomputed as the drives move.

## Stations

| | Parts | Drives | Draw calls | Triangles | Published size and mass |
|---|---|---|---|---|---|
| International Space Station | 655 | 32 | 102 | 50,284 | 109 m by 73 m, 419,725 kg |
| Mir, 1996 to 2001 | 172 | 11 | 32 | 17,112 | 19 by 31 by 27.5 m, 129,700 kg |
| Tiangong | 145 | 12 | 27 | 16,720 | modules of 16.6 and 17.9 m, wings spanning over 55 m; 90,000 kg with a Shenzhou and a Tianzhou docked |

Everything that moves rigidly together is joined into one mesh for each
surface, so a station costs tens of draw calls, not hundreds
([`models/drawPlan.ts`](../src/frontend/features/satellites/models/drawPlan.ts)).

- **ISS.** Every pressurised module, the truss segment by segment, eight wings
  on two alpha joints with a beta joint each, the six roll-out arrays, the
  radiators turned edge-on to the Sun, the Russian segment's arrays, and a
  docked Soyuz, two Progress, a Crew Dragon and a Cygnus. The truss segments'
  published lengths add up to 102 m, where NASA gives 94 m for the truss as
  built and 109 m for the station end to end. The model keeps the published
  109 m. Its inertia comes out within 0.7 to 1.6 times NASA's flight
  simulation check case on each axis; that case is an idealised 400,000 kg
  station.
- **Mir.** The core, Kvant-1, Kvant-2, Kristall, Spektr, Priroda and the
  Shuttle docking module, with the Sofora girder and its thruster block and a
  docked Soyuz-TM and Progress-M. All four of Spektr's wings are whole, as
  before the collision of June 1997. Mir is in the picture when the clock is between
  19 February 1986 and 23 March 2001, or at any date with **Show Mir at any
  date**. No element sets for Mir are in the catalogue downloads, so its orbit
  is a representative one: the published perigee and apogee for the date
  ([`mirOrbit.ts`](../src/frontend/features/satellites/mirOrbit.ts)), its
  51.6° inclination, and a made-up place along the orbit. The panel says so.
  The model is the final configuration for every year, not the smaller station
  of 1986 to 1995.
- **Tiangong.** Tianhe, Wentian and Mengtian, with the two large wings on each
  laboratory turning on two axes, and docked Shenzhou and Tianzhou.

No NASA or other third-party 3D file is used. NASA's 3D resources list a
high-resolution ISS model as a 35.5 MB Lightwave archive, free to use under
NASA's media guidelines with NASA credited. It was not opened here. A model
of that kind would carry surface detail further than boxes, cylinders and
trusses can. It would also be a 35 MB binary to convert, register under the
distribution policy and ship, and its arrays would need joints added before
they could track the Sun, which the parts built in code have from the start.

## Attitude control

Code: [`control/`](../src/frontend/features/satellites/control/).

**Dynamics.** The state is the attitude quaternion `q` (body to inertial) and
the spacecraft's whole angular momentum in body axes, `H = I ω + h`, where `h`
is what the wheels or gyros hold:

    dH/dt = T − ω × H        dq/dt = ½ q ⊗ (0, ω)        ω = I⁻¹ (H − h)

`T` is the outside torque: the gravity gradient, `3 μ / r³ · (u × I u)` with
`u` the direction from the Earth's centre, plus thrusters and magnetic
torquers. A wheel torque moves momentum between `h` and the body and leaves
`H` alone, so momentum is conserved exactly in the exchange. When a mast runs
out, `I` grows and `ω` falls at constant `H`. Steps are fourth-order
Runge-Kutta.

**Momentum stores.** Reaction wheels sit on fixed axes (three orthogonal, a
four-wheel pyramid, or six) with a momentum and torque limit each. Control
moment gyros are one cluster that can hold momentum in any direction up to a
limit. Gimbal singularities are not modelled.

**Holding and turning.** The controller asks for a body rate that closes the
pointing error no faster than the slew limit and no faster than the store's
torque can stop, and feeds forward the gyroscopic and gravity-gradient
torques. A nadir-pointing spacecraft with a store flies on its principal
axes, a few degrees from the orbit frame, where the gravity gradient loads
the store least. For the ISS that is about 8° of pitch. That attitude follows
the arrays slowly, and the spacecraft leans a fraction of a degree about its
pitch axis so that the gravity gradient takes back the pitch momentum its
store gathers. This is how a station flies without spending propellant on
attitude. What gathers about the other two axes is left to the thrusters:
for the ISS in the case run here, about 470 N·m·s an orbit, which comes to
one unloading every two days or so.

**Unloading.** When a store passes four fifths full, attitude thrusters fire
in couples until it is down to a fifth. Spacecraft with magnetic torquers use
those against the Earth's field instead. The field comes in through the
`GeomagneticField` interface (nT, Earth-fixed axes). No field model is part of
this code. Until one is passed in, the torquers are taken to keep up, within
what their moment allows in a field of 25 µT at 500 km, and the panel says
so.

**Thrusters.** Each has a position, a direction, a thrust and a specific
impulse. A demand for force and torque is shared among them by bounded least
squares with a small cost on propellant. Propellant is counted, and the
velocity gained is handed to the orbit: a reboost changes the orbit drawn,
under catalogue orbits and under free drift.

**What is flown.** Every model that is drawn is flown, up to 24 at once. A
satellite drawn as a dot keeps to its steering law. When the clock moves
further in one frame than 800 steps can follow, the spacecraft is put on its
steering law for that frame. Dead bodies tumble freely.

**Hardware figures.** Published figures are used where they were found, and
the rest is estimated and marked as such in
[`control/controlHardware.ts`](../src/frontend/features/satellites/control/controlHardware.ts)
and in the panel:

| Spacecraft | Published | Estimated |
|---|---|---|
| ISS | 4 gyros of 4,760 N·m·s and 258 N·m; 32 Zvezda thrusters of 130 N; 860 kg of propellant in Zvezda | thruster positions; reboost thrust of 364 N, from the published burn |
| Mir | gyrodynes of up to 1,000 N·m·s, nine in use, saturating at about 5,700 N·m·s; 32 core thrusters of 137 N; a roll thruster block on the Sofora girder | gyrodyne torque (200 N·m); the roll block's thrust; thruster positions; propellant; reboost thrust |
| Tiangong | 6 gyros of 1,500 N·m·s; 4 orbit engines, 22 attitude thrusters, 4 Hall thrusters of 80 mN | gyro torque (100 N·m); thrust of the orbit engines (490 N, Tianzhou's published figure) and of the attitude thrusters (150 N); positions; propellant |
| Hubble | 4 reaction wheels, 4 magnetic torquers, no thrusters; 90° in about 15 minutes | wheel momentum (264 N·m·s) and torque (0.8 N·m), from the wheel's mass, size and speed; torquer moment |
| Chandra | 6 wheels of 67.8 N·m·s and 0.14 N·m; thrusters of 1.16 N | that there are twelve thrusters; their positions; propellant |
| GPS IIF | 12 thrusters of 4.5 N and 4 of 22.2 N; 145 kg of hydrazine | wheels and torquers; thruster positions |
| GPS III | thrusters of 22 N and 0.9 N; masses | how many of each thruster; wheels; propellant left on station |
| Galileo | 8 thrusters of 1 N | wheels, torquers, propellant |
| GOES-R | 6 reaction wheels; 22 N thrusters and sixteen of 0.08 N; masses | wheel momentum and torque; thruster positions; propellant left on station |
| Suomi NPP, Sentinel-2, Landsat 8 | wheel, torquer and thruster counts, thruster sizes, propellant for the last two | wheel momentum and torque; torquer moments; thruster positions |
| Every other steered model | nothing | wheels and thrusters sized to its inertia |

Galileo, Suomi NPP, Sentinel-2 and Landsat 8 carry eight thrusters, canted so
that every turn has a couple. Twelve uncanted positions are modelled here to
the same end.

**Deployment.** The ISS and Tiangong fold their wing masts. The slider holds
them part-way; **Run the deployment** draws them out over ten minutes of the
simulation's clock while the control system holds the station. The momentum
of the moving masts themselves is left out.

**Cost.** In Node on one core, flying 24 models of 24 designs takes 0.2 ms a
frame at up to 60 times real time and 1.6 ms at 3,600 times; the ISS alone
takes 0.03 to 0.2 ms. Drawing was not measured: no browser with a GPU was
available where this was written.

**Space weather and the measured field.** The drag code takes solar activity
as `SpaceWeather` (F10.7, its 81-day mean and Ap), and the torquers take a
`GeomagneticField`. A storm timeline whose samples have those three fields,
and a main-field model with `field(ecefKm, out)` in nT, fit both as they are.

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
| Free tumbling for ten minutes | angular momentum and energy kept to ten digits |
| Pitch swing of an Earth-pointing body under the gravity gradient | period within three digits of `2π / (n √(3 (I_roll − I_yaw) / I_pitch))` |
| ISS reboost of 0.25 m/s (a Progress burn of 4 min 48 s) | 290 s, about 40 kg of propellant, attitude held within 0.5° |
| 1.35 m/s along the flight direction (Cygnus NG-19, 2023) | orbit raised 2.36 km, as published |
| Hubble turning 90° | 19 minutes at the published 6° a minute; about 15 minutes published |
| ISS knocked with 8,700 N·m·s | gyros take it up within four minutes; the lean returns it to the gravity gradient in three orbits, no propellant |
| ISS gyros past four fifths full | Zvezda's thrusters bring them to a fifth for 3 to 4 kg of propellant |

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
  thermospheric winds, thermal recoil (the LAGEOS drag).
- Attitude: no air or sunlight torques, no gimbal singularities, no flexing,
  no sloshing, and no change of inertia as propellant is used. Drag and
  sunlight areas still come from the steering law, not from the attitude
  flown, so a spacecraft turned by hand feels the same drag as before.
- A reboost is applied to the mean elements as if they were the orbit's own,
  which misplaces the rise by about a part in a thousand.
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
  model in `models/spacecraftCatalog.ts` and `models/stations/`, retrieved
  2026-12-25 and 2026-12-26.
- Control hardware: the pages listed beside each spacecraft in
  `control/controlHardware.ts`, retrieved 2026-12-26.
- Wie, *Space Vehicle Dynamics and Control* (momentum management of a space
  station by its gravity-gradient torque); Sidi, *Spacecraft Dynamics and
  Control* (wheel layouts, the cross-product law for magnetic unloading).
