# Earth satellite models and physics

What the **Satellite physics** panel draws and computes, the equations behind it,
how each part was checked, and what it leaves out. Code lives in
[`src/frontend/features/satellites/`](../src/frontend/features/satellites/).

## What you get

- **Orbits** from eight CelesTrak groups (stations, the whole geostationary
  belt, the 100 brightest, navigation, weather, science, geodetic and
  Earth-resources satellites), loaded when the Earth satellites switch is
  turned on.
- **Government satellites by default**: of what is loaded, the panel lists and
  draws the satellites of space agencies, weather services, navigation systems
  and armed forces of any country, a few hundred in all. A switch adds the
  commercial satellites, rocket bodies and debris. See
  [Government fleet](#government-fleet).
- **81 spacecraft models** built in code from published masses and dimensions:
  stations, observatories, navigation, weather, Earth-observation, geodesy,
  constellation, relay and military satellites, CubeSats, rocket bodies and
  debris. 36 of them are [design families](#design-families) of government
  satellites with solar wings that fold. A catalogue name picks its model
  (`ISS`, `HST`, `NAVSTAR`, `GOES`, `LAGEOS`, `R/B` and so on); an
  unrecognized name gets a generic satellite sized by its orbit. The panel
  says which model stands for the selected object and what was assumed where
  no source gave a figure.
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
| Sunlight pressure | 3.2 × 10⁻⁸ | 5.8 × 10⁻⁸ | 1.1 × 10⁻⁷ | 1.9 × 10⁻⁷ |
| Drag | 7.2 × 10⁻⁷ | 8.1 × 10⁻⁹ | 0 | 0 |

**Low orbit.** Drag is a millionth of gravity or less, but it is the only force
that removes energy, so it sets the lifetime. The modelled ISS loses about
15, 110 and 400 m of semi-major axis a day at low, moderate and high solar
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

Each model is a set of solids (boxes, cylinders, spheres, dishes, lattice
girders, sections lofted between outlines, profiles turned about an axis, and
rods) in a body frame
(+X along the flight direction, +Z to the Earth, +Y against the orbit normal),
with array joints that turn about one axis
([`models/spacecraftCatalog.ts`](../src/frontend/features/satellites/models/spacecraftCatalog.ts)).
From the parts the code derives the mass properties (centre of mass and inertia
tensor, mass spread by volume), the area facing the air averaged over an orbit
for the model's steering law, the sunlit area, and so `C_D A/m` and `C_R A/m`.
For the ISS that gives 1,912 m² and a ballistic coefficient of 100 kg/m².

**Parts hide one another.** A model built from assemblies is measured by the
shadow it casts as a whole, not by adding up each part's own shadow
([`models/shading.ts`](../src/frontend/features/satellites/models/shading.ts)).
The sum counts a tank inside a truss, a module behind a module and a wing
behind a wing once each, although the flow or the sunlight meets only the
first. Each part's shadow is laid on a grid across the direction as the shadow
of the box round it, screening each cell by the share of that box the part
fills, and parts on one cell combine as independent screens, so a cell behind
two solid parts counts once and a lattice stops only what its members stop.
For the detailed ISS the plain sum was 2,951 m², which made the orbit decay
about 170 m a day at moderate activity. The shadow is 1,912 m². Mir's mean
area falls from 740 to 387 m², Tiangong's from 683 to 478 m². The 18 models
without assemblies (the private constellations, the laser
spheres, the CubeSats, the spent stages and the fragment) are still plain
sums; their parts overlap little. The areas take a shadow for every step
round the orbit, so they are worked out once for each model and kept.

Twenty satellites of the first set had no assemblies until their bodies were
built as buses ([below](#a-bus-for-every-plain-body)), and are measured by
their shadow since. For thirteen of them the drag area moved by 1.2 % or
less. It fell by 4 to 7 % for the five navigation satellites, whose wings and body
hide one another as the flow swings round them, by 12 % for Chandra and by
19 % for Envisat, which present every side in turn. Their sunlit areas fell
by 4 to 20 %, and by 33 % for Sentinel-6 and 49 % for CryoSat-2: for a
spacecraft that keeps one face to the Earth the Sun is now taken once round
the orbit plane, as it already was for the design families, where the plain
sum took it from every side, and those two carry their cells on a roof that
the Sun leaves for half of each orbit.

A model's moving structure is a tree of assemblies
([`models/assembly.ts`](../src/frontend/features/satellites/models/assembly.ts)).
Each assembly has a mount and may have a drive: a turn toward the Sun, a turn
edge-on to it (radiators), a hinge, or a mast that draws out. Drives nest, so
a station's wing turns on its alpha joint and again on its own beta joint.
The mass properties are recomputed as the drives move.

## Government fleet

The download holds every kind of object. By default the panel lists and draws
only government satellites; **Show commercial and unlisted objects** adds the
rest. The commercial models (Starlink, OneWeb, Iridium, the generic
communications satellite) are still in the catalogue and draw as before once
the switch is on.

Who counts is decided by a table of 98 programmes,
[`fleet/governmentPrograms.ts`](../src/frontend/features/satellites/fleet/governmentPrograms.ts).
Each row gives the owner or operator as a published page states it, that
page's address, the catalogue names the programme goes by, and the model that
draws it. The owner comes from the page and never from the name. The pages
were read on 2026-12-26: 39 rows rest on Gunter's Space Page (its Nation and
Operator fields), 17 on the WMO's OSCAR database (its Space agency field), 6
on Wikipedia, and the rest on the agencies' own pages. The panel shows the
selected satellite's owner, class and programme.

The mixed cases:

- **Agencies of several governments** (ESA, EUMETSAT, the European Union, the
  International Space Station's partners) count as government, class
  *intergovernmental*.
- **Military** means the page names armed forces or a defence ministry as
  owner, operator or only user; everything else is *civil*.
- **Government payloads on commercial satellites** stay out with their host.
  So do satellites a company owns and leases to a government (Spain's
  Spainsat and XTAR, Japan's DSN satellites, the European data relay
  satellites) and the fleets of state-owned companies (ChinaSat, Russia's
  Ekspress).
- **Retired satellites still in orbit** (Landsat 7, Envisat, NOAA-15, -18 and
  -19) stay in: the download decides what is listed.
- **Two rows go by designation alone**, because the catalogue gives such
  objects no other name: `USA n`, a number the United States Air Force
  assigns, and `COSMOS n`, the designation of Soviet and Russian state
  satellites. They are matched last, after every named programme.
- **Rocket bodies and debris** match no row, whatever name they carry.

Left out for want of a page that names an owner: China's Tianlian relay
satellites (the page found names a state-owned company), Russia's Raduga and
Meridian, and the Luch satellite that is not of the Luch-5 series. Satellites
whose orbits are not published, such as those of the US National
Reconnaissance Office, are not in the download at all. The table is
hand-built: a government satellite it does not name is hidden until the switch
is on.

The geostationary download is kept whole, with government satellites first so
that the orbit lines go to them.

## Design families

One model stands for every satellite built to the same design
([`models/governmentFamilies.ts`](../src/frontend/features/satellites/models/governmentFamilies.ts)).
Each lists the pages its figures were read from and says in the panel which
sizes are published and which are representative.

| Family | Mass | Size drawn, m (flight × across × Earthward) | Parts | Folding | Steering hardware |
|---|---|---|---|---|---|
| GOES-N series (GOES-13 to 15) | 1,546 kg dry | 2.9 × 15.0 × 9.1 | 220 | 2 hinges | published; [built down to its inside](#satellites-built-down-to-their-inside) |
| Himawari-8 and -9 | 3,500 kg | 2.5 × 8.0 × 4.3 | 133 | 3 hinges | sized for the body |
| Meteosat Third Generation | 3,800 kg | 2.3 × 11.6 × 6.4 | 196 | 6 hinges | counts and thrusts published |
| Fengyun-2 | 680 kg | 2.1 × 2.1 × 4.5 | 64 | spins | none: spin-stabilised |
| Fengyun-4 | 5,300 kg | 2.6 × 11.8 × 4.7 | 148 | 4 hinges | sized for the body |
| Elektro-L | 1,740 kg | 2.3 × 10.3 × 3.2 | 104 | 8 hinges | sized for the body |
| INSAT-3D series | 2,060 kg | 1.8 × 14.6 × 2.9 | 148 | 3 hinges | counts and thrusts published |
| NOAA polar satellites (TIROS-N class) | 1,420 kg | 4.2 × 9.4 × 3.0 | 154 | 5 hinges | sized for the body |
| MetOp | 4,085 kg | 17.6 × 6.6 × 5.0 | 193 | 7 hinges | sized for the body |
| DMSP Block 5D-3 | 1,236 kg | 7.6 × 3.0 × 1.8 | 189 | 5 hinges | sized for the body |
| Fengyun-3 | 2,300 kg | 4.4 × 10.0 × 2.8 | 169 | 5 hinges | sized for the body |
| Meteor-M | 2,700 kg | 5.0 × 14.0 × 3.1 | 162 | 12 hinges | sized for the body |
| GLONASS-K | 935 kg | 1.5 × 9.8 × 2.3 | 132 | 8 hinges | sized for the body |
| BeiDou-3 (geostationary and inclined) | 4,600 kg | 2.6 × 18.0 × 3.4 | 146 | 8 hinges | sized for the body |
| Quasi-Zenith Satellite (Michibiki) | 4,000 kg | 2.4 × 17.0 × 5.9 | 172 | 8 hinges | sized for the body |
| NavIC (IRNSS) | 1,425 kg | 1.5 × 7.3 × 1.9 | 119 | 4 hinges | counts and thrusts published |
| TDRS, first generation | 2,268 kg | 13.4 × 17.4 × 2.0 | 105 | 6 hinges | sized for the body |
| Wideband Global SATCOM | 5,987 kg | 6.0 × 41.0 × 5.7 | 182 | 14 hinges | sized for the body |
| Advanced EHF | 6,168 kg | 9.4 × 29.9 × 5.2 | 181 | 12 hinges | sized for the body |
| Mobile User Objective System | 6,740 kg | 22.1 × 27.4 × 7.9 | 199 | 12 hinges | sized for the body |
| Milstar | 4,536 kg | 15.8 × 35.4 × 2.4 | 158 | 10 hinges | sized for the body |
| SBIRS (geosynchronous) | 4,500 kg | 6.7 × 14.9 × 6.1 | 155 | 6 hinges | sized for the body |
| Defense Support Program | 2,386 kg | 6.7 × 6.7 × 10.0 | 68 | spins | none: spin-stabilised |
| Skynet 5 | 4,700 kg | 5.2 × 32.9 × 6.0 | 157 | 10 hinges | sized for the body |
| Luch-5 | 1,148 kg | 10.0 × 11.1 × 2.6 | 135 | 8 hinges | sized for the body |
| Landsat 7 | 2,200 kg | 4.3 × 11.5 × 3.9 | 137 | 5 hinges | counts and thrusts published |
| Sentinel-3 | 1,250 kg | 2.2 × 9.5 × 3.7 | 148 | 4 hinges | counts and thrusts published |
| ICESat-2 | 1,580 kg | 2.5 × 10.0 × 3.8 | 148 | 5 hinges | counts and thrusts published |
| GPM Core Observatory | 3,850 kg | 4.3 × 11.6 × 4.5 | 139 | 10 hinges | sized for the body |
| SWOT | 2,200 kg | 10.2 × 14.9 × 5.0 | 154 | 8 hinges | counts and thrusts published |
| Fermi | 4,303 kg | 2.2 × 15.0 × 2.9 | 124 | 8 hinges | sized for the body |
| NuSTAR | 350 kg | 11.2 × 4.1 × 1.2 | 129 | 4 hinges | sized for the body |
| TESS | 362 kg | 1.2 × 3.9 × 1.6 | 111 | 6 hinges | counts and thrusts published |
| XMM-Newton | 3,800 kg | 10.0 × 16.0 × 4.2 | 127 | 8 hinges | sized for the body |
| RADARSAT Constellation | 1,400 kg | 6.8 × 1.7 × 1.9 | 203 | fixed array | sized for the body |
| ALOS-2 | 2,120 kg | 9.9 × 16.5 × 3.7 | 132 | 8 hinges | counts and thrusts published |

The masses are the sources' own, at launch, dry or in orbit as each gave it.
Where a source gave an overall span, length or height, the model is built to
it and a test holds it there (24 families). Where a source gave no size at
all (Fengyun-4, Elektro-L, GLONASS-K, the Quasi-Zenith satellites, Luch-5)
the whole shape is representative and the panel says so. Instrument
layouts and antenna sizes are representative throughout. The instruments,
antennas and wings are simple shapes, 3 to 23 to a family. GOES-N is laid out
from its own data book. Every other family has its body built out, which is
where the rest of the parts counted here are: as a
[bus with its equipment inside](#a-bus-for-every-plain-body), or, for the two
spinning drums and XMM-Newton, as a
[drum or a ring](#two-drums-more-and-a-ring).

**Folding wings.** A wing is a yoke and a row of rigid panels on a
Sun-tracking drive, hinged like a concertina
([`models/familyBuilders.ts`](../src/frontend/features/satellites/models/familyBuilders.ts)).
Stowed, it lies flat against the body's side. On deployment the yoke swings
out over the first three tenths, the panels open together up to nine tenths,
and the drive then turns the wing to the Sun. The panels are weighed by area,
4 kg for each square metre, a representative figure (MetOp's published 255 kg
array is used for MetOp); the rest of the published mass is shared among the
other parts by volume. Opening the wings of a Wideband Global SATCOM
satellite raises its inertia about the flight axis more than threefold.

## Stations

| | Parts | Drives | Draw calls | Triangles | Published size and mass |
|---|---|---|---|---|---|
| International Space Station | 856 | 32 | 149 | 93,348 | 109 m by 73 m, 419,725 kg |
| Mir, 1996 to 2001 | 172 | 11 | 32 | 17,112 | 19 by 31 by 27.5 m, 129,700 kg |
| Tiangong | 145 | 12 | 27 | 16,720 | modules of 16.6 and 17.9 m, wings spanning over 55 m; 90,000 kg with a Shenzhou and a Tianzhou docked |

Everything that moves rigidly together is joined into one mesh for each
surface, so a station costs tens of draw calls, not hundreds
([`models/drawPlan.ts`](../src/frontend/features/satellites/models/drawPlan.ts)).

- **ISS.** Every pressurised module, and the truss as an open hexagonal
  lattice in its eleven segments and Z1, with the tanks, pumps, switching
  units and gyros each segment carries, the transporter's rails on the
  forward face and the mobile base on them. Eight wings turn on two alpha
  joints, drawn with their race rings, twelve bearings and two drives, and on
  a beta gimbal each at the outboard end of its equipment assembly; a blanket
  is 82 pleated panels, and the eight roll-out arrays stand in front. Each heat
  rejection radiator is three units of eight hinged panels on scissor beams,
  turned edge-on to the Sun. Canadarm2 (17.6 m), Dextre, the European arm
  (11.3 m) and the Japanese arm (10 m) are jointed, at their published
  lengths. The craft docked are the six of 21 December 2026: the Crew-13
  Dragon on Harmony's space-facing port, a Cygnus XL, Soyuz MS-29 and
  Progress 95, 96 and 97. Each is a separate object at a named port, so
  another line-up can be attached
  ([`models/stations/iss.ts`](../src/frontend/features/satellites/models/stations/iss.ts));
  the mass follows the craft attached. The truss segments' published lengths
  add up to 102 m, where NASA gives 94 m for the truss as built and 109 m for
  the station end to end. The model keeps the published 109 m, so the long
  spacer segment is drawn 6.2 m long where 8.5 m is published. Member sizes
  and bay counts of the lattice, and where each box sits in its bay, are
  representative. Its inertia comes out at 1.5, 1.0 and 1.2 times NASA's
  flight simulation check case on the three axes; that case is an idealised
  400,000 kg station.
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

**Size as it stands.** NASA's 109 m is across the truss and its wings, 73 m is
the length of a pair of wings tip to tip, and 67 m is the line of modules end
to end, which the model reaches with a craft on the forward port. Those are three different measures, not the sides
of one box. The panel's **Size now** row is the box round the model as its
arrays and radiators stand at that moment, along its own axes: 59 by 109 by
73 m with the December 2026 craft and every drive at rest.

**Three levels of detail.** A model that names a plain stand-in is drawn as
the stand-in while the sphere round it is under 80 pixels in radius on screen,
as itself from there, and with its parts marked as fine detail from 320
pixels. Each step back comes a little lower (60 and 260 pixels), so a model on
the line does not flicker
([`satelliteModelLayer.ts`](../src/frontend/features/satellites/satelliteModelLayer.ts)).
The ISS's stand-in is 28 parts and 1,836 triangles. Its fine detail is 149
parts and about a tenth of its triangles: the alpha joints' bearings, the
arms' collars and cameras, hoses, coolant lines, guide wires and the
radiators' scissor beams. Mass, inertia and areas always come from the full
model. The panel's **Drawn as** row says which level is on screen.

**Looks.** A model can be drawn from something other than its parts. The
panel's **Look** list holds the ways a spacecraft can be drawn, the model
built from parts first; the choice is kept in the browser
([`models/spacecraftLooks.ts`](../src/frontend/features/satellites/models/spacecraftLooks.ts)).
Every spacecraft has that one look for now, so the list is off. A second look
is a glTF file in the body frame, in metres, with a node at each joint and a
table that says which drive turns which node
([`models/importedMesh.ts`](../src/frontend/features/satellites/models/importedMesh.ts)).
It changes the drawing alone: mass, inertia, areas, hardware and every joint
angle come from the model built from parts in either look, and a test flies
the station under both and compares its attitude, momentum and joint angles to
the last bit. The model built from parts is drawn while a file loads, if it
cannot be used, and while arrays that the file has no joints for are part way
out. The plain stand-in is the same for every look.

**Radiators behind the truss.** A radiator held edge-on to the Sun has two
answers half a turn apart. The drive takes the one within a quarter turn of
the radiator's rest position, and within 20° of a quarter turn it rewinds
through rest instead of flipping at once
([`models/assembly.ts`](../src/frontend/features/satellites/models/assembly.ts)).
Before this, a radiator behind the truss swung forward through it for half of
all Sun directions.

No NASA or other third-party 3D file is used. NASA's 3D resources list a
high-resolution ISS model as a 35.5 MB Lightwave archive, free to use under
NASA's media guidelines with NASA credited. It was not opened here. A model
of that kind would carry surface detail further than boxes, cylinders and
trusses can. It would also be a 35 MB binary to convert, register under the
distribution policy and ship, and its arrays would need joints added before
they could track the Sun, which the parts built in code have from the start.

## Satellites built down to their inside

Code: [`models/kit.ts`](../src/frontend/features/satellites/models/kit.ts),
[`models/detailed/`](../src/frontend/features/satellites/models/detailed/).

A model of this kind has a hull of closure panels over a structure, and inside
it the tanks, wheels, batteries, boxes and pipes as parts of their own. Each
part belongs to a subsystem and has a mass, so the model carries a mass budget.
The panels are marked as skin: the panel's **Open the hull** switch leaves
them off. What is inside casts no shadow of its own on the flow or the
sunlight.

**What is drawn is what acts.** A thruster is a bell, a chamber and a valve
drawn back along its jet from the exit of its nozzle, and it comes with a
fitting: that exit point, the way the jet leaves, the thrust and the specific
impulse. A reaction wheel is a housing drawn about its spin axis, with a
fitting that gives its place and that axis. The control physics takes a
model's fittings as its thrusters and its wheel axes
([`control/controlHardware.ts`](../src/frontend/features/satellites/control/controlHardware.ts)),
so a plume leaves the nozzle that fired and the torque a thruster gives comes
from where it sits.

| | Parts | Drives | Draw calls | Triangles | Thrusters | Wheels |
|---|---|---|---|---|---|---|
| GOES-R series | 346 | 7 | 28 | 16,280 | 31 | 6 |
| Hubble Space Telescope | 263 | 1 | 19 | 14,148 | none | 4 |
| GOES-N series | 220 | 3 | 25 | 13,312 | 13 | 4 |
| TDRS (Boeing 601) | 241 | 10 | 26 | 12,656 | 13 | 1 gimballed, 1 spare |

- **GOES-R series** (GOES-16 to GOES-19). Body axes as in the GOES-R Series
  Data Book: +X east, +Y south, +Z to the Earth. Published and modelled: 6.13 m
  from the engine to the top of the instruments and 2,857 kg dry; one wing of
  five panels of 1.357 by 3.923 m on the south side, with the Sun-pointing
  platform on its yoke; one hydrazine tank of 1,705 litres on the centre line,
  two oxidiser tanks of 657 litres 0.768 m either side and two helium tanks;
  one 450 N engine on the base, two 22 N bipropellant and eight 22 N hydrazine
  thrusters, sixteen 90 mN thrusters (eight on the north panel, four each on
  the east and west) and four arcjets on the north panel; six reaction wheels
  at the base in two clusters of three; the instrument platform of 1.88 by
  2.18 m and 145 kg with the imager, the lightning mapper, three star tracker
  heads and two inertial units; mirror-tiled radiator panels north and south;
  the 8.5 m magnetometer boom on the east side; the antenna wing on the west.
  Representative: the bus's width and depth (2.5 by 2.3 m), where the tanks
  stand along its length, where the 22 N thrusters sit and every cant angle,
  the wheels' size and cant, each instrument's shape, the surface colours, and
  the 40 electronics boxes that stand for the "more than 70" published. The
  centre of mass comes out 0.34 m toward the wing, where 0.32 m is published
  for the deployed spacecraft.

  | Subsystem | kg |
  |---|---|
  | Structure (core of 181 kg published) | 470 |
  | Propulsion, dry | 175 |
  | Attitude control | 115 |
  | Power | 395 |
  | Thermal | 95 |
  | Payload (platform of 145 kg published) | 800 |
  | Communications | 190 |
  | Data handling and other electronics | 617 |
  | Dry total (published) | 2,857 |

  The split between subsystems is representative; only the total, the
  platform and the core structure are published.

- **Hubble Space Telescope.** Body axes as Hubble's own: +X along the line of
  sight (V1), +Y along the wings' masts (V2), +Z to one high-gain antenna
  (V3). Published and modelled: the four sections, 13.02 m from the aft
  bulkhead to the rim of the light shield (aft shroud 3.5 m long and 4.27 m
  across, equipment section 1.56 m, forward shell 3.96 m and 3.08 m, light
  shield 4.0 m and 3.05 m) and 11,110 kg at launch; the 2.4 m primary mirror
  of 818 kg with its 0.6 m hole, held in a titanium main ring 2.9 m across
  and 544 kg; the 0.3 m secondary 4.907 m in front of it on a truss of 48
  tubes; the main, central and secondary baffles; the focal plane structure
  of 2.1 by 3.04 m behind the ring with four instruments of 0.9 by 0.9 by
  2.2 m from the focus aft, and three fine guidance sensors of 220 kg and
  one camera round it; twelve bays round the equipment section with what
  each holds (computer in bay 1, six batteries in bays 2 and 3, power control
  in 4, communications in 5, mechanism control in 7, pointing electronics in
  8, instrument data handling in 10, and a trunnion bay between 4 and 5 and
  between 10 and 1); **four reaction wheels of 59 cm and 45 kg, two each in
  bays 6 and 9, each spinning about a line out through its bay's door and
  leaning 20° fore or aft**; four magnetic torquer bars of 2.5 m and 45 kg
  round the forward shell; three rate sensor units and three star trackers
  on the −V3 side of the aft shroud; nine more equipment bays on the forward
  shell; two wings of 7.1 by 2.6 m and 290 kg in four panels each; two 1.3 m
  dishes on masts; the aperture door open at 105°. It has no thrusters and no
  propellant, as published, so its fittings list wheels only: it turns on
  them and sheds their momentum through the torquer bars. With one wheel
  lost, the other three still reach every direction. Representative: which
  way round the bays are numbered, the size and place of each box, where in
  their bays the wheels sit, the order of the instruments round the axis and
  the masses of three of them, the mast lengths, the radiators on the aft
  shroud and the handrails. The main baffle is drawn 2.6 m across, not the
  published 2.7 m, to sit inside the truss.

  | Subsystem | kg |
  |---|---|
  | Structure: shells, equipment section, frames, doors | 3,400 |
  | Propulsion | none |
  | Pointing: wheels, torquer bars, guidance sensors, gyros, trackers | 1,200 |
  | Power: wings, batteries, power control | 1,250 |
  | Thermal: radiators, cooler | 120 |
  | Telescope and instruments (mirror 818 kg, main ring 544 kg, two instruments published) | 4,170 |
  | Communications | 250 |
  | Data handling and other electronics | 720 |
  | Total at launch (published) | 11,110 |

  The split is representative. Check: with the wings a quarter turn from
  where the model rests them, its moments of inertia are 36,606, 85,254 and
  91,715 kg·m² about V1, V2 and V3. The mass properties report that followed
  the 2002 servicing mission gives 37,058, 86,955 and 93,524 kg·m²
  ([Clapp 2007, NTRS 20070032890](https://ntrs.nasa.gov/citations/20070032890)).
  The shells' wall thicknesses, which are not published, were set to bring
  the model within 2 % of each; before that it was 8 to 9 % high across the
  line of sight.

- **GOES-N series** (GOES-13, 14 and 15). Body axes as the simulator flies a
  geostationary satellite: +X east, +Y south, +Z to the Earth. The GOES N
  Data Book has +X west and +Y north; its figures are turned half a turn
  about Z. Published and modelled: 1,545.7 kg dry; 2.9 m deep, 9.1 m from the
  Imager's port to the tip of the magnetometer boom, and 8.4 m from the tip
  of the solar array to the far radiator, of which 6.0 m is array; a box of
  panels on corner posts with a cruciform and a thrust tube; radiator panels
  north and south under mirror tiles; four spherical tanks of 367.8 litres,
  two of fuel and two of oxidiser, and two helium tanks of 42.6 litres; one
  490 N engine at the aft centre and twelve 9.25 N thrusters at the corner
  posts the propulsion schematic names for them, four firing north, four
  aft, two east and two west; four reaction wheels of 75 N·m·s and 0.2 N·m
  outside the aft corners; the optical bench on the Earth-facing panel with
  the Imager and the Sounder (apertures of 31.1 cm), three star trackers
  and the inertial unit; one wing on the south side, a yoke panel of 2.311
  by 1.832 m and a main panel of 2.705 by 3.868 m, the yoke swinging out a
  quarter turn and the main panel opening half a turn; the solar X-ray
  imager on a platform on the yoke; the battery in three packs aft of the
  bus; the 8.5 m boom with two sensors 0.8 m apart; the antennas on the
  Earth-facing panel and the omni antenna on two tubes aft. Representative:
  the bus's north-south width (2.4 m: the 8.4 m less the 6.0 m of array) and
  how the published 4.2 m of length is shared between engine, box and
  instruments; where the tanks stand and which are fuel; each thruster's
  height on its post; the wheels' cant; the instruments' shapes; the way the
  boom leans (aft and north, at the angle that gives the 9.1 m); the boxes.

  **No thruster fires south or toward the Earth**, where the wing and the
  instruments are. So the east and west thrusters turn the satellite about Z
  as a couple, but about its other two axes any thruster torque comes with a
  push. Taking a knock of 120 N·m·s about one of those axes back off the
  wheels costs 30 to 55 g of propellant and changes the speed by 3.5 to
  6 cm/s; about Z it changes it by under 3 mm/s.

  | Subsystem | kg |
  |---|---|
  | Structure | 300 |
  | Propulsion, dry | 130 |
  | Attitude control | 90 |
  | Power | 215 |
  | Thermal | 70 |
  | Payload | 420 |
  | Communications | 110 |
  | Data handling and other electronics | 210.7 |
  | Dry total (published) | 1,545.7 |

  The split between subsystems is representative; only the total is
  published.

- **TDRS** (TDRS-8 to 13, described from the third generation, TDRS-K, L and
  M). Body axes as in NASA's commissioning paper: +X east, +Y south, +Z to
  the Earth. Published and modelled: a bus that is a 2.5 m cube, 13.6 m
  across its two single-access antennas and 21 m across its wings; two 4.6 m
  mesh dishes on booms east and west, each a Cassegrain with its feed at the
  hub and an electronics compartment behind it; the multiple-access array on
  the Earth-facing side, 32 elements that receive and 15 that transmit; a
  1.8 m dish to the ground station; an omni antenna on a mast toward the
  Earth and one on the far side; a wing north and a wing south of three
  panels each, with cells on the outermost panel and a third of the middle
  one; two fuel, two oxidiser and two helium tanks; a 490 N engine, shut
  down on station, and twelve 10 N thrusters, four at the corners of the
  north face, four at the corners of the zenith face and two each on the
  east and west faces near the centre of mass, under plume shields; a
  two-axis gimballed momentum wheel with a second in reserve; inertial
  units, Earth and Sun sensors; one battery; a bus module with the
  propulsion and a payload module with shelves and heat pipes. Much less is
  published for this satellite than for the GOES. Representative: every
  exact place; the tanks' size, taken from GOES-N on the same bus; the wings'
  breadth; the booms; how the 47 elements are set out; which faces are
  radiators; the wheel's size and place; the boxes; and the dry mass of
  1,770 kg, which is the launch mass less the propellant as news reports
  give them.

  The control physics has one store for the wheel: what it can take up about
  any axis (10 N·m·s, estimated) at 0.1 N·m. The wheel's standing momentum
  along the pitch axis is not modelled, nor the solar array offsets the
  satellite sheds roll and yaw momentum with; thrusters do all the unloading
  here. As on GOES-N, no thruster fires south or toward the Earth.

  | Subsystem | kg |
  |---|---|
  | Structure | 390 |
  | Propulsion, dry | 135 |
  | Attitude control | 70 |
  | Power | 260 |
  | Thermal | 80 |
  | Payload: antennas and their electronics | 600 |
  | Communications | 85 |
  | Data handling and other electronics | 150 |
  | Dry total (derived) | 1,770 |

  Nothing in this table is published.

### A bus for every plain body

Code: [`models/bus.ts`](../src/frontend/features/satellites/models/bus.ts).

The four satellites above are laid out from their own published drawings and
tables. For most of the others no such layout was found, and their bodies
were one box or one cylinder each. Those bodies are now built as a bus by one
shared builder: 52 models, which is every three-axis satellite in the
catalogue with a plain body but for the private constellations (the two
Starlinks, OneWeb, Iridium and the stand-in for commercial geostationary
satellites). The three spinning drums and XMM-Newton, whose first part is its
telescope tube, are built out in ways of their own
([below](#two-drums-more-and-a-ring)).

**None of it is the spacecraft's own layout.** It is how a three-axis
satellite is usually put together, scaled to the body the model had, and the
panel's note on each model says so. What a source gave for the spacecraft is
kept exactly:

- **Size.** The bus fills the box the body filled and nothing stands out of
  it, so every published length still holds to the millimetre. The four long
  corners are cut back by 9 % of the body's width (6 cm at least, 20 cm at
  most), and the thrusters and star trackers sit in the cuts. A round body keeps its round skin, and its
  thrusters stand in the corners of the box round it. The launch adapter ring
  is in a recess at the foot of the stack; where another part of the model
  stands on that face, the deck is flush and no ring is drawn.
- **Mass.** The bus weighs what the box weighed, and every other part weighs
  what it did.
- **Steering hardware.** The wheels are as many as the hardware table lists
  (six for Landsat 8 and Chandra, four for the rest) and spin about the axes
  the control physics already used. The thrusters fire at the thrust and
  specific impulse the table gives.

What the builder draws:

- **Frame and skin.** Two decks, four corner posts, a shelf over the
  propulsion bay and one under it, shear webs, and shelves for equipment.
  Over them eight closure panels: the two that face along Y are radiators in
  mirror tiles, the other two and the four cut corners are blanket. A round
  body has one tube of skin. **Open the hull** leaves the skin off.
- **Stack.** The bus is stacked along Z, or along the body's longest axis
  where that is a quarter longer. The propulsion bay, with the wheels on the
  shelf over it, sits at the middle of the stack where there is room for
  equipment both over and under it; in a short body it stands on the lower
  deck.
- **Tanks.** A body with an apogee engine carries fuel and oxidiser in four
  tanks round a thrust tube, with two helium tanks; any other carries
  hydrazine in one tank on the centre line. The propellant is what the
  model's mass includes: the figure its mass basis names (Sentinel-1's 154 kg,
  Envisat's 319 kg), or half a launch mass with an apogee engine and a tenth
  without, or none for a dry mass. The tanks are drawn large enough for that
  at nine tenths full, and for no less than 30 % of the mass with an engine
  or 8 % without. Fuel and oxidiser take equal volumes, so the oxidiser tanks
  are the heavier by 1,440 to 880.
- **Wheels.** One in each quarter of the equipment bay's floor, each a housing
  about its spin axis on a bracket. A fifth and sixth hang under that floor.
- **Boxes.** Shelves of electronics boxes over and under the tanks, named for
  what the satellite is for, with each subsystem's boxes shared between the
  two ends of the stack. Batteries stand round a single tank, or take two
  places on a shelf.
- **Thrusters.** Twelve: one at each of the body's eight corners firing along
  +X or -X, and four firing along +Z or -Z. Fired in pairs they turn the body
  about any axis without pushing it. None fires along Y, where the solar
  arrays are. The two GPS designs also carry their four larger thrusters,
  drawn on the aft side, which push them forward.
- **Star trackers.** Two small heads looking out of two cut corners, away
  from the Earth.

**Mass by subsystem.** The bus's dry mass is shared as below, and its
propellant is added to the propulsion. These shares are representative of a
three-axis satellite with its solar arrays and instruments left out, which
the models carry as parts of their own.

| Subsystem | Share of the bus's dry mass |
|---|---|
| Structure | 24 % |
| Propulsion, dry | 7 % |
| Attitude control | 7 % |
| Power, without the arrays | 16 % |
| Thermal | 5 % |
| Payload electronics | 20 % |
| Communications | 8 % |
| Data handling and other electronics | 13 % |

**What changed in the physics.**

- *Thruster arms.* The twelve thrusters used to be set at the middle of the
  faces of the box round everything fixed to the body, antennas included.
  They now fire from the body's own corners.
- *Balance.* For 49 of the 52 the centre of mass is within 3 % of the body's
  length of where the plain box had it. NavIC, Fermi and TESS are too short
  for the propulsion bay to sit at the middle and move by 7 to 11 %.
- *Inertia.* It stays within 25 % of the plain body's for all but two. Full
  tanks at the middle of a long body bring its mass in: Meteosat Third
  Generation, half of whose launch mass is taken as propellant, loses 29 %
  about one axis. GRACE Follow-On gains 28 % about one, its boxes standing
  toward the corners of a flat body. Swarm, with 99 kg of its 468 kg in one
  tank, loses 21 %.
- *Areas.* A fitted-out design family presents the flow the area its plain
  body did to within 3 %. The first set's areas changed more, because they
  are now measured by their shadow: see [Spacecraft](#spacecraft).

**Cost.** A model with a bus has 104 to 224 parts and 4,800 to 8,600
triangles, in 14 to 32 draw calls. The plain model each was built from is
kept as the stand-in that is drawn while the satellite is small on screen.

### Two drums more and a ring

Code: [`models/drum.ts`](../src/frontend/features/satellites/models/drum.ts),
[`models/ringModule.ts`](../src/frontend/features/satellites/models/ringModule.ts).

Four government satellites have bodies a bus does not fit. They are built
out on the same terms: a usual or representative layout, said so in the
panel, that fills exactly the cylinder the plain body filled and weighs what
it weighed, with the plain model kept as the stand-in.

**Spinning drums** (Fengyun-2, the Defense Support Program, Meteosat Second
Generation). The solid cylinder becomes:

- a skin of solar cells the size of the drum, which **Open the hull** leaves
  off, between two end decks;
- a central tube and an equipment platform across the middle, braced by
  eight struts;
- four hydrazine tanks through the platform, close round the tube, with room
  for 8 % of the spacecraft's mass at nine tenths full. Propellant worth 5 %
  of the mass is weighed in them, which is what the hardware table takes
  where nothing is published;
- sixteen electronics boxes, eight on each face of the platform, and for the
  two weather satellites a radiometer telescope in the tube;
- two Sun sensors and two Earth sensors at the rim, and two nutation dampers;
- six thrusters: two firing out through the rim at the platform and two
  along the spin axis at each end.

Every box, tank and sensor has its like opposite it across the axis, with the
same mass. So the centre of mass stays on the spin axis and the axis stays a
principal axis of inertia: a test holds both products of inertia with the
axis under a millionth of the transverse moment. The dry mass is shared by
the table above; with no thermal part drawn, that share is carried in the
structure. A spinner has no reaction wheels and the control physics gives it
no steering, so the thrusters are drawn and weighed and fire nothing.

What changed in the physics: the mass now sits out by the rim, so each drum
turns 16 to 17 % harder about its spin axis and 2 to 8 % more easily across
it. Meteosat Second Generation now spins about its axis of greatest inertia
(1.23 times the transverse or more), as a spinner has to in order to stay
steady; as solid cylinders it fell 1 % short of that. The drag area is within
0.3 % of the plain drum's. The sunlit area is unchanged for Fengyun-2 and the Defense
Support Program and 10.7 % lower for Meteosat Second Generation, which used
to be a plain sum: seen end on, its antenna stack and nozzle are in front of
the drum and are now counted once. A drum has 64 to 68 parts and about 3,900
triangles, in 11 or 12 draw calls.

**XMM-Newton.** Its telescope's light passes through its service module, so
the module is a ring round the light path:

- a blanket the size of the module, which **Open the hull** leaves off, two
  ring decks, a wall round the light path and eight longerons;
- three mirror modules of nested shells in the light path, a third of a turn
  apart, on a support platform. ESA's factsheet gives three modules of 58
  nested mirrors and 500 kg each, and each is weighed at that; a module is
  drawn as three shells;
- four hydrazine tanks on the diagonals of the ring, for a tenth of the
  3,800 kg at launch (380 kg);
- four reaction wheels on the aft deck, spinning about the axes the control
  physics gives four wheels;
- twelve electronics boxes in the forward half, each with its like opposite
  it, joined by heat pipes;
- twelve thrusters at the rim, set as a bus's are (eight along X, four along
  Z, none along Y) and rated by the hardware table;
- two star trackers on the forward deck inside the sunshield, looking the way
  the telescope looks.

Nothing else in the ring is XMM-Newton's own layout. To hold the mirrors, the
plain model now states the module's mass instead of sharing the 3,800 kg by
volume: 2,580 kg, which is the three mirror modules, the hydrazine and 700 kg
of structure and systems (the last two representative). That moves the whole
spacecraft's centre of mass 1.3 m toward the module, in the stand-in as in the
full model. Between the two, the centre of mass differs by 10 cm and the
moments across the line of sight by under 2 %. About the line of sight the
full model turns 22 % more easily: the mirrors are 1,500 kg inside the light
path's radius, where the solid cylinder spread them over the module's 2 m.
Drag and sunlit areas move by under 0.4 %. The model has 127 parts and 7,000
triangles in 24 draw calls.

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
| Hubble | 4 reaction wheels of 0.82 N·m and nominally 250 N·m·s, in equipment bays 6 and 9, 20° off the plane across the line of sight; 4 magnetic torquer bars of 3,500 A·m²; no thrusters; 90° in about 15 minutes | nothing: the wheels spin about the axes the model draws them on |
| Chandra | 6 wheels of 67.8 N·m·s and 0.14 N·m; thrusters of 1.16 N | that there are twelve thrusters; their positions; propellant |
| GPS IIF | 12 thrusters of 4.5 N and 4 of 22.2 N; 145 kg of hydrazine | wheels and torquers; thruster positions |
| GPS III | thrusters of 22 N and 0.9 N; masses | how many of each thruster; wheels; propellant left on station |
| Galileo | 8 thrusters of 1 N | wheels, torquers, propellant |
| GOES-R | 6 reaction wheels of up to 75 N·m·s at the base in two clusters (another NASA paper gives 160); a 450 N engine, ten 22 N thrusters, sixteen of 90 mN on the north, east and west panels, four arcjets of 225 mN on the north; masses | wheel torque (0.4 N·m) and cant; where the 22 N thrusters sit and every cant angle; specific impulses but the arcjets'; propellant left on station; the push east of 0.35 N |
| GOES-N | 4 reaction wheels of 75 N·m·s and 0.2 N·m outside the aft corners; a 490 N engine and twelve 9.25 N thrusters named by corner post (four fire north, four aft, two east, two west); no magnetic torquers; 1,545.7 kg dry | wheel cant; the height of each thruster on its post; specific impulses; propellant left on station (250 kg) |
| TDRS | a two-axis gimballed momentum wheel with a spare; a 490 N engine and twelve 10 N thrusters by face; momentum shed by array offsets and thrusters | what the wheel can take up (10 N·m·s) and its torque (0.1 N·m); thruster places and specific impulses; propellant left on station (150 kg) |
| Suomi NPP, Sentinel-2, Landsat 8 | wheel, torquer and thruster counts, thruster sizes, propellant for the last two | wheel momentum and torque; torquer moments; thruster positions |
| Meteosat Third Generation, Landsat 7, Sentinel-3, SWOT, TESS, ALOS-2 | the number of reaction wheels; thruster counts and thrusts, except for ALOS-2; propellant for Landsat 7 and Sentinel-3 | wheel momentum and torque, sized to turn the body at half a degree a second; torquer moments; thruster positions |
| INSAT-3D, NavIC, ICESat-2 | thruster counts and thrusts | the wheels, sized the same way; thruster positions; propellant |
| Every other steered model | nothing | wheels and thrusters sized to its inertia |

Where a model's body is built as a [bus](#a-bus-for-every-plain-body), the
thrusters in this table fire from the nozzles drawn in its corners and the
wheels spin where they are drawn. Those places are a usual layout, so
"thruster positions" stays in the estimated column.

Galileo, Suomi NPP, Sentinel-2 and Landsat 8 carry eight thrusters, canted so
that every turn has a couple. Twelve uncanted positions are modelled here to
the same end.

**Deployment.** The ISS and Tiangong fold their wing masts, and the 33 design
families with solar wings fold them panel by panel. The slider holds them part-way;
**Run the deployment** opens them over ten minutes of the simulation's clock
while the control system holds the spacecraft. The momentum of the moving
masts and panels themselves is left out.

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
| Hubble turning 90° | 17 minutes at the published 6° a minute, on wheels of the published torque; about 15 minutes published |
| Hubble's moments of inertia | within 2 % of its mass properties report about each axis |
| ISS knocked with 8,700 N·m·s | gyros take it up within four minutes; the lean returns it to the gravity gradient in three orbits, no propellant |
| ISS gyros past four fifths full | Zvezda's thrusters bring them to a fifth for 3 to 4 kg of propellant |
| Published spans, lengths and heights of the design families | 24 families are built to them |
| A folded wing | every part within 0.25 m of the body's side; the reach grows all through the deployment |
| A geostationary satellite opening both wings in ten minutes | attitude held within 0.01° on its wheels, no propellant, angular momentum kept |
| Every steered model, ten minutes on its own hardware | all 64 hold their steering law within 0.05° |

## Limits

- Mean elements have no short-period terms: positions are good to 10 or 20 km
  in low orbit, not to SGP4's accuracy, and far from a precision orbit.
- The element set's frame (TEME of date) is treated as J2000; the difference,
  precession since 2000, is about 0.4°.
- Solar activity is one of three fixed levels, not the day's measured indices.
- Drag and sunlight areas are orbit averages. Parts shade one another only in
  the models built from assemblies, there is no lift, and `C_D` is a constant
  2.2 (2.1 for the laser-ranging spheres).
- The inside of the three spinning drums and of XMM-Newton's service module
  is likewise a usual layout, not the spacecraft's own; only the mirror
  modules' number and mass are published.
- The inside of 52 satellites is a usual layout scaled to the body, not the
  spacecraft's own: the frame, the tanks, the wheels' and thrusters' places,
  the boxes and each subsystem's share of the mass. Only GOES-R, GOES-N,
  Hubble and TDRS are laid out from their own published drawings.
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
- The government list is hand-built from pages read on one day, through a
  reader that returns a page's text. It names programmes, not single
  satellites, so a satellite sold or handed over since keeps its programme's
  owner. No bulk register of owners was used.
- The catalogue names in the table's patterns follow two listings of the
  catalogue; a name CelesTrak spells another way is not recognized and stays
  hidden until the switch is on.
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
  model in `models/spacecraftCatalog.ts`, `models/governmentFamilies.ts` and
  `models/stations/`, retrieved 2026-12-25 and 2026-12-26.
- Owners and operators: the page listed beside each programme in
  `fleet/governmentPrograms.ts`, retrieved 2026-12-26.
- Control hardware: the pages listed beside each spacecraft in
  `control/controlHardware.ts`, retrieved 2026-12-26.
- Wie, *Space Vehicle Dynamics and Control* (momentum management of a space
  station by its gravity-gradient torque); Sidi, *Spacecraft Dynamics and
  Control* (wheel layouts, the cross-product law for magnetic unloading).
