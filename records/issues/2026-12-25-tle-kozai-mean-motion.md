---
title: Two-line element sets ran ahead along their orbits (J2 counted twice)
date: 2026-12-25
target: f8d2c4e
status: final
---

# Two-line element sets ran ahead along their orbits

## Finding

`parseTleElements` in `src/frontend/features/planetary/satelliteSystem.ts` took a
two-line element set's mean motion `n` as a Keplerian rate: it derived the
semi-major axis from Kepler's third law, and `propagateAroundPrimary` then
added J2's secular mean-anomaly rate on top of `n`.

A two-line element set prints Kozai's mean motion. That figure is the whole
mean-anomaly rate, J2's share included; SGP4's first step removes the share to
recover Brouwer's mean motion and semi-major axis. Adding the share again made
every low satellite run ahead of its true place, by a distance that grows with
time since the element set's epoch.

## Evidence

Element set (ISS-like, drag terms zero, so the comparison is gravity alone):

    1 25544U 98067A   24001.50000000  .00000000  00000-0  00000-0 0  9992
    2 25544  51.6400 120.0000 0005000  80.0000  40.0000 15.50000000123454

Distance from the SGP4 position (python-sgp4 2.27, WGS72, TEME frame), km:

| Minutes after epoch | Before | After |
|---|---|---|
| 0 | 8.2 | 8.6 |
| 360 | 22.4 | 8.2 |
| 720 | 46.9 | 10.6 |
| 1,440 | 81.6 | 9.0 |
| 2,880 | 142.6 | 7.7 |
| 4,320 | 231.9 | 11.8 |
| 10,080 | 531.8 | 17.2 |

Kepler's law on the printed mean motion gives a = 6,794.863 km; Brouwer's mean
semi-major axis is 6,795.367 km.

## Repair

- `brouwerFromKozaiMeanMotion` (`src/frontend/features/satellites/physics/elements.ts`)
  recovers Brouwer's semi-major axis as SGP4 does.
- Records parsed from element sets carry `meanMotionIncludesJ2`, and
  `secularAnglesAt` leaves J2's mean-anomaly term out for them. Records from the
  built-in catalogue keep the old treatment: their mean motion is Keplerian.
- Regression test: `src/frontend/features/planetary/satelliteSystem.kozai.test.ts`.
  On the tree before the repair nine of its ten cases fail; after it all pass.

## What remains

The error left after the repair, 8 to 17 km, is the short-period J2 terms that
mean elements leave out, plus drag for real element sets. Closing it needs SGP4
itself, which this change does not add.
