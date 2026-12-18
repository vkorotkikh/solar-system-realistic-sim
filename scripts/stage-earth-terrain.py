#!/usr/bin/env python3
"""Install or recheck a local Earth dataset without modifying the input trees."""

import argparse
from array import array
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile


INDEX = "terrain-index.json"
# Pinned Earth fa58c92 build. Canonical hashes cover layout, provenance and
# every payload descriptor (including all 104 original and 3 support records).
BASE_PIN = "f01b7e38a360b6b9f35aad94a3a97fccb538a3117456fd25a0b1fa50e9dadebe"
COLOUR_PIN = "3304d7c14732103793bc663096ee56731247dd0f33abaa7545381a5e18485bda"
STATIC_PIN = "6f62a9296f8da31f5c9439b7efab665d9efb3e006c0b8ae7830f27b7711ef5e2"
HEIGHT_SHA = "2956e6113a9ae3c6ed1947492234908bcdd776b8211ae6e94ea6a859825f413c"
INLAND_SHA = "f4c4a70a270371992124f390636c6df9fd243afefd170aa05e75c0d456b642c7"
STATIC_FILES = [
    {"name": "heights.f16", "bytes": 268435456, "sha256": HEIGHT_SHA},
    {"name": "earth_inland_water_8192.png", "bytes": 96049, "sha256": INLAND_SHA},
]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def directory(path):
    """Resolve a real directory, rejecting symlinks at any depth."""
    path = path.expanduser().absolute()
    for part in (*reversed(path.parents), path):
        require(not part.is_symlink(), f"symbolic link at {part}")
    require(path.is_dir(), f"missing directory at {path}")
    return path.resolve(strict=True)


def regular(path):
    require(not path.is_symlink() and path.is_file(), f"expected regular file at {path}")
    return path.stat()


def unique_keys(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "duplicate JSON member")
    return result


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def read_json(path):
    require(regular(path).st_size <= 2 << 20, f"oversized metadata at {path}")
    body = path.read_bytes()
    data = json.loads(body, object_pairs_hook=unique_keys)
    require(isinstance(data, dict), f"expected a JSON object at {path}")
    canonical(data)  # Reject all non-finite numbers, even in optional metadata.
    return data, {"name": path.name, "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()}


def check_pin(data, pin, label):
    require(hashlib.sha256(canonical(data)).hexdigest() == pin,
            f"unrecognized {label} dataset, layout or file records")


def source_identity(base):
    # Same serialization as the renderer's readManifest. Omit legacy and derived bounds.
    layout = [base["layout"][k] for k in ("interior", "border", "layer", "face", "quality", "boundsLevels")]
    files = sorted([r["name"], r["bytes"], r["sha256"]] for r in base["outputs"]
                   if r["name"].endswith(".u16") or r["name"] == "quality.u8")
    identity = [base["surfaceBounds"]["sampling"], layout, files]
    return hashlib.sha256(canonical(identity)).hexdigest()


def check_bounds(solid, proxy, clear, levels):
    """Walk the two breadth-first trees in face, row, column order."""
    count = 2 * (4 ** levels - 1)
    require(len(solid) == len(proxy) == 2 * count and len(clear) == count, "wrong bounds length")
    start = 0
    for level in range(levels):
        width = 1 << level
        end = start + 6 * width * width
        for node in range(start, end):
            i = 2 * node
            require(solid[i] <= solid[i+1] and proxy[i] <= proxy[i+1] and clear[node] <= 1
                    and (not clear[node] or (solid[i] == proxy[i] and solid[i+1] == proxy[i+1])),
                    "invalid height range or coverage")
            if level:
                row, col = divmod(node - start, width)
                parent = previous + (row // 2) * (width // 2) + col // 2
                p = 2 * parent
                require(solid[p] <= solid[i] and solid[i+1] <= solid[p+1]
                        and proxy[p] <= proxy[i] and proxy[i+1] <= proxy[p+1]
                        and clear[parent] <= clear[node], "bounds parent does not enclose child")
        previous, start = start, end


# Earth 261f7dd, complete T20 world build. Includes the ordered list of bundle
# and index names, lengths, SHA-256s and the pre-migration base digest.
TILES_PIN = "4ddfc072cdb2f23e2a1b0ffbf087f6263e648c5246e795555def619bddc526c3"
TILE_COLUMNS = ["level", "x", "y", "offset", "heightsLength", "flagsLength",
                "lowest", "highest", "filled", "adjusted"]


def original_base(base):
    # The migration retained the 104 original records and appended three trees.
    # Reconstruct the exact format-1 bytes for rechecks, without serving a backup.
    original = {k: v for k, v in base.items() if k != "surfaceBounds"}
    original.update(format=1, outputs=base["outputs"][:104])
    return (json.dumps(original, indent=1) + "\n").encode()


def tile_records(base, folder, archive=None):
    tiles, record = read_json(folder / "tiles.json")
    check_pin(tiles, TILES_PIN, "Copernicus tiles")
    digest = tiles["base"]["sha256"]
    original = original_base(base)
    require(hashlib.sha256(original).hexdigest() == digest, "tiles belong to a different base")
    if archive:
        path = archive / f"terrain-base-{digest}.json"
        require(regular(path).st_size == len(original) and path.read_bytes() == original,
                "wrong archived format-1 base")
    records = [record, {"name": "coverage.bin", **tiles["coverage"]}]
    for name, pair in tiles["bundles"].items():
        records.append({"name": name + ".bundle", **pair["bundle"]})
        records.append({"name": name + ".index.json", **pair["index"]})
    return records, tiles["products"][0]


def check_tile_index(name, index, size, coverage):
    require(index.get("format") == 1 and index.get("bundle") == name + ".bundle"
            and index.get("columns") == TILE_COLUMNS and index.get("bytes") == size,
            f"invalid index for {name}")
    face, bx, by = map(int, name.split("-")[1:])
    offset = 0
    seen = set()
    parents = {}
    for row in index["tiles"]:
        level, x, y, start, heights, flags, low, high, filled, adjusted = row
        require(all(type(n) is int for n in row[:8] + [adjusted])
                and level in (8, 9) and x >> (level-5) == bx and y >> (level-5) == by
                and (level, x, y) not in seen and start == offset and heights > 0 and flags > 0
                and heights + flags <= 8 << 20 and -11001 <= low <= high <= 9001
                and 0 <= filled <= 1 and 0 <= adjusted <= 256**2, f"invalid tile in {name}")
        seen.add((level, x, y))
        offset += heights + flags
        if level == 8:
            parents[(x, y)] = 0
        else:
            parent = (x // 2, y // 2)
            require(parent in parents, f"missing level-8 tile in {name}")
            parents[parent] += filled / 4
    require(offset == size and len(seen) == 5 * len(parents), f"incomplete bundle {name}")
    for (x, y), fraction in parents.items():
        pos = ((face * 256 + y) * 256 + x) * 2
        coverage[pos:pos+2] = bytes([9, round(255 * fraction)])


def check_tiles(folder):
    tiles, _ = read_json(folder / "tiles.json")
    check_pin(tiles, TILES_PIN, "Copernicus tiles")
    coverage = bytearray(6 * 256 * 256 * 2)
    for name, pair in tiles["bundles"].items():
        index, _ = read_json(folder / f"{name}.index.json")
        check_tile_index(name, index, pair["bundle"]["bytes"], coverage)
    require(coverage == (folder / "coverage.bin").read_bytes(), "tile coverage mismatch")


def inventory(roots, *, installing=False):
    base, record = read_json(roots["base"] / "terrain-base.json")
    require(base.get("format") == 2, "need format 2, see docs/earth-terrain-setup.md for migrate-bounds")
    check_pin(base, BASE_PIN, "format-2 base")
    identity = source_identity(base)
    support = base["surfaceBounds"]
    require(identity == support["sourceIdentity"], "height source identity mismatch")
    records = {"base": [record, *base["outputs"]]}
    schemas = {"base": 2, "static": 2}
    credits = {"base": base["citation"] + ". Do not use for navigation.",
               "static": "NOAA ETOPO 2022 and Natural Earth 5.1.2"}

    heights, record = read_json(roots["static"] / "heights.json")
    heights.pop("buildSeconds", None)
    check_pin(heights, STATIC_PIN, "static water reference")
    records["static"] = [record, *STATIC_FILES]

    if "colour" in roots:
        colour, record = read_json(roots["colour"] / "colour.json")
        # Rebuilding the same six BC1 files changes these two fields.
        colour.pop("builtAt", None)
        colour.pop("buildSeconds", None)
        check_pin(colour, COLOUR_PIN, "BC1 colour")
        records["colour"] = [record, *colour["files"]]
        schemas["colour"] = 1
        credits["colour"] = "Blue Marble Next Generation, August 2004, Reto Stöckli, NASA GSFC"

    if "tiles" in roots:
        records["tiles"], product = tile_records(base, roots["tiles"], roots["base"] if installing else None)
        schemas["tiles"] = 1
        credits["tiles"] = product["notice"] + ". " + product["liability"]

    files = [{**r, "name": f"{kind}/{r['name']}"} for kind, rows in records.items() for r in rows]
    return {"format": 1, "sourceSha256": identity, "schemas": schemas, "credits": credits, "files": files}


def members(roots, index):
    for record in index["files"]:
        kind, name = record["name"].split("/", 1)
        source = roots[kind] / name
        if source.parent != roots[kind]:
            directory(source.parent)
        info = regular(source)
        require(info.st_size == record["bytes"], f"size mismatch at {source}")
        yield record, source, info


def check_files(roots, index):
    for record, path, _ in members(roots, index):
        with path.open("rb") as handle:
            actual = hashlib.file_digest(handle, "sha256").hexdigest()
        require(actual == record["sha256"], f"SHA-256 mismatch at {path}")

    base, _ = read_json(roots["base"] / "terrain-base.json")
    check_pin(base, BASE_PIN, "format-2 base")

    def load(field):
        return (roots["base"] / base["surfaceBounds"][field]["file"]).read_bytes()

    def signed(field):
        values = array("h", load(field))
        if sys.byteorder == "big":
            values.byteswap()
        return values

    if "tiles" in roots:
        check_tiles(roots["tiles"])
    check_bounds(signed("solid"), signed("proxy"), load("noPackedSeaSupport"), base["layout"]["boundsLevels"])


def verify(root):
    root = directory(root)
    installed, _ = read_json(root / INDEX)
    kinds = ["base", "static"]
    kinds.extend(k for k in ("colour", "tiles") if (root / k).exists())
    roots = {k: directory(root / k) for k in kinds}
    index = inventory(roots)
    require(canonical(installed) == canonical(index), "stale or inconsistent terrain index")
    names = {r["name"] for r in index["files"]} | {INDEX}
    for path in root.rglob("*"):
        require(not path.is_symlink() and (path.is_dir() or path.relative_to(root).as_posix() in names),
                f"unexpected file or symlink at {path}")
    check_files(roots, index)
    print(f"Verified {len(index['files'])} files, height source {index['sourceSha256']}")


def destination(path, roots):
    path = path.expanduser()
    target = directory(path.parent) / path.name
    require(not os.path.lexists(target), "destination must be a new directory")
    repo = Path(__file__).resolve().parents[1]
    for parent in target.parents:
        require(parent != repo and not (parent / ".git").exists(), "choose a directory outside Git")
        require(parent.name not in {"public", "dist"} and not (parent / INDEX).exists(),
                "choose a directory outside public, dist and installed packs")
    for source in roots.values():
        require(not target.is_relative_to(source), "destination overlaps a source")
    serving = os.environ.get("TERRAIN_DIR")
    if serving:
        active = Path(serving).expanduser().resolve()
        require(not target.is_relative_to(active) and not active.is_relative_to(target),
                "destination overlaps TERRAIN_DIR")
    return target


def stage(target, roots, hardlink, dry_run):
    roots = {k: directory(path) for k, path in roots.items()}
    target = destination(target, roots)
    index = inventory(roots, installing=True)
    device = target.parent.stat().st_dev
    plan = []
    copied = linked = 0
    for record, source, info in members(roots, index):
        name = record["name"]
        share = hardlink and (name.endswith((".u16", ".bc1", ".bundle")) or name == "base/quality.u8")
        if share:
            require(device == info.st_dev, f"cannot hardlink across filesystems at {source}")
            linked += info.st_size
        else:
            copied += info.st_size
        plan.append((source, name, share))
    free = shutil.disk_usage(target.parent).free
    print(f"{len(plan)} files, {copied:,} bytes to copy, {linked:,} to link, {free:,} available", flush=True)
    require(free >= copied + (64 << 20), "insufficient space including 64 MiB reserve")
    if dry_run:
        check_files(roots, index)
        print("Dry run passed")
        return
    # Private, same-volume temporary directory. Shared files are never opened for write.
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".earth-") as tmp:
        root = Path(tmp)
        for source, name, share in plan:
            dest = root / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            if share:
                os.link(source, dest, follow_symlinks=False)
            else:
                shutil.copyfile(source, dest, follow_symlinks=False)
        (root / INDEX).write_bytes(canonical(index) + b"\n")
        verify(root)
        require(not os.path.lexists(target), "destination changed while staging")
        root.rename(target)
    print(f"Installed {target}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="fresh directory with an existing external parent")
    parser.add_argument("--base", type=Path, help="migrated format-2 base folder")
    parser.add_argument("--static", type=Path, help="folder containing heights.json and both water maps")
    parser.add_argument("--tiles", type=Path, help="optional complete T20 Copernicus tiles folder")
    parser.add_argument("--colour", type=Path, help="optional BC1 colour folder")
    parser.add_argument("--hardlink-immutable", action="store_true", help="share immutable raw payload inodes")
    parser.add_argument("--dry-run", action="store_true", help="verify input bytes and space without writing")
    parser.add_argument("--verify", action="store_true", help="recheck an existing installation")
    args = parser.parse_args()
    roots = {k: v for k, v in vars(args).items() if k in ("base", "static", "colour", "tiles") and v}
    if args.verify:
        if roots or args.dry_run or args.hardlink_immutable:
            parser.error("--verify takes only a destination")
        verify(args.destination)
    else:
        if not args.base or not args.static:
            parser.error("--base and --static are required for installation")
        stage(args.destination, roots, args.hardlink_immutable, args.dry_run)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(f"Terrain setup failed: {error}")
