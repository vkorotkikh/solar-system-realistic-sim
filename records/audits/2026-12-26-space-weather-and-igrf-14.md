---
title: Measured storms and the IGRF-14 field
date: 2026-12-26
target: a9509b3
status: final
---

# Measured storms and the IGRF-14 field

The app had one storm setting at a time, chosen by hand in an open branch, and a centered dipole for Earth's field in another. This record compares both with what replaces them. The pictures are drawn from the app's own field code, data, map and colors with a separate renderer. They are not screenshots.

## Earth's field

![Two globes with the same color scale: a dipole with even bands, and IGRF-14 with a bright weak area over South America](2026-12-26-space-weather-and-igrf-14-evidence/field-before-after.jpg)

Left, the degree 1 dipole of the open magnetosphere branch (commit `1a66eed`). Right, IGRF-14 to degree 13. At 415 km the dipole is nowhere below 24,500 nT. The real minimum is 18,850 nT, near 23° S 60° W.

## Two storms

![Kp every three hours in February 2022 and May 2024, against a fixed level of Kp 3](2026-12-26-space-weather-and-igrf-14-evidence/storms-before-after.png)

The dashed line is the moderate setting of the open satellite branch, Ap 15. The bars are the packed record.

## Checks

| Check | Result |
| --- | --- |
| Field against NOAA's calculator, 57,960 points in January 2010, three components | Largest difference 0.050 nT, the rounding of the reference |
| Field against IAGA's `ppigrf`, 15 places on 6 dates from 1957 to 2029 | Largest difference 0.15 nT |
| Kp against GFZ's file, as republished by `datasets/kp-index` | 202,152 values, none different |
| Flux against GFZ's live file, November 27 to December 6, 2026 | 10 days, none different |
| Flux against two older CelesTrak files, through June 30, 2026 | None different |
| Flux estimate outside the record, 222 held-out cuts since 1990 | Mean miss 16 sfu after a week, 26 after ten years |

[Measured values](2026-12-26-space-weather-and-igrf-14-evidence/results.json). Three-hour Kp and daily values for February 3 and 4, 2022 and May 10 and 11, 2024 are also fixed in `timeline.test.ts`, and a sample of both field references in `igrf.test.ts`.

The Kp comparison has one known exception, which is why the record stops on December 6. On December 7, 2026 the CelesTrak file and GFZ's later file differ in two preliminary intervals.

## Not checked

- Nothing here was seen in a desktop browser. The repository's browser tests run the section, the storm jump and the shell in Chromium, on software rendering.
- Frame time was not measured on a graphics card. The shell costs about 10 ms once in Node, when it is switched on or the model year moves by 0.1, and 6 µs a frame after that.
- No satellite reads the record or the field yet.
