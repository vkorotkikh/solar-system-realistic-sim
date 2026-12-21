import { ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, Vector2 } from 'three';
import { block, loft, material } from './forms.mjs';

const sides = [-1, 1];

// The fleet insignia on the armored central panel matches the shipyard pennant.
function pennant(parent) {
  function plate(finish, outline) {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    const mesh = new Mesh(new ExtrudeGeometry(shape, { depth: .25, bevelEnabled: false }), material(finish));
    mesh.position.set(0, 14, 462.75);
    parent.add(mesh);
  }
  plate('oxide', [[0, 6], [5.8, -3.9], [0, -.4], [-5.8, -3.9]]);
  plate('cream', [[0, -1.8], [5.2, -5], [0, -3.6], [-5.2, -5]]);
  plate('edge', [[0, -4.7], [2.9, -5.9], [-2.9, -5.9]]);
}

// A horseshoe of sloped armor protects the front ring. The side walls rise
// almost to the turret roof, but the center lip drops below both rail pairs.
function hood(upper) {
  loft(upper, 'plate', [
    [411, 0, 29.5, 20, 1.3, .8], [416, 0, 30.6, 22, 2, 1.1],
    [424, 0, 30.6, 22, 2, 1.1], [452, 0, 25.1, 24, 1.5, 1],
  ]);
  for (const s of sides) {
    loft(upper, 'slate', [
      [366, s*20.5, 33.4, 2.5, 5.3, 2],
      [379, s*21.5, 34.3, 3.5, 6, 2.8],
      [400, s*24, 33.7, 6, 5.4, 3.8],
      [422, s*24, 31.3, 6, 3.4, 2.4],
      [448, s*23, 27, 5, 1.5, 1],
    ]);
    // Three separate glacis plates step down toward the bow.
    loft(upper, 'plate', [
      [368, s*21, 37.5, 2, 1.5, .95],
      [379, s*21.5, 38.7, 3.4, 2.4, 1.98],
      [389, s*22.7, 38, 4.6, 2.47, 2.19],
    ]);
    loft(upper, 'steel', [
      [389.4, s*22.7, 38, 4.6, 2.47, 2.19],
      [400, s*24, 37.5, 5.9, 2.44, 2.12],
      [413, s*24, 34.4, 5.9, 2.76, 2.25],
    ]);
    loft(upper, 'plate', [
      [413.4, s*24, 34.3, 5.9, 2.76, 2.25],
      [422, s*24, 32.5, 5.9, 2.9, 2.35],
      [444, s*23, 28.4, 5, 1.45, 1.14],
    ]);
    // Retaining pins and a paired warning band at the break in the armor.
    for (const z of [394, 396]) {
      block(upper, 'oxide', s*23.5, 39.95+(400-z)*.05, z, 5.5, .26, 1.34).rotation.x = .05;
    }
    for (const z of [403, 407, 411]) {
      block(upper, 'black', s*30, 33.5-(z-403)*.18, z, .55, 2.02, 3);
      block(upper, 'edge', s*30.3, 33.5-(z-403)*.18, z, .19, 1.13, 1.5);
    }
    block(upper, 'slate', s*4.5, 32.59, 420, 5.4, .33, 7.86);
    for (let n = -2; n <= 2; n++) {
      block(upper, 'steel', s*4.5, 32.77, 420+n*1.52, 4.8, .29, .92);
    }
    loft(upper, 'steel', [
      [424, s*13, 32.5, 3.5, .5, .3], [445, s*13, 28, 3.5, .5, .3],
    ]);
  }
}

function upperBow(upper) {
  loft(upper, 'plate', [
    [335, 0, 15, 28, 9, 8],
    [348, 0, 17.5, 30, 11.5, 6],
    [378, 0, 17.5, 30, 11.5, 6],
    [401, 0, 17.5, 46, 11.5, 6],
    [438, 0, 17.5, 46, 11.5, 6],
    [451, 0, 16, 46, 10, 5],
    [461, 0, 14, 38, 8, 4],
  ]);
  // Continuous flat bed for the upper works and the leading turret.
  loft(upper, 'slate', [
    [345, 0, 26.5, 23, 1, .7], [348, 0, 29, 23, 1, .7],
    [438, 0, 29, 23, 1, .7], [443, 0, 27, 23, 1, .7],
  ]);
  loft(upper, 'black', [[460, 0, 14, 8, 7.6, 2], [462.85, 0, 14, 7, 7, 2]]);
  pennant(upper);
  hood(upper);

  for (const s of sides) {
    const panel = (finish, x, y, z, w, h, l) => block(upper, finish, s*x, y, z, w, h, l);
    // An unbroken wale flares out around the hammerhead.
    loft(upper, 'oxide', [
      [345, s*27, 10.5, 1.7, 2.5, .8],
      [348, s*29, 10.5, 2, 3, .8],
      [378, s*29, 10.5, 2, 3, .8],
      [401, s*45, 10.5, 2, 3, .8],
      [451, s*45, 10.5, 2, 3, .8],
      [461.2, s*37, 10.5, 2, 3, .8],
    ]);
    // Stepped shoulder armor. The first three plates follow the expanding flank.
    for (let i = 0; i < 3; i++) {
      const x = 30 + 16*(i+.5)/3, z = 378 + 23*(i+.5)/3;
      panel('steel', x, 18.2, z, 1.8, 9.2, 9).rotation.y = s*Math.atan(16/23);
      panel('slate', x+1, 18.2, z, .62, 7.9, 8.3).rotation.y = s*Math.atan(16/23);
      block(upper, 'oxide', s*27.3, 26.3, 353+i*10, 1.1, 7.7, 9.5, s*Math.PI/4);
    }
    for (const z of [355, 370]) {
      panel('steel', 30, 18.5, z, 1, 9.8, 13.7);
      panel('black', 30.5, 18.5, z, .4, 7.5, 11.7);
      for (let i = -3; i <= 3; i++) panel('plate', 30.8, 18.5, z+i*1.55, .54, 6.6, .63);
    }
    for (let i = 0; i < 4; i++) {
      const z = 407.5 + i*12.3;
      panel('black', 46, 17.9, z, 1.5, 8.6, 12);
      panel('steel', 46.8, 17.9, z, .6, 7.9, 11.6);
      panel('slate', 47.1, 17.9, z, .48, 6.8, 10.85);
      panel('edge', 47.35, 19.8, z-2, .32, .52, 4.1);
      panel('plate', 47.2, 17, z-5.5, 1.6, 10.5, .91);
    }
    for (let i = 0; i < 3; i++) {
      const z = 407.5 + i*12.3;
      // Replaceable covers on the outer knuckles and the top of each wing.
      const cover = (finish, d, width, height, length) =>
        block(upper, finish, s*(43+d), 26+d, z, width, height, length, s*Math.PI/4);
      cover('black', .15, .89, 8.25, 12);
      cover(i === 2 ? 'cream' : 'plate', .56, .71, 7.95, 11.35);
      cover('steel', .87, .4, 2.7, 9.6);
      cover('black', 1.07, .31, 1.7, 8.5);
      panel('slate', 35, 29, z, 9.6, .8, 11.96);
      panel('steel', 35, 29.5, z, 8.9, .5, 11);
      panel('oxide', 31.6, 29.8, z, 1.7, .3, 10.9);
      if (s < 0 || i === 0) {
        panel('black', 35.9, 29.8, z, 5.9, .31, 7.4);
        for (let j = -2; j <= 2; j++) panel('plate', 35.9, 29.93, z+j*1.28, 5.45, .19, .53);
      } else {
        panel('plate', 35.9, 29.8, z, 6.1, .43, 10.3);
        panel('cream', 35.9, 30, z-3.4, 5.7, .18, 1.32);
      }
    }
    for (const z of [403, 405, 407, 444, 446, 448]) panel('cream', 47, 10, z, .16, 3.5, .7);

    // Front armor slabs bracket the central pennant and two inset lamps.
    for (const x of [13, 23]) {
      panel('steel', x, 14, 461.3, 9.6, 14.45, 1.5);
      panel('slate', x, 14, 462.1, 8.7, 13.55, .6);
      panel('plate', x, 15.6, 462.45, 7.6, 8.9, .42);
      panel('oxide', x, 9, 462.4, 7.6, 1.8, .49);
    }
    panel('black', 31, 14, 461.3, 5, 12, 1.7);
    for (const y of [11, 13, 15, 17]) panel('steel', 31, y, 462.1, 4.6, .8, .54);
    panel('lamp', 31, 18.6, 462.13, 3.2, .63, .26);
    panel('lamp', 37, 10.5, 461.3, .81, 3.4, .4);
  }
}

function lowerBow(lower) {
  loft(lower, 'slate', [
    [335, 0, -15, 28, 9, 8], [348, 0, -15.5, 30, 9.5, 5],
    [428, 0, -15.5, 30, 9.5, 5], [457, 0, -13, 27, 7, 3],
  ]);
  loft(lower, 'plate', [
    [362, 0, -24, 18, 1.1, .8], [370, 0, -25, 18, 1, .8],
    [428, 0, -25, 18, 1, .8], [435, 0, -22.8, 18, 1, .8],
  ]);
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const z = 356 + 16*i;
      block(lower, 'black', s*30, -15.5, z, 1.5, 9, 15.8);
      block(lower, 'plate', s*30.9, -15.5, z, .74, 8.3, 15.3);
      block(lower, 'steel', s*31.3, -15, z, .42, 6.5, 14);
      block(lower, 'oxide', s*31, -15.5, z-7.2, 2, 11.5, .88);
      block(lower, i < 2 ? 'oxide' : 'steel', s*27.8, -22.8, z, 1.1, 6.2, 15.45, -s*Math.PI/4);
      block(lower, 'plate', s*21.6, -25, z, 5.92, 1, 15.4);
      block(lower, 'cream', s*21.6, -25.51, z, 2.87, .32, 14.8);
    }
    loft(lower, 'oxide', [
      [428, s*29, -10, 1.4, 1.75, .5], [457.2, s*26, -10, 1.4, 1.75, .5],
    ]);
    block(lower, 'black', s*12.3, -13, 457.25, 22.9, 11.7, .9);
    for (let i = 0; i < 11; i++) block(lower, 'plate', s*(2.2+i*2), -13, 457.8, 1.2, 10.3, .95);
    block(lower, 'steel', s*12.3, -15, 458.24, 22.95, 2.4, .44);
    block(lower, 'lamp', s*20, -15, 458.45, 4.9, .47, .23);
  }
}

// The dark equipment belt ties the halves together. The lips overhang the
// tube rims, leaving a direct line of sight to the bulkhead seven metres in.
function missileBank(bank) {
  loft(bank, 'black', [
    [335, 0, 0, 28, 15, 1], [348, 0, 0, 22, 8, 1],
    [428, 0, 0, 22, 8, 1], [448, 0, 0, 25.5, 7, 1],
  ]);
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const z = 356 + i*16;
      block(bank, 'steel', s*22.5, 0, z, 1.9, 12.5, 15.55);
      block(bank, 'black', s*23.4, 0, z, .7, 9.5, 14.8);
      block(bank, 'plate', s*23.7, 0, z-7.5, 3.2, 13, 1.4);
      for (const y of [-2.4, 0, 2.4]) block(bank, 'slate', s*23.8, y, z, .6, 1.45, 13.5);
    }
    block(bank, 'steel', s*25, 0, 451, 2, 12.3, 9.5);
    for (const y of [-4, 4]) {
      block(bank, 'slate', s*12.2, y, 450.7, 24.2, 2.3, 5.8);
      for (const x of [3, 9, 15, 21]) block(bank, 'hot', s*x, y, 453.6, 1.1, .27, .23);
    }
  }

  // Turn the collar, rim and inner wall separately for a sharp edge at each lip.
  function sleeves(finish, profile) {
    const shape = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 16, Math.PI/16);
    shape.rotateX(Math.PI/2);
    for (let x = -21; x <= 21; x += 6) {
      const mesh = new Mesh(shape, material(finish));
      mesh.position.x = x;
      bank.add(mesh);
    }
  }
  sleeves('steel', [[2.74, 448], [2.74, 453], [2.95, 453.5], [2.95, 454.6]]);
  sleeves('edge', [[2.95, 454.6], [2.64, 455], [2.25, 455]]);
  sleeves('black', [[2.25, 455], [2.05, 454.3], [2.05, 448]]);
}

export function addHeavyBow(root) {
  for (const [name, build] of [['Upper bow', upperBow], ['Lower bow', lowerBow], ['Missile bank', missileBank]]) {
    const group = new Group();
    group.name = name;
    root.add(group);
    build(group);
  }
}
