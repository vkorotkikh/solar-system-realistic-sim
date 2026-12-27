import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { addHarness } from './harness.mjs';

const sides = [-1, 1];
export const shutterTravel = 3.2;

// Hollow, chamfered sleeves leave a continuous opening through the bow armour.
function sleeve(parent, finish, z, length, width, height, bore) {
  function outline(path, w, h, cut) {
    path.moveTo(-w + cut, -h);
    path.lineTo(w - cut, -h);
    path.lineTo(w, -h + cut);
    path.lineTo(w, h - cut);
    path.lineTo(w - cut, h);
    path.lineTo(-w + cut, h);
    path.lineTo(-w, h - cut);
    path.lineTo(-w, -h + cut);
    path.closePath();
    return path;
  }
  const rim = outline(new Shape(), width, height, 1);
  rim.holes.push(outline(new Path(), bore, bore, .76));
  const mesh = new Mesh(new ExtrudeGeometry(rim, { depth: length, bevelEnabled: false }), material(finish));
  mesh.position.set(0, 8, z);
  parent.add(mesh);
}

// Both doors ride in front of the lip, between the two fixed side guides.
// The upper door's projecting dark seal covers the joint when shut.
function shutters(root, x, upper, lower) {
  for (const s of sides) {
    block(root, 'black', x, 8+s*5.24, 448.98, 8.16, 3.38, 1.94);
    for (const d of sides) block(root, 'steel', x+d*1.9, 8+s*5.16, 450, .27, 2.85, .18);
    block(root, 'black', x+s*3.52, 8, 450.45, .92, 13.28, 1.06);
    block(root, 'steel', x+s*3.51, 8, 451, .61, 12.96, .38);
    for (const y of [2.28, 13.72]) block(root, 'oxide', x+s*3.51, y, 451.22, .62, 1.32, .18);
    const door = s > 0 ? upper : lower;
    block(door, 'slate', x, 8+s*1.53, 450.6, 5.96, 3.02, .4);
    loft(door, 'plate', [
      [450.73, x, 8+s*1.51, 2.94, 1.43, .4],
      [451.04, x, 8+s*1.51, 2.69, 1.18, .32],
    ]);
    block(door, 'oxide', x, 8+s*2.09, 451.08, 5.28, .94, .15);
    for (const d of sides) block(door, 'cream', x+d*1.72, 8+s*.88, 451.09, .76, .32, .14);
  }
  block(upper, 'black', x, 8.06, 450.91, 5.85, .32, .18);
}

function addRail(root, side, upper, lower) {
  const rail = new Group();
  rail.name = side === -1 ? 'Port rail' : 'Starboard rail';
  rail.position.x = side * 10;
  root.add(rail);

  // The breech, bus bars and ribs are visible through the cutaway.
  block(rail, 'black', 0, 8, 370, 7.6, 7.6, 2);
  sleeve(rail, 'steel', 370.5, 6, 3.9, 3.9, 2.7);
  block(rail, 'slate', 0, 4.55, 407, 7.6, 1.05, 73);
  for (const sign of sides) {
    block(rail, 'steel', sign*2.2, 8, 410, 1.3, 4.3, 76);
    block(rail, 'edge', sign*1.5, 8, 410, .32, 1.67, 76);
    block(rail, 'oxide', sign*2.38, 10.22, 410, .62, .38, 76);
    for (let z = 380; z < 436; z += 3.5) {
      block(rail, 'plate', sign*3.22, 8, z, 1.66, 6.55, 1);
    }
    block(rail, 'hot', sign*2.18, 8, 448.06, .26, 1.56, .22);
  }
  sleeve(rail, 'slate', 438, 10, 3.94, 3.86, 2.68);
  sleeve(rail, 'black', 448, 2, 4, 4, 2.6);
  sleeve(rail, 'edge', 450, .28, 3, 3, 2.6);
  shutters(root, rail.position.x, upper, lower);
}

function addBrow(root) {
  // A single raked foundation bridges both beds. The two slots above it
  // converge towards the nose, leaving the dark backing visible below.
  const top = z => 27.2 - .14*(z-369);
  const ridge = z => 9.6 - .064*(z-369);
  const edge = z => 24.6 - .092*(z-369);
  loft(root, 'black', [365, 369, 449.8].map(z => {
    const y = z === 365 ? 24.6 : top(z)-1.35;
    return [z, 0, (y+11.54)/2, edge(z), (y-11.54)/2, 1.27];
  }));
  loft(root, 'plate', [
    [364.5,0,21,10,3.8,1.6],
    ...[369,446].map(z => [z,0,top(z)-1.7,ridge(z),1.7,1.08]),
    [450.2,0,13.2,4.15,1.7,1],
  ]);

  for (const s of sides) {
    // The cap of the outer knuckle rides higher than the recess on its
    // inboard side. The armored stripe follows its outer bevel.
    function cap(z, y = top(z)) {
      const outer = edge(z) + .65, inner = ridge(z) + 3.24;
      return [z,s*(inner+outer)/2,y-2.04,(outer-inner)/2,2.04,1.64];
    }
    loft(root, 'plate', [cap(364.5,24.66), cap(369), cap(445), cap(449.8,15.15)]);
    for (const [aft, fore] of [[369,379], [379.5,389.5], [390,425], [425.5,444]]) {
      loft(root, 'oxide', [aft, fore].map(z => [z,s*(edge(z)-2.16),top(z)-.55,2,.94,.66]));
    }
    // The cooling slats shorten with the narrowing gap above the cheek.
    for (let i = 0; i < 6; i++) {
      loft(root, 'slate', [377, 414-i*5].map(z => [z,s*edge(z),top(z)-3.78-i*.71,.36,.16,.08]));
    }
    for (const [aft, fore] of [[369,392], [393,424], [425,446]]) {
      loft(root, 'steel', [aft,fore].map(z => [z,s*(ridge(z)+1.6),top(z)-1.33,.5,.46,.21]));
    }
    for (const z of [377, 381, 394, 416, 437]) {
      block(root, 'slate', s*(ridge(z)+1.6), top(z)-.95, z, 4.36, .8, 1.17);
    }
    for (const z of [373, 375, 377]) {
      block(root, 'cream', s*(edge(z)-2.5), top(z)+.42, z, 2.15, .18, .77).rotation.x = .14;
    }
  }
}

function addCheek(root, s) {
  // Inner faces stay parallel to the rails while the outer chines draw inward.
  loft(root, 'plate', [
    [369, s * 20.4, 10.5, 6.6, 10.5, 3],
    [382, s * 20.4, 8, 6.6, 8, 2.6],
    [424, s * 20.4, 8, 6.6, 8, 2.6],
    [441, s * 18.9, 7.5, 5.1, 7.5, 2],
    [450.7, s * 17.4, 6.6, 3.6, 6.6, 1.5],
  ]);
  block(root, 'black', s * 27, 9, 402, 0.5, 6.8, 40);
  for (let z = 383; z < 422; z += 1.5) {
    block(root, 'steel', s * 27.3, 8.8, z, 0.55, 5.6, 0.48);
  }
  for (const z of [387, 398, 414]) {
    block(root, 'slate', s * 21.5, 16, z, 6.1, 0.5, 9.6);
    block(root, z === 398 ? 'oxide' : 'steel', s * 21.5, 16.35, z, 5.7, 0.45, 9.1);
  }
  block(root, 'steel', s * 18.5, 16.1, 402, 0.55, 0.65, 41);
  loft(root, 'oxide', [
    [369, s * 26, 1.1, 1.7, 3.4, 0.7],
    [424, s * 26, 1.1, 1.7, 3.4, 0.7],
    [441, s * 23, 1.1, 1.7, 3.4, 0.7],
    [451, s * 20, 1.1, 1.7, 3.4, 0.7],
  ]);
  for (const z of [377, 419]) {
    for (const dz of [-1.3, 0, 1.3]) block(root, 'cream', s * 27.7, 2, z + dz, 0.15, 3.7, 0.55);
  }
  // Forward access covers follow the slope of the chine.
  for (const z of [428, 436]) {
    const x = 27 - (z - 424) * 3 / 17;
    block(root, 'steel', s * x, 8.25, z, 0.95, 6.5, 7.4).rotation.y = -s * Math.atan(3 / 17);
    block(root, 'slate', s * (x + .5), 8.25, z, .3, 4.9, 6.1).rotation.y = -s * Math.atan(3 / 17);
  }
  block(root, 'black', s * 18.5, 7.65, 450.75, 3.1, 5.7, .5);
  for (const y of [6, 7.5, 9]) block(root, 'steel', s * 18.5, y, 451.1, 2.8, .6, .35);
  block(root, 'lamp', s * 19.8, 1, 451.1, 0.55, 2.5, 0.3);
}

// The chin ends just aft of the instrument tray, leaving its entire face accessible.
function addKeel(root) {
  loft(root, 'slate', [
    [368, 0, -10, 26.8, 13, 6],
    [383, 0, -11, 25, 13, 6],
    [399, 0, -16, 23, 8, 5],
    [413, 0, -15, 19, 5.5, 3],
  ]);
  for (const s of sides) {
    loft(root, 'plate', [
      [369, s * 23.5, -12, 3.5, 6.7, 2],
      [386, s * 23.5, -13.5, 3.5, 7.7, 2],
      [398, s * 22, -15.5, 3, 6.5, 2],
      [412.7, s * 17.5, -15, 2, 4.7, 1],
    ]);
    for (const z of [373, 381]) {
      block(root, 'black', s * 27, -12.6, z, 0.4, 8.5, 7.75);
      block(root, 'steel', s * 27.2, -12.6, z, 0.45, 7.75, 7.1);
      block(root, 'oxide', s * 27.5, -10, z, 0.4, 2, 7.1);
    }
    for (let z = 385; z < 399; z += 4.3) {
      block(root, 'plate', s * 10, -24, z, 15, 1.1, 3.8);
    }
    loft(root, 'oxide', [
      [386, s * 26.5, -10, .95, 1.3, .4],
      [398, s * 24.5, -12, .95, 1.3, .4],
      [412, s * 19, -12.5, .85, 1.2, .4],
    ]);
    for (const z of [391, 397, 404]) {
      const x = z < 398 ? 27 - 2 * (z - 386) / 12 : 25 - 5.5 * (z - 398) / 14.7;
      const slope = z < 398 ? 2 / 12 : 5.5 / 14.7;
      block(root, 'steel', s * x, -16, z, 0.9, 4.9, 5.6).rotation.y = -s * Math.atan(slope);
    }
    block(root, 'black', s * 9, -15, 413, 15, 7.9, 0.4);
    for (let x = 3; x <= 15; x += 1.5) block(root, 'plate', s * x, -15, 413.25, 0.65, 6.5, 0.4);
  }
}

export function addBow(root, upper, lower) {
  loft(root, 'plate', [
    [335, 0, 0, 28, 24, 8],
    [344, 0, 0, 29, 25, 8],
    [364, 0, 0, 29, 25, 8],
    [369, 0, 0, 27, 23, 6],
  ]);
  loft(root, 'slate', [[336, 0, 0, 29, 25, 8], [342, 0, 0, 29.8, 25.8, 8]]);
  loft(root, 'oxide', [[337, 0, 0, 29.5, 25.5, 8], [340, 0, 0, 29.9, 25.9, 8]]);
  for (const s of sides) {
    block(root, 'slate', s * 29, 0, 354, 0.7, 31, 20);
    for (const t of sides) {
      block(root, 'steel', s * 29.5, t * 8, 354, 0.75, 14.7, 19);
      block(root, 'black', s * 29.9, t * 8, 350, 0.4, 8, 5);
      for (const z of [349, 351]) block(root, 'plate', s * 30.1, t * 8, z, .35, 7.1, .8);
      for (const z of [355, 359, 363]) block(root, 'plate', s * 30, t * 8, z, .45, 11.9, 3.15);
      for (const z of [346, 353, 360]) {
        block(root, 'slate', s * 25, t * 21, z, 0.7, 10, 6.6, s * t * Math.PI / 4);
        block(root, 'oxide', s * 25.4, t * 21.4, z, 0.8, 9.5, 6.1, s * t * Math.PI / 4);
      }
      block(root, 'slate', s * 11, t * 25, 354, 18, 0.8, 20);
      for (let z = 345; z < 364; z += 1.6) block(root, 'steel', s * 11, t * 25.6, z, 17, 0.7, 0.7);
    }
    addCheek(root, s);
    addRail(root, s, upper, lower);
  }
  addKeel(root);
  addBrow(root);

  // The forecastle projects ahead of the lower jaw, sheltering the instrument rack.
  loft(root, 'slate', [
    [369, 0, -1, 27, 3, 1.5],
    [424, 0, -1, 27, 3, 1.5],
    [441, 0, -1, 24, 3, 1.5],
    [450.25, 0, -1, 21, 3, 1.5],
  ]);
  loft(root, 'plate', [
    [369, 0, 8, 6.25, 8, 1.4],
    [445, 0, 7, 6.25, 7, 1.3],
    [450.8, 0, 6.55, 5.96, 6.55, 1.25],
  ]);
  block(root, 'slate', 0, 2.86, 409, 30, 3.04, 80);
  // The five probes and their shielded feeds sit below the two muzzles.
  addHarness(root);
  block(root, 'slate', 0, 6.3, 451, 4.6, 10, 0.75);
  block(root, 'black', 0, 8.3, 451.4, 3.4, 4.5, 0.35);
  drum(root, 'steel', 0, 8.3, 451.8, 1.5, .7, 16);
  drum(root, 'black', 0, 8.3, 452.2, 1.05, .2, 16);
  drum(root, 'lamp', 0, 8.3, 452.3, .45, .2, 12);
  block(root, 'black', 0, -1, 450.65, 31, 3.4, .95);
  for (const x of [-10, -5, 0, 5, 10]) {
    const length = 9 - Math.abs(x) * 0.6;
    drum(root, 'steel', x, -1, 452, 1.35, 2, 12, 0.8);
    drum(root, 'edge', x, -1, 453 + length / 2, 0.3, length, 8, 0.18);
    drum(root, 'hot', x, -1, 453.5 + length, 0.24, 1, 8);
  }
}
