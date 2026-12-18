"""Offline staging regression tests using a miniature pinned dataset."""

import hashlib
import importlib.util
import json
from pathlib import Path
from struct import pack
import tempfile
import unittest
from unittest.mock import patch


spec = importlib.util.spec_from_file_location("stage", Path(__file__).with_name("stage-earth-terrain.py"))
stage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage)


def digest(body):
    return hashlib.sha256(body).hexdigest()


def write_file(root, name, body):
    (root / name).parent.mkdir(exist_ok=True)
    (root / name).write_bytes(body)
    return {"name": name, "bytes": len(body), "sha256": digest(body)}


class StageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name).resolve()
        self.dest = root / "pack"
        self.roots = {k: root / k for k in ("base", "static", "colour")}
        base, water, colour = self.roots.values()
        for folder in self.roots.values():
            folder.mkdir()
        files = [
            write_file(base, "faces/f0.u16", b"data"),
            write_file(base, "solid.i16", pack("<hh", -2, 3) * 6),
            write_file(base, "proxy.i16", pack("<hh", -2, 3) * 6),
            write_file(base, "coverage.u8", bytes(6)),
        ]
        support = {"sampling": "example", "solid": {"file": "solid.i16"}, "proxy": {"file": "proxy.i16"},
                   "noPackedSeaSupport": {"file": "coverage.u8"}}
        manifest = {"format": 2, "layout": {"interior": 4, "border": 1, "layer": 6, "face": 10,
                                             "quality": 5, "boundsLevels": 1},
                    "outputs": files, "surfaceBounds": support}
        support["sourceIdentity"] = stage.source_identity(manifest)
        write_file(base, "terrain-base.json", stage.canonical({**manifest, "citation": "test"}))
        height_files = [write_file(water, "heights.f16", b"water")]
        write_file(water, "heights.json", b'{"buildSeconds":1}')
        bc1 = {"files": [write_file(colour, "f0.bc1", b"pixels")]}
        write_file(colour, "colour.json", stage.canonical(bc1))
        self.enterContext(patch.multiple(stage, BASE_PIN=digest((base / "terrain-base.json").read_bytes()),
                                        COLOUR_PIN=digest(stage.canonical(bc1)), STATIC_PIN=digest(b"{}"),
                                        STATIC_FILES=height_files))
        self.enterContext(patch.dict(stage.os.environ, {"TERRAIN_DIR": ""}))

    def test_dry_run_and_recheck(self):
        stage.stage(self.dest, self.roots, True, True)
        self.assertFalse(self.dest.exists())
        stage.stage(self.dest, self.roots, True, False)
        for path in ("base/faces/f0.u16", "colour/f0.bc1"):
            self.assertTrue((self.dest / path).samefile(self.dest.parent / path))
        for path in ("base/terrain-base.json", "base/solid.i16", "colour/colour.json", "static/heights.f16"):
            self.assertFalse((self.dest / path).samefile(self.dest.parent / path))
        index = (self.dest / stage.INDEX).read_text()
        self.assertNotIn(str(self.dest.parent), index)
        self.assertEqual(len(json.loads(index)["files"]), 9)
        with self.assertRaisesRegex(ValueError, "new directory"):
            stage.stage(self.dest, self.roots, True, False)
        (self.dest / "static/heights.f16").write_bytes(b"wrong")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            stage.verify(self.dest)
        self.assertEqual((self.roots["static"] / "heights.f16").read_bytes(), b"water")

    def test_copy_without_optional_colour(self):
        del self.roots["colour"]
        stage.stage(self.dest, self.roots, False, False)
        self.assertFalse((self.dest / "base/faces/f0.u16").samefile(self.roots["base"] / "faces/f0.u16"))
        self.assertFalse((self.dest / "colour").exists())
        (self.dest / stage.INDEX).write_text("{}")
        with self.assertRaisesRegex(ValueError, "stale"):
            stage.verify(self.dest)

    def test_changed_data_never_published(self):
        (self.roots["base"] / "faces/f0.u16").write_bytes(b"bad!")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            stage.stage(self.dest, self.roots, True, False)
        self.assertFalse(self.dest.exists())
        self.assertFalse(list(self.dest.parent.glob(".earth-*")))

    def test_insufficient_space(self):
        with patch.object(stage.shutil, "disk_usage") as usage:
            usage.return_value.free = 0
            with self.assertRaisesRegex(ValueError, "insufficient space"):
                stage.stage(self.dest, self.roots, True, False)
        self.assertFalse(self.dest.exists())

    def test_untrusted_manifests(self):
        for text, why in [('{"format":1}', "migrate-bounds"), ('{"a":2,"a":3}', "duplicate"),
                          ('{"format":2,"x":1e999}', "JSON"), ('{"format":2,"outputs":["../x"]}', "unrecognized")]:
            (self.roots["base"] / "terrain-base.json").write_text(text)
            with self.assertRaisesRegex(ValueError, why):
                stage.inventory(self.roots)

    def test_overlap_and_symlinks(self):
        with self.assertRaisesRegex(ValueError, "overlaps"):
            stage.destination(self.roots["base"] / "fresh", self.roots)
        with self.assertRaisesRegex(ValueError, "outside Git"):
            stage.destination(Path(__file__).with_name("unused-data"), self.roots)
        base = self.roots["base"]
        (base / "faces").rename(base / "elsewhere")
        (base / "faces").symlink_to(base / "elsewhere", target_is_directory=True)
        with self.assertRaisesRegex(ValueError, "symbolic link"):
            stage.stage(self.dest, self.roots, True, True)

    def test_parent_bounds_and_coverage(self):
        ranges = [-1, 3] * 30
        stage.check_bounds(ranges, ranges, bytes(30), 2)
        with self.assertRaisesRegex(ValueError, "parent"):
            stage.check_bounds(ranges, ranges[:-1] + [4], bytes(30), 2)
        with self.assertRaisesRegex(ValueError, "parent"):
            stage.check_bounds(ranges, ranges, bytes([1]) + bytes(29), 2)
        with self.assertRaisesRegex(ValueError, "invalid"):
            stage.check_bounds(ranges, ranges, bytes([2]) * 30, 2)


if __name__ == "__main__":
    unittest.main()
