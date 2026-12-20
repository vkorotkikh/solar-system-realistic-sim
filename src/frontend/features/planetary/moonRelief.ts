import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, SRGBColorSpace,
} from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

const WIDTH = 512;
const HEIGHT = WIDTH / 2;
const STEP = Math.PI / HEIGHT;
const cosLon = Float32Array.from({ length: WIDTH }, (_, x) => Math.cos(x * STEP));
const sinLon = Float32Array.from({ length: WIDTH }, (_, x) => Math.sin(x * STEP));

// Illustrative palettes and relative terrain strengths, not measured colours or topography.
interface Terrain {
  rgb: [number, number, number];
  impacts: number;
  faults?: number;
}
const terrains: Record<string, Terrain> = {
  'mars:deimos': { rgb: [177, 153, 136], impacts: 160 },
  'uranus:miranda': { rgb: [180, 177, 174], impacts: 270, faults: 0.9 },
  'uranus:ariel': { rgb: [197, 195, 193], impacts: 400, faults: 1 },
  'uranus:umbriel': { rgb: [120, 118, 121], impacts: 860 },
  'uranus:titania': { rgb: [166, 157, 150], impacts: 650, faults: 0.55 },
  'uranus:oberon': { rgb: [153, 140, 133], impacts: 980 },
  'neptune:triton': { rgb: [195, 183, 169], impacts: 45, faults: 0.4 },
  'saturn:titan': { rgb: [221, 165, 89], impacts: 0 },
};

// Stamp bowl floors, rims and brighter excavated material. A dot product gives
// spherical distance across the antimeridian and even for impacts covering a pole.
function impacts(random: () => number, count: number, albedo: Uint8ClampedArray, relief: Uint8ClampedArray) {
  for (let i = 0; i < count; i++) {
    const radius = 0.018 / (0.092 + random());
    const strength = 0.25 + 0.75 * random();
    const col = Math.floor(random() * WIDTH);
    const lat = Math.asin(2 * random() - 1);
    const row = (lat + Math.PI / 2) / STEP - 0.5;
    const extent = radius * 1.5 / STEP;
    const limit = Math.cos(radius * 1.5);
    for (let y = Math.max(0, Math.ceil(row - extent)); y <= Math.min(HEIGHT - 1, row + extent); y++) {
      const latitude = (y + 0.5) * STEP - Math.PI / 2;
      const a = Math.sin(lat) * Math.sin(latitude);
      const b = Math.cos(lat) * Math.cos(latitude);
      const span = Math.acos(Math.max(-1, Math.min(1, (limit - a) / b))) / STEP;
      for (let dx = -Math.floor(span); dx <= Math.min(span, WIDTH / 2 - 1); dx++) {
        const p = y * WIDTH + (col + dx + WIDTH) % WIDTH;
        const cosine = a + b * cosLon[Math.abs(dx)];
        const r = Math.sqrt(Math.max(0, 2 - 2 * cosine)) / radius;
        const bowl = Math.max(0, 1 - r * r);
        const rim = Math.max(0, 1 - Math.abs(r - 1) * 3.5);
        relief[p] += strength * (60 * rim - 102 * bowl);
        const ejecta = Math.max(0, 1 - Math.abs(r - 1) * 2);
        const delta = strength * ((14 + 0.16 * relief[p]) * ejecta - 32 * bowl);
        for (let c = 0; c < 3; c++) albedo[p * 4 + c] += delta;
      }
    }
  }
}

/** A 2:1 colour map and single-channel bump map, 640 KiB total before mipmaps. */
export function createMoonRelief(key: string) {
  let seed = 0;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const noise = new SimplexNoise({ random });
  const shade = 128 + 46 * random();
  const tint = 32 * random() - 8;
  const { rgb, impacts: count, faults = 0 } = terrains[key] ?? {
    rgb: [shade + tint, shade, shade - tint], impacts: 320 + 430 * random(),
  };
  const albedo = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const relief = new Uint8ClampedArray(WIDTH * HEIGHT);

  // Sample in 3D on a unit sphere. DataTexture's first row is the south pole.
  for (let row = 0; row < HEIGHT; row++) {
    const lat = (row + 0.5) * STEP - Math.PI / 2;
    const ring = Math.cos(lat);
    const z = Math.sin(lat);
    for (let col = 0; col < WIDTH; col++) {
      const p = row * WIDTH + col;
      const x = ring * cosLon[col], y = ring * sinLon[col];
      const region = noise.noise3d(2 * x, 2 * y, 2 * z);
      const rock = noise.noise3d(10 * x, 10 * y, 10 * z);
      const grain = noise.noise3d(39 * x, 39 * y, 39 * z);
      let light = 35 * region + 22 * rock + 20 * grain;
      let height = 127 + 22 * rock + 37 * grain;
      if (faults) {
        const fracture = Math.abs(noise.noise3d(3 * x + region * 0.18, y, 1.8 * z));
        const valley = Math.max(0, 1 - 10 * fracture);
        const ridge = Math.max(0, 1 - 13 * Math.abs(fracture - 0.13));
        light += faults * (44 * ridge - 39 * valley);
        height += faults * (38 * ridge - 88 * valley);
        if (key === 'uranus:miranda' && region > 0.2) {
          // Parallel ridges inside patches of younger terrain.
          const band = Math.sin(105 * (y + Math.abs(x) * 0.42) + 4 * region);
          light += 16 + 27 * band;
          height += 39 * band;
        }
      }
      if (key === 'saturn:titan') {
        light = 8 * region - 16 * z + 5 * Math.sin(14 * z + 0.3 * rock);
        height = 127;
      }
      for (let c = 0; c < 3; c++) albedo[4 * p + c] = rgb[c] + light;
      albedo[4 * p + 3] = 255;
      relief[p] = height;
    }
  }
  impacts(random, count, albedo, relief);
  const map = new DataTexture(new Uint8Array(albedo.buffer), WIDTH, HEIGHT);
  const bumpMap = new DataTexture(new Uint8Array(relief.buffer), WIDTH, HEIGHT, RedFormat);
  map.colorSpace = SRGBColorSpace;
  for (const texture of [map, bumpMap]) {
    texture.wrapS = RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  }
  return { map, bumpMap };
}
