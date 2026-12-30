# Notes from the check of December 30, 2026

These are the reviewers' own notes, one file per group of pull requests. They give the evidence, the file and line, and the smallest fix for each finding. The report beside this folder is the checked summary, and it wins where the two differ.

Commits reviewed: 166 `8bd2bc0f`, 170 `d6904dbc`, 171 `a517a3de`, 172 `18a89da4`, 173 `1001bfe4`, 174 `3facb286`, 177 `b06bd130`, 180 `7f163c28`, 181 `336e800d`, 188 `ca915ec5`, 193 `4f89253d`, 194 `5d1fd566`, 195 `87eecbaa`, 197 `12f6b7a3`, 198 `bfcd0f14`, 200 `1ea2be15`, all against main `9e366351`.

199 and 186 got new commits during the check (`18f9e9a6`, `be6b29c8`). The notes describe the commits before that. On the new ones:

- The live viewer now matches Acheron's pictures. It is still too dark for Pavonis (22 to 44% of the light in 7 of 8 views).
- `forms.mjs` still repaints Scirocco's rooms, and `bay.rim` is still renamed.
- Merged with 200, `flightView.ts` now conflicts too. After the `bay.fore` fix one hologram test still fails, because the hologram has Acheron's old shape.

Patches, none of them applied to a pull request:

- `pr-200-ci.patch`: both causes of the red CI. The affected tests pass with it.
- `pr-200-keyboard-focus.patch`: keys work again after a click on Autopilot, Auto turn or Take control.
- `pr-194-pilot-display.patch`: the pilot display is no longer mirrored. Three expectations in `pilotGlass.test.ts` have to be flipped with it.
- `pr-166-merge-start.diff`: a starting point for the hand merge with main.
