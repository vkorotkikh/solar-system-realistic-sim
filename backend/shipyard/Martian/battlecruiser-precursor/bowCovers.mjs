import { Group, MathUtils, Matrix4 } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { lettering, slab } from './plating.mjs';
import { axialScale, bowTubes } from './stations.mjs';

const sides = [['Port', -1], ['Starboard', 1]];
const pivotX = 19.84, pivotZ = 446.8;
const wristX = 17.92, wristZ = bowTubes.seatZ - 1.21;
const doorX = 11.25, doorZ = bowTubes.seatZ + 1.81;
const dx = wristX - pivotX, dz = (wristZ - pivotZ) * axialScale;

// The two arms share a vertical shaft. Each wrist is captured between
// the ears on the back of the plate. Pin axes are vertical, across the beam web.
function linkage(pivot, arms, cover, side) {
  const pin = (group, finish, x, y, z, radius, height) =>
    drum(group, finish, x, y, z, radius, height, 16).rotation.x = Math.PI / 2;
  pin(pivot, 'steel', 0, 0, 0, .48, 11.35);
  for (const t of [-1, 1]) {
    const y = t * 4.25;
    const beam = new Group();
    beam.position.y = y;
    beam.rotation.y = side * Math.atan2(dx, dz);
    arms.add(beam);
    const run = Math.hypot(dx, dz);
    // Chamfered web, flanges, and a contrasting strip on the exposed edge.
    loft(beam, 'steel', [
      [0,0,0,.78,.63,.16], [1.6,0,0,.63,.53,.15],
      [run-1.25,0,0,.47,.42,.1], [run,0,0,.53,.48,.1],
    ]);
    for (const sign of [-1,1]) {
      block(beam, 'slate', 0, sign*.45, run/2, 1.29, .17, run-1.5);
      block(beam, 'weave', sign*.55, 0, run/2, .2, .65, run-2.75);
      block(beam, 'oxide', sign*.66, 0, run/2, .08, .26, run-3.2);
    }
    pin(beam, 'slate', 0, 0, 0, 1.04, 1.48);
    pin(beam, 'plate', 0, 0, run, .74, 1.18);
    pin(cover, 'edge', 0, y, 0, .38, 2.24);
    for (const sign of [-1, 1]) {
      const ear = y + sign*.84;
      pin(pivot, 'plate', 0, ear, 0, 1.16, .47);
      pin(pivot, 'oxide', 0, ear+sign*.25, 0, .83, .14);
      block(pivot, 'slate', 0, ear, -.92, 1.96, .41, 2.34);
      pin(cover, 'slate', 0, ear, 0, .78, .40);
      pin(cover, 'oxide', 0, ear+sign*.22, 0, .59, .12);
      block(cover, 'steel', -side*.34, ear, 1.13, 1.17, .4, 2.36);
    }
  }
}

const stencil = material('cream').clone();
stencil.name = 'stencil';

// Each plate spans a complete four-tube bank.
function armor(cover, side) {
  const x = u => side*(8.95 - u);
  const plate = (finish, z, depth, points, bevel = .12) =>
    slab(cover, finish, points.map(([u,y]) => [x(u),y,z]), [0,0,1], depth, bevel, .08);
  loft(cover, 'slate', [
    [-1, 0, 0, 6.8, 5.85, .98], [-.65, 0, 0, 7, 6, .88],
    [.83, 0, 0, 7, 6, .88], [1.47, 0, 0, 6.48, 5.52, .78],
  ]);
  for (const t of [-1, 1]) {
    const band = (finish, points, depth = .44) => plate(finish, 1.47, depth, points.map(([u,y]) => [u,t*y]));
    band('plate', [[2.6,.1],[5.7,.1],[7.8,3.25],[7.8,5.38],[3.4,5.38],[2.6,4.58]]);
    band('pale', [[6.42,.88],[11.85,.88],[13.53,2.56],[13.53,5.38],[8,5.38],[8,3.18]]);
    // The locking edge passes closest to the brow during the swing.
    band('oxide', [[13.73,.1],[15.27,.1],[15.27,4.58],[14.47,5.38],[13.73,5.38]], .13);
    // Narrow cream bars cross the oxide strip at the locking edge.
    for (const y of [.48, 1.56, 2.64, 3.72]) {
      block(cover, 'cream', x(14.5), t*y, 1.608, 1.12, .34, .032, side*t*.44);
    }
    plate('steel', 1.91, .26, [[2.87,t*1.23],[5.05,t*1.23],[6.58,t*3.46],[2.87,t*3.46]]);
    for (const u of [3.51, 4.64]) drum(cover, 'slate', x(u), t*2.33, 2.2, .26, .13, 6);
    for (const u of [8.8, 9.47, 10.14]) block(cover, 'slate', x(u), t*4.3, 1.93, .29, 1.1, .09, side*t*.45);
  }
  // Keep the number field and its paint free of the panel map. Otherwise
  // a projected service vent cuts across the zero on the port plate.
  plate('weave', 1.47, .53, [[5.96,0],[7.88,-2.86],[11.46,-2.86],[13.48,-.9],
    [13.48,.9],[11.46,2.86],[7.88,2.86]]);
  const number = lettering(cover, side < 0 ? '01' : '02', 2.96);
  number.material = stencil;
  number.position.set(x(9.81), 0, 1.99);
  block(cover, 'black', x(4.05), 0, 1.78, 2.52, .66, .7);
  for (const u of [3.48, 4.62]) block(cover, 'hot', x(u), 0, 2.15, .84, .24, .1);
}

// Four rear shields line up with the mouths when closed. Their ribs
// clear the collars as the arms turn the doors into their recesses.
function innerFace(cover, side) {
  block(cover, 'pale', 0, 0, -1.26, 13.52, .45, .66);
  block(cover, 'plate', 0, 0, -1.21, .52, 11.63, .56);
  for (const t of [-1, 1]) {
    block(cover, 'steel', side*t*6.02, 0, -1.18, .5, 10.38, .5);
    block(cover, 'oxide', 0, t*5.52, -1.17, 10.98, .35, .5);
    for (const u of [-5.18, 5.18]) {
      block(cover, 'pale', u, t*4.95, -1.29, 2.1, .42, .62, -Math.sign(u)*t*.78);
    }
  }
  for (const cx of bowTubes.columns.filter(n => n*side > 0)) {
    for (const y of bowTubes.rows) {
      const at = cx-side*doorX;
      drum(cover, 'steel', at, y, -1.09, 2.5, .33, 16, 2.66);
      drum(cover, 'black', at, y, -1.27, 2.27, .2, 16);
      drum(cover, 'plate', at, y, -1.39, 1.99, .27, 16, 2.13);
      for (const t of [-1, 0, 1]) {
        block(cover, 'slate', at, y+t*.72, -1.56, t ? 2.36 : 3.04, .3, .13);
      }
    }
  }
  drum(cover, 'edge', 0, 0, -1.42, .83, .33, 8);
  drum(cover, 'black', 0, 0, -1.57, .55, .16, 8);
  block(cover, 'hot', 0, 0, -1.65, .57, .19, .07);
}

export function addBowCovers(parent) {
  for (const [name, side] of sides) {
    function mount(part, x, z) {
      const group = new Group();
      group.name = name + ' bow ' + part;
      group.position.set(side*x, 0, z);
      group.scale.z = 1 / axialScale;
      parent.add(group);
      return group;
    }
    const pivot = mount('pivot', pivotX, pivotZ);
    const arms = mount('arms', pivotX, pivotZ);
    const cover = mount('cover', wristX, wristZ);
    linkage(pivot, arms, cover, side);
    const plate = new Group();
    plate.position.set(side*(doorX - wristX), 0, (doorZ - wristZ)*axialScale);
    plate.scale.z = axialScale;
    cover.add(plate);
    armor(plate, side);
    innerFace(plate, side);
  }
}

// The hull is shortened along Z. Undo that scale before rotating either
// rigid body, so the pins stay at a fixed physical distance throughout.
const unscale = new Matrix4().makeScale(1, 1, 1 / axialScale);
function turn(group, angle) {
  group.matrixAutoUpdate = false;
  group.rotation.y = angle;
  group.matrix.makeRotationY(angle).premultiply(unscale).setPosition(group.position);
  group.matrixWorldNeedsUpdate = true;
}

// A quarter turn of the arms drives a 30 degree turn at the plate.
// The wrist follows one circular arc. There is no separate forward stroke.
export function poseBowCovers(root, fraction) {
  const find = name => root.getObjectByName(name) ?? root.getObjectByName(name.replaceAll(' ', '_'));
  const angle = Math.PI / 2 * MathUtils.clamp(Number.isFinite(fraction) ? fraction : 0, 0, 1);
  const c = Math.cos(angle), s = Math.sin(angle);
  for (const [name, side] of sides) {
    const arms = find(name + ' bow arms');
    const cover = find(name + ' bow cover');
    if (!arms || !cover) continue;
    cover.position.x = side * (pivotX + dx*c + dz*s);
    cover.position.z = pivotZ + (dz*c - dx*s) / axialScale;
    turn(arms, side * angle);
    turn(cover, side * angle / 3);
  }
}
