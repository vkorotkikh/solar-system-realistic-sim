import { Group } from 'three';
import { block, drum } from './forms.mjs';
import { course, strip } from './courses.mjs';
import { belt, hoop, mixed, mount, outfit } from './machinery.mjs';
import { form, slab } from './plating.mjs';
import { plateauHalf, raisedY, raisedZ } from './stations.mjs';

const sides = [-1, 1];
const plateauAft = raisedZ - plateauHalf;
const plateauFore = raisedZ + plateauHalf;

// The citadel rises out of the dorsal casemate. Its walls lean inward to a
// flat crown for the second mount. Faces: 0 wall, 1 glacis, 2 crown.
const citadel = form([
  [187, [[11,18], [11,24], [7,29]]],
  [214, [[20,18], [20,28], [11.5,37.4]]],
  [plateauAft, [[24.4,18], [24.4,31.5], [13.6,raisedY]]],
  [plateauFore, [[24.4,18], [24.4,31.5], [13.6,raisedY]]],
  [328, [[16.4,18], [16.4,25], [13,30.3]]],
]);

function incline(root, from, to) {
  const y = z => citadel.sample(z)[2][1];
  const deck = new Group();
  deck.position.set(0, y(from), from);
  deck.rotation.x = -Math.atan((y(to)-y(from)) / (to-from));
  root.add(deck);
  return deck;
}

function armor(root) {
  citadel.draw(root, 'slate');
  // The slopes take the hits, so armor covers them from knuckle to knuckle.
  const middle = (plateauAft+plateauFore)/2;
  belt(citadel, root, 1, [
    [0,.57,214,plateauAft],
    [0,.57,plateauAft,middle+6], [0,.57,middle+6,plateauFore-13], [0,.57,plateauFore-13,plateauFore,'plate',-1],
    [0,.57,plateauFore,328],
  ]);
  // Over it runs the red orange rim that Hyperion's raised trunks wear. It
  // breaks where the slopes meet the level part.
  const rimFittings = { 9: { 3: 'hatch', 6: 'vent' }, 8: { 1: 'vent', 3: 'hatch' } };
  const rim = strip(citadel, 1, [.585,.93], 5.4);
  for (const [a, b, count] of [[214,plateauAft,9], [plateauAft,plateauFore,8], [plateauFore,328,2]]) {
    const straps = Array.from({ length: count+1 }, (_, i) => a+3 + i*(b-a-6)/count);
    course(root, rim, 2.7, [a+.15, b-.15], straps, rimFittings[count], 1.6);
  }
  mount(citadel, root, 1, .25, plateauFore-7, 'decoys', 5, 10, { rise: -.5 });
  // The walls below hang in their shadow and stay light, with
  // radiators for the raised turret.
  const cuts = Array.from({ length: 16 }, (_, i) => 217 + i*(plateauFore-218)/15);
  outfit(citadel, root, 0, [[.56,.96]], cuts, [
    { hatch: [228, 262, 302], radiator: [240, 246, 252, 276, 282, 288] },
  ], { base: mixed });
  for (const z of cuts) hoop(citadel, root, z, [0,.5], [0,.98], { high: .75 });
  // Rust-red line along the knuckle, interrupted at the change of course.
  for (const s of sides) {
    block(root, 'oxide', s*24.6, 31.5, raisedZ, .5, .5, 2*plateauHalf-1);
  }
}

function slopes(root) {
  // The forward slope faces the enemy under the raised rails.
  const fore = incline(root, plateauFore, 328);
  for (const s of sides) {
    slab(fore, 'plate', [[s*.3,0,1], [s*12.8,0,1], [s*12.8,0,20.8], [s*.3,0,20.8]], [0,1,0], .3, .1);
    // The upper layers stop short of the forward guns' swing.
    slab(fore, 'plate', [[s*1,.3,2], [s*11.8,.3,2], [s*11.8,.3,10], [s*7.4,.3,16.8], [s*1,.3,16.8]], [0,1,0], .26, .13, .1);
    slab(fore, 'plate', [[s*2,.56,4], [s*8.8,.56,4], [s*8.8,.56,9.6], [s*5.6,.56,14.4], [s*2,.56,14.4]], [0,1,0], .26, .13, .1);
  }

  // Radiator for the raised turret to port and a covered power feed to starboard.
  const aft = incline(root, 214, plateauAft);
  slab(aft, 'steel', [[-11.4,0,2], [-1.4,0,2], [-1.4,0,38], [-6.4,0,42], [-11.6,0,38]], [0,1,0], .7);
  block(aft, 'black', -6.4, .75, 20, 8.4, .5, 32);
  for (let i = 0; i < 13; i++) block(aft, 'plate', -6.4, 1.05, 5.4+i*2.45, 8, .55, 1.3).rotation.x = -.3;
  for (let i = 0; i < 3; i++) {
    const z = 2 + i*13;
    slab(aft, 'plate', [
      [1.4,0,z], [11,0,z], [11,0,z+12.8], [1.4,0,z+12.8],
    ], [0,1,0], .3, .1);
    slab(aft, 'plate', [[2.2,.3,z+1], [10.2,.3,z+1], [10.2,.3,z+7.6], [7,.3,z+11.8], [2.2,.3,z+11.8]], [0,1,0], .26, .13, .1);
  }
  // Recessed service hatch at the head of the ramp.
  for (const [finish, r, y] of [['black',4.2,.1], ['edge',3.7,.25], ['slate',3.3,.4]]) {
    drum(aft, finish, 6.4, y, 47, r, .29, 16).rotation.x = -Math.PI/2;
  }
}

export function addSuperstructure(root) {
  const hump = new Group();
  hump.name = 'Superstructure';
  root.add(hump);
  armor(hump);
  slopes(hump);
}
