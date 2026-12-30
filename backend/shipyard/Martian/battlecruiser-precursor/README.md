# Pavonis and Acheron

These Martian battlecruisers predate [Hyperion](../battlecruiser-heavy-v3/README.md)
by 20 years. Both measure **455 m** from exhaust rims to bow, 108 m shorter
than Hyperion. Pavonis has four drives in an X around the keel. Acheron has
six, in a triangle on each side. The swept wings span 140 m and meet the hull
along their full roots, clear of the drive struts. The main hull deepens from
48 m amidships to 84 m between the drives at the same beam, measured before
external fittings.

Choose **Wings** and then **Both wings** for a dorsal view. Switch ships to
compare them from the same angle.

[![Pavonis seen from above with the bow to the right](views/wing-plan.jpg)](index.html#span)

## Pavonis

Two fixed rails run in channels under the bow armor. The muzzles sit
more than 12 m behind the nose. Each wing has three rotary point-defense
cannons on each face and a [recessed bank of four launchers](views/launchers.jpg)
facing the bow. Armor protects the bow, magazines and mounting points.
Between them, open frames expose cable runs, pipe couplings and machinery.

![Pavonis with swept wings and recessed rails](views/quarter.jpg)

[3D explorer](index.html) · [Cutaway](index.html#section) · [Rail recesses](views/rails.jpg) · [Stern](views/stern.jpg) · [Pavonis GLB](pavonis.glb)

## Acheron

[![Two packs of four tubes over an equipment deck](views/bow-detail.jpg)](index.html#acheron/sensors)

The bow splits into a 100 m wide upper jaw and a shorter, narrower lower one.
Two packs of four missile tubes open between them, each pack with one loading
bay, above a deck of sensors and optics. Eight small single guns stand on the
bow, four above and four below.

Three twin railgun turrets stand on the centerline. Each gun runs between two
swept rails, and the ammunition bay behind has blow-off panels. The second
dorsal turret sits 16 m higher than the first, centered on the flat top of the
armored shoulder and 62.1 m aft. See the [dorsal view](views/ascraeus-plan.jpg)
and the [forward turret](views/ascraeus-ports.jpg).

![Acheron with a raised dorsal battery, split bow and swept wings](views/ascraeus.jpg)

Her plates have the size, pattern and paint of Hyperion's.
Red orange courses held by dark straps run along the corners of the keel, both
halves of the bow, the rim of the superstructure and the casings of the four
corner engines. Above the wings the keel's course is narrower, because the
superstructure stands on the rest of that corner. The gray plates are about 30 cm thick
and build up to a second or third layer over the magazines, the bow and the
engine struts. No fastener shows.

The rest is light hull: a thin outer skin and shield layers over the pressure
wall, crossed by ribs, cable trays, hatches and radiators. It lines the wing
roots, the walls under the superstructure and the gap between the jaws.

The front edge of each [wing](views/wings.jpg) carries telescopes, flat radio
arrays and [two small guns](views/acheron-edge.jpg). Three sets of radios of different kinds sit
in different places, so one hit cannot silence all three.

Four radiator wings fill the gaps between the engines on each side of the
[stern](views/acheron-stern.jpg), each joined to both of its neighbors. They
reach 221 m from tip to tip.
[Eighteen maneuvering thruster packs](views/acheron-thrusters.jpg) ring the
engines, twelve ahead of the radiator wings and six behind them, so no
exhaust lands on the ship.

[3D explorer](index.html#acheron) · [Cutaway](index.html#acheron/section) · [Dorsal battery](views/battery.jpg) · [Thrusters](index.html#acheron/thrusters) · [Ventral turret](index.html#acheron/ventral) · [Acheron GLB](ascraeus.glb)

## Fly either ship

Run `npm run dev:full` from the repository root. Open the
[Martian fleet](http://127.0.0.1:5173/?flight=fleet) to search, or launch
[Pavonis](http://127.0.0.1:5173/?flight=pavonis) or
[Acheron](http://127.0.0.1:5173/?flight=acheron) directly. Choose **0.38 g**
to start a burn and **Aft view** to see the drives.
**Switch ship** opens the fleet while you fly. Selecting a different hull
starts a fresh Mars orbit. **End flight** returns to the full list.

![Acheron in flight with the ship selector open](views/fleet.jpg)

[Pavonis over Mars at 0.38 g](views/flight.jpg)

The two flight pictures show the earlier hulls.

### Flight assumptions

All six of Acheron's drives light up in flight. The simulation still flies her
on her earlier four-engine figures: mass, thrust and steering arms do not yet
reflect the six engines, the wider bow or the new thruster packs.
Her steering exhaust does come from the modeled packs, 18 around the drives
and four on the bow.

The flight model uses the hull length and nozzle positions from the shipyard.
Other ratings are fictional estimates. Pavonis scales Hyperion’s dry mass and
CO₂ capacity by (455/563)³, with 20% less thrust and reactor power per
tonne of dry mass. Acheron retains the same plant and tankage as Pavonis.
Acheron's earlier armor and turrets added an estimated 20% to dry mass and inertia,
with unchanged balance.

| Ship | Dry mass | CO₂ propellant | Crew | Command limit |
| --- | ---: | ---: | ---: | ---: |
| Pavonis | 142,519 t | 85,600 t | 1,224 | 12 g |
| Acheron | 171,023 t | 85,600 t | 1,224 | 10 g |

Both ships use CO₂ collected from the Martian atmosphere as reaction mass.
Their four tanks follow Hyperion’s design at a smaller scale. Each tank is
about 51.72 m long with a radius of 11.48 m. The model assumes an effective
loading of 1,000 kg/m³. Choose **Refill** next to **CO₂ propellant** to top up all
four tanks without resetting the orbit. The fusion reactors use deuterium
extracted from water. The model omits reactor fuel use.

The fleet’s fictional [10× propellant economy](../battlecruiser-heavy-v3/README.md#propellant-use)
applies to both the main drives and steering jets. At 0.38 g with full
tanks and crew, the main drives draw about 2.66 kg/s on Pavonis and
2.99 kg/s on Acheron. Power and cooling calculations use the physical
jet speed of 32,000 km/s.

Boarding, the Kite hangar and the firing range are exclusive to Hyperion.

## Inspect the ships

Choose a ship under **3D cutaways** in the fleet list. During flight,
**3D explorer** opens the exterior and **Cutaway** goes straight to the
interior. Each link opens a new tab. For offline use, open [index.html](index.html)
in a WebGL 2 browser. Drag to orbit, scroll or pinch to zoom, and select
an assembly to identify it.

### Explore a cutaway

Open [Pavonis](index.html#section) or [Acheron](index.html#acheron/section).
**Longitudinal** starts on the centerline. Move the slider toward port or
starboard to cut through the drive casings and wings. It reaches 76 m on
Acheron, through her outer engines. Switch ships at the
top to compare them at the same slice.

![Longitudinal section of Pavonis from the reactor to the bow rails](views/section.jpg)

**Transverse** looks aft from the bow. Move the slider along the hull in
0.5 m steps or choose **Plant**, **Tankage**, **Crew decks** or **Operations**
to jump to a compartment. **Reset** restores the centerline in the
longitudinal view or the crew deck in the transverse view.

![Transverse section of Pavonis showing cabins, twin lifts and wing magazines](views/transverse.jpg)

The 28 pressure decks sit perpendicular to the thrust axis, spaced 3.5 m
apart. The six quarters decks start 256 m from the stern. Each has 16
twelve-person cabins and two six-person cabins, giving 204 berths per deck.
The quarters positions and the tanks behind the four corner drives match the
flight model. The
remaining compartment layouts are design estimates.

### Inspect the exterior

Choose **Wings** and then **Launch bay** on Pavonis or **Wing edge** on Acheron.
Choose **Bow → Underbow** for the [wiring and service rack](views/underbow.jpg),
or **Stern → Aft hull** for the hull [between the drives](views/aft-hull.jpg).
On Acheron, **Thrusters** comes next.

From **Rail bays** on Pavonis, choose **Gun close-up** and **Open gun ports**.
The shutters slide clear of the [fixed rails](views/ports.jpg). Use
**Close gun ports**, **Reset** or switch ships to close them. Acheron's guns
fire through open slots: choose **Battery** and then **Gun close-up**.

On Pavonis, **Compare Hyperion** aligns the exhaust rims at the same scale.

![Pavonis and Hyperion at the same scale](views/comparison.jpg)

The GLBs store the exterior assemblies, material colors and armor UVs in
metres with the bow along +Y. The viewer adds the interiors, procedural
plating, lights and shadows. In the source model, +Z points toward the
bow and Z = 0 runs through the nozzle rims. The builder scales the original
463 longitudinal units to 455 m while keeping the drive spacing fixed.

## Regenerate and check

Run these commands from the repository root. Build the comparison before
the page so it embeds the current image.

```sh
npm ci
npx playwright install chromium
cd backend/shipyard/Martian/battlecruiser-precursor
node compare.mjs
node build.mjs
node --test export.test.mjs
node profiles.mjs
node previews.mjs
```

The last two commands render the flight cards and shipyard views and check
offline navigation and part selection. The flight screenshots come from
the running simulation.
