# The Sun up close

Each pair uses the same camera and synthetic inputs. The left image shows the original renderer at `cf6935d`. The right shows the revision reproduced at `ebba4e3`. Expand a view to compare the images here on GitHub.

## Use the slider

- **From a checkout** open `docs/articles/inside-the-sun/compare.html` in your browser. The viewer and the [illustrated article](index.html) work offline with the repository files.
- **Without a checkout** open [the viewer source](compare.html) on GitHub, select **Download raw file**, and open the saved HTML in a browser. Select **Load images from GitHub** to fetch the original captures. GitHub's file viewer displays the code without running the controls.

Choose **Drag to compare**, then drag across the image or use the arrow keys. **Home** shows the revision and **End** shows the original. Select **Side by side** to see both full frames.

For a single file to share offline, run the following command from the repository root with Node.js. It writes `sun-comparison.html` with all 14 PNGs embedded.

```sh
node docs/articles/inside-the-sun/export-comparison.mjs
```

## Matched frames

<details open>
<summary>Four eruptions · 3 seconds</summary>

| Before | After |
| --- | --- |
| ![Four bright wedges cross the disc](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-moving.png) | ![The ejected material appears mostly beyond the limb](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-moving.png) |

</details>

<details>
<summary>Expansion · 9 seconds</summary>

| Before | After |
| --- | --- |
| ![A bright shell surrounds the Sun](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-mature.png) | ![Fainter fronts expand beyond the rim](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-mature.png) |

</details>

<details>
<summary>Maximum zoom · paused at 3 seconds</summary>

| Before | After |
| --- | --- |
| ![An almost uniform bright surface](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-zoom.png) | ![Small irregular granules with narrow dark lanes](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-zoom.png) |

</details>

<details>
<summary>Distant Sun · 10.5 solar radii</summary>

| Before | After |
| --- | --- |
| ![A small bright disc](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-wide.png) | ![A darker edge shades the small disc](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-wide.png) |

</details>

<details>
<summary>Full disc · 2.52 solar radii</summary>

| Before | After |
| --- | --- |
| ![A faint spot on a polygonal disc](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-disc.png) | ![A dark central spot on a mottled surface](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-disc.png) |

</details>

<details>
<summary>Sunspot · 1.1 solar radii</summary>

| Before | After |
| --- | --- |
| ![A pale spot over broad polygons](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-close.png) | ![Dark cores with fine radial streaks](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-close.png) |

</details>

<details>
<summary>Flare loops · 8 seconds</summary>

| Before | After |
| --- | --- |
| ![A surface flash and shell at the limb](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/main-arc.png) | ![Narrow strands arch over the limb](../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/revised-arc.png) |

</details>

See the [rendering audit](../../../records/audits/2026-12-17-sun-model-cf6935d.md) for capture settings and measurements.
