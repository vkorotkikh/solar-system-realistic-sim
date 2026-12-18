"""Numerical checks for the illustrative Earth atmosphere table."""
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import subprocess
import sys

import pytest


SCRIPT = Path(__file__).with_name('build_atmosphere_table.py')


def builder():
    assert SCRIPT.is_file(), 'The atmosphere generator must exist'
    spec = importlib.util.spec_from_file_location('atmosphere_builder', SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_uniform_and_exponential_columns_have_the_independent_closed_form():
    # protects: quadrature has km units, endpoint geometry and density normalization
    # fails_when: dt is omitted, metres replace km or the altitude is counted twice
    # no_claim: spherical LUT accuracy for a flattened Earth
    model = builder()
    assert model.integrate_density(6378.137, 1, 37, math.inf, 256) == pytest.approx(37, rel=0.01)
    expected = 8 * (1 - math.exp(-100 / 8))
    assert model.integrate_density(6378.137, 1, 100, 8, 512) == pytest.approx(expected, rel=0.01)
    expected_mie = 1.2 * math.exp(-2 / 1.2) * (1 - math.exp(-98 / 1.2))
    assert model.integrate_density(6380.137, 1, 98, 1.2, 512) == pytest.approx(expected_mie, rel=0.01)


def test_grazing_column_is_larger_than_vertical_and_top_is_empty():
    # protects: horizon rays retain their long near-surface path
    # fails_when: the horizon is approximated by the vertical column or exit is negative
    # no_claim: refracted horizon or aerosol variability
    model = builder()
    vertical = model.optical_lengths(0, 1, 512)
    tangent = model.optical_lengths(0, 0, 512)
    assert tangent[0] > 30 * vertical[0]
    assert tangent[1] > 80 * vertical[1]
    assert model.optical_lengths(100, 1, 128) == (0, 0)


def test_table_is_portable_finite_and_rebuilds_byte_identically(tmp_path):
    # protects: a timestamp/native endian conversion cannot silently change pinned assets
    # fails_when: output is nonfinite, lossy metadata or nondeterministic bytes are published
    # no_claim: uniform byte identity on every libm implementation; committed bytes are authoritative
    builder()
    outputs = [tmp_path / 'first', tmp_path / 'second']
    for output in outputs:
        subprocess.run([sys.executable, str(SCRIPT), '--output', str(output), '--width', '24',
                        '--height', '16', '--steps', '128'], check=True)
    for name in ('atmosphere-table.f16', 'atmosphere-table.json'):
        assert (outputs[0] / name).read_bytes() == (outputs[1] / name).read_bytes()
    data = (outputs[0] / 'atmosphere-table.f16').read_bytes()
    metadata = json.loads((outputs[0] / 'atmosphere-table.json').read_text())
    assert len(data) == 24 * 16 * 2 * 2
    values = [value[0] for value in struct.iter_unpack('<e', data)]
    assert all(math.isfinite(v) and v >= 0 for v in values)
    assert max(values) > 250
    assert metadata['encoding'] == 'little-endian-float16'
    assert metadata['channels'] == ['rayleighOpticalLengthKm', 'mieOpticalLengthKm']
    assert metadata['sha256'] == hashlib.sha256(data).hexdigest()


def test_committed_optical_lengths_use_the_generators_grid_and_channel_order():
    model = builder()
    folder = SCRIPT.resolve().parents[1] / 'public/data'
    data = (folder / 'atmosphere-table.f16').read_bytes()
    metadata = json.loads((folder / 'atmosphere-table.json').read_text())
    assert (metadata['width'], metadata['height']) == (256, 128)
    assert len(data) == metadata['bytes'] == 256 * 128 * 4
    assert metadata['sha256'] == hashlib.sha256(data).hexdigest()
    for x, y in ((0, 0), (255, 0), (17, 63), (255, 127)):
        h = 100 * (y / 127) ** 2
        horizon = -math.sqrt(1 - (6378.137 / (6378.137 + h)) ** 2)
        mu = horizon + (1 - horizon) * (x / 255) ** 2
        pixel = struct.unpack_from('<ee', data, 4 * (256 * y + x))
        assert pixel == pytest.approx(model.optical_lengths(h, mu), rel=5e-4, abs=3e-8)


def test_invalid_discretization_is_refused():
    # protects: an invalid command cannot produce misleading table metadata
    # fails_when: zero samples or a single texel are silently accepted
    # no_claim: every possible filesystem failure
    model = builder()
    with pytest.raises(ValueError):
        model.build_table(1, 16, 128)
    with pytest.raises(ValueError):
        model.build_table(16, 16, 0)
