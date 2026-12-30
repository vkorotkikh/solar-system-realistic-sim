import { Group, LatheGeometry, Matrix4, Mesh, Vector2 } from 'three';
import { band, facet as flat } from './courses.mjs';
import { block, drum, loft, material } from './forms.mjs';
import { fit, hoop, mixed, outfit } from './machinery.mjs';
import { form, lettering, prism, slab } from './plating.mjs';
import { flankDriveX } from './stations.mjs';

// A nacelle's local X points out through the clipped corner of the keel.
// Rotate fittings onto each flat without changing the thrust axis.
function facet(parent, angle) {
  const group = new Group();
  group.rotation.z = angle;
  parent.add(group);
  return group;
}

function nozzle(drive) {
  // Revolve the inner liner back towards the lip, then the windings towards
  // the bow. Swap the lathe axes exactly to keep the entire rim at z = 0.
  const alongZ = new Matrix4().set(1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1);
  function turn(finish, points) {
    const profile = points.map(([r, z]) => new Vector2(r, z));
    const geometry = new LatheGeometry(profile, 48).applyMatrix4(alongZ);
    drive.add(new Mesh(geometry, material(finish)));
  }
  turn('slate', [[5,20], [9,16], [14,9], [16.8,0]]);
  turn('edge', [[16.8,0], [18.5,0], [18.5,1.2], [18.2,1.5], [17.1,1.8]]);
  turn('black', [[17.6,1.2], [15.5,14], [15.5,20]]);
  for (const [z, r] of [[4,17.1], [8,16.5], [12,15.8], [16,15.6]]) {
    turn('steel', [[r-.4,z-1], [r+.6,z-.8], [r+.9,z-.5], [r+.9,z+.7], [r-.4,z+1]]);
  }
  for (let i = 0; i < 24; i++) {
    const flute = facet(drive, i * Math.PI / 12);
    block(flute, 'edge', 16.63, 0, 8, 1.36, .54, 13.2).rotation.y = -.16;
    block(flute, 'plate', 12, 0, 11.8, .52, .36, 8.6).rotation.y = -.62;
  }
  turn('ion', [[15.1,5.6], [14.86,5.3], [15.3,5.1]]);
  turn('ion', [[8.5,16.7], [8.3,16.3], [9.3,15.8]]);
  drum(drive, 'ion', 0, 0, 20, 5.8, 1, 48);
  drum(drive, 'lamp', 0, 0, 19.5, 3.3, .2, 32);
}

// Raked plates on a flat, given as [tangent, station] corners. The aft edge
// stands proud, so nothing presents an edge to fire from ahead.
function shell(face, finish, radius, corners, depth, rise = .7) {
  const stations = corners.map(([, z]) => z);
  const aft = Math.min(...stations), fore = Math.max(...stations);
  slab(face, finish, corners.map(([y, z]) => {
    const r = typeof radius === 'function' ? radius(z) : radius;
    return [r + rise*(fore-z)/(fore-aft), y, z];
  }), [1, 0, 0], depth);
}

// Each band has its own beveled edge and bears on the pressure shell.
// With six engines the aft steering jets sit in two rings, ahead of the radiator
// wings and behind them. The faces listed leave their armor off for the housings.
function casing(drive, six = false, { ahead = [], astern = [] } = {}) {
  function band(finish, ...stations) {
    loft(drive, finish, stations.map(([z, r]) => [z, 0, 0, r, r, .586 * r]));
  }
  band('steel', [20,16], [21,18], [30,18], [31,17]);
  band('slate', [30,17], [116,17], [124,16], [136,13]);
  band('oxide', [31.2,17.4], [31.5,18], [32.4,18], [32.7,17.4]);
  band('oxide', [115,17.2], [115.2,17.8], [115.9,17.8], [116.1,17.2]);

  for (let i = 0; i < 8; i++) {
    const face = facet(drive, i * Math.PI / 4);
    // Armor rings the engine, which leads on a braking burn.
    if (!astern.includes(i)) ringPlate(face);
    if (i === 1 || i === 7) radiator(face);
    if (i === 2 || i === 6) (six ? tankWall : headerWall)(face, i === 2 ? 1 : -1);
    if (i === 3 || i === 5) coolantReturns(face, six);
    if (i === 0) beacon(face);
    conePlate(face, 116.3, 121, 'oxide');
    conePlate(face, 121.2, 123.9, 'plate');
    if (!ahead.includes(i)) conePlate(face, 124.1, 134, 'plate');
  }
}

// The forward cone leads when the ship flies bow first.
function conePlate(face, aft, fore, finish) {
  const cone = z => z < 124 ? 17 - (z-116)/8 : 16 - (z-124)/4;
  const [a, b] = [cone(aft)*.408, cone(fore)*.408];
  shell(face, finish, cone, [[-a,aft], [a,aft], [b,fore], [-b,fore]], .3, 0);
}

function ringPlate(face) {
  shell(face, 'plate', 17.8, [[-6.9,21.6], [6.9,21.6], [6.9,30], [-6.9,30]], .3, 0);
}

// The same four jets in the armor ring at the stern, which is level already.
// Raked sills lead both ways along the hull.
function sternJets(drive, i) {
  const face = facet(drive, i * Math.PI / 4);
  const top = 19, wide = 5.9, [aft, fore] = [20.9, 30.9];
  prism(face, 'slate', [aft, fore].map(z => [[16,-6.8,z], [16,6.8,z], [top-.5,wide,z], [top-.5,-wide,z]]));
  for (const s of [-1, 1]) {
    slab(face, 'plate', [[top-.7,s*(wide+.05),aft+.1], [top-.7,s*(wide+.05),fore-.1], [17.4,s*6.75,fore-.1], [17.4,s*6.75,aft+.1]], [.3,s,0], .3, .1);
    block(face, 'plate', top-.1, s*(wide-.35), (aft+fore)/2, 1.1, .7, fore-aft);
  }
  for (const z of [aft+.35, fore-.35]) block(face, 'oxide', top-.1, 0, z, 1.1, wide*2, .7);
  const seat = new Group();
  seat.position.set(top-.5, 0, (aft+fore)/2);
  seat.rotation.z = -Math.PI/2;
  face.add(seat);
  fit(seat, 'jets', 10.3, 8.5);
}

// Four steering jets, sunk in an armored housing on the forward cone. It
// levels them, so they fire square to the hull and well clear of the wings.
// The feeds come up through the cone, inside the armor.
function steeringJets(drive, i) {
  const face = facet(drive, i * Math.PI / 4);
  const top = 16.7, wide = 5.9, foot = 6.4;
  const [aft, fore, toe] = [124.4, 134.8, 140.4];
  prism(face, 'slate', [
    [[10,-foot,aft-.3], [10,foot,aft-.3], [top-.5,wide,aft], [top-.5,-wide,aft]],
    [[10,-foot,fore], [10,foot,fore], [top-.5,wide,fore], [top-.5,-wide,fore]],
    [[10,-foot+1.4,toe], [10,foot-1.4,toe], [11.4,wide-1.6,toe], [11.4,-wide+1.6,toe]],
  ]);
  // Raked armor leads on both sides, and a rim guards the bells.
  slab(face, 'plate', [[top-.5,-wide+.2,fore+.1], [top-.5,wide-.2,fore+.1], [11.6,wide-1.8,toe-.2], [11.6,-wide+1.8,toe-.2]], [1,0,1], .3, .1);
  slab(face, 'plate', [[top-1,-wide+1.7,fore+.7], [top-1,wide-1.7,fore+.7], [13.2,wide-2.6,toe-2.2], [13.2,-wide+2.6,toe-2.2]], [1,0,1], .56, .1);
  for (const s of [-1, 1]) {
    slab(face, 'plate', [[top-.7,s*(wide+.02),aft+.2], [top-.7,s*(wide+.02),fore-.1], [13.4,s*(wide+.26),fore-.1], [14.4,s*(wide+.2),aft+.2]], [0,s,0], .3, .1);
    block(face, 'plate', top-.1, s*(wide-.35), (aft+fore)/2, 1.1, .7, fore-aft);
  }
  for (const z of [aft+.35, fore-.35]) block(face, 'oxide', top-.1, 0, z, 1.1, wide*2, .7);
  const seat = new Group();
  seat.position.set(top-.5, 0, (aft+fore)/2);
  seat.rotation.z = -Math.PI/2;
  face.add(seat);
  fit(seat, 'jets', 10.3, 8.9);
}

// Emergency comms: one small antenna to a drive, on its own battery.
function beacon(face) {
  block(face, 'steel', 17.8, 0, 122, 1.8, 3.4, 4.2);
  block(face, 'oxide', 18.8, 0, 122, .3, 2.6, .5);
  block(face, 'edge', 21.4, 0, 122.6, 5.6, .3, .3);
  for (const x of [20.4, 22, 23.6]) block(face, 'edge', x, 0, 122.6, .2, 2.6-(x-20)*.4, .2);
}

function radiator(face) {
  // A pair of continuous headers ties four replaceable banks together.
  for (const side of [-1, 1]) {
    block(face, 'steel', 17.5, side * 6.1, 74, 1.6, 1.1, 80);
    block(face, 'edge', 18.3, side * 6.1, 74, .3, .3, 78);
  }
  for (const z of [44, 64, 84, 104]) {
    block(face, 'black', 17.1, 0, z, 1, 11.2, 19.6);
    for (let i = -5; i <= 5; i++) {
      block(face, 'plate', 17.7, 0, z + i * 1.63, .41, 11.1, .42);
    }
    for (const y of [-2, 2]) block(face, 'steel', 17.9, y, z, .27, .23, 19);
    block(face, 'steel', 17.6, 0, z - 9.4, 1.1, 11.4, 1.1);
  }
}

// The walls that face the beam stay light. Fittings go on a bed that faces out.
function wallBed(face) {
  block(face, 'black', 17, 0, 74, 1, 13, 81);
  const bed = new Group();
  bed.position.x = 17.4;
  bed.rotation.z = -Math.PI/2;
  face.add(bed);
  const cell = (kind, x, z, w, l, k) => {
    const seat = new Group();
    seat.position.set(x, 0, z);
    bed.add(seat);
    fit(seat, kind, w, l, k);
  };
  return { bed, cell };
}

// A red orange band runs along the edge next to the radiators on both ships,
// over the header that feeds them.
function headerBand(face, outer) {
  band(face, flat([17.4,6.3], [17.4,-6.3]), [outer*3.7-2.3, outer*3.7+2.3], [60, 70.5, 81, 91.5, 102, 112.5]);
}

function tankWall(face, outer) {
  const { bed, cell } = wallBed(face);
  cell('pipes', 0, 53.6, 11.6, 10.4, 2);
  cell('pipes', 0, 41, 11.8, 11, 1);
  headerBand(face, outer);
  for (let i = 0; i < 7; i++) {
    cell(i === 2 ? 'hatch' : i === 6 ? 'dump' : mixed(i, 1), -outer*2.6, 63.2+i*7.6, 6.9, 6.4, i);
  }
  for (let i = 0; i <= 7; i++) block(bed, 'steel', -outer*2.6, .4, 59.4+i*7.6, 7.4, .8, .7);
  for (const z of [34.6, 47.6, 59.4]) block(bed, 'steel', 0, .4, z, 12.6, .8, .7);
}

// On Pavonis hatches and the coolant dump share the other row. Her aft steering
// jets fire through a gap in the wall, 292 m from the forward ring.
function headerWall(face, outer) {
  const { bed, cell } = wallBed(face);
  cell('jets', 0, 53.6, 11.6, 10.4, 2);
  cell('panel', 0, 41, 11.8, 11, 1);
  headerBand(face, outer);
  const joints = [59.4, 74.6, 82.2, 97.4, 105, 112.6];
  ['panel', 'hatch', 'panel', 'hatch', 'dump'].forEach((kind, i) => {
    cell(kind, -outer*2.6, (joints[i]+joints[i+1])/2, 6.9, joints[i+1]-joints[i]-1.2, i);
  });
  for (const z of joints) block(bed, 'steel', -outer*2.6, .4, z, 7.4, .8, .7);
  for (const z of [34.6, 47.6, 59.4]) block(bed, 'steel', 0, .4, z, 12.6, .8, .7);
}

// The return lines to the pumps run under two armored covers.
function coolantReturns(face, six) {
  block(face, 'black', 17.1, 0, 74, .9, 11.4, 80);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 35 + i*13.1;
      slab(face, 'plate', [[17.6,s*.5,z], [17.6,s*4.6,z], [17.6,s*4.6,z+12.7], [17.6,s*.5,z+12.7]], [1,0,0], .5, .1);
      if (six) slab(face, 'plate', [[18.1,s*1.1,z+1.2], [18.1,s*4,z+1.2], [18.1,s*4,z+8], [18.1,s*2.6,z+11.4], [18.1,s*1.1,z+11.4]], [1,0,0], .22, .1, .1);
    }
    block(face, 'steel', 17.9, s*5.5, 74, 1.9, 1.3, 80);
  }
  for (let i = 0; i < 7; i++) block(face, 'steel', 17.8, 0, 34.8+i*13.1, 1, 10.6, .7);
}

function blades(drive) {
  block(drive, 'steel', 17.3, 0, 74, 1.4, 9, 80);
  block(drive, 'slate', 17.8, 0, 74, 1.7, 6.6, 78);
  fins(drive, 5.6);
  for (const z of [43, 92]) {
    block(drive, 'black', 18.7, 0, z, .44, 5.7, 10.4);
    for (const y of [-1.5, 0, 1.5]) block(drive, 'plate', 19, y, z, .56, .73, 8.8);
  }
  for (let z = 99; z <= 111; z += 2) block(drive, 'edge', 18.7, 0, z, .45, 5, .64);
}

// A pair of small radiators, splayed either side of the outer face.
function fins(drive, offset) {
  for (const side of [-1, 1]) {
    const fin = facet(drive, side * .31);
    fin.position.set(17, side * offset, 0);
    block(fin, 'oxide', .6, 0, 66, 3, 2.8, 64);
    loft(fin, 'black', [
      [35, 1, 0, 1.5, .53, .3],
      [42, 6, 0, 6.5, .53, .3],
      [82, 6, 0, 6.5, .53, .3],
      [97, 1, 0, 1.5, .53, .3],
    ]);
    loft(fin, 'plate', [
      [35, 1.8, 0, 1, .85, .3],
      [42, 12, 0, 1, .85, .3],
      [82, 12, 0, 1, .85, .3],
      [97, 1.8, 0, 1, .85, .3],
    ]);
    for (const x of [4, 7, 10]) {
      const aft = 35 + (x - 2) * 7 / 10;
      const fore = 97 - (x - 2) * 15 / 10;
      block(fin, 'slate', x, 0, (aft+fore)/2, .5, 1.35, fore-aft);
    }
    for (const z of [43, 56, 69, 81]) block(fin, 'steel', 6.6, 0, z, 9.6, 1.38, .67);
    block(fin, 'oxide', 12.1, 0, 44, 2.3, 1.5, 2.2);
    block(fin, 'hot', 13.3, 0, 42.5, .6, 1.1, 1.1);
  }
}

function shoulder(drive, six) {
  // The keel's corner plane is at x = -31 / sqrt(2) in this frame.
  // Embed the web on both sides, under the engine and inside the keel.
  loft(drive, 'slate', [
    [36, -19, 0, 6.8, 6.4, 2],
    [43, -19, 0, 7.5, 8, 2],
    [111, -19, 0, 7.5, 8, 2],
    [136, -15, 0, 11.5, 9, 2],
    [183, -22, 0, 5, 6.5, 2],
    [190, -26.5, 0, 4, 5, 1.5],
  ]);
  for (const z of [43, 76, 109]) {
    block(drive, 'plate', -19, 0, z, 11, 17.8, 4);
    block(drive, 'steel', -19, 0, z, 10.8, 18.5, 1.8);
  }

  // Seen from above, the outer flat runs from x≈51 at station 140 to
  // x≈35 at 187. The short final bend seats the tip inside the keel.
  const sweep = .32, taper = .1;
  const centre = z => -sweep * (z - 136);
  const radius = z => 12.75 - taper * (z - 136);
  function section(z, extra = 0) {
    const r = radius(z) + extra;
    return [z, centre(z), 0, r, r, .586 * r];
  }
  loft(drive, 'slate', [section(134), section(187), [194,-31,0,3,3,1.9]]);
  loft(drive, 'steel', [section(158.1,.1), section(158.3,.4), section(160.9,.4), section(161.1,.1)]);
  loft(drive, 'oxide', [section(159.2,.5), section(159.9,.5)]);

  // The three flats that face forward and out take the armor.
  for (const turn of [-1, 0, 1]) {
    const angle = turn * Math.PI / 4;
    const flat = facet(drive, angle);
    const plate = (finish, corners, depth = .3) => slab(flat, finish, corners.map(([u, z]) => {
      const c = centre(z), r = radius(z);
      return [c*Math.cos(angle) + r, u*r*.41 - c*Math.sin(angle), z];
    }), [1, 0, 0], depth, .1);
    for (const [aft, fore, finish] of [[135.6,158,'plate'], [161.2,186.6,'plate']]) {
      plate(finish, [[-.99,aft], [.99,aft], [.99,fore], [-.99,fore]]);
      if (!six) continue;
      // A second layer steps in from the edges, clipped toward the bow.
      const l = fore-aft, at = f => aft + f*l;
      plate('plate', [[-.78,at(.06)], [.78,at(.06)], [.78,at(.7)], [.42,at(.94)], [-.42,at(.94)], [-.78,at(.7)]], .56);
      if (turn === 0) plate('plate', [[-.5,at(.14)], [.5,at(.14)], [.5,at(.5)], [.2,at(.66)], [-.2,at(.66)], [-.5,at(.5)]], .8);
    }
  }
  // The flats turned toward the hull are light, with a hatch to each strut.
  const corner = (z, k) => {
    const r = radius(z)/Math.cos(Math.PI/8), a = (k-2.5)*Math.PI/4;
    return [centre(z) + r*Math.cos(a), r*Math.sin(a)];
  };
  const fairing = form([134,187].map(z => [z, [0,1,2,3,4,5].map(k => corner(z, k))]));
  for (const face of [0, 4]) {
    for (const cuts of [[137,144,151,158], [162,169.5,177,184.5]]) {
      outfit(fairing, drive, face, [[.06,.94]], cuts, [{ hatch: [150, 166], radiator: [172] }], { edges: [1], base: six ? (i, j) => mixed(i+face/4, j) : 'panel' });
      for (const z of cuts) hoop(fairing, drive, z, [face,.02], [face,.98], { high: .75, edges: [1] });
    }
  }
}

// The outboard engines hang from the flank of the keel by a deep pylon. Ahead
// of it a fairing sinks into the root of the wing.
function pylon(drive) {
  const rings = [
    [30, 6.2, 5.6], [40, 7.6, 7.4], [112, 7.6, 7.4], [128, 6.2, 6],
  ].map(([z, h, k]) => [[-32,-h], [-15,-k-1.6], [-15,k+1.6], [-32,h]].map(([x, y]) => [x, y, z]));
  prism(drive, 'slate', rings);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = 41 + i*14.2;
      slab(drive, i === 2 ? 'steel' : 'plate', [[-29.4,s*7.65,z], [-16,s*9,z], [-16,s*9,z+13.9], [-29.4,s*7.65,z+13.9]], [0,s,0], .3, .1);
    }
    for (let i = 0; i <= 5; i++) block(drive, 'steel', -23, s*8.5, 40.9+i*14.2, 14, .9, .7);
  }

  // Skewed cone: from the casing down and in, onto the wing trunk.
  const stations = [[134,0,12.75,12.75], [152,-7,11.2,10.6], [172,-15,8.4,8.4], [190,-21,4,6.4]];
  loft(drive, 'slate', stations.map(([z, x, w, h]) => [z, x, 0, w, h, .586*Math.min(w, h)]));
  loft(drive, 'steel', [[151.4,-6.8,0,11.4,10.8,6.4], [153.4,-7.5,0,11.3,10.7,6.3]]);
  loft(drive, 'oxide', [[152,-7,0,11.6,11,6.5], [152.8,-7.3,0,11.55,10.9,6.45]]);
  const at = (z, k) => {
    let i = 1;
    while (i < stations.length-1 && stations[i][0] < z) i++;
    const [a, b] = [stations[i-1], stations[i]], t = (z-a[0]) / (b[0]-a[0]);
    const [, x, w, h] = a.map((n, j) => n + (b[j]-n)*t), c = .586*Math.min(w, h);
    // Corners from the keel side of the crown, round the outside, to the belly.
    return [[x-w+c,h], [x+w-c,h], [x+w,h-c], [x+w,c-h], [x+w-c,-h], [x-w+c,-h]][k];
  };
  // Armor on the faces that point forward and out, in two layers.
  for (const [aft, fore] of [[134.4,151.2], [153.7,171.8], [172.2,188]]) {
    for (const [i, j, out] of [[0,1,[0,1,0]], [1,2,[1,1,0]], [2,3,[1,0,0]], [3,4,[1,-1,0]], [4,5,[0,-1,0]]]) {
      const point = (k, l, u, z) => {
        const [p, q] = [at(z, k), at(z, l)];
        return [p[0] + (q[0]-p[0])*u, p[1] + (q[1]-p[1])*u, z];
      };
      slab(drive, 'plate', [point(i,j,.03,aft), point(i,j,.97,aft), point(i,j,.97,fore), point(i,j,.03,fore)], out, .3, .1);
      const l = fore-aft, p = (u, f) => point(i, j, u, aft + f*l);
      slab(drive, 'plate', [p(.13,.08), p(.87,.08), p(.87,.62), p(.66,.92), p(.34,.92), p(.13,.62)], out, .56, .13, .1);
    }
  }
}

// The third pair carries the ship's name, read from the beam.
function namePanel(drive) {
  block(drive, 'steel', 17.4, 0, 74, 1.2, 13.4, 80);
  block(drive, 'black', 17.9, 0, 74, .9, 12.4, 77);
  for (let i = 0; i < 6; i++) block(drive, 'slate', 18.35, 0, 42.5 + i*12.6, .3, 11.6, 12.2);
  for (const t of [-1, 1]) block(drive, 'oxide', 18.75, t*6, 74, .3, .5, 74);
}

export function addDrives(root, six = false) {
  const pod = new Group();
  nozzle(pod);
  casing(pod, six, six ? { ahead: [1, 7], astern: [1, 7] } : {});
  blades(pod);
  shoulder(pod, six);
  // On Acheron two flanks of each corner engine carry steering jets. The one
  // that points straight up or down has a cluster at both ends. The one that
  // points outboard has a radiator wing beside it, so it only fires from ahead.
  const sideFits = [[1,7], [7,1]].map(([vertical, outboard]) => {
    const fits = new Group();
    steeringJets(fits, vertical);
    steeringJets(fits, outboard);
    sternJets(fits, vertical);
    ringPlate(facet(fits, outboard * Math.PI / 4));
    return fits;
  });
  const sites = [[39,36], [-39,36], [-39,-36], [39,-36]];
  sites.forEach(([x,y], i) => {
    const drive = pod.clone();
    drive.name = 'Drive ' + (i + 1);
    drive.position.set(x, y, 0);
    drive.rotation.z = (2*i + 1) * Math.PI / 4;
    if (six) drive.add(sideFits[i % 2].clone());
    root.add(drive);
  });
  if (!six) return;

  const word = root.name.toUpperCase();
  const outer = new Group();
  nozzle(outer);
  // Slanted up and down ahead of the wings, and straight out over the beam at
  // the stern. The outer face keeps its armor and the antenna ahead.
  casing(outer, six, { ahead: [1, 7], astern: [0] });
  for (const i of [1, 7]) steeringJets(outer, i);
  sternJets(outer, 0);
  namePanel(outer);
  fins(outer, 7.6);
  pylon(outer);
  [1, -1].forEach((s, i) => {
    const drive = outer.clone();
    drive.name = 'Outer drive ' + (i + 1);
    drive.position.set(s*flankDriveX, 0, 0);
    drive.rotation.z = i*Math.PI;
    // The letters face outward and stay upright on either side of the ship.
    const name = new Group();
    name.position.set(18.52, 0, 74);
    name.rotation.set(0, s*Math.PI/2, i*Math.PI, 'ZYX');
    drive.add(name);
    lettering(name, word, 8.4, 56.4/(word.length-1));
    root.add(drive);
  });
  addRadiatorWings(root);
}

// Four radiator wings, each rooted between a corner engine and an outer one
// and tied to both. Local X runs out along the line midway between the two.
const gap = { x: 48.5, y: 18, angle: Math.atan2(19, 36) };
const root0 = 14, tip = 69.5;
const chord = x => {
  const t = (x-root0) / (tip-root0);
  return [34.5 + 13.5*t, 105.5 - 21.5*t];
};
const depth = x => .62 - .3*(x-root0)/(tip-root0);

function radiatorWing(wing) {
  // A box spar fills the gap and bears on both casings. The coolant headers
  // run inside it. Sections: outward station, half depth, aft and fore ends.
  const box = [[-5,3.4,34,106], [3,4,33,107], [8.6,6.3,32,108], [12,3.6,33,107], [15.6,1.5,35.4,105]];
  for (let i = 1; i < box.length; i++) {
    const [[x0,h0,a0,f0], [x1,h1,a1,f1]] = [box[i-1], box[i]];
    const ring = k => [[x0,-h0], [x1,-h1], [x1,h1], [x0,h0]].map(([x, y], j) => [x, y, (j === 0 || j === 3 ? [a0,f0] : [a1,f1])[k]]);
    prism(wing, 'slate', [ring(0), ring(1)]);
  }
  for (const s of [-1, 1]) {
    // Armor over the spar, with the engines' red orange stripe along it.
    for (let i = 0; i < 6; i++) {
      const a = 33.4 + i*12.2, b = a + 12;
      const at = (x, h, z) => [x, s*h, Math.min(106.6, Math.max(33.2, z))];
      slab(wing, 'plate', [at(8.7,6.2,a), at(11.9,3.66,a), at(11.9,3.66,b), at(8.7,6.2,b)], [.5,s,0], .3, .1);
      const [z0, z1] = [36.4 + i*11, 47.2 + i*11];
      slab(wing, 'oxide', [at(12.2,3.48,z0), at(15.3,1.67,z0), at(15.3,1.67,z1), at(12.2,3.48,z1)], [.3,s,0], .28, .1);
    }
  }

  // Panel: a thin core with a rib across every bay, booms along both edges
  // and two armored headers. The fins between them glow into open space.
  const xs = Array.from({ length: 9 }, (_, i) => 15.6 + i*(tip-15.6)/8);
  const strip = (finish, x0, x1, f0, f1, h) => {
    const z = (x, f) => { const [a, b] = chord(x); return a + (b-a)*f; };
    const ring = k => [[x0,-1], [x1,-1], [x1,1], [x0,1]].map(([x, y]) => [x, y*(depth(x)+h), z(x, k ? f1 : f0)]);
    prism(wing, finish, [ring(0), ring(1)]);
  };
  strip('black', 15.3, tip, .01, .99, 0);
  strip('steel', 15.3, tip, 0, .028, .3);
  strip('plate', 15.3, tip, .966, 1, .42);
  for (const f of [.33, .66]) strip('plate', 15.3, tip, f-.014, f+.014, .34);
  for (let i = 0; i < 8; i++) {
    const [x0, x1] = [xs[i], xs[i+1]], count = Math.round((x1-x0)/.86);
    strip('steel', x0-.32, x0+.32, 0, 1, .34);
    for (let j = 1; j < count; j++) {
      const x = x0 + j*(x1-x0)/count, [a, b] = chord(x);
      for (const s of [-1, 1]) {
        for (const [f0, f1] of [[.03,.314], [.346,.644], [.676,.964]]) {
          block(wing, 'slate', x, s*(depth(x)+.14), a+(b-a)*(f0+f1)/2, .34, .3, (b-a)*(f1-f0)-.3);
        }
      }
    }
  }
  strip('oxide', tip-.3, tip+.5, 0, 1, .4);
  for (const f of [.02, .98]) {
    const [a, b] = chord(tip);
    block(wing, 'hot', tip+.7, 0, a+(b-a)*f, .5, .6, 1.2);
  }
}

function addRadiatorWings(ship) {
  const first = new Group();
  radiatorWing(first);
  [[1,1], [-1,1], [-1,-1], [1,-1]].forEach(([sx, sy], i) => {
    const wing = i === 0 ? first : first.clone();
    wing.name = 'Radiator wing ' + (i + 1);
    wing.position.set(sx*gap.x, sy*gap.y, 0);
    wing.rotation.z = Math.atan2(sy*Math.sin(gap.angle), sx*Math.cos(gap.angle));
    ship.add(wing);
  });
}
