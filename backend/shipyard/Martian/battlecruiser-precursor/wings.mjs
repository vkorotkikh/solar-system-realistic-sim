import { Group, LatheGeometry, Mesh, Vector2 } from 'three';
import { block, drum, loft, material } from './forms.mjs';
import { bay } from './stations.mjs';

const sides = [-1, 1];

// Half-plan, in keel coordinates. The aft sweep blends into the drive yoke,
// the long chine runs straight, then the leading edge cuts back to the hull.
const aft = z => 51 + (z - 140) * 19 / 58;
const rake = 35.5 / 34;
const fore = z => 70 - (z - 274) * rake;
const frame = (z, inside, outside, h, c, y = 0) =>
  [z, (inside + outside)/2, y, (outside - inside)/2, h, Math.min(c, (outside - inside)*.4)];

function structure(wing) {
  // Leave room at the keel for the louvered airlock and name plate.
  loft(wing, 'slate', [
    frame(140,35,51,5,2), frame(166,34,aft(166),6,2),
    frame(174,27,aft(174),6,2), frame(188,27,aft(188),6,2),
    frame(196,33.5,aft(196),6,2), frame(198,33.5,70,6,2),
    frame(224,33.5,70,6,2), frame(231,27,70,6,2),
    frame(274,27,70,6,2), frame(bay.throat,27,fore(bay.throat),6,2),
  ]);
  // The leading edge is hollow between the two spars. Keep the top and
  // bottom skins continuous across the recessed, bow-facing launch mouths.
  loft(wing, 'steel', [275,294].map(z => frame(z,46.6,fore(z),6,1.25)));
  loft(wing, 'steel', [275,308].map(z => frame(z,27,33.9,6,1.2)));
  for (const s of sides) {
    loft(wing, 'steel', [275,308].map(z => frame(z,28,fore(z),.64,.48,s*6.1)));

    // Fork the root into the upper and lower drive frames.
    loft(wing, 'steel', [
      frame(139,36,48,10,2,s*16), frame(146,36,49,11,2,s*16),
      frame(159,37,48,7,1.8,s*12), frame(169,38,47,2,1.4,s*7),
    ]);
    for (const x of [37, 46]) {
      block(wing,'oxide',x,s*16,144,1.5,21,4);
      block(wing,'plate',x,s*14,155,2,22,2).rotation.x = -s*.59;
    }
    covers(wing, s);
    magazines(wing, s);
  }
}

function covers(wing, s) {
  // Laid-up outer armor. Each course follows its own part of the sweep.
  const panel = (finish, a, b, inner, outer, y, h) =>
    loft(wing, finish, [a,b].map(z => frame(z,inner(z),outer(z),h,Math.min(h*.72,.45),s*y)));
  for (const [edge, cuts] of [
    [aft, [141,163,181,198]], [() => 70, [198,217,236,255,274]], [fore, [274,284,293]],
  ]) {
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i-1]+.21, b = cuts[i]-.21;
      const inner = z => a < 198 ? 35 : Math.min(47.15, edge(z)-4.6);
      panel(i === 2 ? 'steel' : 'plate', a,b,inner,z => edge(z)-.82,6.06,.87);
      panel(a < 198 ? 'steel' : 'oxide', a,b,z => edge(z)-4.43,z => edge(z)-1.47,6.97,.19);
      panel('steel', a,b,z => edge(z)-1.28,edge,4.64,.88);
    }
  }
  panel('oxide',293,307.5,z => fore(z)-4.43,z => fore(z)-1.47,6.78,.18);
  // Segmented deflector plates wrap the exposed edge beside the bay.
  for (const at of [275,281,287]) {
    panel('slate',at,at+5.6,z => fore(z)-.62,z => fore(z)+.38,1.96,1.85);
    panel('steel',at+.42,at+5.18,z => fore(z)+.14,z => fore(z)+.52,2.03,1.37);
    panel(at === 287 ? 'oxide' : 'black',at+1,at+4.6,z => fore(z)+.38,z => fore(z)+.6,2.2,.38);
  }
  // Load paths from the drive yoke into the straight spar.
  for (const x of [41, 48]) {
    const line = z => x + (z-157)*.31;
    panel('slate',156,198,z => line(z)-1.59,z => line(z)+1.59,7.04,.55);
    panel('edge',159,197,z => line(z)-.35,z => line(z)+.35,7.58,.13);
  }
  for (const z of [209, 229]) {
    block(wing,'slate',56,s*6.97,z,12,.45,16.7);
    for (let j = -3; j <= 3; j++) block(wing,'steel',56,s*7.29,z+j*2,10.64,.61,1.03);
    block(wing,'cream',63.3,s*7,z,1.46,.34,16.69);
  }
  for (const z of [182, 245, 273, 298]) {
    const rib = (at, rise, x) => frame(at,28,x,rise,.61,s*(5.6+rise*.87));
    loft(wing,'steel',[rib(z-5,1,33),rib(z-2,2,34.3),rib(z+2,2,34.3),rib(z+5,1,33)]);
    block(wing,'plate',31.5,s*9.34,z,3.4,.46,3.37);
    block(wing,'cream',31.5,s*9.59,z,1.94,.13,.54);
  }
  for (const z of [204,222,240,258,268]) {
    block(wing,'black',69.88,2.4*s,z,.47,1.6,8);
    block(wing,z === 268 ? 'lamp' : 'steel',70.12,2.4*s,z,.21,.6,5.7);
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

// A pair of six-barrel point-defense cannons covers each tip. Their
// parked bearings are canted outboard to clear either bow.
function pointDefense(wing, side) {
  const mount = new Group();
  mount.position.set(56, side*8, 263);
  mount.rotation.set(0, .35, side < 0 ? Math.PI : 0, 'YXZ');
  wing.add(mount);
  const ring = (finish, y, h, r, top = r) =>
    drum(mount, finish, 0, y, 0, r, h, 16, top).rotation.x = -Math.PI/2;
  ring('steel', -.19, 2.5, 4.77, 3.92);
  ring('oxide', 1.1, .32, 3.89);
  ring('black', 1.38, .38, 3.25);
  ring('plate', 1.73, .46, 3.56, 3.3);

  const head = new Group();
  head.position.y = 3.68;
  mount.add(head);
  loft(head, 'plate', [
    [-2.8, 0, 0, .86, .86, .35], [-1.82, 0, 0, 1.4, 1.38, .5],
    [1.42, 0, 0, 1.4, 1.38, .5], [2.24, 0, 0, 1, 1, .42],
  ]);
  for (const s of sides) {
    // Elevation forks, trunnion caps and ammunition feeds.
    block(head, 'steel', s*1.76, -.96, 0, .74, 1.74, 2.9);
    drum(head, 'black', s*1.74, 0, 0, 1.04, 1.2, 12).rotation.y = Math.PI/2;
    drum(head, 'oxide', s*2.36, 0, 0, .69, .14, 12).rotation.y = Math.PI/2;
    loft(head, 'slate', [[-2.53, s*1.72, .03, .64, .95, .28], [-1, s*1.72, .03, .64, .95, .28]]);
    for (const z of [-2.19, -1.78, -1.37]) block(head, 'edge', s*2.37, .05, z, .13, 1.08, .14);
  }
  block(head, 'black', 0, 1.44, .18, 1.32, .68, 1.77);
  block(head, 'lamp', 0, 1.47, 1.08, .72, .17, .12);
  drum(head, 'black', 0, 0, 2.31, .88, .58, 12);
  for (let i = 0; i < 6; i++) {
    const angle = i*Math.PI/3;
    const x = .48*Math.cos(angle), y = .48*Math.sin(angle);
    turn(head, 'edge', x, y, [[.16,2.55], [.16,6.43], [.21,6.5], [.21,6.86], [.12,6.86]], 8);
    turn(head, 'black', x, y, [[.12,6.86], [.12,6.19]], 8);
  }
  for (const z of [3.7, 6.1]) drum(head, 'steel', 0, 0, z, .71, .24, 12);
}

export function addWings(ship) {
  const wing = new Group();
  wing.name = 'Starboard wing';
  structure(wing);
  launchers(wing);
  for (const side of sides) pointDefense(wing, side);

  const port = wing.clone();
  port.name = 'Port wing';
  port.rotation.z = Math.PI;
  ship.add(port, wing);
}
