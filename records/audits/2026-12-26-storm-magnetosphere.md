---
title: The magnetosphere in the storm of May 2024
date: 2026-12-26
target: d6904db
status: final
---

# The magnetosphere in the storm of May 2024

The app had Earth's own field alone, which is the same on every day. This record compares it with the field that includes the currents around Earth, driven by the solar wind of that storm. The pictures are drawn from this change's own field, line and proton code with a separate renderer. They are not screenshots.

![Three views from the side. Earth's own field alone is symmetrical. On a quiet day the solar wind presses in the day side and draws out a tail. In the storm the day side is pressed in to 6 Earth radii and closed lines crowd the night side](2026-12-26-storm-magnetosphere-evidence/field-lines-before-after.png)

Left, IGRF-14 alone, as in the space weather change before this one. Middle, May 10, 2024 at 12:00 UTC with 1 nPa of wind pressure. Right, May 11 at 02:00 UTC with 59 nPa. Lines on the day side with both ends on Earth reach 9.0 Earth radii in the middle and 6.0 on the right.

## The storm that drives it

![Four charts over May 10 to 12, 2024. Wind pressure jumps from 2 to over 50 nPa on the evening of May 10 and peaks at 103 the next morning. The north to south field swings to minus 47 nT. The ring current index falls to minus 423. The sunward edge of the magnetosphere moves from 11 to under 6 Earth radii](2026-12-26-storm-magnetosphere-evidence/storm-timeline.png)

Pressure and field are five-minute means of what NASA's Wind spacecraft measured. The lower two are computed from them. The dashed lines mark the moments of the pictures on this page.

## How the parts connect

```mermaid
flowchart LR
  W["Solar wind measured by<br/>NASA's Wind spacecraft"] --> H["Storm history:<br/>six currents and the<br/>ring current index"]
  H --> T5["TS05 currents<br/>May 10 to 12, 2024"]
  K["Kp since 1957"] --> T8["T89c currents<br/>every other date"]
  I["IGRF-14,<br/>Earth's own field"] --> F(["Total field"])
  T5 --> F
  T8 --> F
  F --> L["Field lines<br/>in the app"]
  F --> P["Proton job on<br/>graphics cards"]
  F -.-> S["Satellites"]
  P -.-> M["Exposure maps<br/>in the app"]
```

Dashed arrows are not built yet.

## Where solar protons could get in, a first look

![Two world maps for 30 MeV protons at 500 km. On the quiet day the open areas stay near the poles, almost outside the space station's orbit. At the storm's peak they reach down over Canada, the northern United States and the ocean south of Australia, inside that orbit](2026-12-26-storm-magnetosphere-evidence/solar-proton-access.jpg)

Orange marks where 30 MeV protons can reach a satellite 500 km up, and the pale line is where half of the open sky lets them in. Along an orbit tilted like the space station's, the area inside that line covers 1% of the way on the quiet day and 10% at the storm's peak. These are two coarse maps made on a CPU with [`compute/proton_access`](../../compute/proton_access/README.md): 2.5° by 10°, 24 directions. The full job has not run yet. The map underneath is NASA's Blue Marble.

Each point asks one question of every direction. The proton is followed backward, from the satellite outward:

```mermaid
flowchart LR
  A["Launch from the satellite<br/>with the charge reversed"] --> B{"Where does it end?"}
  B -->|"leaves the magnetosphere"| C["Open: such a proton<br/>can arrive"]
  B -->|"meets the air at 20 km"| D["Shielded"]
  B -->|"still going round after<br/>600 Earth radii"| D
```

## Checks

| Check | Result |
| --- | --- |
| T89c against the value published with geopack | Same to 10⁻¹³ nT |
| TS05 against the published value of the compiled original | Within 10⁻⁶ nT on each component |
| Dipole tilt | −0.533564, published −0.533563 |
| Computed ring current index against hourly SYM-H, May 10 and 11 | Correlation 0.967, lowest hour −409 nT. The published lowest Dst is −406 |
| Currents at geostationary height, May 11, 01:30 UTC | Up to 307 nT, on Earth's own 101 nT |
| Currents at 550 km, the same moment | Up to 467 nT, 2% of Earth's own field |

[Measured values](2026-12-26-storm-magnetosphere-evidence/results.json). The published field values are also fixed in `stormField.test.ts`.

## Known misses

- Spacecraft placed the edge of the magnetosphere at 5.1 to 5.2 Earth radii at its closest on May 10. This model gives 6.1 to 6.3 at that time, because its edge follows pressure alone.
- TS05 was fitted to storms weaker than this one.
- The factor on the ring current was set with this storm, so the match of its lowest hour is not a test. The correlation is.

## Not checked

- Nothing here was seen in a desktop browser. The repository's browser tests switch the lines on, change storms and switch them off in Chromium, on software rendering.
- Frame time was not measured on a graphics card. Lines are traced in a worker, in about 0.3 seconds for each five-minute step of the storm.
- No satellite reads this field yet.
