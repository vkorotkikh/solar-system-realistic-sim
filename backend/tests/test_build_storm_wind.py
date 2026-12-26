"""The solar wind packer carries each measurement to Earth and averages it to five minutes."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('build_storm_wind', ROOT / 'scripts/build_storm_wind.py')
packer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(packer)

LEFT = datetime(2024, 5, 10, tzinfo=timezone.utc)


def wind(minutes, speed=500, skip=()):
    """A file in the form the magnetosphere model reads, one row a minute."""
    rows = ['Header text', '#COOR', 'GSM', '#START']
    for minute in range(minutes):
        if minute in skip:
            continue
        t = LEFT + timedelta(minutes=minute)
        rows.append(f'{t:%Y %m %d %H %M %S} 0 -2.0 3.0 {-minute / 10} {-speed} 0.0 0.0 {5 + minute % 2} 100000.0')
    return '\n'.join(rows)


def test_averages_five_minutes_at_the_time_of_arrival():
    packed = packer.pack(packer.read(wind(60)))
    # 22 Earth radii at 500 km/s take 280 seconds, so minute 1 arrives at 00:05:40.
    assert packed['start'] == '2024-05-10T00:05:00Z'
    assert len(packed['by']) == 11 and packed['filledSteps'] == 0
    assert packed['by'][3] == 30 and packed['speed'][3] == 500
    assert packed['bz'][1] == round(-10 * sum(range(6, 11)) / 50)
    assert packed['density'][0] == round(10 * (6 + 5 + 6 + 5 + 6) / 5)


def test_repeats_a_short_gap_and_refuses_a_long_one():
    packed = packer.pack(packer.read(wind(300, skip=range(101, 111))))
    assert packed['filledSteps'] == 2
    first = (101 + 5) // 5 - 1  # The step that minute 101 would have filled
    assert packed['bz'][first] == packed['bz'][first - 1] == packed['bz'][first + 1]
    with pytest.raises(ValueError, match='no solar wind'):
        packer.pack(packer.read(wind(300, skip=range(100, 200))))
