# Validate Earth on a workstation GPU

Use this optional check for the complete terrain profile after [staging the local pack](earth-terrain-setup.md). It needs the format-2 base, all six BC1 colour faces, and both static water and ice references. Allow roughly 19 GB of local traffic for each fresh terrain load. Keep the simulator and pack on loopback.

## Run a check

Use Node 22.23.2 with the repository dependencies and full Playwright Chromium installed. The reference workstation runs Linux on WSL with Mesa D3D12 and an RTX 5090. The script clears `DISPLAY` and `WAYLAND_DISPLAY` for Chromium and sets `GALLIUM_DRIVER=d3d12` and `UI_HARDWARE_WEBGL=1`. It acquires `/tmp/earth-gpu.lock` using Linux `flock` and exits if the lock is held. Run it directly. Close other GPU-heavy sessions before collecting timings.

Start the local server in one terminal.

```sh
TERRAIN_DIR="$HOME/sim-earth-v1" npm run dev -- --host 127.0.0.1 --port 4341 --strictPort
```

In another terminal, check that one launch works. The shorter sample here still loads the full base pack.

```sh
node scripts/verify-earth-view.mjs --help
node scripts/verify-earth-view.mjs http://127.0.0.1:4341/ --seconds 3
```

Use `?earthWorkspace=off` on the target URL to test direct descent independently. This skips switches and is incompatible with strict mode. For the production build use `npm run build -- --base /sol/`, set the same `TERRAIN_DIR` when running `npm run preview -- --base /sol/ --host 127.0.0.1 --port 4341 --strictPort` and pass the full URL ending in `/sol/`.

## Collect paired measurements

Serve the original simulator at `40a702b0` on port 4342 for a comparison against the original code. Use the same server mode, path prefix and build settings on both. For a quick comparison on a single revision, set `--baseline` to `http://127.0.0.1:4341/?earthModel=legacy`. Record the revisions and build settings alongside the output.

```sh
mkdir -p artifacts
node scripts/verify-earth-view.mjs http://127.0.0.1:4341/ \
  --baseline http://127.0.0.1:4342/ --runs 5 --seconds 30 --strict \
  > artifacts/earth-view.jsonl
```

Each pair gets two fresh, headless Chromium launches at 1920 × 1080, DPR 1. The launch order alternates. Filesystem caches may stay warm. Startup gets 180 seconds for the full profile. After loading, the probe pauses via the UI and supplies 2026-06-21 17:30 UTC only during the **Jump to now** click for matching views. Animation frames and `performance.now()` continue on real time.

A functional failure exits nonzero. Inspect the last JSON line for canvas state, upload progress and errors. Missing hardware WebGL, texture extensions, global imagery, lighting, reference data, terrain layers or quality cannot pass the full check. The baseline must load the four global Earth maps without terrain payloads.

In Solar System the probe selects Earth, clicks **Follow**, wheels down from 20 mean radii, pans by dragging the canvas, and wheels back to orbit. It checks clearance, local spacing, level and patch count, close depth mode, and submission of instanced draws with displacement and static classification enabled. It watches for GL errors, failed programs, context loss and an unexpected workspace or URL change. It then warms both views and performs 20 tab switches with the same pack.

## Interpret the JSON lines

Each completed launch records hardware, extensions, Chromium version, map and terrain milestones in milliseconds from navigation, observed terrain GET response lengths, canvas snapshots, submitted draws and completed fences. The first draw is the first draw command to the visible canvas framebuffer. Frame intervals use animation timestamps between observed screen draws. The probe does no synchronous pixel readback or screenshots during timing. The injected counters and Playwright input add some overhead to both profiles.

The final summary lists budget misses. Without `--strict`, a successful functional run can still have misses. Strict mode needs at least five complete pairs and 30-second samples, and fails on any of the following.

| Measurement | Budget |
| --- | --- |
| Usable terrain, six complete coarse faces, 96 fully faded base layers | Within 15 s, 21 s and 75 s of navigation, respectively |
| Frame intervals from global maps ready through full base detail | At most five above 33 ms and none above 90 ms |
| Warm ground pan | p99 at most 16.7 ms |
| First Solar draw and far-view p95 | Each median across launches within 10% of baseline or faster |
| GPU headroom | At least 4 GiB free throughout sampling, with one identifiable device |
| Repeated switches | No increase in live texture, buffer, program, sync or worker counts after warmup |
| Synthetic unload | No remaining sync objects |

The [GPU attribution check](earth-gpu-memory.md) matches the active adapter on WSL using Chromium’s GPU process and compares board identities across launches. Device memory samples come from `nvidia-smi` once per second and include other processes. Shorter peaks may be missed. The handle snapshots count explicit WebGL allocations and deletions on the shared canvas, including other simulator features. The synthetic `beforeunload` snapshot aids teardown diagnosis. Use targeted lifecycle tests to establish resource ownership. A submitted terrain draw establishes material use only. Verify displacement values, occlusion, image parity and optional finer tiles with their dedicated checks.

## First integrated run

A single production preview at `2fdcf61f` used a local format-2 pack, Chromium on ANGLE D3D12 and an RTX 5090. The three-second sampling option measured a functional run. A five-pair comparison is still required for performance sign-off.

| Observation | Result |
| --- | --- |
| First draw and usable terrain | 4.53 s and 10.12 s |
| Six coarse faces | 23.33 s, over the 21 s budget |
| All 96 layers, six colour faces and final quality pass | Sharp terrain at 70.67 s, complete at 73.02 s |
| Long frames while loading | 23 above 33 ms, including 6 above 90 ms. The maximum was 2.28 s |
| Ground view in Solar System | Level 9 at 29.9 km clearance and 460 m sample spacing, logarithmic depth |
| Warm pan | 16.8 ms p99, over the 16.7 ms budget |
| Twenty view changes | One WebGL2 context. Counts stayed at 72 textures, 211 buffers, 52 programs, zero syncs and one worker |
| GPU headroom | Multiple matching devices prevented unique attribution |

The run completed the descent, pan, ascent, switches and unload checks. Loading stalls and the timing misses need investigation before performance sign-off. These results cover the base pack only. Fine land streaming has its own budget.
