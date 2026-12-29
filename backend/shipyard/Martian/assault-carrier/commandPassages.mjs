import { block, drum } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
const head = 2.8;
const lockHead = 5.57;

// Follow the inside of the passage counterclockwise. The handhold and
// kick strip sit on the left of the wall as we go from a to b.
function wall(g, ax, ay, bx, by, height = head) {
  const dx = bx - ax, dy = by - ay;
  const length = Math.hypot(dx,dy), yaw = Math.atan2(dy,dx);
  const run = (finish, u, depth, z, width, thickness, h) =>
    block(g, finish, ax, ay, z, width, thickness, h, yaw).translateX(u).translateY(depth);
  run('slate', length/2, 0, height/2, length+.16, .16, height);
  if (length < 1) return;
  const count = Math.ceil(length/2.15), step = length/count;
  for (let i=0; i<count; i++) {
    const mid = step*(i+.5);
    run('plate',mid,.098,1.37,step-.044,.039,2.43);
    run('steel',mid,.126,.316,step-.065,.022,.267);
    run('black',mid,.127,2.28,step-.21,.024,.18);
    run('lamp',mid,.142,2.28,step*.53,.009,.026);
    run('oxide',mid,.132,1.32,step-.044,.03,.074);
    for (const s of sides) {
      run('steel',mid+s*(step/2-.124),.17,1.066,.062,.118,.098);
    }
    const rail = drum(g,'edge',ax,ay,1.066,.022,step-.22,8);
    rail.rotation.set(0,Math.PI/2,yaw,'ZYX');
    rail.translateZ(mid).translateY(.223);
  }
}

// A transverse frame with its powered leaves retracted into the jambs.
// The dark strip above each seal carries a walk-mode destination decal.
function hatch(g, x, y, face, plateY) {
  for (const s of sides) {
    block(g,'steel',x+s*1.117,y,1.18,.204,.386,2.36);
    block(g,'black',x+s*1.035,y,1.18,.074,.401,2.36);
    block(g,'oxide',x+s*1.061,y+face*.207,1.19,.067,.023,2.13);
    block(g,'ion',x+s*1.061,y+face*.221,1.711,.044,.009,.113);
    block(g,'steel',x+s*.816,y,.026,.289,.391,.052);
    block(g,'oxide',x+s*.816,y,.054,.051,.33,.006);
  }
  block(g,'steel',x,y,2.584,2.45,.266,.452);
  block(g,'black',x,plateY-face*.065,2.533,2.134,.122,.265);
  block(g,'lamp',x,y,2.351,1.72,.076,.018);
}

// Overheads lift with the armored roofs in plan view. The actual collision
// surfaces stay in place for crew and suits in free fall.
function roof(g, left, right, near, far, height = head) {
  const x = (left+right)/2, y = (near+far)/2;
  const width = right-left, length = far-near;
  const along = length > width;
  const span = along ? length : width, across = along ? width : length;
  const count = Math.ceil(span/2.45);
  const cross = (finish, offset, z, breadth, depth, h) => {
    const panel = block(g,finish,x+(along?0:offset),y+(along?offset:0),z,
      along?breadth:depth,along?depth:breadth,h);
    panel.userData.canopy = true;
  };
  cross('slate',0,height+.093,across,span,.186);
  for (let i=0; i<count; i++) {
    const u = (i+.5-count/2)*span/count;
    cross('steel',u,height-.041,across,.212,.084);
    cross('black',u,height-.087,across*.74,.147,.033);
    cross('lamp',u,height-.108,across*.61,.046,.011);
  }
}

export function commandPassages(g) {
  // Both CIC hatches meet short pressure collars. The port collar leads
  // straight to flight control. The starboard one turns toward the lift.
  wall(g,-4.39,7.2,-5.89,7.2);
  wall(g,-5.89,5.2,-4.39,5.2);
  wall(g,7.85,7.2,4.39,7.2);
  wall(g,4.39,5.2,5.19,5.2);
  for (const y of [5.53,6.87]) {
    block(g,'oxide',-5.14,y,.024,1.5,.053,.016);
    block(g,'oxide',5.04,y,.024,1.3,.053,.016);
  }
  roof(g,-5.98,-4.39,5.12,7.28);
  roof(g,4.39,5.11,5.12,7.28);
  wall(g,7.85,-4.83,7.85,7.2);
  wall(g,5.19,5.2,5.19,-1.94);
  roof(g,5.11,7.93,-2.005,7.28);

  // The passages share a lift lobby. No door opens into the service
  // space outside the watch capsule or into the back of the displays.
  wall(g,5.19,-1.94,2.08,-1.94);
  wall(g,-2.08,-1.94,-7.9,-1.94);
  wall(g,-7.9,-1.94,-7.9,-.57);
  wall(g,-10.56,-.57,-10.56,-4.83);
  wall(g,-10.56,-4.83,-2.18,-4.83);
  wall(g,2.18,-4.83,7.85,-4.83);
  hatch(g,-9.23,-.57,-1,-.812);
  hatch(g,6.52,-1.94,-1,-2.084);
  roof(g,-10.64,-7.82,-2.005,-.57);
  roof(g,-10.64,7.93,-4.91,-2.005);

  // Chariot 03 is fixed to the taller D09 hull station. Isolate its raised
  // sill and ladder in a transfer trunk. All equipment checks are on D13.
  wall(g,-2.18,-4.83,-2.18,-14.48,lockHead);
  wall(g,2.18,-14.48,2.18,-4.83,lockHead);
  for (const s of sides) {
    block(g,'slate',s*1.68,-4.83,1.18,1.16,.162,2.36);
  }
  block(g,'slate',0,-4.83,(lockHead+2.36)/2,4.36,.162,lockHead-2.36);
  // Trace the turn into each access corridor and the path to the ladder.
  for (const s of sides) {
    block(g,'edge',-1.355,-3.43+s*.67,.016,14.41,.044,.008);
    for (const x of [-9.23,6.52]) {
      const end = x<0 ? -.57 : 6.2;
      block(g,'edge',x+s*.67,(end-2.77)/2,.016,.044,end+2.77,.008);
    }
    block(g,'oxide',s*.75,-8.22,.016,.057,5.98,.008);
  }
  hatch(g,0,-4.83,1,-4.648);
  roof(g,-2.26,2.26,-14.55,-4.75,lockHead);
}
