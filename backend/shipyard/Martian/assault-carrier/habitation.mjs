import { Group, MeshStandardMaterial } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const cloth = new MeshStandardMaterial({ name: 'Sea green blanket', color: 0x367876, roughness: .94 });
const liner = new MeshStandardMaterial({ name: 'Cabin liner', color: 0xb7c2c3, roughness: .84 });

// Share a clipped, tapered cushion profile across hundreds of seats
// and pillows. Its unit bounds also preserve collision measurements.
const cushion = loft(new Group(), 'cream', [
  [-.5, 0, 0, .5, .5, .07], [.5, 0, 0, .455, .47, .09],
]).geometry;

// Room plans use metres from the entrance. Reflect the furniture along
// with its room and keep each solid available to the walking simulator.
function room(g, x, y, z, side, face, transverse = false) {
  return (paint, u, v, h, w, d, t) => {
    const a = x + side * (transverse ? v : u);
    const b = y + face * (transverse ? u : v);
    const mesh = block(g, paint.isMaterial ? 'plate' : paint, a, b, z + h,
      transverse ? d : w, transverse ? w : d, t);
    if (paint.isMaterial) mesh.material = paint;
    return mesh;
  };
}

// Recessed wet head, 2 m square. The shower and drain share the open
// standing space between the vacuum toilet and the washbasin.
function head(fit) {
  fit('slate', 0, 1, .07, 2, 2, .14);
  fit('edge', 0, .88, .15, .32, .32, .02);
  for (const s of sides) fit(liner, s * .96, 1, 1.49, .08, 2, 2.98);
  fit(liner, 0, 1.96, 1.49, 1.84, .08, 2.98);
  fit('steel', 0, .05, 2.65, 1.84, .1, .66);
  fit('lamp', 0, -.015, 2.42, .8, .04, .055);
  fit('plate', -.59, .06, 1.23, .66, .12, 2.18);
  fit(cloth, -.58, -.015, 1.46, .54, .035, 1.22);
  fit('edge', -.31, -.04, 1.1, .045, .06, .4);
  fit('steel', -.52, 1.74, .69, .58, .36, 1.1);
  fit(liner, -.52, 1.44, .35, .43, .54, .42);
  fit('cream', -.52, 1.4, .59, .48, .56, .08);
  fit('black', -.52, 1.4, .636, .29, .38, .016);
  fit('plate', .7, .62, .5, .44, .78, .72);
  fit('cream', .66, .62, .9, .52, .84, .08);
  fit('steel', .64, .62, .945, .32, .6, .018);
  fit('edge', .83, .62, 1.04, .06, .06, .21);
  fit('edge', .77, .62, 1.16, .18, .06, .055);
  fit('edge', .89, .62, 1.59, .06, .8, .65);
  fit('steel', .33, 1.85, 1.69, .07, .1, 1.34);
  fit('edge', .33, 1.61, 2.34, .24, .53, .08);
  fit('oxide', .33, 1.78, 1.13, .19, .09, .14);
}

// Two full-length racks, each with a reading light and a restraint
// across the sleeping bag. The foot end carries the upper bunk ladder.
function bunks(fit) {
  fit('slate', 0, .5, .23, 2.21, .98, .46);
  for (const s of sides) {
    fit('steel', s * 1.12, .5, 1.48, .08, 1, 2.96);
    fit('plate', s * .54, -.012, .27, 1.02, .05, .31);
    fit('black', s * .54, -.05, .31, .24, .04, .06);
  }
  fit('plate', 0, .98, 1.7, 2.16, .06, 2.48);
  for (const h of [.46, 1.74]) {
    fit('edge', 0, .45, h, 2.18, 1, .1);
    fit('cream', 0, .46, h + .12, 2.12, .96, .14);
    fit(cloth, -.26, .46, h + .23, 1.57, .97, .09);
    fit('slate', -.3, .46, h + .283, .12, .98, .025);
    fit(liner, .8, .47, h + .25, .45, .68, .12).geometry = cushion;
    fit('lamp', .61, .93, h + .86, .54, .045, .051);
  }
  fit('oxide', .47, -.034, 2.17, 1.25, .055, .09);
  for (const x of [-1.1, -.68]) fit('steel', x, -.084, 1.13, .05, .06, 2.26);
  for (let i = 1; i < 6; i++) fit('edge', -.89, -.1, i * .33, .42, .06, .05);
}

function couch(g, x, y, z, face) {
  const fit = room(g, x, y, z, 1, face);
  // The ventral runners are wider for the boarding squads' equipment.
  fit('steel', 0, 0, .17, face > 0 ? 1 : 1.37, 1.86, .22);
  drum(g, 'black', x, y, z + .4, .38, .24, 8, .29, true);
  fit('plate', 0, -.2, .57, .96, 1.57, .18);
  fit('slate', 0, -.49, .76, .78, 1.03, .21).geometry = cushion;
  fit('edge', 0, -1, .84, .83, .12, .54).rotation.x = face * .2;
  // Place restraints in the tilted backrest's frame so the harness
  // follows the padding and the buckle sits above the pelvis.
  const tilt = .51;
  function back(paint, u, v, h, w, d, t) {
    const dy = v * Math.cos(tilt) - h * Math.sin(tilt);
    const dz = v * Math.sin(tilt) + h * Math.cos(tilt);
    const mesh = fit(paint, u, dy, .7 + dz, w, d, t);
    mesh.rotation.x = face * tilt;
    return mesh;
  }
  back('black', 0, .61, -.06, .94, 1.4, .18);
  back('oxide', 0, .57, .11, .79, 1.13, .17).geometry = cushion;
  back('cream', 0, 1.12, .24, .5, .33, .19).geometry = cushion;
  for (const s of sides) {
    fit('slate', s * .2, -1.072, .88, .26, .035, .38).rotation.x = face * .2;
    fit('black', s * .434, -.12, .85, .12, .95, .4);
    fit('edge', s * .434, -.12, 1.06, .13, .86, .055);
    back('slate', s * .403, .94, .17, .12, .67, .29);
    back('black', s * .18, .5, .212, .095, .9, .041);
  }
  back('black', 0, .11, .23, .82, .12, .05);
  back('edge', 0, .11, .27, .16, .15, .05);
  back('hot', 0, .11, .3, .074, .034, .02);
}

export function marines(g) {
  for (const z of layout.troopDecks) {
    for (const side of sides) for (const face of sides) {
      const fit = room(g, 0, 0, z, side, face);
      fit('slate', 9.22, 7.34, .032, 12.84, 10.6, .064);
      fit('oxide', 9.22, 2.18, .071, 12.82, .13, .014);
      for (const x of [6, 8.65, 11.3, 13.95]) {
        fit('black', x, 7.4, .08, 1.59, 8.4, .032);
        for (const y of [4.5, 7.4, 10.3]) couch(g, side * x, face * y, z, face);
        fit('edge', x, 3.21, .103, 1.59, .09, .014);
      }
      // Place strips over the aisles to keep the couches visible in plan.
      for (const x of [4.68, 7.32, 9.97, 12.62, 15.27]) {
        fit('black', x, 7.4, 3.57, .21, 9.35, .36);
        fit('lamp', x, 7.4, 3.38, .098, 8.83, .04);
      }

      // Twelve kit lockers in two tiers on the inboard wall.
      fit('black', 3.54, 8.22, 1.4, .75, 4.56, 2.8);
      for (let i = 0; i < 6; i++) {
        const y = 6.35 + i * .75;
        for (const h of [.78, 2.1]) {
          fit('plate', 3.94, y, h, .09, .71, 1.27);
          fit('edge', 4.01, y - .21, h, .065, .047, .28);
          fit('oxide', 3.998, y, h + .41, .04, .71, .13);
        }
        const x = 3.28 + i * 2.33;
        bunks(room(g, side * x, face * 13.19, z, side, face));
      }
      // Two heads open inboard. Keep the ventral flank clear for the
      // breaching pod lock, which meets the pressure wall near y = -5 m.
      for (const y of face > 0 ? [4.5, 6.6] : [10.9, 13]) {
        head(room(g, side * 17.23, face * y, z, side, face, true));
      }
    }
  }
}

function cabin(g, x, y, z, side, face) {
  const fit = room(g, x, y, z, side, face);
  fit('plate', 0, 2.1, .03, 4.4, 4.2, .06);
  fit('slate', -.36, 1.82, .067, 1.94, 3.48, .014);
  for (const s of sides) fit(liner, s * 2.16, 2.1, 1.87, .08, 4.2, 3.74);
  fit('plate', 0, 4.14, 1.87, 4.24, .12, 3.74);
  // Sliding door stowed in its pocket beside the racks.
  fit(liner, -1.64, .06, 1.87, .96, .12, 3.74);
  fit('steel', 1.26, .06, 1.87, 1.72, .12, 3.74);
  fit('steel', -.38, .06, 3.08, 1.56, .12, 1.32);
  fit('oxide', 0, -.012, 2.62, 4.4, .036, .19);
  fit('lamp', -.38, -.029, 2.47, 1.52, .065, .06);
  fit('black', .42, -.034, 1.43, .27, .07, .46);
  fit('ion', .42, -.074, 1.55, .16, .02, .065);
  fit('edge', 1.49, -.03, 1.36, .92, .06, 1.98);
  fit('oxide', 1.49, -.07, .64, .89, .028, .18);

  // Racks run lengthwise along the outboard wall, opposite two wardrobes.
  fit('slate', 1.89, 1.32, 1.47, .46, 2.32, 2.94);
  bunks(room(g, x + side * .64, y + face * 1.32, z, side, face, true));
  for (const v of [.64, 1.53]) {
    fit('slate', -1.82, v, 1.41, .6, .87, 2.82);
    fit('plate', -1.5, v, 1.39, .08, .81, 2.55);
    fit('oxide', -1.44, v, 2.19, .047, .81, .17);
    fit('edge', -1.42, v - .25, 1.23, .09, .045, .32);
  }
  head(room(g, x - side * 1.11, y + face * 2.07, z, side, face));

  // A narrow desk faces the rear bulkhead. The stool bolts to the deck.
  fit('slate', 1.77, 3.75, .44, .64, .63, .88);
  fit('cream', 1, 3.72, .9, 2.12, .72, .1);
  fit('steel', .79, 3.86, 1.15, .12, .09, .46);
  fit('black', .79, 3.78, 1.48, 1.18, .09, .66);
  fit(cloth, .79, 3.72, 1.48, 1.06, .04, .56);
  for (const [h, length] of [[1.64, .63], [1.52, .81], [1.41, .54], [1.32, .68]]) {
    fit(h > 1.6 ? 'ion' : liner, .34 + length / 2, 3.694, h, length, .019, .033);
  }
  fit('slate', .73, 3.53, .98, .64, .24, .05);
  fit('steel', .22, 2.99, .26, .14, .14, .52);
  fit('oxide', .22, 2.99, .55, .58, .48, .11);
  fit('slate', .22, 2.76, .81, .56, .09, .54);
  fit('steel', 1, 3.83, 2.21, 2.12, .49, .1);
  fit('lamp', .8, 3.58, 2.17, 1.42, .07, .055);
  for (const [i, paint] of ['oxide', 'black', 'cream', cloth].entries()) {
    fit(paint, 1.48 + .13 * i, 3.84, 2.44, .11, .32, .36);
  }
}

export function quarters(g) {
  for (const z of layout.crewDecks) {
    for (const side of sides) for (const face of sides) {
      // Opposing rows open onto a through passage, aligned with the lift.
      const fit = room(g, 0, 0, z, side, face);
      fit('black', 9.65, 8.1, .04, 13.2, 3.15, .08);
      for (const s of sides) {
        fit('oxide', 9.65, 8.1 + s * 1.33, .09, 13.2, .08, .02);
        for (const x of [5.25, 9.65, 14.05]) {
          cabin(g, side * x, face * (8.1 - s * 1.68), z, side, -face * s);
        }
      }
    }
  }
}
