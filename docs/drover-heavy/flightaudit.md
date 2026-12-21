# Drover Heavy dispatch cross-check

The staged configuration carries **16 people including both pilots** and **20 t useful cargo**. The model shows one ascent, leaving the crew base on Mars. Neither lander has clearance for a mission. Authorized return and useful delivery remain **zero**. `heavy_flight.report()["dispatch"]` controls the inspector.

Run from `backend` with the review dependencies installed.

```sh
python -m shipyard.heavy_dispatch
python -m pytest -q tests/test_heavy_dispatch.py
```

The review bundle saves the same output as `dispatch.json`. The checks reuse the flight integrator's states and the built solids. They independently recover the cutoff conic, invert the rocket equation, allocate terminal thrust and check possible shield recontact. All numerical margins below are engineering estimates.

## Retained sleeves and release

The [transport protection](impact.md) adds 16.122 t of carrier hardware and 0.403 t of wiring for both berths. Its mass remains aboard after separation. Repeating the 500 km unassisted transfer without this increment isolates **8.63 t of additional hydrogen demand**. The sleeves stay in orbit and do not add mass to either atmospheric entry.

The viewer shows a centered translation. A first-order sensitivity assumes 0.10 m/s initial relative speed, similar in scale to the [ISS separation study, page 72](https://ntrs.nasa.gov/api/citations/20160014851/downloads/20160014851.pdf). Drover's pushers, guides and capture hardware lack dynamic qualification. For each departure the other lander remains attached and the carrier holds 43.54 t hydrogen. This is a reference mass condition. The unassisted combined transfer misses that reserve.

| Ideal release check | Crew | Freight |
|---|---:|---:|
| Radius margin to the 5.50 m corridor | 77 mm | 239 mm |
| Time for the rear plane to clear the guides | 97.9 s | 61.3 s |
| Push impulse from reduced mass | 8.95 kN s | 5.71 kN s |
| Constant lateral drift consuming the full margin | 0.79 mm/s | 3.90 mm/s |
| Wet center offset from docking axis | 13 mm | 194 mm |
| Initial tilt rate from an axial push through ring center | 0.009°/s | 0.211°/s |

The drift budget assumes zero initial offset, tilt or flex. The separate tilt estimate applies the push impulse about the liquid-adjusted mass center using the full inertia tensor. A third sensitivity holds the sleeve inertially fixed at 45° to local vertical. Over the ideal coast, differential gravity alone contributes about 0.45 m and 0.16 m transverse displacement in this example. This approximation uses `0.75 n² D t²`, with orbital mean motion `n` and axial distance `D` between the two mass centers. The three checks isolate effects. A coupled trajectory with attitude, recoil, slosh and alignment tolerances remains open.

Eight of the sixteen transverse freight jet axes hit the inner sleeve within the 1.5 m free-flight plume check, the nearest at 1.21 m. Crew transverse axes intersect at about 2.88 m. These are centerline checks only. Inhibit jets until clear, balance the pusher loads, verify the departure attitude and demonstrate guided coast and recapture. Do not infer safe egress from the axial mesh sweep.

## Carried return

The ascent tanks hold 34.435 t oxygen and 9.565 t methane on the descent. The carried case takes no surface propellant credit. The reserve calculation charges 1.5% trapped, 150 m/s diversion and 65 m/s for main-engine proximity maneuvers at a derated 300 s specific impulse. The final nitrogen pulses have their own mass budget. At fixed trajectory, required load equals dry mass including occupants times `(R−1)/(1−0.015R)`, where `R` includes diversion and proximity maneuvers. Changing fill alters the trajectory. The sensitivity runs reintegrate it.

| Rendezvous | Paired shutdown margin | Ascent through docking | Common launch window |
|---|---:|---:|---:|
| 200 km | ~3.8 t | ~4.1 h | ~73 s |
| 500 km selected | ~3.2 t | ~4.9 h | ~38 s |

The modeled cutoff position and velocity define the remaining ballistic coast. Allow up to one complete revolution 30 km below target, a two-impulse transfer and one hour of final approach within eight hours. The window is the overlap of nominal and fault launch phases, converted to seconds with the carrier angular speed. The screen omits planetary spin, out-of-plane corrections, delayed failures and navigation dispersions. It assumes a timed launch. Cryogenic retention remains open. A hypothetical 0.01% loss per day in both liquids leaves about 42.83 t after the crew transfer and about 2.9 t beyond faulted climb reserves.

With actual residual propellant the 500 km approach mass is about 15.8 t. A 0.5 m/s approach and equal braking pulse cost about 25 kg nitrogen out of 52 kg accessible, retaining 20% of the charge. Balancing both moments at this mass gives roughly 465 N in either axial direction and 34 s combined firing time. Attitude corrections share that supply. Carrier-facing jets require an inhibit zone and passive final capture because exhaust can strike the carrier.

## Depot alternative

Neither station has been supplied or verified. Before descent, `depot_check` requires two independent tank banks, power sources and transfer trains. Each must have a surveyed route including worst landing miss, tested reach, verified cold connections and signed-off supply data for both liquids. Enter each species separately as a `Supply` within a `Station`. The check takes the smallest of measured stock minus uncertainty, reserved stock and withdrawable stock. It rejects invalid, stale, unreachable or shared provisions. The example in the tests uses synthetic records.

The sizing assumptions are measurements at most six hours old, 95% transfer yield and a 10% contingency held at each station. Each station requires at least **39.872 t oxygen and 11.076 t methane** for the full return fill. The combined **101.895 t** requires at least six 20 t deliveries before tankage, cooling and transfer equipment. The freight manifest contains no such depot. Sequential transfers, setup and a complete late switchover must fit eight hours on separate surface power and support. No future production is counted.

## Entry and mass sensitivity

An intact decelerator released along the flight path experiences much more drag than a vehicle in its wake. The local model uses constant density and drag coefficient, with distance `ln(1+kvt)/k` for quadratic drag `a = −kv²`. It gives no initial gap and omits vehicle recoil. Holding off recontact for three seconds requires an implausible axial impulse equivalent to about 324–374 m/s for crew and 189–202 m/s for freight at the reference atmosphere.

The split alternative first clears 2.20 m or 1.80 m axially and then drives the halves 6 m each to opposite sides. Equal axial and lateral velocity increments per half are about 31–34 m/s for crew and 23–25 m/s for freight. The ideal kinetic energy scale is 6–7 MJ and 2.6–2.9 MJ respectively. These are instantaneous impulses. Actuator mass and stroke, separation timing, asymmetric loads, wake interaction, tumbling, thermal protection and plume clearance remain unresolved. Static path clearance alone cannot release either mission.

A separate mass trial scales the single 3,762 kg, 16.4 m entry decelerator from [NASA's deployable decelerator study, Table 2 and section II.B](https://ntrs.nasa.gov/api/citations/20190033960/downloads/20190033960.pdf) by projected area. This gives 8.74 t and 6.77 t versus the model's 6.14 t and 4.81 t. The NASA concept has different attachment and deployment hardware. This is a sensitivity, with both entry and discarded masses adjusted.

Removing all 20 t useful freight still leaves about 33.5 t excess on the unassisted combined transfer. A separate trial keeps every article and all hardware but fills only 33 t ascent, 17.5 t crew descent and 12 t freight descent. It saves 37.5 t. The resulting hydrogen shortfall against reserve is about **8.3 t nominal and 30.8 t with a carrier engine out**. The thin-atmosphere faulted landings have only hundreds of kilograms above reserve. Near the parked reserve, crew weight is about 197 kN against a four-motor minimum of 224 kN. Three-motor combinations can trim statically even with a failed motor. Restart and transition control are unverified. This trial does not change the baseline loads or dispatch decision.
