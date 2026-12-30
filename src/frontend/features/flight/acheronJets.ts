import { axialScale, cornerDrive, flankDriveX } from '../../../../backend/shipyard/Martian/battlecruiser-precursor/stations.mjs';
import type { SteeringBank } from './steeringJets';

const sides = [-1, 1];

// One of the shipyard's four-jet packs. (x, y) is the bed of the pack, and
// (dx, dy) points out of it. `across` and `along` are its size, which sets the
// spacing of the bells. Stations are the shipyard's, before the final scale.
export function jetPack(x: number, y: number, z: number, dx: number, dy: number, across: number, along: number, mix: SteeringBank['mix']): SteeringBank {
  const lip = .75;
  const ports: SteeringBank['ports'] = [];
  for (const i of sides) for (const j of sides) {
    const u = i * .21 * across;
    ports.push([x + lip * dx - u * dy, y + lip * dy + u * dx, (z + j * .21 * along) * axialScale]);
  }
  return { ports, direction: [dx, dy], radius: .19 * Math.min(across, along), mix, splitAxes: true };
}

// Acheron's steering jets are part of her model, four to a pack. Eighteen packs
// ring the drives and four stand on the bow, so the flight view only adds the
// exhaust. Each pack is placed where the shipyard mounts it: drives.mjs aft,
// heavyBow.mjs forward.
//
// No single ring can hold a turn, because the packs sit at three stations and
// the bow packs are canted. The shares below are solved together, so that each
// of the six commands gives a pure couple with the flight model's own arms and
// no pack is asked for more than one jet's rated thrust.
export function acheronJets(): SteeringBank[] {
  const banks: SteeringBank[] = [];
  const pack = (...args: Parameters<typeof jetPack>) => banks.push(jetPack(...args));

  const ahead = 129.6, astern = 25.9, near = 16.2, far = 18.5;
  const { x, y } = cornerDrive(true);
  // The four vertical packs counter residual roll from the canted yaw jets.
  const roll = .46557, twist = .109674;
  for (const s of sides) {
    // The upper jaw's packs face up and out, the lower bow's out and slightly down.
    pack(s * 35.944, 20.363, 351.2, s * Math.sqrt(.2), Math.sqrt(.8), 7.6, 11, [.5111, -s * .23977, 0]);
    pack(s * 29.5, -21.3, 352.4, s * .97166, -.23635, 6.8, 11, [-1, -s * .90247, 0]);
    // Straight out over the beam, astern on the outer drive.
    pack(s * (flankDriveX + far), 0, astern, s, 0, 10.3, 8.5, [0, s * .7549, 0]);
    for (const t of sides) {
      // Straight up and down on the corner drives, at both ends.
      pack(s * x, t * (y + near), ahead, 0, t, 10.3, 8.9, [t < 0 ? -.40412 : 0, s * t * twist, -s * t * roll]);
      pack(s * x, t * (y + far), astern, 0, t, 10.3, 8.5, [t < 0 ? .45715 : -.92623, s * t * twist, -s * t * roll]);
      // Outboard on the corner drives, and slanted on the outer ones.
      pack(s * (x + near), t * y, ahead, s, 0, 10.3, 8.9, [0, 0, s * t * roll]);
      const slant = near * Math.SQRT1_2;
      pack(s * (flankDriveX + slant), t * slant, ahead, s * Math.SQRT1_2, t * Math.SQRT1_2, 10.3, 8.9,
        [t < 0 ? -.40412 : 0, s * (t > 0 ? .16128 : .16291), 0]);
    }
  }
  return banks;
}
