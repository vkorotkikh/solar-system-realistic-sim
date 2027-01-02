"""Check the downloadable shipyard models in glTF's Y-up, metre-based frame."""

import json
import re
import struct
from io import BytesIO
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

MODELS = (
    Path(__file__).resolve().parents[1]
    / "shipyard/Martian/battlecruiser-heavy-v3/models"
)


def _glb(filename):
    data = (MODELS / filename).read_bytes()
    magic, version, size, json_size, kind = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, size, kind) == (b"glTF", 2, len(data), b"JSON")
    end = 20 + json_size
    doc = json.loads(data[20:end])
    binary = memoryview(data)[end + 8 :]
    assert struct.unpack_from("<I4s", data, end) == (len(binary), b"BIN\0")
    assert 0 <= len(binary) - doc["buffers"][0]["byteLength"] <= 3

    views = []
    for entry in doc["bufferViews"]:
        offset = entry.get("byteOffset", 0)
        end = offset + entry["byteLength"]
        assert entry["buffer"] == 0 and 0 <= offset < end <= len(binary)
        views.append(binary[offset:end])

    # GLTFExporter writes tightly packed attributes and column-major node matrices.
    def accessor(index, width):
        entry = doc["accessors"][index]
        dtype = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[
            entry["componentType"]
        ]
        return np.frombuffer(
            views[entry["bufferView"]], dtype, count=entry["count"] * width
        )

    def vertices(index, parent):
        node = doc["nodes"][index]
        world = parent @ np.reshape(node.get("matrix", np.eye(4)), (4, 4), order="F")
        if "mesh" in node:
            for primitive in doc["meshes"][node["mesh"]]["primitives"]:
                xyz = accessor(primitive["attributes"]["POSITION"], 3).reshape(-1, 3)
                if "indices" in primitive:
                    xyz = xyz[accessor(primitive["indices"], 1)]
                assert len(xyz) > 0 and len(xyz) % 3 == 0
                yield xyz @ world[:3, :3].T + world[:3, 3]
        for child in node.get("children", []):
            yield from vertices(child, world)

    roots = doc["scenes"][doc["scene"]]["nodes"]
    points = np.vstack([p for root in roots for p in vertices(root, np.eye(4))])
    assert np.isfinite(points).all()
    return doc, views, points


def test_arsia_stands_on_its_engines_and_embeds_armour_maps():
    doc, views, points = _glb("battlecruiser-heavy-v3.glb")
    assert [points[:, 1].min(), points[:, 1].max()] == pytest.approx([0, 563])

    tower = next(n for n in doc["nodes"] if n.get("extras", {}).get("key") == "tower")
    primitive = doc["meshes"][tower["mesh"]]["primitives"][0]
    assert {"NORMAL", "TEXCOORD_0"} <= primitive["attributes"].keys()
    material = doc["materials"][primitive["material"]]
    pbr = material["pbrMetallicRoughness"]
    maps = (
        pbr["baseColorTexture"],
        pbr["metallicRoughnessTexture"],
        material["normalTexture"],
    )
    sources = {doc["textures"][texture["index"]]["source"] for texture in maps}
    assert len(sources) == len(maps)
    for source in sources:
        image = doc["images"][source]
        assert image["mimeType"] == "image/png"
        with Image.open(BytesIO(views[image["bufferView"]]), formats=["PNG"]) as png:
            png.verify()


def test_kite_upright_envelope_and_cutaway_groups():
    doc, _, points = _glb("kite-corvette.glb")
    beam, height, depth = np.ptp(points, axis=0)
    assert (beam, height) == pytest.approx((24.2, 67.5))
    assert depth == pytest.approx(20.36)
    # In the upright GLB, the widest points are the two shoulder guns.
    # Each shield runs 0.80 m aft and 0.64 m forward of its mounting axis.
    for side in (-1, 1):
        shield = points[np.isclose(points[:, 0], side * beam / 2)]
        assert (shield[:, 1].min(), shield[:, 1].max()) == pytest.approx((2.16 - .8, 2.16 + .64))
        assert np.allclose(shield[:, 2], 0)
    nodes = doc["nodes"]
    root = nodes[doc["scenes"][doc["scene"]]["nodes"][0]]
    # A centred ship retains the same envelope upside down. Local +Z points to the bow.
    transform = np.reshape(root["matrix"], (4, 4), order="F")
    assert transform[:3, 2] == pytest.approx([0, 1, 0])
    groups = {nodes[i]["name"]: nodes[i] for i in root["children"]}
    assert groups["Ventral armour"]["children"]
    decks = [nodes[i] for i in groups["Ten pressure decks"]["children"]]
    assert decks and all("mesh" in node for node in decks)
    assert all(node.get("name") != "Selected compartment" for node in nodes)

    # Eight fixed stair flights run to starboard from D10 to D02. In the
    # upright GLB +Z is ventral. Probe flat faces crossing each tread centre.
    faces = points.reshape(-1, 3, 3)
    flat = faces[np.ptp(faces[:, :, 1], axis=1) < 1e-6]
    low, high = flat.min(axis=1), flat.max(axis=1)
    section = (low[:, 2] <= 2.96) & (high[:, 2] >= 2.96)
    low, high = low[section], high[section]
    for deck in range(8):
        for step in range(1, 12):
            x = -.72 + 1.52 * step / 12
            height = -13.75 + 3.25 * (deck + step / 12)
            tread = (low[:, 0] <= x) & (high[:, 0] >= x)
            assert np.isclose(low[tread, 1], height).any(), (10 - deck, step)


@pytest.mark.parametrize("page", ["index.html", "range.html"])
def test_offline_pages_bundle_the_current_flight_manifest(page):
    # The pages carry a minified copy of flight.json. A partial rebuild can
    # refresh the drawn parts and leave the old mass properties behind.
    spec = json.loads((MODELS.parent / "flight.json").read_text())
    text = (MODELS.parent / page).read_text(encoding="utf-8")

    def numbers(source):
        return [float(n) for n in re.findall(r"-?[\d.]+(?:e-?\d+)?", source)]

    bundled = [numbers(centre) + numbers(tensor) for centre, tensor in
               re.findall(r"dryComM:\[(.*?)\],dryInertiaKgM2:\[(\[.*?\])\]", text)]
    assert [*spec["dryComM"], *np.ravel(spec["dryInertiaKgM2"])] in bundled
    kite = spec["corvette"]
    ((volume, offset, moments),) = re.findall(
        r"displacementM3:([^,]+),comOffsetZM:([^,]+),specificInertiaM2:\[([^]]+)\]", text
    )
    assert float(volume) == kite["displacementM3"]
    assert float(offset) == kite["comOffsetZM"]
    assert numbers(moments) == kite["specificInertiaM2"]
    (brakes,) = re.findall(r"projectedCantDeg:(.*?)}", text)
    values = [part.split(":")[-1] for part in ("projectedCantDeg:" + brakes).split(",")]
    assert [float(value) for value in values] == list(spec["brakes"].values())
