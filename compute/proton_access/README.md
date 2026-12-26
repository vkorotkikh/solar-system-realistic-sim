# Where solar protons got in, May 10 to 12, 2024

Flares and shock waves fill space with fast protons, and Earth's field keeps most of them away from low satellites. A storm weakens that shield. This job works out, minute by minute through the largest storm since 2003, from which directions protons of each energy could reach a satellite, at every place in its orbit.

It runs on NVIDIA cards, apart from the app and its build. The result is one file that the app can play back. No app code reads it yet.

## Run it

Needs an NVIDIA driver of the R580 series or newer, Python 3.12 or 3.13, and 5 GB of disk. No CUDA toolkit and no compiler. Works on Linux and Windows. **These steps install three packages, so get the owner's yes first.**

```bash
cd compute/proton_access
python3 -m venv ~/proton-access            # keeps the packages out of the system
~/proton-access/bin/pip install -r requirements.txt
source ~/proton-access/bin/activate
```

1. Check the physics on this machine. It must end with **Everything matches.**

   ```bash
   python job.py check
   ```

2. Time this machine. It prints how long each size of run should take on one card and on four.

   ```bash
   python job.py bench --device cuda:0
   ```

3. Do the small run and pack it. Look at it before going on.

   ```bash
   python job.py run --size quick --device cuda:0
   python job.py pack --size quick
   ```

4. If `bench` puts the full run at a time that suits, start one shard for each card, each in its own terminal.

   ```bash
   python job.py run --size full --shard 1/4 --device cuda:0
   python job.py run --size full --shard 2/4 --device cuda:1
   python job.py run --size full --shard 3/4 --device cuda:2
   python job.py run --size full --shard 4/4 --device cuda:3
   ```

   With the cards in separate computers, run one shard on each with `--device cuda:0`, then copy every `out/full-*.npz` into one `out` folder. Shards never talk to each other, so nothing is lost by splitting them.

5. Pack it.

   ```bash
   python job.py pack --size full
   ```

A run can be stopped at any time. Start it again with the same command and it carries on.

**Send back** the text that `check` and `bench` print, and `out/full.json` and `out/full.bin`. Leave the `out` folder out of the repository: it is ignored by git, and where the packed file should live is still to be decided.

**Stop and report** if any check fails, if a run needs ten times as long as `bench` said, or if a card passes 85 °C.

## Sizes

| Size | Moments | Height, km | Grid | Energies | Directions | Protons | Packed |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| `tiny` | 60, hourly | 500 | 5° × 15° | 3 | 12 | 2 million | 0.2 MB |
| `quick` | 119, half-hourly | 500 | 2.5° × 5° | 6 | 32 | 120 million | 4 MB |
| `full` | 713, every 5 minutes | 500 | 2° × 5° | 14 | 128 | 8.4 billion | 65 MB |
| `fleet` | 713, every 5 minutes | 500, 800, 1,200 and 20,200 | 1° × 4° | 14 | 256 | 167 billion | 650 MB |

Packed files are one byte a cell and shrink further when compressed.

**Expected time.** One core of a 2026 cloud CPU follows 184 protons a second, measured. An RTX 5090 should be 2,500 to 10,000 times as fast, from its 104.8 trillion single precision operations a second, about 3,000 operations a step and 15 to 50% of the peak. That puts `quick` at a few minutes, `full` at 1.5 to 5 hours on one card, and `fleet` at one to four days, each a quarter of that on four cards. This has not run on a card yet, so trust `bench` over these numbers. Memory use is under 1 GB a card.

**A first look.** Two coarse maps for 30 MeV and 500 km, made on a CPU (2.5° × 10°, 24 directions). Along an orbit tilted like the space station's, the half-open part of the sky covered 1% of the way at noon on May 10 and 10% at 04:10 on May 11. Along a polar orbit it went from 28% to 38%. [See the maps](../../records/audits/2026-12-26-storm-magnetosphere.md#where-solar-protons-could-get-in-a-first-look).

## How it works

A proton that arrives leaves the way it came if its charge is reversed. So the job launches one from the satellite in each direction and follows it until it leaves the magnetosphere (that direction is open), meets the air at 20 km or stays trapped (closed).

```text
dv/ds = −k v × B       k = 0.29979 Rₑ[10⁹ m] B[nT] / R[GV]       R = √(T(T + 2 × 0.93827)) GV for T in GeV
```

- **Field.** IGRF-14 to degree 13 plus TS05 driven by the measured solar wind, the same as in the app. IGRF is summed at each step. TS05 comes from a table with half an Earth radius between points, made new for each moment.
- **Steps.** Half a step, an exact turn about the local field, half a step. Speed cannot drift, so single precision is enough. A step turns the proton by at most 0.12 radians and covers at most 3% of its distance from Earth's center.
- **Giving up.** A proton is trapped after 600 Earth radii, which take a 10 MeV proton 90 seconds. One that stays within 0.45 of the distance to the magnetopause for 60 Earth radii is given up early. In tests at the deepest point of the storm and at its highest pressure this lost 1 open direction of 2,608.
- **Skipping.** Protons at under 2% of a dipole's vertical cutoff are not followed. The lowest that got in was at 5.5%.

`check` covers the field against the app's own (240 places), Størmer's exact cone for a pure dipole, and cutoffs published for 15 places from up to four other codes.

## What it leaves out

- **How many protons there were.** This gives the share of directions that are open. Multiply by the flux that GOES measured to get a dose rate.
- **The storm's own electric fields and waves.** The field is held still while each proton crosses it.
- **The real magnetopause**, which came about 1 Earth radius closer than TS05 has it. A fluid simulation can take TS05's place by filling the same table.

## Files

- `storm_field.py`: T89c and TS05 for Numba, reading their coefficients from the app's TypeScript files
- `tracer.py`: the Warp kernels, for a card or a CPU
- `job.py`: the commands above
- `browser_field.json`: reference values from the app's version
