# Which GPU rendered the Earth?

Run the [Earth view check](earth-validation.md) or [two flight checks](earth-flights.md) with the existing command. Both use the same sampler and lock. If another benchmark is running, add `--gpu-wait 1800` to queue for up to 30 minutes. The default exits immediately when the lock is busy. On WSL the local probe needs Python 3, the system DXCore library, `/dev/dxg` and `nvidia-smi`. It uses only the Python standard library. No GPU service, model loader, driver changes or extra browser contexts are required.

## Read the results

The view check writes `attribution` on each launch record. The flight check writes `summary.attribution`. Use the following fields together.

| Field | Meaning |
| --- | --- |
| `method` | `wsl-dxcore` matches Chromium's GPU process to a PCI address. Outside WSL, `unique-model` requires a single matching device. |
| `device.address`, `device.uuid` | Full PCI address and NVIDIA device identifier. Use the UUID to compare launches. Indices can change. |
| `pid`, `luid` | Chromium GPU process ID and guest adapter ID during the launch. Both are temporary. |
| `processLocalBytes` | On WSL, local GPU memory attributed to this Chromium GPU process at each checkpoint, in bytes. The first reading is after readiness. The view adds a final reading before teardown. Flights add one reading after each site. |
| `device.peakMiB`, `device.minFreeMiB`, `device.samples` | Sampled board-wide peak used memory, minimum free memory and sample count. Other applications contribute to these numbers. |
| `error` | No reliable attribution. Check the per-device `memory` table, renderer and sampler availability. The strict budget check fails. |

The process snapshots include browser graphics overhead. They cannot isolate individual terrain textures or establish a continuous application peak. Use the terrain cache's allocation counters for the tile arrays. The existing 23 decimal GB flight limit and 4 GiB free view limit apply to the identified board. One-second polling can miss shorter peaks. Keep other GPU workloads idle for timing comparisons. Redact UUIDs and process IDs before sharing logs publicly.

## How the match works

1. Start the NVIDIA sampler before Chromium. Keep valid rows when another card is unavailable. Record UUID, PCI address, index, model and memory. A gap over 3.5 seconds, including startup and shutdown, invalidates coverage for that card.
2. Between timed measurements, use the browser's DevTools session to find its single GPU process. The WSL helper queries local segment-group usage for that Linux PID on each guest adapter. It obtains bus, device and function from the same adapter via DXCore.
3. Require exactly one adapter with positive usage, the same PID, adapter and address at all checkpoints, and one compatible NVIDIA row. DXCore lacks PCI domain information here. A collision across domains prevents a match. The guest driver can return `0xc000000d` for adapters without a process entry. A different query error makes the reading inconclusive. A device identity change or missing telemetry also prevents a pass.
4. Compare UUIDs across repeated or paired launches. A change is a budget miss even when model strings are identical. Timing samples never trigger a second canvas, a calibration allocation or a guess based on which GPU is busiest.

The helper follows the [WSL query layout](https://github.com/microsoft/WSL2-Linux-Kernel/blob/linux-msft-wsl-6.6.y/include/uapi/misc/d3dkmthk.h#L1468-L1495) and the [Windows SDK process segment group fields](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/shared/d3dkmthk.h#L3864-L3870). NVIDIA documents [limited WSL queries](https://docs.nvidia.com/cuda/wsl-user-guide/index.html#features-not-yet-supported) and [device identifier choices](https://docs.nvidia.com/deploy/nvidia-smi/index.html). In a local control test, graphics process lists repeated the same Chromium PID on all five accessible GPUs. The DXCore query isolated one 5090, then correctly identified a 3090 Ti in a separate control launch.

Run these deterministic checks without a GPU.

```sh
npx vitest run scripts/earth-gpu-memory.test.mjs
python3 -B -m unittest scripts/test_earth_gpu_wsl.py
```

## Next multi-GPU experiment

Keep rendering on the measured adapter. A separate compute worker could use a different UUID for independent solar magnetic field-line traces. Start with the reference in `backend/sim/pfss_tracing.py` and its tests. Retain a CPU path, assign whole traces to each worker, restore seed order, then compare endpoint error and classification before considering speed. Measure the complete job including transfers and the renderer's p99 while it runs.

For each worker, subtract a reserve from the measured free memory, exclude the rendering adapter and recheck the budget before dispatch. Skip unavailable devices independently. A model loader's layer weights cannot redistribute resources belonging to a single WebGL context. This instrumentation neither moves a browser between boards nor starts background compute jobs.
