---
title: Earth satellite downloads asked for a retired format and repeated on every load
date: 2026-12-26
target: f8d2c4e
status: final
---

# Earth satellite downloads asked for a retired format and repeated on every load

## Finding

`src/frontend/features/planetary/satelliteSystem.ts` downloaded each CelesTrak
group as two-line element sets (`FORMAT=tle`) with `cache: 'no-store'`, once
for every group each time the Earth satellites layer was built. Two things
follow from CelesTrak's own notes on its service
(https://celestrak.org/NORAD/documentation/gp-data-formats.php, read
2026-12-25):

1. A two-line set has five columns for the catalogue number. The page says the
   five-digit numbers ran out on 2026-07-11, that the two-line formats cannot
   hold a number above 99999, and that newly catalogued objects are not served
   in them. Every object catalogued since then was missing from the layer.
2. The page says CelesTrak looks for new data once every two hours, that it
   allows one download per update and answers a repeat with HTTP 403, and that
   it blocks an address after 50 HTTP errors in two hours. A reload inside two
   hours therefore got one refusal per group, and the layer fell back to its
   three sample orbits. `main` asks for two groups; the satellite models branch
   raised that to seven.

The page's statements are given here in paraphrase.

## Repair

- `parseOmmCsv` reads CelesTrak's CSV form, which holds any catalogue number;
  `parseOrbitText` tells it from a two-line set by the header line. The default
  sources ask for `FORMAT=csv`. Regression test:
  `src/frontend/features/planetary/satelliteSystem.omm.test.ts`.
- `loadOrbitRecords` (`src/frontend/features/planetary/orbitDataCache.ts`)
  keeps each group's text for two hours and does not ask again for two hours
  after an HTTP error or a reply with no records in it. The app's Earth layer
  passes the browser's local storage as the store. Regression tests:
  `orbitDataCache.test.ts` and the reuse case in
  `satelliteSystem.elements.test.ts`.

## What was checked, and what was not

- The CSV row and the two-line set of the element set that CelesTrak's format
  pages use as their example give the same record, to 0.4 ms in epoch and to
  rounding in every element.
- The column names are the CCSDS OMM keywords that CelesTrak's page says its
  CSV uses. They were not checked against a live CelesTrak reply: the host
  could not be reached from the machine this was written on. A reply whose
  header lacks one of the needed names yields no records, and the status bar
  then reports the group as empty.

## What remains

- The element sets' frame and SGP4's short-period terms are as described in
  `docs/satellite-physics.md`; this change does not touch them.
- The two-hour interval is CelesTrak's stated one. A source with another
  policy would need its own interval.
