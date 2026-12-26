#!/usr/bin/env python3
"""Pack measured Kp and 10.7 cm solar flux for the browser, with the standard library.

SOURCE is one file downloaded by hand, in either of two published formats:
  GFZ        https://kp.gfz.de/app/files/Kp_ap_Ap_SN_F107_since_1932.txt
  CelesTrak  https://celestrak.org/SpaceData/SW-All.txt
Both carry the same Kp from GFZ Potsdam and the same observed flux from Penticton.
Sunspot numbers have noncommercial terms of their own and are never read.
See docs/space-weather-and-magnetic-field.md.
"""
import argparse
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import struct

FIRST_DAY = date(1957, 10, 1)
OUTPUT = Path(__file__).resolve().parents[1] / 'public/data'
NAME = 'space-weather'
# ap for Kp = 0o, 0+, 1-, 1o ... 9-, 9o (Bartels; doi 10.1029/2020SW002641, table 1).
AP_BY_KP_THIRD = [0, 2, 3, 4, 5, 6, 7, 9, 12, 15, 18, 22, 27, 32, 39, 48, 56, 67, 80, 94,
                  111, 132, 154, 179, 207, 236, 300, 400]


def read_celestrak(lines):
    """Yield (day, Kp thirds, ap, flux, filled). Flux qualifier 4 marks interpolated days."""
    observed = False
    for line in lines:
        if line.startswith('BEGIN OBSERVED'):
            observed = True
        elif line.startswith('END OBSERVED'):
            return
        elif observed and line.strip():
            yield (date(int(line[0:4]), int(line[5:7]), int(line[8:10])),
                   [round(int(line[18 + 3 * i:21 + 3 * i]) * 0.3) for i in range(8)],
                   [int(line[46 + 4 * i:50 + 4 * i]) for i in range(8)],
                   float(line[112:118]), line[98:100].strip() == '4')


def read_gfz(lines):
    """Yield the same rows. Missing values are negative. A day without all of its Kp ends the record."""
    for line in lines:
        cells = line.split()
        if line.startswith('#') or not cells:
            continue
        kp = [float(cell) for cell in cells[7:15]]
        if min(kp) < 0:
            return
        flux = float(cells[25])
        yield (date(*map(int, cells[:3])), [round(3 * value) for value in kp],
               [int(cell) for cell in cells[15:23]], flux if flux > 0 else None, flux <= 0)


def read(text, through=None):
    lines = text.splitlines()
    reader = read_celestrak if lines[0].startswith('DATATYPE CssiSpaceWeather') else read_gfz
    rows = [row for row in reader(lines) if row[0] >= FIRST_DAY and (through is None or row[0] <= through)]
    while rows and rows[-1][3] is None:
        rows.pop()
    if not rows or rows[0][0] != FIRST_DAY or (through and rows[-1][0] != through):
        raise ValueError('the source does not cover the requested days')
    for index, (day, kp, ap, _, _) in enumerate(rows):
        if day != FIRST_DAY + timedelta(days=index):
            raise ValueError(f'missing or repeated day near {day}')
        if ap != [AP_BY_KP_THIRD[value] for value in kp]:
            raise ValueError(f'ap does not follow from Kp on {day}')
    return rows


def pack(rows):
    """Ten bytes a day: eight Kp values in thirds, then observed flux in tenths as uint16."""
    flux = [row[3] for row in rows]
    data = bytearray()
    for index, (_, kp, _, value, _) in enumerate(rows):
        if value is None:  # A day without a measurement takes the line between its neighbors.
            before = max(i for i in range(index) if flux[i] is not None)
            after = min(i for i in range(index, len(rows)) if flux[i] is not None)
            value = flux[before] + (flux[after] - flux[before]) * (index - before) / (after - before)
        data += struct.pack('<8BH', *kp, round(10 * value))
    return bytes(data)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('source', type=Path, help='file in the GFZ or CelesTrak format')
    parser.add_argument('--through', type=date.fromisoformat, help='last day to keep, YYYY-MM-DD')
    parser.add_argument('--check', action='store_true', help='compare with the packed file and write nothing')
    args = parser.parse_args()
    source = args.source.read_bytes()
    rows = read(source.decode('ascii'), args.through)
    data = pack(rows)
    metadata = {
        'schemaVersion': 1,
        'firstDay': rows[0][0].isoformat(),
        'lastDay': rows[-1][0].isoformat(),
        'days': len(rows),
        'encoding': '10 bytes a UTC day: Kp in thirds as 8 uint8, then observed F10.7 in tenths of a solar flux unit as little-endian uint16',
        'interpolatedFluxDays': [row[0].isoformat() for row in rows if row[4]],
        'bytes': len(data),
        'sha256': hashlib.sha256(data).hexdigest(),
        'sourceBytes': len(source),
        'sourceSha256': hashlib.sha256(source).hexdigest(),
        'credit': 'Kp: GFZ Helmholtz Centre for Geosciences, CC BY 4.0, doi 10.5880/Kp.0001. '
                  'F10.7: Dominion Radio Astrophysical Observatory, Natural Resources Canada. Compiled by CelesTrak.',
    }
    files = {f'{NAME}.bin': data, f'{NAME}.json': (json.dumps(metadata, indent=2) + '\n').encode()}
    for name, content in files.items():
        target = OUTPUT / name
        if not args.check:
            target.write_bytes(content)
        elif target.read_bytes() != content:
            raise SystemExit(f'{name} differs from this source')
    print(f"{metadata['days']} days, {metadata['firstDay']} to {metadata['lastDay']}, "
          f"{metadata['bytes']} bytes, SHA-256 {metadata['sha256']}")


if __name__ == '__main__':
    main()
