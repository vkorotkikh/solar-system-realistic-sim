import { Mesh, TorusGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const quarter = Math.PI / 2;

// Share finishes within each batch. Service colours distinguish clean water,
// breathable air and medical equipment from the ship's orange structure.
function finish(name, hex) {
  const paint = material('cream').clone();
  paint.name = name;
  paint.color.setHex(hex);
  return paint;
}
const white = finish('Enamel', 0xdce5e7);
const teal = finish('Medical and air', 0x2d978e);
const blue = finish('Water and refrigeration', 0x3978ae);
const red = finish('Emergency', 0xd33228);

function panel(g, paint, ...dimensions) {
  const mesh = block(g, 'cream', ...dimensions);
  mesh.material = paint;
  return mesh;
}

function hoop(g, paint, x, y, z, radius, tube, upright = false) {
  const mesh = new Mesh(new TorusGeometry(radius, tube, 8, 32), paint);
  mesh.position.set(x, y, z);
  if (upright) mesh.rotation.x = quarter;
  g.add(mesh);
}

// Red cross on the vertical face of a cabinet or counter.
function aid(g, x, y, z, size) {
  panel(g, red, x, y, z, size, .035, size / 3);
  panel(g, red, x, y, z, size / 3, .04, size);
}

function vitals(g, x, head, face) {
  block(g, 'black', x, head - face * .34, 139.67, 1, .21, .62);
  const y = head - face * .45;
  const trace = [[-.4,0],[-.19,0],[-.12,.17],[-.035,-.13],[.04,.05],[.13,0],[.39,0]];
  for (let i = 1; i < trace.length; i++) {
    const [a,b] = trace[i - 1], [c,d] = trace[i];
    block(g, 'ion', x + (a + c) / 2, y, 139.69 + (b + d) / 2,
      Math.hypot(c - a, d - b) + .012, .024, .024).rotation.y = Math.atan2(b - d, c - a);
  }
  panel(g, teal, x, y, 139.47, .79, .028, .055);
}

function ward(g, side, face) {
  // Both headwalls face the same stretcher aisle.
  const head = 8.2 + face * 4.78;
  const center = side * 9.6;
  block(g, 'slate', center, head, 139.15, 13.2, .46, 2.3);
  panel(g, white, center, head, 140.38, 13.25, .52, .16);
  panel(g, teal, center, head - face * .24, 139.28, 13.2, .05, .29);
  for (let i = 0; i < 4; i++) {
    const x = side * (4.65 + i * 3.3), y = head - face * 1.62;
    if (i) {
      panel(g, white, x - side * 1.65, head - face * 1.59, 138.96, .09, 2.72, 1.84);
      panel(g, teal, x - side * 1.65, head - face * 1.59, 139.92, .105, 2.72, .08);
    }
    // Lift column, mattress, bolsters and two safety rails.
    block(g, 'steel', x, y, 138.37, .72, 1.38, .67);
    panel(g, white, x, y, 138.77, 1.15, 2.31, .18);
    panel(g, teal, x, y, 138.94, 1.04, 2.19, .16);
    panel(g, white, x, y + face * .76, 139.09, .81, .48, .16).rotation.x = face * .16;
    for (const s of sides) block(g, 'edge', x + s * .55, y, 139, .08, 1.44, .34);

    vitals(g, x + side * .8, head, face);
    block(g, 'lamp', x, head - face * .25, 140.17, 2.4, .08, .07);
  }
}

function infirmary(g) {
  for (const side of sides) {
    const x = side * 9.6;
    block(g, 'plate', x, 8.2, 138.03, 13.4, 11.3, .06);
    for (const face of sides) {
      ward(g, side, face);
      panel(g, white, x, 8.2 + face * 1.68, 138.073, 13.4, .1, .026);
    }
    // A large deck marking is visible between the beds from above.
    panel(g, white, x, 8.2, 138.077, 2.58, 2.58, .034);
    panel(g, red, x, 8.2, 138.105, 1.92, .64, .022);
    panel(g, red, x, 8.2, 138.11, .64, 1.92, .032);

    // Open triage desk and instrument cart beside the scanner.
    block(g, 'slate', x, -4.25, 138.52, 5.1, 1.27, 1.04);
    panel(g, white, x, -4.25, 139.08, 5.32, 1.47, .12);
    for (const s of sides) {
      panel(g, white, x, -4.25 + s * .64, 138.6, 4.9, .07, .83);
      aid(g, x, -4.25 + s * .685, 138.6, .68);
      block(g, 'black', x + s * 1.56, -4.25, 139.42, 1.16, .18, .64);
      panel(g, teal, x + s * 1.56, -4.15, 139.45, 1.02, .03, .45);
    }
    const cart = side * 6;
    panel(g, white, cart, -9.58, 138.55, 1.34, .91, 1.1);
    for (const h of [.27,.6,.93]) block(g, 'steel', cart, -9.11, 138 + h, .97, .06, .06);
    block(g, 'edge', cart, -9.58, 139.14, 1.46, 1.01, .1);
    panel(g, red, cart, -9.58, 139.35, .74, .53, .32);
    block(g, 'cream', cart, -9.58, 139.52, .11, .55, .04);

    // Imaging gantry and a narrow sliding bed extending out of the bore.
    block(g, 'slate', x, -10.47, 138.045, 4.55, 6.52, .09);
    panel(g, teal, x, -11.46, 138.45, 3.53, 1.32, .8);
    hoop(g, white, x, -11.46, 139.72, 1.21, .39, true);
    hoop(g, teal, x, -11.12, 139.72, 1.22, .115, true);
    hoop(g, material('lamp'), x, -11.22, 139.72, .91, .055, true);
    block(g, 'steel', x, -9.16, 138.56, .67, 1.97, .98);
    panel(g, white, x, -9.83, 139.12, .94, 4.1, .16);
    panel(g, teal, x, -9.83, 139.25, .84, 3.94, .1);

    // Swing-arm examination lamp parked just beyond the sliding bed.
    const lamp = x + side * .82;
    drum(g, 'steel', lamp + side * 1.54, -8.91, 141.35, .13, .79, 12);
    panel(g, white, lamp + side * .77, -8.91, 140.96, 1.78, .24, .16);
    drum(g, 'steel', lamp, -8.91, 140.75, .14, .42, 12);
    drum(g, 'cream', lamp, -8.91, 140.51, .61, .21, 16, .29).material = white;
    drum(g, 'lamp', lamp, -8.91, 140.39, .53, .05, 16);

    // Medical stores sit aft of the open pod approach.
    for (const offset of [13.2,15.4,17.6]) {
      const rack = side * offset;
      panel(g, white, rack, -13.16, 139.42, 2.08, 2, 2.84);
      panel(g, teal, rack, -12.14, 140.42, 2.09, .08, .24);
      aid(g, rack, -12.14, 139.54, .82);
      block(g, 'steel', rack, -12.09, 138.63, 1.75, .18, .08);
    }
  }
}

// Banks of air handlers draw through serviceable fans. The neighbouring
// water plant has two stages of pressure vessels with common headers.
function treatment(g) {
  for (const side of sides) {
    const x = side * 9.75;
    block(g, 'slate', x, 11.62, 134.06, 13.4, 4.95, .12);
    panel(g, side > 0 ? blue : teal, x, 9.27, 134.14, 13.4, .19, .04);
    for (const h of [.56, 2.66]) {
      drum(g, 'edge', x, 13.55, 134 + h, .23, 12.2, 12).rotation.y = quarter;
    }
    for (const u of [5.25,9.75,14.25]) {
      const a = side * u;
      if (side < 0) {
        block(g, 'plate', a, 11.78, 135.66, 4.02, 3.16, 3.08);
        panel(g, teal, a, 11.78, 137.23, 4.05, 3.21, .12);
        drum(g, 'black', a, 10.15, 135.65, 1.27, .14, 24).rotation.x = quarter;
        hoop(g, teal, a, 10.06, 135.65, 1.22, .09, true);
        for (let blade = 0; blade < 4; blade++) {
          block(g, 'edge', a, 10.03, 135.65, 2.22, .12, .25).rotation.y = blade * Math.PI / 4;
        }
        drum(g, 'steel', a, 9.97, 135.65, .36, .21, 12).rotation.x = quarter;
        for (const t of [-1,0,1]) block(g, 'slate', a, 11.78 + t * .74, 137.31, 3.32, .33, .07);
      } else {
        drum(g, 'steel', a, 11.56, 134.33, 1.53, .42, 16);
        drum(g, 'edge', a, 11.56, 135.68, 1.28, 2.32, 24);
        drum(g, 'edge', a, 11.56, 137.03, 1.28, .38, 24, .75);
        for (const h of [.74, 2.61]) {
          drum(g, 'plate', a, 11.56, 134 + h, 1.32, .31, 24).material = blue;
          drum(g, 'steel', a, 13.04, 134 + h, .16, 1.07, 10).rotation.x = quarter;
        }
        drum(g, 'black', a, 11.56, 137.25, .62, .1, 16);
        drum(g, 'plate', a, 11.56, 137.35, .48, .15, 16).material = blue;
        block(g, 'slate', a, 10.25, 135.62, .53, .16, 1.27);
        block(g, 'ion', a, 10.16, 135.54, .17, .04, .83);
      }
    }
  }

  // Exchange cartridges in low frames clear of the fan intakes.
  for (const side of sides) for (const u of [6.5, 13]) {
    const x = side * u;
    block(g, 'steel', x, 5.4, 134.17, 4.83, 1.82, .34);
    for (const dx of [-1.48,0,1.48]) {
      drum(g, 'plate', x + dx, 5.4, 135.24, .6, 1.82, 12).material = side > 0 ? blue : teal;
      for (const h of [.54,1.94]) drum(g, 'edge', x + dx, 5.4, 134 + h, .64, .16, 12);
      drum(g, 'steel', x + dx, 5.4, 136.31, .22, .35, 10);
    }
    drum(g, 'edge', x, 5.4, 136.51, .17, 4.32, 10).rotation.y = quarter;
  }
}

function laundry(g) {
  // Stacked drums against the ventral wall, folding tables and linen carts.
  for (let i = 0; i < 8; i++) {
    const x = 4 + 1.95 * i;
    panel(g, white, x, -13.08, 135.58, 1.87, 2.14, 3.16);
    for (const h of [.76, 2.27]) {
      drum(g, 'steel', x, -11.98, 134 + h, .61, .16, 20).rotation.x = quarter;
      drum(g, 'black', x, -11.88, 134 + h, .49, .08, 20).rotation.x = quarter;
      block(g, 'edge', x + .48, -11.78, 134 + h, .12, .16, .4);
      block(g, 'slate', x, -11.98, 134.68 + h, 1.74, .09, .16);
      block(g, 'ion', x - .43, -11.92, 134.68 + h, .49, .04, .08);
    }
    panel(g, blue, x, -13.08, 137.19, 1.88, 2.16, .09);
  }
  for (const x of [6,12.6]) {
    block(g, 'plate', x, -6, 134.5, 4.46, 1.43, 1);
    panel(g, white, x, -6, 135.04, 4.7, 1.62, .14);
    for (const s of sides) {
      for (let i = 0; i < (s < 0 ? 3 : 5); i++) {
        panel(g, i % 2 ? white : blue, x + s * 1.36, -6, 135.17 + i * .12, 1.03, .78, .12);
      }
    }
    block(g, 'black', x + 1, -8.72, 134.2, 1.21, .91, .4);
    block(g, 'edge', x + 1, -8.72, 134.71, 1.53, 1.13, .81);
    block(g, 'slate', x + 1, -8.72, 135.13, 1.32, .92, .045);
  }
}

function washrooms(g) {
  // Stagger the entrances behind a privacy wall with basins on its wet side.
  block(g, 'slate', -10.7, -9.24, 134.04, 15.6, 10.24, .08);
  block(g, 'plate', -9.28, -4.19, 135.62, 12.7, .21, 3.24);
  panel(g, blue, -9.28, -4.19, 136.62, 12.78, .26, .34);
  panel(g, white, -9.28, -4.85, 134.96, 11.9, 1.21, .17);
  for (let i = 0; i < 6; i++) {
    const x = -4.28 - 2 * i;
    panel(g, white, x, -4.26, 135.85, 1.78, .22, 1.23);
    block(g, 'edge', x, -4.39, 135.85, 1.61, .06, 1.09);
    block(g, 'lamp', x, -4.43, 136.34, 1.6, .05, .07);
    block(g, 'steel', x, -4.85, 134.53, 1.76, 1.01, .9);
    drum(g, 'slate', x, -4.96, 135.06, .38, .05, 16);
    block(g, 'edge', x, -4.49, 135.18, .09, .1, .31);
    block(g, 'edge', x, -4.62, 135.32, .09, .34, .08);
  }
  for (let i = 0; i <= 7; i++) {
    const wall = -3 - i * 2.16;
    panel(g, white, wall, -12.22, 135.45, .12, 4.22, 2.83);
    if (i === 7) break;
    const x = wall - 1.08;
    panel(g, blue, x, -14.25, 135.47, 2.04, .16, 2.8);
    panel(g, teal, x + .48, -10.19, 135.43, 1.1, .13, 2.54);
    block(g, 'edge', x, -10.1, 135.33, .07, .12, .47);
    if (i < 4) {
      block(g, 'edge', x, -13.75, 136.41, .09, .9, .09);
      drum(g, 'edge', x, -13.39, 136.32, .31, .12, 12);
      drum(g, 'edge', x, -13.39, 134.1, .21, .06, 12);
      block(g, 'steel', x, -14.09, 135.22, .53, .2, .17);
    } else {
      panel(g, white, x, -13.87, 134.69, .95, .61, 1.23);
      drum(g, 'cream', x, -13.26, 134.37, .28, .58, 12, .42).material = white;
      drum(g, 'slate', x, -13.26, 134.67, .29, .045, 12);
    }
  }
}

function freight(g) {
  for (const side of sides) {
    const center = side * 9.65;
    block(g, 'slate', center, -8.2, 90.035, 13.7, 11.37, .07);
    for (const y of [-6.54,-9.44]) {
      block(g, 'oxide', center, y, 90.09, 13.7, .17, .04);
      // The transfer crane travels along tracks flanking the loading aisle.
      block(g, 'steel', center, y, 93.52, 13.7, .22, .43);
      block(g, 'edge', center, y, 93.31, 13.7, .38, .09);
    }
    const crane = side * (side > 0 ? 12 : 6);
    block(g, 'oxide', crane, -8, 93.1, 1.32, 3.38, .34);
    block(g, 'black', crane, -8, 92.84, .88, .9, .22);
    block(g, 'hot', crane, -8, 92.71, .52, .26, .06);
    for (const face of sides) {
      const y = -8 + face * 3.71;
      for (let i = 0; i < 4; i++) {
        const x = side * (4.61 + 3.35 * i);
        const count = 1 + ((i + (face === side ? 1 : 0)) % 3);
        for (let j = 0; j < count; j++) {
          const z = 90.56 + .98 * j;
          block(g, 'plate', x, y, z, 3.13, 2.96, .92);
          block(g, 'black', x, y - face * 1.49, z, 2.87, .04, .73);
          block(g, j ? 'steel' : 'cream', x, y - face * 1.52, z, 2.56, .04, .55);
          for (const s of sides) {
            block(g, i % 2 ? 'oxide' : 'edge', x + s * 1.02, y, z, .19, 3.13, .98);
          }
          block(g, 'slate', x, y - face * 1.56, z, .66, .08, .21);
          block(g, 'cream', x, y - face * 1.61, z, .41, .025, .1);
        }
      }
    }
  }
}

function coldStores(g) {
  for (const y of [5.85,12.32]) {
    // Gasketed cold lockers, separate compressor grilles and lever latches.
    block(g, 'slate', -9.6, y, 90.07, 13.2, 3.69, .14);
    for (let i = 0; i < 5; i++) {
      const x = -4.4 - i * 2.6;
      panel(g, white, x, y, 91.65, 2.5, 3.31, 3.12);
      block(g, 'black', x, y - 1.66, 91.48, 2.32, .11, 2.46);
      panel(g, blue, x, y - 1.74, 91.48, 2.18, .12, 2.32);
      block(g, 'edge', x + .81, y - 1.89, 91.41, .12, .23, .84);
      block(g, 'ion', x, y - 1.69, 92.93, 1.85, .09, .09);
      for (let j = 0; j < 3; j++) {
        panel(g, white, x - .14, y - 1.81, 91.74, .94, .035, .083).rotation.y = j * Math.PI / 3;
        block(g, 'slate', x, y + .7 * (j - 1), 93.23, 1.79, .42, .07);
      }
    }
  }
}

function workshop(g) {
  // Wall benches with tool boards, drawer chests and strip lighting.
  for (const x of [5.2,9.6,14]) {
    block(g, 'black', x, 13.84, 91.41, 4.26, .4, 2.82);
    block(g, 'edge', x, 13.13, 91.04, 4.29, 1.76, .16);
    block(g, 'lamp', x, 13.6, 92.68, 3.87, .18, .11);
    for (const s of sides) {
      block(g, 'oxide', x + s * 1.43, 13.15, 90.48, 1.17, 1.58, .96);
      for (const h of [.28,.57,.86]) {
        block(g, 'steel', x + s * 1.43, 12.31, 90 + h, .88, .11, .08);
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = x - 1.48 + i * .59;
      const length = .88 - i * .08;
      block(g, 'edge', a, 13.59, 92.28 - length / 2, .09, .13, length);
      block(g, 'oxide', a, 13.59, 92.26, .39, .16, .14);
    }
  }
  // Open machine frames with a travelling head above each slotted bed.
  for (const x of [6.28,13.12]) {
    block(g, 'slate', x, 6.21, 90.52, 4.6, 3.13, 1.04);
    for (let j = -2; j <= 2; j++) block(g, 'edge', x, 6.21 + .52 * j, 91.1, 4.27, .37, .12);
    for (const s of sides) {
      block(g, 'plate', x + s * 2.08, 6.21, 92, .38, .94, 2.05);
      block(g, 'oxide', x + s * 2.08, 6.21, 92.34, .43, 1, .34);
    }
    block(g, 'edge', x, 6.21, 92.91, 4.55, .69, .35);
    block(g, 'oxide', x, 6.21, 92.48, 1.06, 1.08, 1.06);
    drum(g, 'steel', x, 6.21, 91.78, .13, .45, 10, .41);
    drum(g, 'plate', x, 6.21, 91.32, 1.04, .32, 12);
    drum(g, 'black', x, 6.21, 91.49, .59, .03, 12);
  }
}

function telemetry(g, x, y) {
  const face = Math.sign(y);
  block(g, 'slate', x, y, 86.52, 2.37, 1.52, 1.04);
  block(g, 'edge', x, y, 87.06, 2.55, 1.65, .14);
  block(g, 'black', x, y - face * .4, 87.14, 2.27, .59, .06);
  block(g, 'plate', x, y + face * .41, 87.8, 2.54, .43, 1.42);
  block(g, 'black', x, y + face * .18, 87.8, 2.31, .1, 1.21);
  for (const [i, level] of [.66,.43,.91,.73,.49,.36].entries()) {
    const a = x - .9 + i * .36;
    block(g, i < 4 ? 'ion' : 'hot', a, y + face * .11, 87.34 + level / 2, .22, .05, level);
    block(g, i < 4 ? 'edge' : 'oxide', a, y - face * .41, 87.19, .24, .27, .06);
  }
}

function engineering(g) {
  // Sealed risers on the tank axes. All fittings start at the D20 walking
  // surface. The actual CO₂ vessels are separate solids behind the end cap.
  for (const [x, y] of layout.tankAxes) {
    const side = Math.sign(x), face = Math.sign(y);
    drum(g, 'slate', x, y, 86.0625, 3.28, .125, 32);
    hoop(g, material('oxide'), x, y, 86.13, 3, .054);
    drum(g, 'steel', x, y, 86.35, 2.32, .48, 24);
    drum(g, 'edge', x, y, 86.63, 2.42, .16, 24);
    for (let i = 0; i < 12; i++) {
      const angle = Math.PI / 6 * i;
      drum(g, 'slate', x + 2.13 * Math.cos(angle), y + 2.13 * Math.sin(angle), 86.78, .128, .16, 6);
    }
    drum(g, 'plate', x, y, 87.11, 1.86, .83, 24, 1.61).material = blue;
    drum(g, 'steel', x, y, 87.6, 1.67, .23, 24);
    drum(g, 'edge', x, y, 87.88, 1.47, .37, 24, .86);
    drum(g, 'black', x, y, 88.12, .67, .24, 16);
    // Orange handwheel on top and an aisle-facing pressure gauge.
    hoop(g, material('oxide'), x, y, 88.29, 1.23, .117);
    for (let i = 0; i < 3; i++) {
      block(g, 'oxide', x, y, 88.29, 2.41, .13, .11, i * Math.PI / 3);
    }
    drum(g, 'edge', x, y, 88.35, .34, .28, 8);
    const front = y - face * 1.76;
    drum(g, 'black', x, front, 87.26, .46, .35, 20).rotation.x = quarter;
    drum(g, 'cream', x, front - face * .19, 87.26, .39, .04, 20).rotation.x = quarter;
    block(g, 'oxide', x + .08, front - face * .22, 87.36, .07, .04, .39).rotation.y = .65;
    telemetry(g, side * 4.43, y + face * 1.7);

    // Feed and return run separately to the outboard isolation valves.
    for (const s of sides) {
      const line = y + s * .96, end = side * 14.55;
      const paint = s > 0 ? 'oxide' : 'edge';
      drum(g, paint, side * 12.25, line, 87.17, .34, 4.63, 14).rotation.y = quarter;
      for (const a of [11.32,13.58]) {
        drum(g, 'steel', side * a, line, 87.17, .46, .27, 14).rotation.y = quarter;
      }
      drum(g, 'slate', end, line, 87.5625, .76, 3.125, 12);
      drum(g, paint, end, line, 87.97, .79, .93, 12);
      for (const h of [.39,2.65]) drum(g, 'edge', end, line, 86 + h, .83, .19, 12);
      drum(g, paint, end, line, 89.36, .43, .75, 12);
    }

    // Pump cabinets along the outer wall, with individual status strips.
    for (const u of [5,8.2,11.4,14.6]) {
      const a = side * u;
      block(g, 'black', a, face * 13.37, 87.44, 3, 1.75, 2.88);
      block(g, 'plate', a, face * 12.5, 87.39, 2.83, .16, 2.42);
      block(g, 'hot', a, face * 12.38, 88.37, 1.78, .09, .07);
      for (const h of [.64,.93,1.22,1.51]) {
        block(g, 'steel', a, face * 12.38, 86 + h, 2.23, .21, .13);
      }
      block(g, 'oxide', a, face * 13.37, 88.94, 3, .4, .12);
    }
  }
}

export function support(g) {
  infirmary(g);
  treatment(g);
  laundry(g);
  washrooms(g);
  freight(g);
  coldStores(g);
  workshop(g);
  engineering(g);
}
