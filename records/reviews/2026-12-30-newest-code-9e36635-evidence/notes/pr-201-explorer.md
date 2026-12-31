## PR 201 as a product: the offline Mars precursor explorer (head e276a8c8, base main)

**Verdict: fix first (small).** Explorer, gallery and film work without script errors, but on an upright phone the film's landing is shown from below the ground. Merge as one squash: a normal merge adds 76 MB to every clone.

Bare file names are in `backend/shipyard/Martian/precursor/` (`vite.config.ts` is in the root).

### Findings

1. `[important] [CONFIRMED] sequence.mjs:41, 77` **On an upright phone the landing goes underground.** At 390×844 the ground disappears from second 4 of the film for more than 3 s, black boulders float in the sky and T1 hangs in the air (Chromium pictures at 4.2, 5, 6 and 7 s; the same at 320×673). `aim()` moves the camera back along a line that slopes down. Calculated with its own code: 3.2 to 3.4 s of the 6 s shot, 4.0 to 4.7 m deep, at 360×800, 390×844, 412×915 and 430×932; not on 375×667, tablets, landscape or desktop. The phone test looks only at 8 s and passes. Fix: a version of `aim()` that keeps the camera above the ground on nine screen sizes was tested.

2. `[important] [CONFIRMED] vite.config.ts:40-44` **Weight.** The 23 commits add 75.7 MB to every clone (the film is in there twice), a squash 42.9 MB. The production build grows from 226 to 270 MB (film 20.7, pictures 21.9). The gallery uses the full 1920×1200 files as thumbnails shown at 428×268, so it loads 10.9 MB on opening (3.5 MB on a phone) and 21.9 MB once scrolled through. Fix: squash. Optional: 720 px thumbnails (1.7 MB together); the film at CRF 24 is 11.8 MB (SSIM 0.98).

3. `[minor] [CONFIRMED] viewer.mjs:250-259` **Lost graphics context.** If the browser drops the 3D context while a panel is open, the message "3D view unavailable" appears, but its two links do nothing until Escape closes the invisible panel. When the context returns, the message stays and advises "a WebGL 2 browser", although only a reload helps. Spinning rotors also keep the animation loop running. Fix: call `dialog.close()` first and add a "Reload" link.

4. `[minor] [CONFIRMED] stage.mjs:255-262` **Clicks nobody meant.** A right click on a model opens its page, and so does a two-finger zoom whose second finger rests on a model (touch events at 390×844: `#arcadia` became `#lander`). Fix: accept only the main button and forget the tap when a second finger lands.

5. `[minor] [CONFIRMED] stage.mjs:264-268` **Resizing throws the view away.** After a drag, a 1 px resize put the camera back at the start. The Full screen button also causes a resize. Fix: on resize change only the aspect ratio.

6. `[minor] [CONFIRMED] viewer.css:6, viewer.html:12` **Keyboard.** The first Tab stop is the 3D canvas. It shows no focus ring, and no key turns or zooms the model; the shared `backend/shipyard/viewer_template.html:343` has such keys. Fix: add a ring and keys. LIKELY: the film time is an `<output>` (`viewer.html:69`), so a screen reader may read it out every second.

7. `[minor] [CONFIRMED] stage.mjs:100-102` **Free terrain view under the ground.** In Boulder field, a low view zoomed all the way out showed floating boulders and no ground in 1 of 6 directions. Calculated: up to 1.6 m too deep, also in Gravel apron, Wind ripples and Wheel height. Fix: keep the camera above the terrain height.

8. `[minor] [CONFIRMED] stage.mjs:157-169` **The film stops at its cuts.** Each shot is built at the moment it starts, and again on every return: the page froze for 0.76 s at "Make first contact" and 0.3 to 0.4 s at four other cuts here; phones will take longer (LIKELY). Fix: build the next shot beforehand.

9. `[minor] [CONFIRMED] viewer.mjs:125, viewer.css:90, 94` **Missing names.** Numbers under the titles stand alone: "75.22 t / 100 t", "100 kg / 50 kg". On phones the five site markers are dots without names, and a tap opens the model at once.

10. `[minor] [CONFIRMED] gallery.regression-1.test.mjs:11-16` **Weak guard for the gallery fix.** It checks 7 of 22 special links (state, bay, film time). I broke 13 links one by one; 9 passed, for example depot and lander. No test compares the committed `index.html` with its sources. `.github/workflows/frontend-ui.yml:4, 6` does not list `backend/shipyard/Martian/`, so a later change to the explorer alone starts no browser test (same on main for other ships). Fix: derive all 50 expected links from the picture names, compare with a fresh build, add the path.

11. `[minor] [CONFIRMED] docs/distribution-policy.md:102-104` **No records for the new binaries.** The policy wants producer, source, licence, hash and regeneration steps. The 50 JPEGs, film, PDF and workbook have none, and no script in the repository makes the pictures or the film (the three other ships have `previews.mjs`). `npm run build` passes because its check looks only at `public/`, and Vite adds these files afterwards (as for two ships on main). The PDF embeds DejaVu fonts without their notice.

12. `[minor] [CONFIRMED]` **Repository rules.** `docs/designs/mars-precursor/Review.md:7-55` is a pasted report of a review tool; CLAUDE.md wants that in `records/reviews/`. The test header cites a `.gstack/` report that is not in the repository. `README.md:7` describes a "Windows bundle" with `Mars-Precursor.html`, which exists neither here nor in a release.

### 2026-12-30 findings rechecked

PR 201 is new. Still there: CI never runs the shipyard Node tests. The 11 of this folder pass by hand.

### Checked and fine

- From disk at 1440×900: all 28 entries, every alternate state, both bay views and the film; 24 entries at 390×844 with touch, ten at 320×673, 768×1024 and 844×390. No script errors, nothing cut off or overlapping.
- From the production app: Fleet, link, new tab, gallery, card, right state, Full image. The film page plays.
- Download (rover 4.5 MB, whole site 45.9 MB) and full screen.
- 34 of 50 cards opened, including all 22 special ones: right state, and the 3D view matches the card. All 50 pictures fit their captions. 355 relative links work.
- Film keys, Tab order, panel focus; axe has only landmark remarks.
- WebGL off, JavaScript off: messages and links work. A hidden tab pauses the film. Nothing moves by itself.
- Memory: 101 textures and 998 buffers (56 MB), unchanged after three more loops over 24 models and the film. No drawing when idle.
- `build.mjs` gives the committed `index.html` byte for byte (829 kB, 240 kB zipped). No outside requests, no embedded photos, sounds or fonts; three.js's MIT notice is inside.
- CI is green at the head; its slowest browser job took 24:48 of 25:00 minutes (main 24:34). No conflicts of its own with the other open PRs.

### Not checked

- Real phones, a graphics card, Safari, Firefox, a screen reader, frame rate.
- Licence of the noise formula in `descent.mjs:7` (main already uses the same one in `cladding.mjs:10`).
- Numbers and model correctness (r8).
