# Spacecraft impact physics

One model of what small particles do to a spacecraft, shared by every craft in
the sim: where meteoroids and debris hit, whether each hit beats the shield
there, what it leaves in the layers, how the cabin then leaks and how the craft
is pushed. Code: [`src/frontend/features/spacecraft-physics/`](../src/frontend/features/spacecraft-physics/).

It is a library with tests. **Nothing in the app's page calls it yet.**

## Plugging in a spacecraft

A craft hands over a `Hull`: compartments (what a hole empties or damages),
shields (layers), zones (one side of one compartment under one shield) and wall
surfaces. Everything after that is shared.

| Craft | File | How |
|---|---|---|
| Any 3D model of the satellites feature | `craft/modelHull.ts` | `hullFromModel(model, rules)`: a rule names a module's parts and the shield on each side |
| International Space Station | `craft/internationalSpaceStation.ts` | 19 rules, plus one for each visiting craft docked |
| Drover Heavy | `craft/droverHeavy.ts` | cylinders, domes and discs at the design's stations |

```ts
const hull = issHull();
const risk = assessHull(hull, lowEarthOrbitThreat(ISS_ORBIT));       // how often, by zone
const strike = new Range(hull).fireAt([14.6, 6, 0], particle);       // one chosen hit
const strikes = campaign(hull, threat, seen, rates, { years: 10 });  // random years, repeatable by seed
const condition = new SpacecraftCondition(hull);                     // damage, leaks, hatches, reserve time
condition.take(strike);
```

`assessHull` takes 10 to 20 seconds for a whole craft, so a page should run it in a worker.

## The equations

Diameters and thicknesses in cm, speed in km/s, density in g/cm³, yield stress σ in ksi, θ from the normal.

| Step | Equation | Source |
|---|---|---|
| Whipple shield, V cos θ ≥ 7 | `dc = 3.918 tw^⅔ S^⅓ (σ/70)^⅓ ρp^-⅓ ρb^-1/9 (V cos θ)^-⅔` | Christiansen 1993; NASA/TM-2009-214789 |
| Whipple shield, V cos θ ≤ 3 | `dc = [(tw (σ/40)^½ + tb) / (0.6 cos^(5/3)θ ρp^½ V^⅔)]^(18/19)` | the same |
| Stuffed shield, fast | `dc = 0.6 (tw ρw)^⅓ ρp^-⅓ V^-⅓ cos^-½θ S^⅔ (σ/40)^(1/6)` | Christiansen and others 1995 |
| Stuffed shield, slow | `dc = 2.35 V^-⅔ cos^(-4/3)θ ρp^-½ [tw (σ/40)^½ + 0.37 mb]` | the same |
| Single wall | `P = 5.24 d^(19/18) HB^-¼ (ρp/ρt)^½ (V cos θ/C)^⅔`, fails when `t < 2.2 P` | Cour-Palais; NASA JSC-64399 |
| Bumper hole | `D = d (0.45 V (t/d)^⅔ + 0.9)` | Maiden and others 1963 |
| Push | `J = β m V`, `β = 0.179 V + 0.895` scaled by size | Walker and others 2013 |
| Meteoroids | flux by mass, near-Earth focusing, SSP 30425 speeds | Grün and others 1985 |
| Debris | 1990 engineering model, `v = 2 v_orbit cos α` | Kessler 1989, Anderson 1991 |
| Leak | choked flow, `p = p0 exp(-t/τ)` | gas dynamics |

"Beaten" follows NASA's rule for the station: the last wall is holed or throws off spall.

## How it was checked

- **NASA's own evaluation of these equations** (NTRS 20090032052), three cases each for the station's stuffed and plain shields: within 5 %. This checks the code, not nature.
- **The published rating** of the NASA and Japanese shields, 1.3 cm at 7 km/s: 1.33 cm here. Columbus: 1.42 cm against a tested 1.5.
- **NASA's 1997 assessment**: 0.55 chance of no penetration of the station in ten years, 0.60 for the Russian segment. Here 0.60 and 0.65 without visiting craft. The 1997 station, shields and debris model were different, so this only shows the right size.
- **The 2018 Soyuz hole**, about 2 mm: 1.7 mmHg an hour here; 0.8 rising to about 4 was reported.
- Rates against exact answers for a ball; random strikes against the rates.

## What is assumed, and what is wrong with it

- **Steel particles do more.** In gun tests, steel spheres beat the stuffed shield at 0.71 cm where the equation says 0.95, and the plain one at 0.32 cm where it says 0.59. Debris is taken as aluminium throughout, so steel debris is underrated.
- **The hole in the pressure wall is an assumed size**: the thin-plate law applied to the wall. NASA's relation for it could not be read. Every leak rate and reserve time rests on this. Cracking, and a wall tearing open, are not modelled.
- **Slow hits**: at 3 km/s the stuffed equation gives 0.96 cm for Columbus where tests gave 1.35.
- **Which shield is where.** NASA publishes the layups and says heavier shields face front and sides. The side-by-side map, the space-facing side, Poisk, Rassvet, Prichal, Nauka, BEAM and all visiting craft are filled with the nearest published shield. Each shield carries a `note` saying so.
- **Zvezda** has one zone's shield all over. The shields added in orbit are left out, so its risk is overstated.
- **Debris counts** come from a 1990 model grown 38 years. NASA's ORDEM is a program this code cannot run; `tabulatedPopulation` takes its output.
- **Meteoroids** come evenly from the sky, without showers. In deep space their speeds are those seen from the Earth. NASA's MEM 3 is the tool for a real cruise.
- **Speeds above about 8 km/s** are past the gun tests, for every shield.
- **Drover Heavy** has design layers, none tested. Its crew hulls are steel, for which the single-wall equation was not fitted, with recalled properties. Its engines, tube links, tank end domes, service section and mass properties are not in the hull.
- Volumes of most station modules are estimated so that they add up to the published 1,005 m³.
- Equipment inside a module is not damaged, and air flows freely between open modules.
