import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { bay } from './stations.mjs';

const sides = [-1, 1];

// The wing is carried entirely by the keel. The aft sweep passes between
// the two drive casings with daylight above and below it.
const aft = z => 51 + (z - 140) * 19 / 58;
const rake = 35.5 / 34;
const fore = z => 70 - (z - 274) * rake;
const edge = z => z < 198 ? aft(z) : z > 274 ? fore(z) : 70;
const frame = (z, inside, outside, h, c, y = 0) =>
  [z, (inside + outside)/2, y, (outside - inside)/2, h, Math.min(c, (outside - inside)*.4)];

function beam(wing, finish, y, width, height, x1, z1, x2, z2) {
  const length = Math.hypot(x2-x1, z2-z1);
  block(wing,finish,(x1+x2)/2,y,(z1+z2)/2,width,height,length).rotation.y = Math.atan2(x2-x1, z2-z1);
}

function structure(wing) {
  // A shallow web forms the bottom of the open girder bays. Only the
  // root spar and the longitudinal launcher trunk need the full depth.
  loft(wing, 'black', [
    frame(140,28,50,3.4,.6), frame(198,28,69,3.4,.6),
    frame(274,28,69,3.4,.6), frame(275.5,28,fore(275.5)-1,3.4,.6),
  ]);
  loft(wing, 'steel', [140,308].map(z => frame(z,27,32.7,5.9,.86)));
  loft(wing, 'slate', [bay.aft,bay.throat].map(z => frame(z,33.47,47.18,5.94,.48)));
  loft(wing, 'steel', [275,294].map(z => frame(z,46.6,fore(z)-.73,6,1.25)));
  loft(wing, 'slate', [275,308].map(z => frame(z,32.25,33.9,6,.55)));
  // Keep the launch bay roof and floor continuous above the four sockets.
  for (const s of sides) {
    loft(wing, 'steel', [275,308].map(z => frame(z,28,fore(z),.64,.48,s*6.1)));
    loft(wing, 'oxide', [293,307.5].map(z => frame(z,fore(z)-3.1,fore(z)-1.47,.18,.12,s*6.78)));
    truss(wing, s);
    wiring(wing, s);
    magazines(wing, s);
  }
  chine(wing);
}

// Deep edge beam with a recessed belt between its flanges.
function chine(wing) {
  const rim = (z, offset, width, y, h) => {
    const x = edge(z);
    return frame(z,x-offset-width,x-offset,h,Math.min(.35,h*.65),y);
  };
  const sweep = [140,198,274,293];
  loft(wing, 'slate', sweep.map(z => rim(z,.42,2.6,0,5.44)));
  for (const s of sides) {
    loft(wing, 'steel', sweep.map(z => rim(z,0,2.5,s*4.94,1.25)));
  }
  const cuts = [140,159,179,198,217,236,255,274,293];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i-1], b = cuts[i];
    for (const s of sides) {
      loft(wing, i === 2 ? 'cream' : 'oxide',
        [a+.2,b-.2].map(z => rim(z,.42,1.65,s*6.18,.28)));
      beam(wing,'black',s*1.9,.32,2.74,edge(a+1)-.42,a+1,edge(b-1)-.42,b-1);
      beam(wing,i%3 === 1 ? 'lamp' : 'plate',s*1.9,.31,.7,edge(a+3)-.25,a+3,edge(a+8)-.25,a+8);
    }
    loft(wing, 'plate', [a+.12,a+1.44].map(z => rim(z,-.29,2,0,5.1)));
  }
}

function truss(wing, s) {
  // The webs span the recess, with the lighter top flanges standing proud.
  function girder(x1, z1, x2, z2, y, finish = 'steel') {
    beam(wing,'slate',s*(y+3.16)/2,1.11,y-3.16,x1,z1,x2,z2);
    beam(wing,finish,s*y,1.97,.55,x1,z1,x2,z2);
  }
  girder(31,141,31,307,6.92);
  girder(47.8,141,47.8,286,6.39);
  for (const [a,b] of [[141,159], [159,179], [179,198]]) {
    girder(31,a,aft(a)-1,a,5.81);
    girder(32,a,47,b,6.51,'plate');
    girder(48,a,aft(b)-2,b,5.67);
  }
  for (const z of [198,217,236,255,274]) {
    girder(47.8,z,68,z,6.17);
    if (z < 274) {
      const flip = z === 217 || z === 255;
      girder(48,flip ? z+19 : z,67,flip ? z : z+19,5.44,'plate');
    }
  }
  // Keel anchors and their exposed bolt heads.
  for (const z of [145,172,197,224,251,276,299]) {
    block(wing,'steel',30.82,s*6,z,5.2,2.52,4.72);
    block(wing,'plate',31.56,s*7.28,z,3.31,.58,3.15);
    for (const d of [-1,1]) block(wing,'edge',31.58,s*7.55,z+d,1.41,.23,.48);
  }

  // Cable trays and paired runs beneath the braces. The oxide pressure
  // bottles connect to the larger of the two feed lines.
  for (const [x,a,b] of [[37,141,198], [53,180,276], [63,198,276]]) {
    const z = (a+b)/2;
    block(wing,'slate',x,s*3.47,z,4.57,.45,b-a);
    drum(wing,'edge',x-.98,s*4.04,z,.4,b-a,6);
    drum(wing,'steel',x+1.09,s*4.24,z,.62,b-a,8);
    for (let at = a+8; at < b; at += 16) {
      block(wing,'plate',x,s*4.14,at,4.27,1.71,.8);
      block(wing,'black',x,s*4.98,at,2.74,.31,.58);
    }
    for (const at of [a+12,b-12]) {
      const neck = d => [at+d,x+1.09,s*4.49,1.1,1.1,.63];
      const end = d => [at+d,x+1.09,s*4.49,.55,.55,.31];
      loft(wing,'oxide',[end(-5),neck(-4.12),neck(4.12),end(5)]);
      for (const d of [-3,3]) block(wing,'slate',x+1.09,s*4.54,at+d,2.26,2.23,.58);
    }
  }
}

// Paired looms run under the diagonal struts, then rise onto the launch
// bay roof and dogleg inboard to the root junction box.
function wiring(wing, s) {
  for (const [x,a,b] of [[43,143,198],[58,193,275]]) {
    for (const d of sides) {
      block(wing,d > 0 ? 'oxide' : 'edge',x+d*.37,s*3.55,(a+b)/2,.34,.42,b-a);
    }
    for (let at = a; at < b; at += 23) block(wing,'steel',x,s*3.69,at,2.54,.88,1.52);
  }
  for (const d of sides) {
    const x = 54+d*.64, z = 290+d*.84;
    const finish = d > 0 ? 'edge' : 'oxide';
    block(wing,finish,x,s*6.93,278,.46,.52,6.24);
    beam(wing,finish,s*6.93,.46,.52,x,281,45,z);
    block(wing,finish,40,s*6.93,z,10.24,.52,.46);
  }
  for (const [x,z] of [[54,276],[36,290]]) {
    block(wing,'slate',x,s*7.15,z,3.48,1.04,3.74);
    block(wing,'plate',x,s*7.68,z,2.99,.42,3.42);
    block(wing,'cream',x,s*7.9,z+.93,2.87,.17,.56);
  }
}

// Long armored access lids directly over the two tiers of launch cells.
function magazines(wing, s) {
  const x = (bay.columns[0]+bay.columns[1])/2;
  const pitch = (bay.rim - bay.aft)/4;
  loft(wing, 'black', [bay.aft,bay.rim].map(z => frame(z,x-6.65,x+6.65,1.24,.68,s*6.39)));
  for (let i = 0; i < 4; i++) {
    const z = bay.aft + (i+.5)*pitch;
    block(wing,'steel',x,s*7.64,z,12.32,.68,pitch-.9);
    block(wing,'plate',x,s*8,z,9.8,.36,pitch-2.15);
    block(wing,'slate',x,s*8.2,z+.81,1.6,.14,pitch-6.26);
    block(wing,i === 3 ? 'oxide' : 'cream',x,s*8.2,z-8,9.7,.21,1.51);
    for (const d of sides) {
      for (const off of [-4, 5.5]) block(wing,'edge',x+d*5.61,s*8,z+off,.87,.46,2.87);
    }
  }
  for (const dx of [-6.21,6.21]) block(wing,'oxide',x+dx,s*7.77,280,.74,.65,6);
}

// A turned profile can continue down the inside wall to leave a real opening.
function turn(parent, finish, x, y, profile, segments = 16) {
  const points = profile.map(([r,z]) => new Vector2(r,z));
  const part = new Mesh(new LatheGeometry(points, segments).rotateX(Math.PI/2), material(finish));
  part.position.set(x, y, 0);
  parent.add(part);
}

function launchers(wing) {
  const z = bay.rim;
  for (const x of [34.05,46.45]) {
    block(wing,'slate',x,0,z-.57,.63,10.84,2.54);
    for (const s of sides) block(wing,'lamp',x,s*2.8,z+.72,.22,1.67,.13);
  }
  for (const x of bay.columns) {
    for (const s of sides) {
      const y = s*bay.row;
      turn(wing,'steel',x,y,[[2.31,bay.throat-.2],[2.31,z-1.3],[2.6,z-.9],[2.6,z-.33]]);
      turn(wing,'edge',x,y,[[2.6,z-.33],[2.41,z],[1.96,z]]);
      turn(wing,'black',x,y,[[1.96,z],[1.8,z-.55],[1.8,bay.throat-.1]]);
      drum(wing,'black',x,y,bay.throat-.19,1.86,.39,16);
      // The inboard and outboard tracks end at different stations on the rake.
      const end = 274 + (70-x-1.7)/rake;
      block(wing,'slate',x,s*5.41,(end+z)/2,4.45,.34,end-z);
      block(wing,'edge',x,s*5.27,(end+z)/2,.39,.14,end-z);
      block(wing,'oxide',x,s*5.93,end,4.91,1.48,.73);
      const lip = end + 1.7 / rake;
      loft(wing,'hot',[lip-.74,lip+.74].map(at => frame(at,fore(at)-.14,fore(at)+.12,.19,.05,s*5.95)));
    }
  }
}

// Six-barrel rotary head with canted feed boxes either side of the sight.
// Work in the bearing frame so the two opposing faces can share one design.
function pointDefense(wing, side, x, z) {
  const mount = new Group();
  mount.position.set(x, side*8, z);
  mount.rotation.set(0, .48, side < 0 ? Math.PI : 0, 'YXZ');
  wing.add(mount);
  const ring = (finish, y, h, r, top = r, open = false) =>
    drum(mount, finish, 0, y, 0, r, h, 12, top, open).rotation.x = -Math.PI/2;
  ring('steel', -2, 5.63, 6.6, 5.29);
  ring('oxide', .78, .72, 5.36, 5.21);
  ring('black', 1.42, .81, 4.69, 4.69, true);
  ring('plate', 1.98, .63, 5.04, 4.78);

  const head = new Group();
  head.position.y = 6.6;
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

export function addWings(ship) {
  const wing = new Group();
  wing.name = 'Starboard wing';
  structure(wing);
  launchers(wing);
  // Offset the middle positions outboard. The parked barrels fan clear
  // of the next mount and fire past the outside of either bow.
  for (const s of sides) {
    for (const [x,z] of [[53,186],[60,225],[55,264]]) pointDefense(wing, s, x, z);
  }
  const port = wing.clone();
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
}
