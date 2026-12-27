import { plateUV } from './armour.mjs';

export const fluted = key =>
  ['rail-shields', 'rail-jackets', 'battery-cladding', 'battery-vents'].includes(key);

// Both copies use the same local +Z barrel axis. A repeat spans 32 lands
// at a 200 mm pitch, wrapping over the ends and both outer flanks.
export function fluteUV(geometry) {
  plateUV(geometry, 6.4, 16);
}

export function railMaps() {
  const size = 512;
  const colour = new Uint8ClampedArray(size * size * 4);
  const normal = new Uint8ClampedArray(colour.length);
  const finish = new Uint8ClampedArray(colour.length);
  let seed = 137;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  for (let x = 0; x < size; x++) {
    // Concave grooves cut between broad, slightly crowned lands. Vary the
    // polish down each tool path, especially along the exposed shoulders.
    const t = (x % 16 + .5) / 16;
    const d = Math.min(t, 1-t);
    const groove = Math.max(0, 1 - d * 5.5);
    const slope = (t < .5 ? -1 : 1) * (.11 * (.5-d) + .63 * groove);
    const tint = rand() * 17 - 8;
    const column = Math.floor(x / 16);
    const bank = Math.floor(x / 128);
    for (let y = 0; y < size; y++) {
      const i = 4 * (y * size + x);
      const grit = rand() - .5;
      // Recessed witness marks on one land, polished contact patches on
      // the next few. Their highlights track the moving light.
      const v = Math.abs((y + 37*bank + .5) % 128 - 64);
      const patch = column % 8 < 5 ? Math.max(0, 1 - v / 15) * (1-groove) : 0;
      const slot = column % 8 === 6 && v < 8;
      const mark = slot && v < 5 && d > .26;
      const c = mark ? 255 : slot ? 48 : 203 - 146*groove + tint + 16*grit + patch*52;
      const nx = slope + .04 * grit;
      const ny = .035 * (rand() - .5);
      const k = 127.5 / Math.hypot(nx, ny, 1);
      colour[i] = colour[i+1] = colour[i+2] = c;
      normal[i] = 127.5 + nx*k;
      normal[i+1] = 127.5 + ny*k;
      normal[i+2] = 127.5 + k;
      finish[i] = 255;
      finish[i+1] = mark ? 133 : 219 + 43*groove - tint - grit*14 - patch*94;
      finish[i+2] = mark ? 43 : 255 - 93 * groove;
      colour[i+3] = normal[i+3] = finish[i+3] = 255;
    }
  }
  return {colour, normal, finish, size};
}
