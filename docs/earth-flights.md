# Benchmark fine Earth terrain in flight

Use the [verified installation](earth-terrain-setup.md) with **all** base, colour, reference and GLO-90 tile files. This optional check runs against the local Vite development server with Node 22.23.2, Playwright Chromium and Linux `flock`. The reference GPU configuration uses Mesa D3D12 on WSL. Close other GPU-heavy sessions. The script acquires `/tmp/earth-gpu.lock` itself and exits if another test holds it.

Start Vite with the directory containing the staged index.

```sh
TERRAIN_DIR="$HOME/sim-earth-with-tiles" npm run dev -- --host 127.0.0.1 --port 4341 --strictPort
```

In another terminal, run the short functional check first. Even this check loads the complete base, about 19 GB of local traffic.

```sh
node scripts/verify-earth-flights.mjs http://127.0.0.1:4341/ --runs 1 --seconds 3
```

For the full profile, allow at least ten minutes plus startup, terrain refinement and sampling overhead. Keep the server and tab untouched during the run.

```sh
mkdir -p artifacts
node scripts/verify-earth-flights.mjs http://127.0.0.1:4341/ --runs 5 --seconds 60 --strict \
  > artifacts/earth-flights.jsonl
```

The script instruments the development server's `src/main.ts` response in this browser only. It uses the running app's camera, patch selection, tile cache and picker. It does not change files or expose production globals. Use [the direct-zoom check](earth-validation.md) for input handling, view transitions and the built preview.

## Flight paths

One 1920 × 1080 Chromium session retains the same scene and cache across both sites and all repetitions. Each flight starts with a teleport to the south end, waits for refinement, then travels north for the requested real time. The trajectory covers 1 km/s along a WGS84 meridian at constant requested ellipsoid height. Each frame restores the corresponding free-flight pose with heading 0°, pitch −65° and roll 0°. The app retains its clearance guard. The reported start and end poses, minimum clearance and maximum spacing show what it actually rendered. The simulation date stays paused at 21 June 2026 during each pass.

| Site | Midpoint | Height | Clock |
| --- | --- | --- | --- |
| Grand Canyon | 36.15° N, 112.10° W | 4.5 km | 19:00 UTC |
| Himalayas | 27.98853° N, 86.92511° E | 10.5 km | 06:00 UTC |

## Reading the JSON lines

Each flight produces one record. The final summary uses the worst per-flight p99 at each site. Repetitions intentionally measure a warm cache. Compare `teleport.newlySupplied` across runs to distinguish first arrivals from revisits.

- **Frame time** uses browser animation timestamps during flight. The nearest-rank p99 includes pose restoration, the app's frame work and lightweight sampling. It measures frame intervals, not GPU execution time.
- **Demand and supply** use one-second bins. `newDemand` counts keys entering the current demand set, including cache hits, ancestors and near-eye guard tiles. `newlySupplied` counts tiles published after a GPU fence. The counts can differ even without backlog. `peakWanted` is the largest simultaneous demand.
- **Estimated coarse share** samples a 16 × 9 screen grid about four times per second. Rays meet a tangent plane at the clearance guard's local reference elevation. Their positions map back to selected patches. Among samples with local coverage, the fraction still waiting for their finest requested tile or its fade is reported. This estimate ignores exact relief, occlusion and per-vertex mesh morph. The bins retain numerator and denominator.
- **Teleport and arrival** use a stationary camera. Refinement ends when the entire demand set, including the guard, is resident and fully faded, with level-11 geometry and fine spacing below the camera. The largest absolute frame-to-frame change in the central terrain pick distance is in metres. This one-ray measurement can miss changes elsewhere. A single pick yields a null step. Synchronous depth reads can extend refinement time and are excluded from the moving sample.
- **Memory** includes the tile arrays' allocated bytes and process memory snapshots after loading and each flight. Linux proportional set size (PSS) divides shared pages between processes. The process counts indicate incomplete readings. Device-wide `nvidia-smi` samples once a second include other workloads and can miss short peaks. The [GPU attribution check](earth-gpu-memory.md) identifies the active board on WSL, including when several models match, and records Chromium GPU process usage separately. An inconclusive match leaves the device peak null and preserves all device readings. Host and GPU memory are reported separately.

An application, terrain, clearance, depth or picker failure exits nonzero. Budget misses appear in the summary. Strict mode also fails if either site's worst warm p99 exceeds 16.7 ms, the matched device peak exceeds 23 decimal GB or the device measurement is missing or ambiguous. Short runs are smoke tests only.

## Initial integrated flight check

One 60-second pass per site ran in Chromium 156 on ANGLE D3D12 with an RTX 5090, a 1568 × 1080 canvas and the verified local tile pack. Setup took 98.79 seconds. Both passes held 98 m local sample spacing and produced 3,601 frame intervals. The p99 of 16.8 ms at both sites exceeded the 16.7 ms target. Five repetitions remain necessary for the full profile.

| Measurement | Grand Canyon | Himalayas |
| --- | ---: | ---: |
| Time to refine after teleport, including centre picks | 4.265 s | 0.802 s |
| Tiles supplied after teleport | 65 | 65 |
| Largest stationary centre-ray depth step | 0.105 m | 1.867 m |
| New tile demand / tiles supplied in flight | 36 / 36 | 29 / 29 |
| Estimated coarse samples / eligible samples | 0 / 33,984 | 0 / 33,984 |
| Minimum clearance above the conservative guard | 1.69 km | 1.78 km |
| Resident tiles at peak | 101 | 195 |
| Browser PSS after flight, seven processes | 1,493,819 KiB | 1,540,465 KiB |

The cache allocated one 2,048-layer pair totalling 568,719,360 bytes. Among the four matching GPUs, device 1 rose from 44 MiB to a sampled peak of 20,418 MiB. Chromium identified the model only, so the script reported the device measurement as ambiguous. That run could not verify the 23 GB board limit. The newer attribution check requires a fresh run.

## Reference terrain and coast checks

To compare the production shader with decoded local samples, run the separate WebGL2 probe on the staged pack.

```sh
TERRAIN_DIR="$HOME/sim-earth-with-tiles" TILE_TEST_DIR="$HOME/sim-earth-with-tiles/tiles" \
  EARTH_COAST_GPU_TEST=1 flock /tmp/earth-gpu.lock npx vitest run --maxWorkers=1 --silent=false \
  src/frontend/features/earth/tiles/coastGpu.test.ts
```

The hardware run checked 13,411 samples including tile transitions. The largest difference between shader output and decoded heights was 0.000876 m. This checks the implementation against its input data. The physical accuracy of the source elevation model is a separate question. The canyon rim and river differed by 1,437.02 m. The highest Everest sample was 8,718.62 m.

Fine ocean flags disagreed with the coarser static reference on 15.28% of the sampled area near Sognefjord and 10.96% near Messina. These are local comparisons of different source grids. Neither percentage establishes a global error rate. The shader distinguishes ocean from inland water, ice and dry land below sea level.
