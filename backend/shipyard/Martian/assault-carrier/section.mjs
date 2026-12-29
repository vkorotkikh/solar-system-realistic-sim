// Transverse section in flight coordinates. The chine is the one widest
// edge. Measure equipment up the sloped armor, then out along its normal.
export const keel = { x: 21, y: -20 };
export const chine = { x: 31, y: -4 };
export const shoulder = { x: 16.5, y: 17 };
export const rake = y => 184 + .32 * y;
export const angle = Math.atan2(chine.x - shoulder.x, shoulder.y - chine.y);

export function flankPoint(side, t, depth = 0) {
  return [
    side * (chine.x - t * Math.sin(angle) + depth * Math.cos(angle)),
    chine.y + t * Math.cos(angle) + depth * Math.sin(angle),
  ];
}

export const podRadius = 3.2;
export const podSlot = { t0: 1.35, t1: 9.65, z0: 88, z1: 143, depth: 1.45 };
export const podT = (podSlot.t0 + podSlot.t1) / 2;

// The optical halo and the modeled lens meet at the outer glass.
export const podGuide = { t: podT + 3.75, depth: .06 };
export const bowBeacon = { x: 16.2, y: 14.5, z: 189.82 };

// Local +Y points out of the sloped armor. The two shoulder bearings
// share this frame with the point defenses and the sensor heads.
export const flankTilt = side => side * (angle - Math.PI / 2);
// In the bow view the turret caps span about 1.23 times the chine beam.
// Carry the gun out on its pedestal without changing its bore or its roll.
export const railgunSeat = { t: 20.5, depth: 11.1, z: 69 };
