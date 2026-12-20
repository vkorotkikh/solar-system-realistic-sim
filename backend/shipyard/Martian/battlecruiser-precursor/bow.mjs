import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];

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
  const rim = outline(new Shape(), width, height, 2);
  rim.holes.push(outline(new Path(), bore, bore, 1.35));
  const mesh = new Mesh(new ExtrudeGeometry(rim, { depth: length, bevelEnabled: false }), material(finish));
  mesh.position.set(0, 8, z);
  parent.add(mesh);
}

function addRail(root, side) {
  const rail = new Group();
  rail.name = side === -1 ? 'Port rail' : 'Starboard rail';
  rail.position.x = side * 10;
  root.add(rail);

  // A shadowed bed, a breech and two bus bars run inside each open slot.
  block(rail, 'black', 0, 2.25, 408, 12.2, 0.7, 78);
  block(rail, 'black', 0, 8, 370, 11.8, 11.8, 2);
  sleeve(rail, 'steel', 370.5, 6, 6.5, 6.4, 4.8);
  sleeve(rail, 'black', 376.5, 1.2, 5.8, 5.75, 4.5);
  for (const sign of sides) {
    block(rail, 'slate', sign * 3.55, 6.2, 408, 2.4, 7.5, 76);
    block(rail, 'steel', sign * 2.55, 8, 408, 1.2, 5.4, 76.5);
    block(rail, 'edge', sign * 1.9, 8, 409, 0.45, 2.2, 75);
    block(rail, 'oxide', sign * 3.1, 10.45, 408, 0.7, 0.65, 75);
    for (let z = 380; z < 436; z += 3.5) {
      block(rail, 'plate', sign * 4.5, 7, z, 2.9, 7.6, 1.05);
    }
    block(rail, 'slate', sign * 3.7, 7, 442, 1.55, 6.6, 10);
  }
  // Cross-ties and muzzle collars are part of the enclosed barrel.
  sleeve(rail, 'plate', 395, 3, 6.8, 7.45, 5.1);
  block(rail, 'oxide', 0, 15.55, 396.5, 13.6, 0.65, 2.9);
  sleeve(rail, 'steel', 436, 2, 6.6, 7.3, 5);
  sleeve(rail, 'slate', 438, 10, 6.8, 7.3, 4.9);
  block(rail, 'plate', 0, 15.3, 443, 9, 0.7, 8);
  for (const sign of sides) {
    block(rail, 'cream', sign * 3.1, 15.7, 445, 1, 0.2, 3.75);
    block(rail, 'steel', sign * 3.6, 7.8, 447, 1.25, 6, 0.3);
    block(rail, 'hot', sign * 3.8, 8, 447.2, 0.28, 2, 0.1);
  }
  sleeve(rail, 'black', 448, 2, 6.7, 7, 4.7);
  sleeve(rail, 'edge', 450, 0.28, 5.72, 5.72, 5.13);
}

function addCheek(root, s) {
  // Inner faces stay parallel to the rails while the outer chines draw inward.
  loft(root, 'plate', [
    [369, s * 21.5, 10.5, 5.5, 10.5, 3],
    [382, s * 21.5, 8, 5.5, 8, 2.6],
    [424, s * 21.5, 8, 5.5, 8, 2.6],
    [441, s * 20, 7.5, 4, 7.5, 2],
    [450.7, s * 18.5, 6, 2.5, 6, 1.5],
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

function addKeel(root) {
  loft(root, 'slate', [
    [368, 0, -10, 26.8, 13, 6],
    [389, 0, -11, 25, 13, 6],
    [411, 0, -16, 23, 8, 5],
    [430, 0, -15, 19, 5.5, 3],
  ]);
  for (const s of sides) {
    loft(root, 'plate', [
      [369, s * 23.5, -12, 3.5, 6.7, 2],
      [393, s * 23.5, -13.5, 3.5, 7.7, 2],
      [410, s * 22, -15.5, 3, 6.5, 2],
      [429.7, s * 17.5, -15, 2, 4.7, 1],
    ]);
    for (const z of [375, 387]) {
      block(root, 'black', s * 27, -12.6, z, 0.4, 8.5, 11.6);
      block(root, 'steel', s * 27.2, -12.6, z, 0.45, 7.75, 10.75);
      block(root, 'oxide', s * 27.5, -10, z, 0.4, 2, 10.8);
    }
    for (let z = 389; z < 411; z += 4.3) {
      block(root, 'plate', s * 10, -24, z, 15, 1.1, 3.8);
    }
    loft(root, 'oxide', [
      [393, s * 26.5, -10, .95, 1.3, .4],
      [410, s * 24.5, -12, .95, 1.3, .4],
      [429, s * 19, -12.5, .85, 1.2, .4],
    ]);
    for (const z of [401, 409, 417]) {
      const x = z < 410 ? 27 - 2 * (z - 393) / 17 : 25 - 5.5 * (z - 410) / 19.7;
      const slope = z < 410 ? 2 / 17 : 5.5 / 19.7;
      block(root, 'steel', s * x, -16, z, 0.9, 4.9, 7.1).rotation.y = -s * Math.atan(slope);
    }
    block(root, 'black', s * 9, -15, 430, 15, 7.9, 0.4);
    for (let x = 3; x <= 15; x += 1.5) block(root, 'plate', s * x, -15, 430.25, 0.65, 6.5, 0.4);
  }
}

export function addBow(root) {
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
    addRail(root, s);
  }
  addKeel(root);

  // The forecastle projects ahead of the lower jaw, sheltering the instrument rack.
  loft(root, 'slate', [
    [369, 0, -1, 27, 3, 1.5],
    [424, 0, -1, 27, 3, 1.5],
    [441, 0, -1, 24, 3, 1.5],
    [450.4, 0, -1, 21, 3, 1.5],
  ]);
  loft(root, 'plate', [
    [369, 0, 11, 4, 11, 1.8],
    [388, 0, 8, 4, 8, 1.8],
    [442, 0, 8, 4, 8, 1.8],
    [450.8, 0, 6, 4, 6, 1.8],
  ]);
  block(root, 'slate', 0, 16.15, 414, 4.8, 0.6, 52);
  for (const z of [394, 407, 420, 433]) block(root, 'plate', 0, 16.5, z, 4.2, 0.45, 12.5);
  // The five probes and their shielded feeds sit below the two muzzles.
  for (const s of sides) {
    block(root, 'black', s * 10, -4, 431, 16, .55, 36);
    for (const x of [5, 10, 15]) {
      drum(root, 'steel', s * x, -4.55, 431, .95, 35, 10);
      for (const z of [416, 430, 443]) drum(root, 'oxide', s * x, -4.55, z, 1.2, 1.2, 10);
    }
  }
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
