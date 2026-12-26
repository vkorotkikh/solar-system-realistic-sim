#!/usr/bin/env python3
"""Where could solar protons get in during the storm of May 10 to 12, 2024?

  python job.py check                    compare with published values, about 2 minutes on a CPU
  python job.py bench                    time this machine and estimate every size of run
  python job.py run --size tiny          a coarse map for each hour, the only size for a CPU
  python job.py run --size quick         the same, fine enough to look at
  python job.py run --size full --shard 1/4 --device cuda:0
  python job.py pack --size full         turn the maps into one file for the browser

A run writes one file for each moment and skips those it finds, so it can be stopped and
started again. Shards share nothing: they can be four cards in one machine or in four.
"""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import time

import numpy as np
import warp as wp

import storm_field as sf
import tracer as tr

HERE = Path(__file__).resolve().parent
WIND = HERE.parents[1] / 'public/data/solar-wind-2024-05.json'
# Kinetic energy in MeV. GOES counts protons above 10, 30, 60 and 100 MeV.
SIZES = {
    'tiny': dict(minutes=60, height=[500], latitude=5, longitude=15, energies=[10, 30, 100], directions=12),
    'quick': dict(minutes=30, height=[500], latitude=2.5, longitude=5, energies=[10, 30, 60, 100, 300, 1000], directions=32),
    'full': dict(minutes=5, height=[500], latitude=2, longitude=5,
                 energies=[10, 14, 20, 30, 42, 60, 85, 100, 150, 220, 300, 500, 800, 1500], directions=128),
    'fleet': dict(minutes=5, height=[500, 800, 1200, 20_200], latitude=1, longitude=4,
                  energies=[10, 14, 20, 30, 42, 60, 85, 100, 150, 220, 300, 500, 800, 1500], directions=256),
}
# Protons this far under the cutoff of a dipole are not traced: they cost the most and none gets in.
# At the peak of this storm the lowest that did was at 0.06 of it.
HOPELESS = 0.02


def storm_drivers(path=WIND):
    """Time and TS05 inputs at each five-minute step. Twin of stormHistory in solarWind.ts."""
    file = json.loads(path.read_text())
    feeds = np.array([[0.39, 0.39, 0.80, 0.87], [0.70, 0.46, 0.18, 0.67], [0.031, 0.39, 2.32, 1.32],
                      [0.58, 0.42, 1.25, 1.29], [1.15, 0.41, 1.60, 0.69], [0.88, 1.29, 2.40, 0.53]])
    start, hours = datetime.fromisoformat(file['start']), file['stepMinutes'] / 60
    w, ring, out = np.zeros(6), 0.0, []
    for step, (by, bz, speed, density) in enumerate(zip(file['by'], file['bz'], file['speed'], file['density'])):
        by, bz, density = by / 10, bz / 10, density / 10
        south, pressure = max(0.0, -bz), 1.937e-6 * density * speed ** 2
        decay = feeds[:, 0]
        feed = (density / 5) ** feeds[:, 1] * (speed / 400) ** feeds[:, 2] * (south / 5) ** feeds[:, 3]
        w = w * np.exp(-decay * hours) + decay * hours * feed
        electric = south * speed / 1000
        ring = ring * np.exp(-hours / (2.4 * np.exp(9.74 / (4.69 + electric)))) - 4.4 * max(0.0, electric - 0.49) * hours
        out.append((start + timedelta(hours=step * hours),
                    dict(pressure=pressure, dst=1.5 * ring + 7.26 * pressure ** 0.5 - 11, by=by, bz=bz, w=w.copy())))
    return out


def storm_tracer(when, drivers, device, **options):
    axes, tilt = tr.solar_axes(when)
    # No proton that stayed within half of the distance to the magnetopause got out in tests at 10 to 100 MeV.
    nose = (sf.EDGE_CENTER + sf.EDGE_SIZE * (sf.EDGE - 1)) / (drivers['pressure'] / 2) ** 0.152759
    return tr.Tracer(tr.decimal_year(when), axes, tr.Table.of(tilt, drivers=drivers), device, **{'inner': 0.45 * nose, **options})


def grid(size):
    latitude = np.arange(-90, 90.1, size['latitude'])
    return latitude, np.arange(-180, 180, size['longitude'])


def map_access(tracer, size, batch=2_000_000):
    """Share of directions from which protons arrive: [height, latitude, longitude, energy], 0 to 1.
    Directions blocked by Earth count as closed, so an open sky in low orbit gives about 0.65."""
    latitude, longitude = grid(size)
    gv, directions = tr.rigidity(np.array(size['energies']) / 1000), tr.sphere(size['directions'])
    lat, lon = (axis.ravel() for axis in np.meshgrid(latitude, longitude, indexing='ij'))
    maps = []
    for height in size['height']:
        start, _ = tr.place(lat, lon, height)
        open_share = np.zeros((len(start), len(gv)))
        pairs = np.argwhere(gv > size.get('hopeless', HOPELESS) * tracer.vertical_limit(start)[:, None])
        per_batch = max(1, batch // len(directions))
        for first in range(0, len(pairs), per_batch):
            site, energy = pairs[first:first + per_batch].T
            fate, _, _ = tracer.trace(np.repeat(start[site], len(directions), 0), np.tile(directions, (len(site), 1)),
                                      np.repeat(gv[energy], len(directions)))
            open_share[site, energy] = (fate == tr.ESCAPED).reshape(len(site), len(directions)).mean(1)
        maps.append(open_share.reshape(len(latitude), len(longitude), len(gv)))
    return np.array(maps)


# ---------------------------------------------------------------- check

# Effective vertical cutoffs in GV on December 13, 2006 at 03:00 UTC, IGRF and T89 at Kp 4, from 20 km:
# Larsen, Mishev and Usoskin (2023), doi 10.1029/2022JA031061, table 1. MAGNETOCOSMICS, then OTSO.
STATIONS = [('Rome', 41.86, 12.47, 6.091, 6.089), ('Lomnicky stit', 49.20, 20.22, 3.633, 3.644),
            ('Kingston', -42.99, 147.29, 1.725, 1.738), ('Kerguelen', -49.35, 70.25, 0.933, 0.947),
            ('Calgary', 51.08, -114.13, 0.920, 0.924), ('Oulu', 65.05, 25.47, 0.622, 0.647),
            ('Apatity', 67.57, 33.40, 0.516, 0.527), ('Tixie Bay', 71.36, 128.54, 0.416, 0.441),
            ('Fort Smith', 60.02, -111.93, 0.158, 0.167), ('Terre Adelie', -66.65, 140.00, 0.0, 0.0)]
# The Greenwich meridian in 2015 with IGRF alone, the same paper's table A1: OTSO, MAGNETOCOSMICS, Shea and Smart, COR.
MERIDIAN = {60: (1.22, 1.25, 1.13, 1.13), 30: (11.78, 11.95, 11.73, 11.69), 0: (13.45, 12.66, 13.56, 13.68),
            -30: (5.37, 5.38, 5.53, 5.26), -60: (1.52, 1.59, 1.43, 1.38)}


def check(device):
    failures = []

    def verdict(name, value, low, high):
        good = low <= value <= high
        failures.extend([] if good else [name])
        print(f"  {'ok  ' if good else 'FAIL'} {name}: {value:.4g} (expected {low:.4g} to {high:.4g})")

    print('Storm field against the browser version, 240 places')
    reference = json.loads((HERE / 'browser_field.json').read_text())
    worst = max(np.abs(np.array(sf.t89(sf.T89_LEVELS[c['kp']], c['tilt'], *c['at'])) - c['b']).max() for c in reference['t89'])
    states = [[sf.ts05_state(*(d[key] for key in ('pressure', 'dst', 'by', 'bz', 'w')), c['tilt']) for d in [reference['drivers'][c['drivers']]]][0]
              for c in reference['ts05']]
    worst = max(worst, max(np.abs(np.array(sf.ts05(*state, *c['at'])) - c['b']).max() for state, c in zip(states, reference['ts05'])))
    verdict('largest difference, nT', worst, 0, 1e-6)

    print('Forbidden cone of a pure dipole (Stormer, 1955)')
    empty = tr.Table(np.zeros((2, 2, 2, 4), np.float32), (-30, -30, -30), 60.0)
    dipole = tr.Tracer(2015.0, np.eye(3), empty, device, longest=100, floor_km=-7000)  # No air, so only the field stops a proton
    rows = tr.igrf(2015.0)
    strength = -float(rows[1, 0])
    rows[:, :2] = 0
    rows[1, 0] = -strength
    dipole.world.gh = wp.array(rows, dtype=wp.vec4, device=dipole.device)
    for name, up, east, eastness in (('vertical', 1, 0, 0), ('from the west', 0, -1, -1), ('from the east', 0, 1, 1)):
        for latitude in (15, 40):
            c = np.cos(np.radians(latitude))
            limit = strength * 1e-9 * tr.EARTH_KM * 1e3 * 0.299792458 * c ** 4 / (1 + np.sqrt(1 - eastness * c ** 3)) ** 2
            start = np.array([[c, 0, np.sin(np.radians(latitude))]])
            look = up * start + east * np.array([[0, 1, 0]])
            gv = np.linspace(0.8, 1.6, 400) * limit
            fate, _, _ = dipole.trace(np.repeat(start, 400, 0), np.repeat(look, 400, 0), gv)
            verdict(f'{name} at {latitude} deg, lowest open rigidity over the limit of {limit:.2f} GV',
                    gv[fate == tr.ESCAPED].min() / limit, 0.99, 1.35)

    print('Vertical cutoffs in 2015 with Earth\'s own field alone, against four published codes')
    alone = tr.Tracer(2015.0, np.eye(3), empty, device, longest=100)
    found = tr.vertical_cutoffs(alone, list(MERIDIAN), [0] * len(MERIDIAN), 20, 16, 0.02)
    for (latitude, published), value in zip(MERIDIAN.items(), found):
        verdict(f'{latitude} deg, GV', value, min(published) - 0.05, max(published) + 0.05)

    print('Vertical cutoffs with storm currents, against two published codes')
    when = datetime(2006, 12, 13, 3, tzinfo=timezone.utc)
    axes, tilt = tr.solar_axes(when)
    # Both codes give up on a proton after about 100 Earth radii. Near the poles that choice matters.
    disturbed = tr.Tracer(tr.decimal_year(when), axes, tr.Table.of(tilt, kp=4), device, longest=100)
    found = np.concatenate([
        tr.vertical_cutoffs(disturbed, *zip(*[s[1:3] for s in STATIONS[:2]]), 20, 7, 0.01),
        tr.vertical_cutoffs(disturbed, *zip(*[s[1:3] for s in STATIONS[2:]]), 20, 2.2, 0.004)])
    for (name, _, _, *published), value in zip(STATIONS, found):
        verdict(f'{name}, GV', value, min(published) - 0.12, max(published) + 0.12)

    print('Everything matches.' if not failures else f'{len(failures)} checks failed: do not run the job.')
    return not failures


# ---------------------------------------------------------------- run

def moments(size):
    return [(when, drivers) for when, drivers in storm_drivers() if (when.hour * 60 + when.minute) % size['minutes'] == 0]


def traces(size):
    latitude, longitude = grid(size)
    return len(latitude) * len(longitude) * len(size['height']) * len(size['energies']) * size['directions']


def bench(device):
    when, drivers = storm_drivers()[240]
    began = time.perf_counter()
    tracer = storm_tracer(when, drivers, device)
    table = time.perf_counter() - began
    size = {**SIZES['full'], 'latitude': 15, 'longitude': 45, 'directions': 512 if tracer.device.is_cuda else 2}
    map_access(tracer, {**size, 'directions': 1, 'longitude': 180})  # Compile first.
    tracer.steps, began = 0, time.perf_counter()
    map_access(tracer, size)
    seconds = time.perf_counter() - began
    rate = traces(size) / seconds
    print(f'{tracer.device.name}: {tracer.steps / seconds:.3g} steps and {rate:.3g} protons a second, {table:.1f} s to set up each moment')
    for name, plan in SIZES.items():
        count, each = len(moments(plan)), traces(plan)
        hours = count * (each / rate + table) / 3600
        print(f'  {name}: {count} moments of {each:.3g} protons, about {hours:.2g} h on one of these and {hours / 4:.2g} h on four')


def run(name, out, device, shard):
    size, (part, parts) = SIZES[name], shard
    out.mkdir(parents=True, exist_ok=True)
    todo = moments(size)[part - 1::parts]
    began, done = time.perf_counter(), 0
    for index, (when, drivers) in enumerate(todo, 1):
        path = out / f'{name}-{when:%Y%m%dT%H%M}.npz'
        if path.exists():
            continue
        access = map_access(storm_tracer(when, drivers, device), size)
        partial = path.with_suffix('.part')
        with partial.open('wb') as file:
            np.savez_compressed(file, access=np.round(access * 255).astype(np.uint8), time=when.isoformat(), dst=drivers['dst'],
                                pressure=drivers['pressure'], bz=drivers['bz'])
        partial.rename(path)
        done += 1
        left = (time.perf_counter() - began) / done * (len(todo) - index)
        print(f'{index} of {len(todo)}: {when:%b %d %H:%M} UTC, about {left / 60:.0f} min left', flush=True)


def pack(name, out):
    """One uint8 a cell for the browser: [time, height, latitude, longitude, energy], with a description beside it."""
    size = SIZES[name]
    files = [out / f'{name}-{when:%Y%m%dT%H%M}.npz' for when, _ in moments(size)]
    missing = [file.name for file in files if not file.exists()]
    if missing:
        raise SystemExit(f'{len(missing)} of {len(files)} moments are missing, first {missing[0]}')
    maps = [np.load(file) for file in files]
    data = np.stack([m['access'] for m in maps])
    (out / f'{name}.bin').write_bytes(data.tobytes())
    (out / f'{name}.json').write_text(json.dumps(dict(
        shape=data.shape, axes=['time', 'height', 'latitude', 'longitude', 'energy'], times=[str(m['time']) for m in maps],
        heightKm=size['height'], latitudeStep=size['latitude'], longitudeStep=size['longitude'], energiesMeV=size['energies'],
        directions=size['directions'], units='share of all directions from which protons arrive, 0 to 255')) + '\n')
    print(f'{data.nbytes / 1e6:.1f} MB before compression, from {len(files)} moments')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('task', choices=['check', 'bench', 'run', 'pack'])
    parser.add_argument('--size', choices=SIZES, default='quick')
    parser.add_argument('--out', type=Path, default=HERE / 'out')
    parser.add_argument('--device', help='cuda:0, cuda:1, ... or cpu. The first card by default')
    parser.add_argument('--shard', default='1/1', help='which part of how many, such as 2/4')
    args = parser.parse_args()
    wp.config.quiet = True
    wp.init()
    if args.task == 'check':
        raise SystemExit(0 if check(args.device) else 1)
    if args.task == 'bench':
        bench(args.device)
    elif args.task == 'run':
        part, parts = map(int, args.shard.split('/'))
        if not 1 <= part <= parts:
            raise SystemExit('--shard must look like 2/4')
        run(args.size, args.out, args.device, (part, parts))
    else:
        pack(args.size, args.out)


if __name__ == '__main__':
    main()
