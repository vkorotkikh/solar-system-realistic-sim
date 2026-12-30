import { jetPack } from './acheronJets';
import type { SteeringBank } from './steeringJets';
import { pavonis } from './vehicles';

const sides = [-1, 1];

// Pavonis's steering jets are part of her model, four to a pack: a ring of four
// on the bow, a pair beside each drive, and four on the rims of the wings that
// only roll her. The shipyard mounts them in bow.mjs, drives.mjs and wingFrame.mjs.
export function pavonisJets(): SteeringBank[] {
  const banks: SteeringBank[] = [];
  const pack = (...args: Parameters<typeof jetPack>) => banks.push(jetPack(...args));

  const fore = 350.7, aft = 53.6;
  // The rings stand 292 m apart. Scale to the arm that the flight model rounds to.
  const ring = pavonis.rcs.pitchArmM / 291.970;
  // Every roll command fires four packs by the drives and two on the wing rims.
  const rim = 66.9, [x0, y0] = pavonis.nozzles[0];
  const roll = pavonis.rcs.rollArmM / (4 * Math.hypot(x0, y0) * Math.cos(Math.atan2(y0, x0) - Math.PI / 4) + 2 * rim);

  const across = Math.hypot(11.6, 12), nx = 11.6 / across, ny = 12 / across;
  for (const s of sides) for (const t of sides) {
    pack(s * 23.796, t * 20.8, fore, s * nx, t * ny, 9.4, 12, [t * ring / (2 * ny), -s * ring / (2 * nx), 0]);
    pack(s * rim, t * 11.1, 192.75, 0, t, 5.2, 8, [0, 0, -s * t * roll]);
  }
  for (const [x, y] of pavonis.nozzles) {
    // The drives' flats are clocked at 45 degrees despite their 39 by 36 m spacing.
    const rx = Math.sign(x) * Math.SQRT1_2, ry = Math.sign(y) * Math.SQRT1_2;
    for (const side of sides) {
      const dx = -side * ry, dy = side * rx;
      // Two drives share each direction, balancing the ring on the bow.
      const share = ring * Math.SQRT1_2 / 2;
      pack(x + 17.4 * dx, y + 17.4 * dy, aft, dx, dy, 11.6, 10.4,
        [-Math.sign(dy) * share, Math.sign(dx) * share, -side * roll]);
    }
  }
  return banks;
}
