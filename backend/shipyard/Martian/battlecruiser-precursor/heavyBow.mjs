import {
  CubicBezierCurve3, ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, TubeGeometry, Vector2, Vector3,
} from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { addInclinedHarness } from './harness.mjs';
import { bowTubes, forwardZ } from './stations.mjs';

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

// The third layer rises from the stem to the forward turret. Keep a low
// channel between its shoulders, below both blades all the way to the ring.
function foredeck(upper) {
  const start = forwardZ + 12.5;
  const end = 438;
  const pitch = (end - start) / 4;
  const slope = 2.35 / (end - start);
  const height = z => 33.28 - (z - start) * slope;
  loft(upper, 'steel', [
    [start, 0, 29.88, 20, .51, .38],
    [start+2, 0, 30.05, 21, .78, .55],
    [end, 0, 29.48, 21, .96, .7],
    [451, 0, 26.12, 19, 1.18, .8],
    [459, 0, 22.85, 17, .94, .65],
  ]);

  for (const s of sides) {
    // The support runs continuously beneath the joints in the sloped plates.
    loft(upper, 'slate', [
      [start, s*15.6, 30.26, 6.54, 1, .76],
      [start+2, s*15.6, 30.78, 6.54, 1.65, 1.25],
      [end, s*15.6, 29.51, 6.54, 1, .7],
      [451, s*14, 26.22, 6.52, .91, .65],
    ]);
    for (let index = 0; index < 4; index++) {
      const z = start + (index + .5) * pitch;
      const half = pitch / 2 - .24;
      const section = (at, drop) => {
        const roof = height(at) - drop;
        return [at, s*15.6, roof-1, 6.18, 1, .83];
      };
      loft(upper, index === 1 || index === 2 ? 'plate' : 'steel', [
        section(z-half, .49), section(z-half+.94, 0),
        section(z+half-.94, 0), section(z+half, .49),
      ]);

      // Attach fittings in the local plane of the armor.
      const cover = (paint, x, dz, rise, w, h, l) => {
        const at = z + dz;
        block(upper, paint, s*x, height(at)+rise, at, w, h, l).rotation.x = Math.atan(slope);
      };
      if (index === (s < 0 ? 2 : 1)) {
        cover('black', 15.6, 0, .03, 8.7, .31, 13);
        for (let i = -3; i <= 3; i++) cover('steel', 15.6, i*1.69, .26, 7.75, .39, 1.01);
      } else {
        cover('slate', 15.6, 0, .05, 8.71, .23, 13.4);
        cover('plate', 15.6, 0, .2, 8.07, .24, 12.72);
        for (const k of sides) cover('edge', 17.8, k*4.5, .37, 2.4, .18, .52);
      }
      if (index === 0 || index === 3) cover('oxide', 13, 0, .32, 2.18, .23, 12.36);
    }
    // A tapered cap carries the orange strip around the forward break.
    loft(upper, 'plate', [
      [438.12, s*15.6, 29.97, 6.11, .83, .65],
      [451, s*14, 26.97, 5.91, .91, .71],
      [458, s*12, 23.73, 4.61, .74, .57],
    ]);
    loft(upper, 'oxide', [
      [438.16, s*13, 30.71, 1.08, .39, .28],
      [451, s*11.4, 27.8, 1.08, .39, .28],
      [456, s*10.2, 25.38, 1.08, .37, .27],
    ]);
    for (const z of [407, 420, 433]) {
      block(upper, 'slate', s*4.54, 30.53-(z-420)*.006, z, 7.56, .31, 12.53).rotation.x = .006;
    }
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
  // Slope back into the keel aft of the ring. Keep the full seat flat
  // across the joint between the armored shoulders and the split bow.
  loft(upper, 'slate', [
    [326, 0, 24.5, 16, 1.5, 1], [336, 0, 26, 19, 4, 2],
    [360, 0, 26, 23, 4, 2], [437, 0, 28, 23, 2, 1],
    [442, 0, 27, 23, 2, 1],
  ]);
  loft(upper, 'black', [[460, 0, 14, 8, 7.6, 2], [462.85, 0, 14, 7, 7, 2]]);
  pennant(upper);
  foredeck(upper);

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
  addInclinedHarness(lower);
  loft(lower, 'slate', [
    [335, 0, -15, 28, 9, 8], [348, 0, -15.5, 30, 9.5, 5],
    [428, 0, -15.5, 30, 9.5, 5], [457, 0, -13, 27, 7, 3],
  ]);
  loft(lower, 'plate', [
    [328, 0, -24, 15, 1.7, 1], [339, 0, -24.5, 18, 2.5, 1.5],
    [365, 0, -24.5, 18, 2.5, 1.5], [370, 0, -25, 18, 1, .8],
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
    [428, 0, 0, 22, 8, 1], [448, 0, 0, 23, 7, 1],
  ]);
  for (const s of sides) {
    gallery(bank, s);
    manifold(bank, s);
  }
  optics(bank);

  // Turn each barrel back down its bore, leaving the black bulkhead visible.
  function sleeves(finish, profile) {
    const shape = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), 20, Math.PI/20);
    shape.rotateX(Math.PI/2);
    for (const x of bowTubes) {
      const mesh = new Mesh(shape, material(finish));
      mesh.position.x = x;
      bank.add(mesh);
    }
  }
  sleeves('plate', [[4, 448], [4, 450.2], [3.8, 450.5], [3.8, 453]]);
  sleeves('oxide', [[3.8, 452.6], [4.21, 453], [4.21, 454.2]]);
  sleeves('edge', [[4.21, 454.2], [3.95, 455], [3.31, 455]]);
  sleeves('black', [[3.31, 455], [3.1, 454.4], [3.1, 448]]);
}

// Exposed frames bridge the armor. The paired pipes stand off the bulkhead
// on split clamps so the diagonal webs and the cable trays show behind them.
function gallery(bank, s) {
  for (let i = 0; i < 6; i++) {
    const z = 351 + 16*i;
    block(bank, 'slate', s*23, 0, z+7.8, 2.5, 11.7, 15.3);
    block(bank, 'steel', s*24.5, 0, z+8, 1.6, 1.56, 18).rotation.x = (i%2 ? 1 : -1)*.61;
    block(bank, 'plate', s*24.8, 0, z, 6, 13.4, 1.15);
    block(bank, 'black', s*27.5, 0, z, 1.4, 9.5, 2.1);
    block(bank, 'edge', s*28, 0, z, 1.2, 8, .86);
    for (const t of sides) {
      block(bank, 'steel', s*25, t*5.11, z+7.3, 2.8, 1.35, 15.66);
      block(bank, 'edge', s*26.4, t*5.11, z+7.3, .36, .41, 14.8);
    }
    if (i%2 === 0) {
      block(bank, 'slate', s*26.7, 0, z+8, 4.6, 9.8, 4.3);
      block(bank, 'plate', s*29, 0, z+8, .7, 8.75, 3.59);
      for (const y of [-2, 0, 2]) block(bank, 'black', s*29.36, y, z+8, .25, 1, 2.62);
      block(bank, 'lamp', s*29.45, 3.58, z+8, .26, .35, 1.9);
    }
  }
  // A smaller return line runs from the aft junction back into the riser.
  block(bank, 'steel', s*25, 0, 345, 5, 5.3, 3.8);
  drum(bank, 'oxide', s*26.3, 0, 395, .55, 100, 8);
  drum(bank, 'steel', s*26.3, 0, 445, .85, 1.12, 8);
  elbow(bank, 'oxide', s*26.3, 0, 449.5, .55);
  for (const t of sides) {
    const x = s*27.6, y = t*2.43;
    const finish = t > 0 ? 'edge' : 'plate';
    drum(bank, finish, x, y, 395, 1.16, 100, 10);
    loft(bank, 'steel', [
      [339, s*24, y, 2, 2, .7], [345, x, y, 1.8, 1.8, .7], [348, x, y, 1.8, 1.8, .7],
    ]);
    for (let i = 0; i < 6; i++) {
      const z = 351 + 16*i;
      drum(bank, 'steel', x, y, z, 1.57, 2.77, 10);
      drum(bank, i%2 ? 'cream' : 'oxide', x, y, z, 1.61, 1.23, 10);
    }
    elbow(bank, finish, x, y, 452.8, 1.16);
    drum(bank, 'steel', x, y, 445, 1.48, 1.4, 10);
    drum(bank, 'oxide', s*24.3, y, 452.46, 1.54, 1.16, 10).rotation.y = s*1.33;
  }
}

// The tangent at each end meets the adjoining straight pipe or its socket.
function elbow(bank, finish, x, y, z, radius) {
  const s = Math.sign(x);
  const bend = new CubicBezierCurve3(
    new Vector3(x, y, 445), new Vector3(x, y, z-1.8),
    new Vector3(x-s*1.6, y, z), new Vector3(s*21, y, z),
  );
  bank.add(new Mesh(new TubeGeometry(bend, 8, radius, 10), material(finish)));
}

function manifold(bank, s) {
  // Forward risers feed two transverse pipes above and below the four mouths.
  loft(bank, 'steel', [
    [447, s*21.9, 0, 1.57, 6.3, .75], [455, s*21.9, 0, 1.57, 5.8, .75],
  ]);
  block(bank, 'slate', s*21.9, 0, 455, 2.45, 9.9, .56);
  block(bank, 'edge', s*21.9, 0, 455.26, .83, 6.2, .34);
  for (const t of sides) {
    const y = t*5.12;
    drum(bank, 'plate', s*11.7, y, 453.21, .68, 20, 10).rotation.y = Math.PI/2;
    for (const x of [3.6, 18.9]) {
      drum(bank, 'cream', s*x, y, 453.21, .86, .87, 10).rotation.y = Math.PI/2;
    }
    block(bank, 'plate', s*11.25, t*4.34, 451.5, 2.62, 3.64, 7.12);
    block(bank, 'black', s*11.25, t*4.37, 455, 2.13, 2.61, .57);
    for (const offset of [-.47, .47]) {
      block(bank, t > 0 ? 'lamp' : 'hot', s*11.25, t*4.37+offset, 455.29, 1.56, .31, .18);
    }
    block(bank, 'oxide', s*21.9, t*3.86, 455.28, 1.87, .84, .33);
  }
}

// Two stepped sensor heads occupy the central gap between the inner pair.
// The smaller lower aperture has a separate horizontal detector array.
function optics(bank) {
  loft(bank, 'slate', [[447, 0, 0, 2.33, 6.31, .67], [455, 0, 0, 2.15, 5.77, .64]]);
  block(bank, 'black', 0, 0, 455, 3.85, 10.47, .59);
  for (const [y, radius] of [[2.92, 1.88], [-2.12, 1.42]]) {
    drum(bank, 'plate', 0, y, 455.32, radius, .8, 16);
    drum(bank, 'edge', 0, y, 455.85, radius*.87, .46, 16);
    drum(bank, 'black', 0, y, 456.09, radius*.72, .34, 16);
    drum(bank, y > 0 ? 'ion' : 'hot', 0, y, 456.28, radius*.36, .23, 12, radius*.26);
  }
  block(bank, 'plate', 0, .25, 455.52, 3.67, .76, .89);
  block(bank, 'oxide', 0, .25, 456, 2.3, .36, .29);
  for (const x of [-1, 0, 1]) block(bank, 'edge', x, -4.37, 455.34, .64, .97, .48);
}

export function addHeavyBow(root) {
  for (const [name, build] of [['Upper bow', upperBow], ['Lower bow', lowerBow], ['Missile bank', missileBank]]) {
    const group = new Group();
    group.name = name;
    root.add(group);
    build(group);
  }
}
