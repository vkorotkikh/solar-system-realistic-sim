// The launch face and the shorter recovery jaw rake in opposite directions.
// Work in each plate's own axes so the lens, recess and guard follow it together.
function panel(origin, along, outward) {
  const unit = a => a.map(v => v / Math.hypot(...a));
  const u = unit(along), n = unit(outward);
  const v = [n[1]*u[2] - n[2]*u[1], n[2]*u[0] - n[0]*u[2], n[0]*u[1] - n[1]*u[0]];
  return (emit, finish, x, y, depth, size) => {
    const center = origin.map((c, i) => c + x*u[i] + y*v[i] + depth*n[i]);
    emit(finish, center, size, [u, v, n]);
  };
}

export function bowLights({box, lamp}) {
  const beam = [1, 0, 0], forward = [0, 0, 1], down = [0, -1, 0];

  function slit(face, offset, length, width, colour = 'port') {
    face(box, 'graphite', offset, 0, .015, [length + .68, width + .48, .16]);
    face(box, 'shadow', offset, 0, .105, [length + .42, width + .29, .09]);
    face(lamp, colour, offset, 0, .185, [length, width, .14]);
  }

  for (const s of [-1, 1]) {
    // The forward retrieval shields climb 0.1334 m per metre along the keel.
    // A continuous spine splits the three light bars on each shield.
    const shield = panel([s*6.3, -31.742, 479.8], beam, [0, -1, .1334]);
    shield(box, 'graphite', 0, 0, .075, [8.64, 8.16, .36]);
    shield(box, 'shadow', 0, 0, .285, [7.66, 6.94, .16]);
    shield(box, 'steel', 0, 0, .405, [.26, 6.86, .22]);
    for (const edge of [-1, 1]) {
      shield(box, 'steel', edge*4.04, 0, .315, [.26, 6.48, .3]);
      shield(box, 'graphite', 0, edge*3.72, .33, [7.86, .4, .38]);
      shield(box, 'copper', s*2.43, edge*3.72, .52, [2.12, .32, .09]);
      for (const row of [-2.36, 0, 2.36]) {
        shield(lamp, 'ice', edge*1.89, row, .405, [3.1, 1.04, .19]);
      }
    }

    // Break at the chamfers. Follow the 1:4 taper down both sides of the
    // launch cell surround and the opposite taper on the recovery sill.
    const brow = [0, .283, 1], sill = [0, -.35, 1];
    const top = panel([s*10.45, 35.97, 538.94], beam, brow);
    slit(top, 0, 4.14, .54);
    slit(top, -s*3.7, 1, .48, 'warm');
    slit(panel([s*15.33, 31.5, 540.20], [-s*.25, 1, -.283], brow), 0, 4.16, .54);
    slit(panel([s*9.24, -28.58, 488.08], beam, sill), 0, 3.45, .45);
    slit(panel([s*14.46, -24.5, 489.51], [s*.25, 1, .35], sill), 0, 3.08, .45);

    // Light the winch covers and the last avionics plate, leaving the dark
    // gap between them and the projecting mast rack completely open.
    const cheek = panel([s*17.466, -18.9, 482.35], forward, [s, -.25, 0]);
    slit(cheek, 0, 4.26, .73);
    slit(cheek, 4.33, 1.46, .73);
    cheek(box, 'steel', 1.44, s*.84, .07, [7.86, .27, .26]);
    cheek(box, 'copper', 3.9, s*1.21, .045, [2.92, .39, .19]);
    const cover = panel([s*18.1125, .75, 479.48], forward, [s, 0, 0]);
    slit(cover, 0, 2.53, .46);
    slit(cover, 3, .79, .42, 'warm');

    // The long guards flank the instrument bed. Keep the underside slits
    // on their flats and the transverse ones behind the antenna sockets.
    const guard = panel([s*20.51, 3.645, 531.4], forward, down);
    slit(guard, 0, 4.8, .46);
    slit(guard, 4.5, 1.34, .46);
    slit(panel([s*21.589, 5.46, 512], forward, [s, 0, 0]), 0, 4.48, .51);
    slit(panel([s*9.1, 4.68, 541.12], beam, down), 0, 4.52, .43);
    const roof = panel([s*11.05, 37.938, 506], [0, -.03085, 1], [0, 1, .03085]);
    slit(roof, 0, 3.94, .52);
    slit(roof, -4.06, 1.21, .52);
  }
}
