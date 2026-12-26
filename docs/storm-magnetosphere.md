# The magnetosphere in a storm

Open **Space weather** and switch on **Field lines in the solar wind**. The lines follow Earth's own field plus the currents that the solar wind drives around it. On a quiet day they reach about 9 Earth radii toward the Sun. On May 11, 2024 they are pressed in to about 6, and the night side is drawn out into a tail.

[Pictures and diagrams](../records/audits/2026-12-26-storm-magnetosphere.md) compare a quiet hour with that storm and show how the parts connect. Earth's own field is described in [space weather and Earth's magnetic field](space-weather-and-magnetic-field.md).

## What drives it

| Dates | Model of the currents | Driven by |
| --- | --- | --- |
| May 10, 2024 00:55 UTC to May 12, 2024 12:20 UTC | TS05 (Tsyganenko and Sitnov, 2005) | Solar wind measured by NASA's Wind spacecraft, averaged to five minutes |
| Every other date | T89c (Tsyganenko, 1989) | Kp from the storm record |

T89c has seven levels, and the top one holds every storm from Kp 6− up. TS05 has no such ceiling, but it needs the solar wind and its history over the hours before, which the record since 1957 does not hold. Teal lines have both ends on Earth. Amber lines leave for the solar wind.

## Using the field

[`stormField.ts`](../src/frontend/features/geomagnetism/stormField.ts) adds the currents to IGRF-14 and answers in Earth-fixed axes.

```ts
const { stormField } = await import('../geomagnetism/stormField');
const wind = await loadStormWind(signal);            // 11 kB, May 2024
const measured = wind.at(unixMs);                    // undefined outside the storm
const now = stormField(igrf14, julianDateTdb, unixMs, measured ? { wind: measured.drivers } : { kp });
now.field(positionEcefKm, out);                      // nT
```

| Call | Time | Where it holds |
| --- | ---: | --- |
| TS05 | about 15 µs | Sunward of 15 Earth radii down the tail, inside the magnetopause |
| T89c | about 0.5 µs | Within about 70 Earth radii |

- `solar(x, y, z, out)` does the same in GSM axes and Earth radii: x toward the Sun, and the dipole in the x-z plane.
- `inside(x, y, z)` tells whether a GSM point is inside the magnetopause. Beyond it the solar wind has its own field, which is not modeled.
- At geostationary height the currents reach three times Earth's own field on the night side at the peak of this storm, so IGRF alone is wrong there. In low orbit they add up to 2%.

## The equations

**Currents.** Both models are sums of current systems with fitted shapes: the magnetopause, the tail, the ring current and, in TS05, the field-aligned currents and a partial ring current. In TS05 each is fed by the wind and decays at its own rate:

```text
dW/dt = r [ (n/5)^λ (V/400)^β (B_south/5)^γ − W ]        r = 0.39, 0.70, 0.031, 0.58, 1.15, 0.88 per hour
```

with density n in protons/cm³, speed V in km/s and southward field B_south in nT.

**Magnetopause.** It shrinks with the ram pressure P in nPa as (P/2)^−0.153, from 10.2 Earth radii on the Sun line at 2 nPa.

**Ring current.** TS05 also takes the Dst index. Kyoto's Dst may not be redistributed, so the app computes its own from the wind with [O'Brien and McPherron (2000)](https://doi.org/10.1029/1998JA000437):

```text
dDst*/dt = −4.4 (E − 0.49) − Dst*/τ       for E = V B_south > 0.49 mV/m
τ = 2.4 exp[9.74 / (4.69 + E)] hours      Dst = 1.5 Dst* + 7.26 √P − 11
```

The factor 1.5 is not from the paper. It is set so that this storm's lowest hour is the published −406 nT.

**Lines.** They start at one Earth radius, at eight magnetic local times and eight magnetic latitudes in each hemisphere, and follow the field with Bogacki and Shampine's 3(2) Runge-Kutta pair. A line that crosses the magnetopause or passes 25 Earth radii is open.

## Checks

| Check | Result |
| --- | --- |
| T89c against the value published with Tsyganenko's own code | Same to 13 digits |
| TS05 against the value published for his compiled code | Within 10⁻⁶ nT |
| Dipole tilt and GSM axes against published values | Within 10⁻⁶ and 10⁻⁵ |
| Field without magnetic charge | T89c: exact to rounding. TS05: up to 1.8% of the field per Earth radius near Earth, from its fitted ring and field-aligned currents |
| Computed Dst against hourly SYM-H, May 10 and 11 | Correlation 0.97 |

[`stormField.test.ts`](../src/frontend/features/geomagnetism/stormField.test.ts) and [`solarWind.test.ts`](../src/frontend/features/spaceWeather/solarWind.test.ts) keep these in place. The comparison with SYM-H was made once, because that index may not be shipped.

## Limits

- **The real magnetopause came closer.** Spacecraft put it at 5.1 to 5.2 Earth radii on May 10, 2024. TS05 gives about 6.2, because its boundary follows the pressure and ignores how the southward field erodes it.
- **The storm is outside the fit.** TS05 was fitted to 37 storms between 1996 and 2000, all weaker than this one.
- **It has no waves or substorms.** Both models give an average field for the given wind. They do not show the tail snapping back.
- **Behind Earth, TS05 stops at 15 radii.** Lines fade from 14 on.
- **Only this storm has measured wind.** Every other date uses Kp.

## Adding a storm

[`build_storm_wind.py`](../scripts/build_storm_wind.py) packs any solar wind file in the form the BATS-R-US model reads:

```bash
python3 scripts/build_storm_wind.py IMF_wind_propagated.dat solar-wind-2024-05          # write
python3 scripts/build_storm_wind.py IMF_wind_propagated.dat solar-wind-2024-05 --check  # compare
```

A step without data repeats the one before, and a file with more than 5% of them is refused. Then load the new file in `loadStormWind`, and update the hashes in `ci/public-asset-allowlist.json` and `docs/data/distribution-files.json`. Credits are in [NOTICE](../NOTICE.md).

## Where solar protons get in

[`compute/proton_access`](../compute/proton_access/README.md) uses the same field to find where protons from a solar flare can reach a satellite during the storm. It runs on NVIDIA cards, outside the app and its build.
