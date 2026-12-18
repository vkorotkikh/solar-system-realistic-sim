# Install detailed Earth terrain locally

The simulator runs with its global maps when `TERRAIN_DIR` is unset. For detailed terrain, install an external data directory and point the simulator at it. The same directory works with Vite development and preview. No data goes into the simulator checkout, Git, `public/` or the build output.

## Stage a prepared dataset

Use Python 3.12 on Linux or WSL. Stop the local server before installing or changing packs. The example assumes a format-2 base, six BC1 colour faces, and the three static reference files built with the sibling Earth project at `fa58c92`. Set these paths for your machine. Choose a **new** directory under an existing external parent.

```sh
SOURCE="$HOME/earth-terrain"
STATIC="$HOME/earth-reference"
PACK="$HOME/sim-earth-v1"
python3 -I scripts/stage-earth-terrain.py "$PACK" --base "$SOURCE/base" \
  --static "$STATIC" --colour "$SOURCE/colour" --dry-run
python3 -I scripts/stage-earth-terrain.py "$PACK" --base "$SOURCE/base" \
  --static "$STATIC" --colour "$SOURCE/colour"
```

- Omit `--colour` in both commands to keep the global colour map.
- Independent copies need about 19.1 GB plus a 64 MiB reserve. If the raw files are immutable and on the same filesystem, add `--hardlink-immutable` to both commands. This shares the heights, quality and BC1 files and copies roughly 296 MB of manifests, bounds and static references. Never edit, truncate or change permissions on either name of a shared file. Use independent copies if either side might be updated in place.
- The dry run checks available space, file sizes, hashes and both height bounds trees without writing. Setup rejects symlinks and mismatched datasets, builds in a private temporary directory, verifies the result and renames it into place. Keep `terrain-index.json` beside the data. It records credits, schemas, source identity, relative paths, byte counts and SHA-256 digests. No source path is needed after staging.

## Run and recover

```sh
export TERRAIN_DIR="$PACK"
npm run dev
# Alternatively, serve a local production build
npm run build
npm run preview
```

Open the loopback address printed by Vite. A plain static host cannot serve these data ranges. Keep the pack private. Avoid web roots, service workers and offline caches. The local route serves only indexed files. A complete installation does not guarantee that a particular GPU can hold all the textures.

For an independent check after a move or suspected corruption, run `python3 -I scripts/stage-earth-terrain.py --verify "$PACK"`. A failed check means to stop serving that directory. Install into a fresh directory, or restart with `TERRAIN_DIR` set to the prior verified pack. Run `unset TERRAIN_DIR` before restarting to return to the global maps.

## Prepare the inputs

Use a separate checkout of `solar-system-realistic-earth` at `fa58c92`. Its README has the pinned downloads and Python environments. Run the following operations in **that** checkout. No sibling code or server is needed at runtime.

- Follow **Close-up terrain** to build `base/` from the GEBCO 2026 ice-surface grid and type identifiers. A fresh build at this revision already migrates to format 2. An existing format-1 installation needs the procedure below.
- Follow **Heights** to build the NOAA ETOPO 2022 field and Natural Earth v5.1.2 inland-water mask. Set `STATIC` to that checkout's `public/textures/surfaces` or a private copy of `heights.json`, `heights.f16` and `earth_inland_water_8192.png`. The two binary digests match the pins in the sibling's `scripts/build_scenario_support.py`. No scenario files are used.
- Optionally follow **Close-view colour** to build `colour/colour.json` and `f0.bc1` through `f5.bc1` from eight August 2004 images. The simulator's staging command verifies the reviewed build, including the six face hashes. It ignores the build timestamps and duration.

### Upgrade an existing format-1 base

Keep the source intact. With the server stopped, copy a verified, symlink-free format-1 base to a new external directory. The commands below make independent copies. When space is limited, only for immutable data on the same volume, replace `cp -R` on the second copy line with `cp -al` to share raw inodes. Always copy the manifest and legacy bounds separately.

```sh
OLD="$HOME/earth-terrain"
MIGRATED="$(mktemp -d "$HOME/earth-migration.XXXXXXXX")"
mkdir "$MIGRATED/base"
cp "$OLD/base/terrain-base.json" "$OLD/base/bounds.i16" "$MIGRATED/base/"
cp -R "$OLD/base/460" "$OLD/base/faces" "$OLD/base/quality.u8" "$MIGRATED/base/"
TERRAIN_DIR="$MIGRATED" uv run --python 3.12 --with-requirements ci/generator-test-requirements.txt \
  python -I scripts/build_terrain_base.py migrate-bounds
TERRAIN_DIR="$MIGRATED" uv run --python 3.12 --with-requirements ci/generator-test-requirements.txt \
  python -I scripts/build_terrain_base.py check
# If the existing colour product is installed
TERRAIN_DIR="$OLD" uv run --python 3.12 --with-requirements ci/colour-build-requirements.txt \
  python -I scripts/build_terrain_colour.py check
```

The migration retains the old manifest, verifies all 104 source records and adds solid bounds, water-proxy bounds and coverage. Return to the simulator checkout and use `--base "$MIGRATED/base"` and, when available, `--colour "$OLD/colour"` in the staging commands. The archived manifest stays outside the served directory.

## Data credits and limits

- GEBCO Bathymetric Compilation Group (2026), [GEBCO 2026 Grid](https://doi.org/10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa). The grid is public domain. GEBCO, the IHO and the IOC do not endorse this project. **Do not use these data for navigation.**
- NASA Earth Observatory, [Blue Marble Next Generation, August 2004](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/), by Reto Stöckli, NASA Goddard Space Flight Center. The local build reprojects the imagery and compresses it as BC1. NASA does not endorse this project.
- NOAA ETOPO 2022 and Natural Earth provide the static 8192 × 4096 water reference at sea level zero, with ice retained. The shoreline grid spans roughly 4.9 km at the equator. Local peaks and coastlines can differ from the finer terrain.

## Optional finer land tiles

To include the complete Copernicus DEM GLO-90 world build, add `--tiles "$SOURCE/tiles"` to both staging commands for a fresh installation. The migration archive named `terrain-base-<sha256>.json` must be present beside the format-2 source manifest. The archive stays private. Setup matches its original 104 records and layout to the migrated base, verifies the exact T20 manifest and every index and bundle hash, and checks tile offsets, lengths, bounds, parent sets and coverage. Local rechecks reconstruct the original digest from the installed base.

Use the prebuilt world dataset produced by the sibling at `261f7dd` or follow its T20 build report and `scripts/build_terrain_tiles.py` with the original format-1 source. Partial and region-only builds cannot satisfy the pinned world manifest. The 2,676 bundles and their indexes add approximately 23.4 GB. With `--hardlink-immutable` the bundles are shared, while the metadata, coverage and indexes add about 31 MB of private copies. Stop the server before adding links, since doing so changes inode timestamps.

The finer land samples improve geometry at roughly 97 m spacing. Imagery and the static water reference keep their original resolutions. See [the data notices](../NOTICE.md) and the staged `tiles/tiles.json` product records for Copernicus WorldDEM-90 attribution and licence information.
