// Local axes on a fixed armour face: outward, across, towards the bow.
// The strut tapers radially, so each bevel sees only part of its rake.
function face(angle, radius, offset, z, bevel = 0, rake = 0) {
  const a = angle * Math.PI / 180, b = (angle + bevel) * Math.PI / 180;
  const origin = [radius * Math.cos(a) - offset * Math.sin(a),
    radius * Math.sin(a) + offset * Math.cos(a), z];
  const c = Math.cos(b), s = Math.sin(b);
  const slope = rake * Math.cos(b - a), scale = 1 / Math.hypot(1, slope);
  const normal = [c * scale, s * scale, slope * scale];
  const across = [-s, c, 0];
  const fore = [-c * slope * scale, -s * slope * scale, scale];
  return (emit, finish, depth, u, v, size) => {
    const centre = origin.map((x, i) => x + normal[i] * depth + across[i] * u + fore[i] * v);
    emit(finish, centre, size, [normal, across, fore]);
  };
}

export function shoulderLights({box, lamp}) {
  // The last strut sleeve ends at z 281.08, just aft of the brake shutters.
  // Four lenses span the 9.416 m crown. Carry that pitch round both corners.
  const pitch = 2.354, rake = .218625;
  function bank(seat, count) {
    const span = count * pitch;
    seat(box, 'graphite', .04, 0, 0, [.18, span - .62, 3.08]);
    seat(box, 'shadow', .17, 0, 0, [.16, span - .74, 2.46]);
    seat(box, 'steel', .22, 0, -1.34, [.26, span - .9, .19]);
    seat(box, 'copper', .19, 0, 1.33, [.19, span - 1, .16]);
    for (let i = 0; i < count; i++) {
      seat(lamp, 'ice', .33, (i + .5) * pitch - span / 2, 0, [.22, 1.36, 2.02]);
    }
  }

  for (const angle of [45, 135, 225, 315]) {
    bank(face(angle, 49.313, 0, 279.38, 0, rake), 4);
    for (const side of [-1, 1]) {
      const bevel = pitch * Math.SQRT1_2;
      const cheek = face(angle, 49.313 - bevel, side * (2 * pitch + bevel), 279.38, side * 45, rake);
      bank(cheek, 2);

      // Step the cheek down to a small independent marker at each end.
      const end = side * 3.65;
      cheek(box, 'graphite', .04, end, 0, [.17, 2.38, 2.7]);
      cheek(box, 'steel', .16, end, .52, [.18, 2.08, 1.28]);
      cheek(box, 'copper', .26, end, .57, [.12, 1.54, .82]);
      cheek(box, 'shadow', .17, end, -.68, [.18, 2.04, .91]);
      cheek(lamp, 'port', .31, end, -.68, [.18, 1.43, .48]);

      // Two of the four clamps over each CO₂ channel carry service lights.
      const aft = face(angle, 62.505, side * 10.873, 201.75, side * 45, .23055);
      aft(box, 'shadow', .055, 0, 0, [.19, 2.91, .78]);
      aft(lamp, 'port', .2, 0, 0, [.16, 2.16, .41]);
      const fore = face(angle, 52.729, side * 10.34, 246.47, side * 45, .23055);
      fore(box, 'shadow', .055, side * .73, 0, [.19, 1.14, .78]);
      fore(lamp, 'warm', .2, side * .73, 0, [.16, .63, .39]);
    }
  }

  // Leave the original amber beacon in the break between the two arms
  // of each white L. Both seats are on the fixed frame outside the door.
  for (const dir of [-1, 1]) {
    const frame = face(270, 47.925, 0, 147.5 - dir * 32.92);
    for (const side of [-1, 1]) {
      frame(box, 'shadow', .055, side * 18.4, 0, [.19, 3.96, .88]);
      frame(lamp, 'port', .2, side * 18.44, 0, [.16, 3.4, .46]);
      frame(box, 'shadow', .055, side * 19.91, dir * 4.68, [.19, .98, 4.1]);
      frame(lamp, 'port', .2, side * 19.91, dir * 4.68, [.16, .46, 3.54]);
      frame(box, 'steel', .08, side * 21.4, 0, [.24, 1.64, .99]);
      frame(box, 'copper', .22, side * 21.67, 0, [.13, .75, .54]);
    }
  }
}
