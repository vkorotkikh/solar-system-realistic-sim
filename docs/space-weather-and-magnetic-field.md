# Space weather and Earth's magnetic field

Open **Space weather** in the control panel to replay a measured geomagnetic storm or draw the strength of Earth's magnetic field. A third switch draws [field lines in the solar wind](storm-magnetosphere.md). Each downloads on first use. None changes the Sun, the solar wind or any orbit yet. Other features can read the same data through the two modules described here.

[Before and after pictures](../records/audits/2026-12-26-space-weather-and-igrf-14.md) show the field against a centered dipole and two storms against a fixed activity level.

## What you see

| Reading | Meaning |
| --- | --- |
| **Kp**, 0 to 9 in thirds | Planetary storm index of each three-hour interval, UTC. From 5− up it is a storm on [NOAA's G scale](https://www.spaceweather.gov/noaa-scales-explanation). |
| **ap**, 0 to 400 | The same interval on a linear scale. **Ap** is its mean over the UTC day. |
| **Solar radio flux** | Observed flux at 10.7 cm in solar flux units (sfu, 10⁻²² W m⁻² Hz⁻¹), a stand-in for the ultraviolet light that heats the upper atmosphere. |
| **Field strength** | Magnitude of the IGRF-14 field 415 km above WGS84, about the height of the space station. |

The weak area over South America is the South Atlantic Anomaly. It is where low satellites meet the most trapped radiation.

## Using the storm record

[`timeline.ts`](../src/frontend/features/spaceWeather/timeline.ts) answers for any simulation date in Julian days TDB.

```ts
const timeline = await loadTimeline(signal);  // once: 247 KiB
const now = timeline.at(julianDateTdb);       // the same object until the next three-hour interval
```

| Field | Unit | Definition |
| --- | --- | --- |
| `source` | | `measured`, or `typical` outside the record |
| `f107` | sfu | Observed flux of the **previous** UTC day |
| `f107A` | sfu | Mean observed flux over 81 days centered on this day |
| `ap` | | Daily mean of ap for this UTC day |
| `kp`, `ap3h` | | This three-hour interval |
| `apHistory` | | Seven values: `ap`, then ap now, 3, 6 and 9 hours ago, then the means of 12 to 33 and 36 to 57 hours ago |

These are the inputs of the [NRLMSISE-00](https://doi.org/10.1029/2002JA009430) atmosphere, under its own names. `f107`, `f107A` and `ap` alone run it with one storm level a day. `apHistory` is its storm-time input and needs switch 9 set to −1. The model expects observed flux, not flux adjusted to 1 AU.

## Using the field

[`igrf.ts`](../src/frontend/features/geomagnetism/igrf.ts) evaluates the field at a position and date.

```ts
const { igrf14 } = await import('../geomagnetism/igrf14');  // 42 kB, its own chunk
const field = mainField(igrf14, julianDateTdb);             // about 6 µs, reuse it for a time step
field.field(positionEcefKm, out);                           // nT, about 0.8 µs
```

- Position and result use Earth-fixed axes: +X at Greenwich, +Y at 90° E, +Z north. Rotate an inertial position into them and the result back out with the same matrix.
- Earth's mesh uses other axes. ECEF (x, y, z) is mesh (z, x, y).
- The optional third argument cuts the series at a lower degree. Degree 8 takes half the time.
- `covered` is false outside 1900 to 2030. The nearest covered year is used there.

## The field model

IGRF-14 is the international standard for the field made in Earth's core. It is a potential, B = −∇V, with

```text
V(r, θ, φ) = a Σ (a/r)ⁿ⁺¹ Σ [gₙᵐ cos mφ + hₙᵐ sin mφ] Pₙᵐ(cos θ)     n = 1 … 13,  m = 0 … n,  a = 6371.2 km
```

The coefficients are linear in time between five-year columns, and from 2025 to 2030 they follow the predicted change. The code sums Cartesian components with P/cosᵐ(latitude), so nothing diverges at the poles.

The evaluator agrees with NOAA's calculator to the last digit it prints, 0.05 nT, at 57,960 points for January 2010, and with IAGA's own Python code within 0.2 nT from 1957 to 2029. The remaining error is the model's. It leaves out:

- **Currents in space.** They add tens of nT on a quiet day and hundreds in a storm. That is 1 to 2% in low orbit. At geostationary height the main field is only about 100 nT, so IGRF alone is not enough there in a storm. [`stormField.ts`](storm-magnetosphere.md) adds them.
- **Magnetized rock**, typically up to a few hundred nT at the ground and a few nT in low orbit.

## The storm record

`public/data/space-weather.bin` holds 25,269 days from October 1, 1957 to December 6, 2026: eight Kp values and one flux value a day, ten bytes in all. ap follows from Kp by the published table, so it is not stored.

- **Kp** comes from GFZ Potsdam. All 202,152 values match GFZ's own file. Values from November 2026 on are preliminary.
- **Flux** comes from Penticton, Canada. On 60 days without a measurement CelesTrak interpolated it. The description file lists them.
- **Flares can spoil a flux value.** The published value for March 7, 2011 is 939 sfu between days near 130. Seventeen days stand at least 1.6 times above their neighbors. They are kept as published, so a drag calculation may want to cap `f107` against `f107A`.
- The first three days have no complete history before them, so their history and mean mix in estimates.

### After the record ends

The app opens on today's date, which is after the last measured day. There, and before October 1957, `source` is `typical` and no storm is invented. The estimate joins the last measured level to past solar cycles:

```text
x(t) = C(t) + [x̄ − C(t₀)] exp(−|t − t₀| / 500 days)
```

C(t) is the mean of 81-day averages at the same phase of every 4,018-day cycle on record, and x̄ is the mean of the 81 days nearest the end t₀. Cutting the record at 222 dates since 1990 and predicting the daily flux gave these average misses:

| Days after the cut | This estimate | Holding the last 81-day mean | Mean of the record |
| ---: | ---: | ---: | ---: |
| 7 | 16 sfu | 15 | 41 |
| 90 | 20 | 18 | 41 |
| 365 | 23 | 26 | 41 |
| 1,460 | 25 | 61 | 41 |
| 3,650 | 26 | 32 | 41 |

It is a stand-in, not a forecast. The panel says **No measurements for this date** and leaves the chart empty.

### Bringing the record up to date

Download one file, then run the packer. It accepts GFZ's [`Kp_ap_Ap_SN_F107_since_1932.txt`](https://kp.gfz.de/en/data) or CelesTrak's [`SW-All.txt`](https://celestrak.org/SpaceData/), and refuses gaps or an ap that does not follow from Kp.

```bash
python3 scripts/build_space_weather.py SW-All.txt --through 2026-12-06
```

Then update the hashes and sizes in `ci/public-asset-allowlist.json` and `docs/data/distribution-files.json`, and the source description in `docs/data/distribution-sources.json`. The shipped file keeps to the noncommercial scope of the [distribution policy](distribution-policy.md). Credits are in [NOTICE](../NOTICE.md).

## Limits

- Kp is one number for the whole planet every three hours. It cannot place a storm in longitude or time it to minutes.
- The record holds no flare or energetic proton data, and solar wind only for [May 10 to 12, 2024](storm-magnetosphere.md).
- The shell shows strength, not direction, and is hidden from a camera below 415 km.
