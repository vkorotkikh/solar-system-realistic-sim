"""Pinned grayscale night lights, orientation and deterministic resampling."""
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image
import pytest

import build_earth_surface_maps as maps


def source(tmp_path, monkeypatch):
    values = np.zeros((12, 24), dtype=np.uint8)
    values[2:5, 18:22] = 255  # northern/eastern bright city; southwest is dark
    path = tmp_path / 'night.png'
    Image.fromarray(values).save(path)
    monkeypatch.setitem(maps.INPUTS, 'night', ('night.png', path.stat().st_size,
                         hashlib.sha256(path.read_bytes()).hexdigest(), 'test:fixture'))
    return path


def test_night_resampling_preserves_orientation_and_rebuilds(tmp_path, monkeypatch):
    # protects: north-up, east-right lights and deterministic grayscale output.
    # fails_when: axes flip, source channels change or output depends on run time.
    # no_claim: this synthetic image validates no historical city intensity.
    source(tmp_path, monkeypatch)
    first = maps.build_night(tmp_path, tmp_path / 'one', size=(48, 24))
    second = maps.build_night(tmp_path, tmp_path / 'two', size=(48, 24))
    assert first.read_bytes() == second.read_bytes()
    with Image.open(first) as image:
        assert image.mode == 'L' and image.size == (48, 24)
        assert image.getpixel((39, 6)) > 240
        assert image.getpixel((6, 18)) < 5


def test_night_refuses_changed_input_before_writing(tmp_path, monkeypatch):
    # protects: verified source bytes are required before publishing an output.
    # fails_when: only dimensions/length are checked or validation follows write.
    # no_claim: provider authenticity beyond the recorded cryptographic pin.
    path = source(tmp_path, monkeypatch)
    content = bytearray(path.read_bytes())
    content[-1] ^= 1
    path.write_bytes(content)
    with pytest.raises(ValueError, match='SHA-256'):
        maps.build_night(tmp_path, tmp_path / 'out', size=(48, 24))
    assert not (tmp_path / 'out').exists()


def test_night_command_needs_no_daytime_sources(tmp_path, monkeypatch):
    source(tmp_path, monkeypatch)
    out = tmp_path / 'out'
    build = maps.build_night
    monkeypatch.setattr(maps, 'build_night', lambda inputs, out: build(inputs, out, size=(48, 24)))
    maps.main(['--only', 'night', '--inputs', str(tmp_path), '--out', str(out)])
    assert [file.name for file in out.iterdir()] == ['earth_night_blackmarble_8192.jpg']


def test_committed_night_map_keeps_tokyo_bright_and_pacific_dark():
    # protects: the actual delivered map's geographic orientation and city signal.
    # fails_when: a wrong product/year asset or a flipped/global-background map ships.
    # no_claim: radiometric calibration, current lighting, or shader twilight behavior.
    path = Path(__file__).resolve().parents[1] / 'public/textures/surfaces/earth_night_blackmarble_8192.jpg'
    with Image.open(path) as image:
        assert image.mode == 'L' and image.size == (8192, 4096)
        def at(lat, lon):
            return image.getpixel((int((lon + 180) / 360 * image.width), int((90 - lat) / 180 * image.height)))
        assert at(35.68, 139.76) > 100
        assert at(35.68, -150) < 5
