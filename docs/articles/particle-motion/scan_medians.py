"""Print the SVG chart inputs from a directory of NASA SPDF merged hourly files.

Use python scan_medians.py <directory> after downloading uly_YYYY.asc for
1994–95, 2000–01 and 2007–08 from https://spdf.gsfc.nasa.gov/pub/data/ulysses/merged/
Columns and missing samples follow ulymgd.txt in the same archive.
"""

import json
import math
from pathlib import Path
from statistics import median
import sys


def scan(folder, year, first_day, last_day):
    bins = [[] for _ in range(16)]
    equator, polar, offsets = [], [], []
    for current in (year, year + 1):
        with (folder / f"uly_{current}.asc").open(encoding="ascii") as rows:
            for line in rows:
                fields = line.split()
                day = int(fields[1])
                if (current == year and day < first_day) or (current != year and day > last_day):
                    continue
                radius, latitude = map(float, fields[3:5])
                speed, theta, phi, density = map(float, fields[11:15])
                if not (0 < radius <= 3 and abs(latitude) <= 90 and 0 < speed < 9999.9
                        and abs(theta) <= 90 and abs(phi) <= 360 and 0 < density < 99.99999):
                    continue
                # Include the turnarounds at ±80.2° in the two end bins.
                index = min(15, max(0, math.floor((latitude + 80) / 10)))
                bins[index].append(speed)
                cosine = math.cos(math.radians(theta)) * math.cos(math.radians(phi))
                offsets.append(math.degrees(math.acos(cosine)))
                sine = abs(math.sin(math.radians(latitude)))
                if sine < 1 / 3:
                    equator.append(speed)
                if sine >= 5 / 6:
                    polar.append(speed)
    return dict(year=f"{year}–{year + 1}", count=sum(map(len, bins)),
                low=median(equator), high=median(polar), offset=round(median(offsets), 1),
                speeds=[round(median(samples), 1) for samples in bins])


if __name__ == "__main__":
    windows = [(1994, 256, 213), (2000, 329, 285), (2007, 38, 13)]
    print(json.dumps([scan(Path(sys.argv[1]), *window) for window in windows], ensure_ascii=False))
