# Notes from the check of the newest code, December 30, 2026

These are the reviewers' own notes, one file per topic. They give the evidence, the file and line, and the smallest fix for each finding. The report beside this folder is the checked summary, and it wins where the two differ.

Commits reviewed: 186 `28878d5f`, 194 `3320e157`, 200 `2dd90393`, 201 `e276a8c8` and 202 `17b87021`, all against main `9e366351`. The other 15 open pull requests had no new commits since the last check. They were only merged and tested again.

- `notes/`: the reviewers' notes.
- `checks/`: five small scripts for the most serious findings, and their output in `results.txt`. The four TypeScript files import from the checkout they sit in. Bundle one with esbuild (`--bundle --platform=node --format=esm --loader:.json=json`) and run it with Node. `stopped-ship-in-app.cjs` needs Playwright and a served build.
- `pictures/`: the engine flicker, and the first view on main and with #200. Both are screenshots of the app itself, taken for this check in headless Chromium.
- `patches/pr-202-engine-flicker.patch`: removes the flicker. It applies to #202 and not to #200. The type check and all 776 flight tests pass with it. It is not applied to any pull request.

Two patches of the [last check](../2026-12-30-open-pull-requests-9e36635-evidence/patches/) still fit: `pr-200-keyboard-focus.patch` and `pr-194-pilot-display.patch`.
