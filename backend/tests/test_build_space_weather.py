"""The space weather packer reads both published formats to the same bytes."""
from __future__ import annotations

from datetime import date
import importlib.util
from pathlib import Path
import struct

import pytest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('build_space_weather', ROOT / 'scripts/build_space_weather.py')
packer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(packer)

# The first rows of CelesTrak's file, as published.
CELESTRAK = """\
DATATYPE CssiSpaceWeather
BEGIN OBSERVED
1957 10 01 1700 19 43 40 30 20 37 23 43 37 273  32  27  15   7  22   9  32  22  21 1.1 5 334 269.8 0 266.8 235.5 269.3 266.6 230.9
1957 10 02 1700 20 37 37 17 17 27 23 17 30 203  22  22   6   6  12   9   6  15  12 0.7 3 331 253.6 0 267.5 236.2 253.3 267.4 231.7
1957 10 03 1700 21 27 20 13 33 37 47 43 30 250  12   7   5  18  22  39  32  15  19 1.0 5 343 266.4 0 268.1 237.1 266.3 268.1 232.7
END OBSERVED
"""
DAYS = [((43, 40, 30, 20, 37, 23, 43, 37), 269.3), ((37, 37, 17, 17, 27, 23, 17, 30), 253.3),
        ((27, 20, 13, 33, 37, 47, 43, 30), 266.3)]


def gfz(without_flux=None):
    """The same days in GFZ's columns. A missing flux is -1.0 there."""
    rows = ['# LICENSE: CC BY 4.0, except for the sunspot numbers']
    for index, (kp, flux) in enumerate(DAYS):
        thirds = [round(value * 0.3) for value in kp]
        rows.append(' '.join(['1957', '10', f'{index + 1:02d}', '9405', '9405.5', '1700', '19']
                    + [f'{value / 3:.3f}' for value in thirds]
                    + [str(packer.AP_BY_KP_THIRD[value]) for value in thirds]
                    + ['15', '236', str(-1.0 if index == without_flux else flux), '269.0', '2']))
    return '\n'.join(rows)


def test_both_formats_give_the_same_measured_days():
    data = packer.pack(packer.read(CELESTRAK))
    assert data == packer.pack(packer.read(gfz()))
    assert struct.unpack('<8BH', data[:10]) == (13, 12, 9, 6, 11, 7, 13, 11, 2693)


def test_a_day_without_flux_is_interpolated_and_reported():
    rows = packer.read(gfz(without_flux=1))
    assert [row[4] for row in rows] == [False, True, False]
    assert struct.unpack('<H', packer.pack(rows)[18:20]) == (2678,)  # halfway from 269.3 to 266.3


@pytest.mark.parametrize('damage', [
    lambda text: text.replace('1957 10 02', '1957 10 05'),
    lambda text: text.replace('4.333', '5.000', 1),
    lambda text: text.replace('1957 10 01', '1956 10 01'),
])
def test_gaps_and_mismatched_indices_are_refused(damage):
    with pytest.raises(ValueError):
        packer.read(damage(gfz()), date(1957, 10, 3))
