---
title: The magnetosphere in the storm of May 2024
date: 2026-12-26
target: d6904db
status: final
---

# The magnetosphere in the storm of May 2024

The app had Earth's own field alone, which is the same on every day. This record compares it with the field that includes the currents around Earth, driven by the solar wind of that storm. The picture is drawn from the app's own field and line code with a separate renderer. It is not a screenshot.

![Three views from the side. Earth's own field alone is symmetrical. On a quiet day the solar wind presses in the day side and draws out a tail. In the storm the day side is pressed in to 6 Earth radii and closed lines crowd the night side](2026-12-26-storm-magnetosphere-evidence/field-lines-before-after.png)

Left, IGRF-14 alone, as in the space weather change before this one. Middle, May 10, 2024 at 12:00 UTC with 1 nPa of wind pressure. Right, May 11 at 02:00 UTC with 59 nPa. Lines on the day side with both ends on Earth reach 9.0 Earth radii in the middle and 6.0 on the right.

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
