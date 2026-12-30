import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';

const sides = [-1, 1];

// A turned profile can continue down the inside wall to leave a real opening.
function turn(parent, finish, x, y, profile, segments = 16) {
  const points = profile.map(([r,z]) => new Vector2(r,z));
  const part = new Mesh(new LatheGeometry(points, segments).rotateX(Math.PI/2), material(finish));
  part.position.set(x, y, 0);
  parent.add(part);
}

// Six-barrel rotary head with canted feed boxes either side of the sight.
// `yaw` parks the barrels to one side. The base sits at the origin of `bed`,
// and the whole mount is about 13 m across before scaling.
function pointDefense(bed, scale, yaw, elevation) {
  const mount = new Group();
  mount.scale.setScalar(scale);
  mount.position.y = scale*4.2;
  mount.rotation.y = yaw;
  bed.add(mount);
  const ring = (finish, y, h, r, top = r, open = false) =>
    drum(mount, finish, 0, y, 0, r, h, 12, top, open).rotation.x = -Math.PI/2;
  ring('steel', -2, 5.63, 6.6, 5.29);
  ring('oxide', .78, .4, 5.36, 5.21);
  ring('black', 1.42, .81, 4.69, 4.69, true);
  ring('plate', 1.98, .63, 5.04, 4.78);

  const head = new Group();
  head.position.y = 6.6;
  head.rotation.x = -elevation;
  mount.add(head);
  loft(head, 'steel', [
    [-4.26, 0, .23, 1.85, 1.89, .68], [-2.85, 0, .37, 2.65, 2.58, .87],
    [2.78, 0, .37, 2.65, 2.58, .87], [3.22, 0, .13, 2.18, 2.11, .6],
  ]);
  for (const s of sides) {
    block(head, 'black', s*1.51, -3.32, 0, 1, 2.44, 3.41);
    block(head, 'plate', s*1.95, -3.32, 0, .42, 2.51, 2.84);
    const feed = new Group();
    feed.position.set(s*3.54, .37, 0);
    feed.rotation.z = s*.46;
    head.add(feed);
    block(feed, 'slate', 0, 0, 0, 2.69, 6.17, 7.46);
    block(feed, 'oxide', 0, 0, 3.76, 2.49, 5.96, .21);
    block(feed, 'black', 0, 0, 3.89, 2.13, 5.6, .18);
    for (let i=-3; i<=3; i++) block(feed, 'steel', 0, i*.75, 4, 2.06, .22, .19);
    for (const t of sides) {
      block(feed, 'black', s*1.33, 0, t*2.04, .24, 4.95, 2.45);
      block(feed, 'plate', s*1.5, 0, t*2.04, .22, 4.21, 1.89);
      block(feed, 'oxide', s*1.52, 0, t*.47, .39, 6.18, .27);
    }
  }

  // Shielded optics mounted above the rotor, with a recessed light.
  block(head, 'black', 0, 2.41, 0, 1.8, 1.41, 6.41);
  drum(head, 'black', 0, 2.25, 3.3, 1.03, 1.36, 10, .86);
  drum(head, 'edge', 0, 2.25, 4, .58, .22, 10, .48);
  drum(head, 'black', 0, 2.25, 4.12, .38, .14, 10);
  block(head, 'lamp', 0, 2.28, 4.2, .27, .16, .11);
  drum(head, 'black', 0, 0, 3.47, 1.62, .97, 12, 1.41);
  for (let i = 0; i < 6; i++) {
    const a = i*Math.PI/3;
    const dx = .87*Math.cos(a), dy = .87*Math.sin(a);
    turn(head, 'edge', dx, dy, [[.29,3.9], [.29,11], [.34,11.6], [.2,11.6]], 8);
    turn(head, 'black', dx, dy, [[.2,11.6], [.2,10.38]], 8);
  }
  for (const at of [5,10.19]) drum(head, 'steel', 0, 0, at, 1.29, .59, 12);
}


// The mount at 5 m across, on a low armored plinth. Its magazine is in the
// thick of the hull below.
export function smallGun(bed, yaw, elevation = 0, skirt = 0) {
  // Sink the skirt into stepped courses without moving the azimuth race.
  drum(bed, 'plate', 0, .45 - skirt/2, 0, 3.4, .9 + skirt, 8, 2.9).rotation.x = -Math.PI/2;
  drum(bed, 'oxide', 0, .95, 0, 2.8, .16, 12).rotation.x = -Math.PI/2;
  const head = new Group();
  head.position.y = .6;
  bed.add(head);
  pointDefense(head, .4, yaw, elevation);
}
