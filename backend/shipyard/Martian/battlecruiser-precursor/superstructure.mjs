import { Group } from 'three';
import { turretPedestal } from './battery.mjs';
import { clipped } from './courses.mjs';
import { addCheekArmor, gunOffset, gunStation, skinRise } from './deckhouseShield.mjs';
import { block } from './forms.mjs';
import { belt, fit, hoop, mixed, outfit, overlay, pipe } from './machinery.mjs';
import { form, prism, slab } from './plating.mjs';
import { smallGun } from './pointDefense.mjs';
import {
  aftStep, deckhousePdcElevation, deckhouseY, plateauHalf, raisedY, raisedZ,
  spineCuts, spineEndZ, spineProfile,
} from './stations.mjs';

const sides = [-1, 1];
const plateauAft = raisedZ - plateauHalf;
const plateauFore = raisedZ + plateauHalf;

// The spine stays level to the short rise behind Dorsal 2. The lower
// forward terrace ends well aft of the first mount's swept circle.
const foreStep = plateauFore + 6;
const spineCap = .72;
const apron = foreStep + 14, foot = apron + 7;
const terrace = [[21.2,18], [21.2,29.5], [14,37.4]];
const platform = [[24.4,18], [24.4,31.5], [13.6,deckhouseY]];
// Faces: 0 vertical wall, 1 sloped side, 2 crown.
const citadel = form([
  [spineEndZ, spineProfile], [aftStep, spineProfile],
  [plateauAft, platform], [plateauFore, platform],
  [foreStep, terrace], [apron, terrace],
  [foot, [[16.4,18], [16.4,26], [12,29]]],
]);

function incline(root, from, to) {
  const y = z => citadel.sample(z)[2][1];
  const deck = new Group();
  deck.position.set(0, y(from), from);
  deck.rotation.x = -Math.atan((y(to)-y(from)) / (to-from));
  root.add(deck);
  return deck;
}

// A continuous cable tray runs under the square frames on each cheek.
function serviceRun(root) {
  const a = spineEndZ, b = aftStep;
  citadel.plate(root, 'black', 1, [[.39,a], [.55,a], [.55,b], [.39,b]], .12, .05);
  for (const s of sides) {
    const point = (u, z) => {
      const [x, y] = citadel.at(1, u, z, .24);
      return [s*x, y, z];
    };
    for (const [u, finish] of [[.44,'steel'], [.5,'edge']]) {
      pipe(root, finish, point(u, a), point(u, b), .13);
    }
  }
}

// A clipped steel pad on each sloping cheek. Align the local Y axis with
// the plating, then park the fore and aft heads looking away from the ring.
function pointDefense(ship, house, z, forward) {
  const u = gunStation;
  const outline = [
    [.1,-3.2], [.17,-4.45], [.51,-4.45], [.58,-3.2],
    [.58,3.2], [.51,4.45], [.17,4.45], [.1,3.2],
  ];
  // Each seat bears on the deckhouse through a window in the light skin.
  const span = citadel.span(1, z);
  const boss = clipped([-3.48,3.48], [z-3.6,z+3.6], 1).map(([d,at]) => [u+d/span,at]);
  citadel.plate(house, 'steel', 1, boss, skinRise+.04, .12, sides, .06);
  citadel.plate(house, 'steel', 1, outline.map(([v,dz]) => [v,z+dz,skinRise]), .24, .12, sides, .025);
  const [x, y] = citadel.at(1, u, z, skinRise+.22);
  const [nx, ny] = citadel.normal(1, z);
  for (const s of sides) {
    const gun = new Group();
    gun.name = (s < 0 ? 'Port' : 'Starboard') + (forward ? ' forward PDC' : ' aft PDC');
    gun.position.set(s*x, y, z);
    gun.rotation.z = Math.atan2(-s*nx, ny);
    gun.rotateY(s * (forward ? .32 : Math.PI - .32));
    // Elevate the heads on these banked seats so the parked barrels clear the hull.
    smallGun(gun, 0, deckhousePdcElevation);
    ship.add(gun);
  }
}

// The sill runs beneath the access panels. Turn it up both raked ends
// outside the gun seats, breaking the armor at each change of slope.
function deckhouseArmor(root, cuts) {
  const top = 1.05;
  belt(citadel, root, 0, cuts.slice(1).map((z, i) => [.34,.58,cuts[i],z]), { top });
  for (const [a, b] of [[aftStep, plateauAft], [plateauFore, foreStep]]) {
    // Leave the full width of the last spine frame exposed.
    const start = a === aftStep ? a + spineCap/2 + .1 : a;
    belt(citadel, root, 0, [[.34,.58,start,b], [.58,1,start,b]], { top });
    belt(citadel, root, 1, [[0,.46,start,b], [.46,.97,start,b]], { top });
    // Clip the outer corners of the doublers, leaving the joints visible.
    const cut = a === aftStep ? [1.1,.6,0,0] : [0,0,.6,1.1];
    for (const [face, lo, hi] of [[0,.63,.95], [1,.05,.41], [1,.51,.92]]) {
      overlay(citadel, root, face, [lo, hi, a+.6, b-.6], { top, finish: 'pale', cut });
    }
  }
}

function shoulders(root, ship) {
  citadel.draw(root, 'slate', { saddle: true });
  const aft = raisedZ-12, fore = raisedZ+12;
  const cuts = [plateauAft, aft, raisedZ-4, raisedZ+4, fore, plateauFore];

  // Low maintenance doors along the actual deck line. The wide fields
  // above them are removable sheets except at the turret bearing.
  outfit(citadel, root, 0, [[.6,.96]], cuts, [
    { panel: [aft-5, fore+5], radiator: [raisedZ] },
  ], { base: mixed, rise: -.1 });
  for (const z of cuts) {
    const underGun = z > aft && z < fore;
    hoop(citadel, root, z, [0,.59], underGun ? [0,.98] : [1,.94],
      { high: .8, cap: .8, finish: z === aft || z === fore ? 'oxide' : 'steel' });
  }
  addCheekArmor(ship, root, citadel);
  for (const sign of sides) pointDefense(ship, root, raisedZ+sign*gunOffset, sign > 0);

  deckhouseArmor(root, cuts);
  // Keep the upper belt between the gun seats.
  belt(citadel, root, 1, [
    [.04,.53,aft+.5,raisedZ], [.04,.53,raisedZ,fore-.5],
    [.53,.94,aft+.5,raisedZ-3], [.53,.94,raisedZ-3,fore-.5],
  ]);
  // The reactor casing carries the joint frame. Continue its section
  // across the six service bays up to the foot of the step.
  for (const z of spineCuts.slice(1)) hoop(citadel, root, z, [0,.7], [2,.13], { high: .8, cap: spineCap });
  serviceRun(root);
  outfit(citadel, root, 1, [[.04,.38], [.56,.92]], spineCuts, [
    { unit: [210, 226] }, { radiator: [218], unit: [233] },
  ], { base: 'panel', rise: -.12 });

  // A thin orange strake continues around the lower service deck.
  for (const [a, b] of [[foreStep, apron-7], [apron-7, apron], [apron, foot]]) {
    for (const [u, v, paint] of [[.03,.25,'slate'], [.27,.39,'oxide'], [.41,.94,'steel']]) {
      citadel.plate(root, paint, 1, [[u,a+.2], [v,a+.2], [v,b-.2], [u,b-.2]], .24, .08);
    }
    citadel.plate(root, 'steel', 0, [[.7,a+.2], [.97,a+.2], [.97,b-.2], [.7,b-.2]], .21, .07);
  }
}

// Continue the reactor walkway between the two banks of access covers.
function treads(deck) {
  const length = aftStep - spineEndZ;
  const count = Math.round(length/4.2), pitch = length/count;
  block(deck, 'black', 0, .12, length/2, 8.8, .5, length);
  for (let i = 0; i < count; i++) {
    block(deck, i === 0 ? 'oxide' : 'steel', 0, .3, (i+.5)*pitch, 6.6, .2, pitch-.5);
  }
}

function cover(deck, x, z, kind, width, length, style) {
  const bay = new Group();
  bay.position.set(x, kind === 'door' ? -.35 : -.1, z);
  deck.add(bay);
  fit(bay, kind, width, length, style);
}

// Banks of removable access panels on each raked end wall. A dark
// louver band under the projecting lintel separates the deck levels.
function endWall(root, from, to, forward) {
  const wall = incline(root, from, to);
  const rise = Math.abs(citadel.sample(to)[2][1]-citadel.sample(from)[2][1]);
  const height = Math.hypot(to-from, rise);
  // The lintel ends 9.2 units up the wall and stands almost one unit
  // proud. Compress the trim along the short step to keep it below the roof.
  wall.scale.z = Math.min(1, (height - (to-from)/rise) / 9.2);
  const at = h => forward ? height/wall.scale.z-h : h;
  for (let i = -2; i <= 2; i++) {
    const x = 4.7*i;
    const panel = [[-2.2,.4], [2.2,.4], [2.2,4.9], [1.4,5.7], [-2.2,5.7]];
    slab(wall, i ? 'plate' : 'steel', panel.map(([dx,h]) => [x+dx,0,at(h)]), [0,1,0], .26, .09);
    block(wall, 'black', x, .14, at(7.25), 4.5, .4, 2.5);
    for (let row = 0; row < 3; row++) {
      block(wall, 'slate', x, .43, at(6.5+row*.72), 4.15, .42, .28);
    }
    if (Math.abs(i) === 2) block(wall, 'lamp', x, .68, at(7.25), 1.2, .18, .22);
  }
  block(wall, 'steel', 0, .39, at(8.95), 24.1, 1.1, .48);
  for (const s of sides) block(wall, 'oxide', s*12, .15, at(4.8), .64, .64, 8.7);
}

function decks(root) {
  const aft = incline(root, spineEndZ, aftStep);
  const fore = incline(root, foreStep, apron);
  treads(aft);
  const covers = ['shield', 'unit', 'panel', 'panel', 'unit', 'shield'];
  for (const s of sides) {
    // Keep the cooling bank to port and power-feed covers to starboard.
    for (const [i, kind] of covers.entries()) {
      const a = spineCuts[i], b = spineCuts[i+1];
      const cooling = s < 0 && (i === 3 || i === 4);
      cover(aft, s*9.4, (a+b)/2-spineEndZ, cooling ? 'radiator' : kind, 9.6, b-a-1, i);
    }
    cover(fore, s*9, 7, 'door', 8.6, 12.8, 0);
    block(fore, 'oxide', s*13.7, .14, 7, .42, .45, 13);
  }
  endWall(root, aftStep, plateauAft, false);
  endWall(root, plateauFore, foreStep, true);
  endWall(root, apron, foot, true);
}

// The raised gun spreads its load over two long, clipped landings.
// The last step is the standard flat turret seat, shortened to keep the
// original bearing height and an uninterrupted arc over the stern.
function steppedFoundation(house) {
  function tier(base, top, width, length, cut, finish) {
    const ring = (y, inset) => clipped(
      [-width+inset, width-inset], [-length+inset, length-inset], cut
    ).reverse().map(([x,z]) => [x,y,raisedZ+z]);
    prism(house, 'black', [ring(base-.05,.36), ring(top-.32,.36)]);
    prism(house, finish, [ring(base+.25,0), ring(top-.24,.16)]);
    slab(house, 'plate', ring(top-.24,0), [0,1,0], .24, .12, .06);
  }
  tier(deckhouseY, deckhouseY+1.35, 13.35, 21.5, 4.2, 'steel');
  tier(deckhouseY+1.35, deckhouseY+2.7, 12.75, 15.55, 4.6, 'oxide');
  turretPedestal(house, deckhouseY+2.7, raisedY, raisedZ);
}

export function addSuperstructure(root) {
  const house = new Group();
  house.name = 'Superstructure';
  root.add(house);
  shoulders(house, root);
  decks(house);
  steppedFoundation(house);
}
