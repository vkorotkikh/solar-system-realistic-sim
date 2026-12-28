import { Group } from 'three';
import { barbette, railgun } from './battery.mjs';
import { block, drum, loft } from './forms.mjs';
import { fit } from './machinery.mjs';
import { prism, slab } from './plating.mjs';
import { smallTurrets } from './stations.mjs';

// Pavonis's two turrets: one of Acheron's railguns each, at three fifths of
// the size. Drawn at the full size of the gun and scaled as a whole.
const sides = [-1, 1];
const gunHeight = 5.2;

// The gun hangs between two cheeks on a single shaft.
function cradle(turret) {
  loft(turret, 'steel', [[-7.4,0,2.05,5.2,.35,.2], [4.4,0,2.05,5.2,.35,.2], [6.4,0,2.05,3.8,.35,.2]]);
  for (const s of sides) {
    loft(turret, 'slate', [[-7.2,s*3.7,4.7,1.1,2.8,.5], [1.6,s*3.7,4.7,1.1,2.8,.5], [4.6,s*3.5,3.4,.9,1.5,.4]]);
    slab(turret, 'plate', [[s*4.8,2.3,-5.6], [s*4.8,2.3,3.4], [s*4.8,5.2,3], [s*4.8,7.2,1.3], [s*4.8,7.2,-5.6]], [s,0,0], .45, .16, .2);
    slab(turret, 'pale', [[s*5.25,2.9,-5], [s*5.25,2.9,-2.4], [s*5.25,6.6,-2.4], [s*5.25,6.6,-3.8], [s*5.25,5.6,-5]], [s,0,0], .22, .1, .1);
    slab(turret, 'plate', [[s*2.7,7.5,-6.8], [s*4.7,7.5,-6.8], [s*4.7,7.5,1.2], [s*2.7,7.5,1.2]], [0,1,0], .3, .1);
    for (const [finish, x, r] of [['steel',5.4,1.8], ['oxide',5.62,1.5], ['edge',5.86,1.05]]) {
      drum(turret, finish, s*x, gunHeight, 0, r, .42, 14).rotation.y = s*Math.PI/2;
    }
  }
  // Gunnery sight on the starboard cheek, beside the barrel.
  block(turret, 'steel', 3.7, 8.2, -1.4, 1.7, .9, 2.8);
  block(turret, 'black', 3.7, 8.25, .05, 1.3, .6, .14);
  block(turret, 'lamp', 3.45, 8.25, .15, .5, .28, .06);
  block(turret, 'hot', 4.1, 8.25, .15, .22, .28, .06);
}

// Twelve rounds and the gun's capacitors, behind a blast door. The roof blows
// off away from the hull.
const bay = { fore: -7.6, waist: -15.6, aft: -19.4 };
function ammunition(turret) {
  const { fore, waist, aft } = bay;
  loft(turret, 'slate', [[aft,0,5.4,3.6,1.7,.7], [waist,0,5.2,5,2.7,.9], [fore,0,5.1,5,2.95,.9]]);
  const roof = z => z < waist ? 7.1 + .8*(z-aft)/(waist-aft) : 7.9 + .15*(z-waist)/(fore-waist);
  const wide = z => (z < waist ? 3.6 + 1.4*(z-aft)/(waist-aft) : 5) - .9;
  for (const s of sides) {
    slab(turret, 'plate', [[s*5,3.4,waist+.1], [s*5,3.2,fore-.1], [s*5,7,fore-.1], [s*5,6.9,waist+.1]], [s,0,0], .3, .1);
    slab(turret, 'pale', [[s*5.3,3.9,waist+.8], [s*5.3,3.8,-11.4], [s*5.3,4.8,-9.2], [s*5.3,6.5,-9.2], [s*5.3,6.4,waist+.8]], [s,0,0], .2, .1, .1);
    slab(turret, 'plate', [[s*3.6,4.5,aft+.1], [s*5,3.5,waist-.1], [s*5,6.8,waist-.1], [s*3.6,6.3,aft+.1]], [s,0,-.4], .3, .1);
  }
  for (const [a, b] of [[aft+.4, waist-.25], [waist+.35, -11.6], [-11.3, fore-.7]]) {
    const at = (x, z, up = 0) => [x, roof(z)+up, z];
    slab(turret, 'black', [at(-wide(a)-.1,a-.15), at(wide(a)+.1,a-.15), at(wide(b)+.1,b+.15), at(-wide(b)-.1,b+.15)], [0,1,0], .12, .04, .1);
    slab(turret, 'steel', [at(-wide(a)+.1,a), at(wide(a)-.1,a), at(wide(b)-.1,b), at(-wide(b)+.1,b)], [0,1,0], .36, .12, .1);
  }
  prism(turret, 'oxide', [[-11.55, 0], [-11.35, 0]].map(([z]) => [[-4,roof(z)-.1,z], [4,roof(z)-.1,z], [4,roof(z)+.42,z], [-4,roof(z)+.42,z]]));
  block(turret, 'black', 0, gunHeight, fore+.12, 3.8, 4.2, .3);
  for (const s of sides) block(turret, 'oxide', s*1.9, gunHeight, fore+.2, .25, 4, .3);
  const radiator = new Group();
  radiator.position.set(0, 5.4, aft+.1);
  radiator.rotation.x = -Math.PI/2;
  turret.add(radiator);
  fit(radiator, 'radiator', 5.4, 2.4);
}

export function addSmallTurrets(root) {
  const { y, z, scale } = smallTurrets;
  const mount = new Group();
  const body = new Group();
  body.scale.setScalar(scale);
  mount.add(body);
  barbette(body);
  cradle(body);
  ammunition(body);
  const gun = new Group();
  gun.position.set(0, gunHeight, 0);
  body.add(gun);
  railgun(gun);
  for (const [name, s] of [['Dorsal 1', 1], ['Ventral 1', -1]]) {
    const turret = mount.clone();
    turret.name = name;
    turret.position.set(0, s*y, z);
    if (s < 0) turret.rotation.z = Math.PI;
    root.add(turret);
  }
}
