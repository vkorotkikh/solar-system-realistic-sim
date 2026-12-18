#!/usr/bin/env python3
"""T12 single-scattering solar-path LUT, generated with the Python standard library.

This is a spherical optical-depth approximation, not a measured atmosphere. The
runtime integrates finite view rays using WGS84 positions. No ozone, refraction,
multiple scattering, terrain shadow in the air or changing aerosol distribution.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct


RADIUS_KM = 6378.137
TOP_KM = 100.0
RAYLEIGH_KM = [0.005802, 0.013558, 0.0331]
MIE_EXTINCTION_KM = 0.005328 / 1.2
MIE_SCATTERING_KM = MIE_EXTINCTION_KM * 0.9
SOURCES = [
    'https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html',
    'https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html',
    'https://sebh.github.io/publications/egsr2020.pdf',
]


def integrate_density(radius_km, mu, distance_km, scale_height_km, steps=512):
    """Midpoint column integral in km of sea-level-equivalent density."""
    if steps < 1 or distance_km < 0 or scale_height_km <= 0:
        raise ValueError('positive integration steps/scale and nonnegative distance required')
    dt = distance_km / steps
    total = 0.0
    for i in range(steps):
        d = (i + 0.5) * dt
        altitude = max(0.0, math.sqrt(radius_km * radius_km + d * (d + 2 * radius_km * mu)) - RADIUS_KM)
        total += math.exp(-altitude / scale_height_km)
    return total * dt


def optical_lengths(height_km, mu, steps=512):
    """Solar column to the top; the LUT only stores rays which miss the ground."""
    r = RADIUS_KM + height_km
    top = RADIUS_KM + TOP_KM
    distance = max(0.0, -r * mu + math.sqrt(max(0.0, r * r * (mu * mu - 1) + top * top)))
    return (integrate_density(r, mu, distance, 8.0, steps),
            integrate_density(r, mu, distance, 1.2, steps))


def build_table(width=256, height=128, steps=512):
    if not 2 <= width <= 1024 or not 2 <= height <= 1024 or not 1 <= steps <= 8192:
        raise ValueError('width/height must be 2..1024 and integration steps 1..8192')
    data = bytearray()
    for y in range(height):
        h = TOP_KM * (y / (height - 1)) ** 2
        r = RADIUS_KM + h
        horizon = -math.sqrt(max(0.0, 1.0 - (RADIUS_KM / r) ** 2))
        for x in range(width):
            mu = horizon + (1 - horizon) * (x / (width - 1)) ** 2
            lengths = optical_lengths(h, mu, steps)
            data.extend(struct.pack('<ee', *lengths))
    metadata = {
        'schemaVersion': 1,
        'model': 'single-scattering-exponential-rgb-v1',
        'encoding': 'little-endian-float16',
        'width': width, 'height': height,
        'channels': ['rayleighOpticalLengthKm', 'mieOpticalLengthKm'],
        'coordinates': 'x=sqrt((mu-muHorizon)/(1-muHorizon)); y=sqrt(heightKm/topKm); endpoint grid',
        'referenceRadiusKm': RADIUS_KM, 'topKm': TOP_KM,
        'rayleighScaleHeightKm': 8, 'mieScaleHeightKm': 1.2,
        'rayleighScatteringPerKm': RAYLEIGH_KM,
        'mieScatteringPerKm': MIE_SCATTERING_KM,
        'mieExtinctionPerKm': MIE_EXTINCTION_KM, 'miePhaseG': 0.8,
        'solarIrradiance': [1, 1, 1],
        'integration': {'method': 'midpoint', 'steps': steps},
        'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
        'sources': SOURCES,
        'sourceReadDate': '2026-12-14',
        'appearance': 'illustrative; normalized white sunlight, no radiometric display calibration',
        'limitations': [
            'solar optical depths use a sphere of WGS84 equatorial radius; view geometry uses WGS84',
            'no ozone, multiple scattering, refraction or aerosol weather',
            'no clouds or terrain occlusion in solar optical depth; ellipsoid shadow only',
            'not a measured sky or climate model',
        ],
    }
    return bytes(data), metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'public/data')
    parser.add_argument('--width', type=int, default=256)
    parser.add_argument('--height', type=int, default=128)
    parser.add_argument('--steps', type=int, default=512)
    args = parser.parse_args()
    data, metadata = build_table(args.width, args.height, args.steps)
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / 'atmosphere-table.f16').write_bytes(data)
    (args.output / 'atmosphere-table.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
    print(f"Atmosphere: {len(data)} bytes, SHA-256 {metadata['sha256']}")


if __name__ == '__main__':
    main()
