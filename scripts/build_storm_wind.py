#!/usr/bin/env python3
"""Average measured solar wind to five minutes for the storm field, with the standard library.

SOURCE is a solar wind file in the form BATS-R-US reads: after a #START line, each row has
year month day hour minute second millisecond, then Bx By Bz (GSM nT), Vx Vy Vz (km/s),
protons per cm3 and temperature (K). The May 2024 file is
https://github.com/spacecataz/swmf_runfiles/blob/main/May2024/IMF_wind_propagated.dat
which carries NASA Wind measurements forward from L1 to 32 Earth radii.
See docs/storm-magnetosphere.md.
"""
import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
import math
from pathlib import Path

STEP = timedelta(minutes=5)
EARTH_RADIUS_KM = 6371.2
# From where the file leaves the wind to about where it meets the magnetosphere.
FROM_RE, TO_RE = 32, 10
OUTPUT = Path(__file__).resolve().parents[1] / 'public/data'


def read(text):
    """Yield (arrival time, By, Bz, speed, density)."""
    for line in text.split('#START', 1)[1].splitlines():
        cells = line.split()
        if len(cells) != 15:
            continue
        year, month, day, hour, minute, second, ms = map(int, cells[:7])
        _, by, bz, vx, vy, vz, density, _ = map(float, cells[7:])
        left = datetime(year, month, day, hour, minute, second, ms * 1000, tzinfo=timezone.utc)
        yield (left + timedelta(seconds=(FROM_RE - TO_RE) * EARTH_RADIUS_KM / -vx),
               by, bz, math.sqrt(vx * vx + vy * vy + vz * vz), density)


def pack(rows):
    """Five-minute means over the steps that the file covers in full. A step without data repeats the one before."""
    rows = sorted(rows)
    first = rows[0][0].replace(minute=0, second=0, microsecond=0)
    while first < rows[0][0]:
        first += STEP
    count = (rows[-1][0] - first) // STEP
    bins = [[] for _ in range(count)]
    for time, *values in rows:
        index = (time - first) // STEP
        if 0 <= index < count:
            bins[index].append(values)
    columns, empty = [[], [], [], []], 0
    for index, cell in enumerate(bins):
        if cell:
            by, bz, speed, density = (sum(value) / len(cell) for value in zip(*cell))
            step = (round(by * 10), round(bz * 10), round(speed), round(density * 10))
        else:
            empty += 1
            step = tuple(column[-1] for column in columns)
        for column, value in zip(columns, step):
            column.append(value)
    if not count or empty > count * 0.05:
        raise ValueError(f'{empty} of {count} five-minute steps have no solar wind')
    by, bz, speed, density = columns
    return {'start': first.strftime('%Y-%m-%dT%H:%M:%SZ'), 'stepMinutes': 5, 'filledSteps': empty,
            'units': 'By and Bz in 0.1 nT (GSM), speed in km/s, density in 0.1 protons per cm3',
            'by': by, 'bz': bz, 'speed': speed, 'density': density}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('source', type=Path)
    parser.add_argument('name', help='output name, such as solar-wind-2024-05')
    parser.add_argument('--check', action='store_true', help='compare with the packed file and write nothing')
    args = parser.parse_args()
    source = args.source.read_bytes()
    result = {'schemaVersion': 1, **pack(read(source.decode())), 'sourceSha256': hashlib.sha256(source).hexdigest(),
              'credit': 'NASA Wind: MFI and SWE, through CDAWeb. Carried to 32 Earth radii by the swmf_runfiles '
                        'project, MIT License, copyright 2020 spacecataz.'}
    text = json.dumps(result, separators=(',', ':')) + '\n'
    target = OUTPUT / f'{args.name}.json'
    if args.check:
        if target.read_text() != text:
            raise SystemExit(f'{target} differs from {args.source}')
    else:
        target.write_text(text)
    print(f"{len(result['by'])} steps from {result['start']}, {result['filledSteps']} filled, {len(text)} bytes")


if __name__ == '__main__':
    main()
