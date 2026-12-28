---
title: Starship tab screenshots for PR 188
date: 2026-12-28
target: 724b27d
status: final
---

# Starship tab screenshots for PR 188

The [PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) adds the Starship tab. These pictures come from the development build at `724b27d` with the real backend, in headless Chromium with software rendering. The window was 1440×900 at a display scale of 2.

The Starship tab before a flight: five ships to fly, two to look inside.

![The Starship tab before a flight: five ships to fly, two to look inside](2026-12-28-pr-188-starship-tab-evidence/ship-gallery.webp)

Hyperion coasting in Mars orbit, in the same tab.

![Hyperion coasting in Mars orbit, in the same tab](2026-12-28-pr-188-starship-tab-evidence/hyperion-flying.webp)

The Solar System tab while Hyperion flies: flight at 60×, Sun at 4 days per second.

![The Solar System tab while Hyperion flies: flight at 60×, Sun at 4 days per second](2026-12-28-pr-188-starship-tab-evidence/solar-system-during-flight.webp)

Starship Block 3 with its tanks cut open.

![Starship Block 3 with its tanks cut open](2026-12-28-pr-188-starship-tab-evidence/starship-interior.webp)

The interior was captured with Chromium's own `--force-device-scale-factor=2`. Playwright's emulated `deviceScaleFactor: 2` gives the sandboxed model frame half its width and height. At a real scale of 2 the frame fills its area, so the app is not at fault.
