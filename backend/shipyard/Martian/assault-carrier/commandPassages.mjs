import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { handsetRack } from './capsuleShell.mjs';
import { boardingChevrons } from './marinePrep.mjs';

const sides = [-1, 1];
const head = 2.8;
const boardingHead = 3.6;
// The port landing shares its inner two walls with flight control. The
// return sits on the first frame, leaving the armor continuous above it.
export const sideLobby = { inner:15.36, end:2.13, head:3.36 };

// Trim is carried by the existing wall collision planes. Keep even the
// deepest return behind the handrail, including in the two short collars.
function lining(g,run,mid,step,service,boarding) {
  const first = g.children.length;
  const width = step-.19;
  // The clipped face is a removable panel. Expose its dark gasket and
  // a folding catch opposite the two hinges, just above the witness line.
  const seat = run('black',mid,.12,1.783,width,.013,.644);
  const lid = loft(g,'steel',[
    [0,0,0,width/2-.017,.305,.061],
    [.028,0,0,width/2-.038,.284,.051],
  ]);
  lid.position.copy(seat.position);
  lid.rotateZ(seat.rotation.z).rotateX(-Math.PI/2);
  // Keyed service covers carry the same colour tab as the hatch jamb.
  const latch = mid+.5*width-.137;
  if (service) {
    const tag = mid-width*.5+.282;
    run('black',tag,.152,1.947,.256,.012,.084);
    run('edge',tag-.031,.159,1.947,.144,.005,.025);
    run('oxide',tag+.086,.159,1.947,.032,.005,.052);
  }
  run('black',latch,.151,1.64,.088,.014,.155);
  run('edge',latch,.161,1.631,.043,.012,.085);
  for (const t of sides) {
    run('slate',mid-.5*width+.051,.151,1.783+t*.166,.046,.026,.095);
    run('steel',mid+t*step*.293,.148,2.28,.029,.051,.184);
  }
  if (service) {
    // A ganged set of sloped air returns, above the scuff guard.
    run('black',mid,.123,.723,width*.72,.024,.277);
    for (let i=-2;i<=2;i++) {
      run('steel',mid,.145,.723+i*.048,width*.68,.049,.017).rotateX(-.39);
    }
  }
  if (boarding) {
    // Keep the boarding feeds above the handrails, under the new ceiling.
    run('steel',mid,.115,3.002,step,.104,.478);
    for (const t of sides) run(t>0?'black':'oxide',mid,.177,3.002+t*.084,step,.089,.075);
    run('plate',mid,.168,3.002,.094,.137,.413);
    run('steel',mid,.114,(boardingHead+3.2)/2,.149,.126,boardingHead-3.2);
  }
  for (const part of g.children.slice(first)) part.userData.walkSurface = true;
}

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
    // Each lift return has one service cover and one plain panel.
    if (height !== sideLobby.head || i === 0) lining(g,run,mid,step,i%2===0,height===boardingHead);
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

  // The seal is captured by a pair of guide blocks at each stop.
  const first = g.children.length;
  for (const s of sides) {
    for (const z of [.32,2]) {
      block(g,'slate',x+s*1.142,y+face*.199,z,.135,.064,.131);
      block(g,'edge',x+s*1.142,y+face*.235,z,.085,.014,.034);
    }
    block(g,'black',x+s*1.144,y+face*.201,1.365,.114,.057,.251);
    for (const t of sides) block(g,t<0?'oxide':'steel',x+s*1.144,y+face*.231,1.365+t*.052,.068,.014,.05);
  }
  for (const part of g.children.slice(first)) part.userData.walkSurface = true;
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
  // The cross lights sit in the web of two continuous cable raceways.
  if (across>1.4) for (const s of sides) {
    const u = (across/2-.254)*s;
    for (const [d,w,h,finish] of [[.044,.195,.103,'steel'],[.101,.112,.018,'black']]) {
      const beam = block(g,finish,x+(along?u:0),y+(along?0:u),height-d,along?w:span,along?span:w,h);
      beam.userData.canopy = true;
      beam.userData.walkSurface = true;
    }
  }
  for (let i=0; i<count; i++) {
    const u = (i+.5-count/2)*span/count;
    cross('steel',u,height-.041,across,.212,.084);
    cross('black',u,height-.087,across*.74,.147,.033);
    cross('lamp',u,height-.108,across*.61,.046,.011);
  }
}

// The recess faces the boarding hatch. A watch team can collect radios
// and emergency kits here without stopping in the cross passage.
function readyBay(g) {
  wall(g,2.08,-1.94,2.08,1.42);
  wall(g,-2.08,1.42,-2.08,-1.94);
  roof(g,-2.16,2.16,-2.005,1.5);
  // The cabinet backs form the end wall, clear of the CIC armor.
  block(g,'slate',0,1.83,head/2,4.32,.66,head);
  block(g,'steel',0,1.46,2.434,3.68,.16,.257);
  block(g,'black',0,1.384,2.434,3.51,.018,.149);
  block(g,'lamp',0,1.424,2.302,3.36,.054,.012);
  for (const s of sides) {
    handsetRack(g,s*.532,1.486,1.725,-1);
    block(g,'oxide',s*1.418,1.37,2.434,.553,.011,.059);
    block(g,'steel',s*.964,1.83,head+.012,1.864,.539,.026);
    for (let i=-2;i<=2;i++) block(g,'black',s*.964,1.83+i*.079,head+.026,1.348,.036,.005);
    // Each removable case has a beveled lid, a carrying handle and
    // two captive latches. Keep the handholds clear at both corners.
    for (const [x,z,width] of [[.532,.69,1.04],[1.455,.69,.73],[1.455,1.725,.73]]) {
      const u = s*x;
      block(g,'black',u,1.494,z,width,.038,1.005);
      const lid = loft(g,'plate',[
        [0,0,0,width/2-.016,.476,.061],[.062,0,0,width/2-.048,.444,.051],
      ]);
      lid.position.set(u,1.484,z);
      lid.rotation.x = Math.PI/2;
      block(g,'oxide',u,1.417,z+.244,width-.096,.014,.082);
      block(g,'cream',u,1.408,z+.244,.206,.006,.032);
      block(g,'black',u,1.413,z,.506,.023,.17);
      for (const t of sides) {
        block(g,'steel',u+t*.18,1.373,z,.04,.066,.066);
        block(g,'edge',u+t*.204,1.403,z-.344,.089,.04,.117);
      }
      drum(g,'edge',u,1.351,z,.018,.36,8).rotateY(Math.PI/2);
    }
  }
}

function crossPassage(g) {
  const { inner, end, head:height } = sideLobby;
  // Meet the pressure wall at 19.68 m including the end of the wall plate.
  // Only the outboard landings need extra height above the door heads.
  roof(g,-inner,inner,-4.91,-2.005);
  roof(g,-19.68,-inner,-4.91,end+.08,height);
  roof(g,inner,19.68,-4.91,end+.08,height);
  for (const s of sides) {
    // Reverse the port walls so the handholds face the passage.
    const run = (ax,ay,bx,by,h=height) => s<0
      ? wall(g,-bx,by,-ax,ay,h) : wall(g,ax,ay,bx,by,h);
    // Stagger the three openings so the two protected approaches and
    // the turn into either lift still have a continuous handhold.
    if (s<0) run(inner,-1.94,10.56,-1.94,head);
    else {
      run(inner,-1.94,11.5,-1.94,head);
      run(9.3,-1.94,7.85,-1.94,head);
      hatch(g,10.4,-1.94,-1,-2.122);
    }
    run(2.18,-4.83,11.7,-4.83,head);
    run(13.9,-4.83,inner,-4.83,head);
    hatch(g,s*12.8,-4.83,1,-4.648);
    run(inner,-4.83,19.6,-4.83);
    run(inner,end,inner,-1.94);
    run(19.6,end,inner,end);
    block(g,'slate',s*inner,-3.385,(head+height)/2,.16,2.89,height-head);
  }
}

// Communications and damage control share an L-shaped watch room.
// The rack at the back is accessible without opening the CIC armor.
function watchAnnex(g) {
  const {inner,end,head:height} = sideLobby;
  const back = 9.24;
  wall(g,7.85,14.48,7.85,7.2,height);
  wall(g,19.6,back,inner,back,height);
  wall(g,inner,back,inner,14.48,height);
  for (const [x,y,w,d] of [[7.85,2.63,.16,9.14],[11.605,-1.94,7.51,.16]]) {
    block(g,'slate',x,y,(height+head)/2,w,d,height-head);
  }
  roof(g,7.77,inner,-2.005,14.56,height);
  roof(g,inner,19.68,end+.08,back+.08,height);
}

export function commandPassages(g) {
  // Both CIC hatches meet short pressure collars. The port collar leads
  // straight to flight control. The starboard one meets the cross passage.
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
  wall(g,7.85,-1.94,7.85,7.2);
  wall(g,5.19,5.2,5.19,-1.94);
  roof(g,5.11,7.93,-2.005,7.28);

  // Keep the service space behind the capsule isolated from the passage.
  wall(g,5.19,-1.94,2.08,-1.94);
  wall(g,-2.08,-1.94,-7.9,-1.94);
  wall(g,-7.9,-1.94,-7.9,-.57);
  wall(g,-10.56,-.57,-10.56,-1.94);
  hatch(g,-9.23,-.57,-1,-.812);
  hatch(g,6.52,-1.94,-1,-2.084);
  roof(g,-10.64,-7.82,-2.005,-.57);
  crossPassage(g);
  readyBay(g);
  watchAnnex(g);

  // Keep the CIC pressure hatch, then open out to the full width of the
  // Marine hall. The overhead clears the sign above the 3.1 m gate.
  wall(g,-2.18,-4.83,-2.18,-14.48,boardingHead);
  wall(g,2.18,-14.48,2.18,-4.83,boardingHead);
  for (const s of sides) {
    block(g,'slate',s*1.68,-4.83,1.18,1.16,.162,2.36);
  }
  block(g,'slate',0,-4.83,(boardingHead+2.36)/2,4.36,.162,boardingHead-2.36);
  // Trace the turns into each access corridor.
  for (const s of sides) {
    const y = -3.43+s*.67, turn = 17-s*.67;
    block(g,'edge',0,y,.016,2*turn,.044,.008);
    for (const side of sides) {
      block(g,'edge',side*turn,(y+s*.67)/2,.016,.044,3.43,.008);
      block(g,'edge',side*(turn+19.45)/2,s*.67,.016,19.45-turn,.044,.008);
    }
    for (const [x,end] of [[-9.23,-.57],[6.52,6.2],[10.4,7.78]]) {
      block(g,'edge',x+s*.67,(end-2.77)/2,.016,.044,end+2.77,.008);
    }
    for (const side of sides) {
      block(g,'edge',side*12.8+s*.67,-6.5,.016,.044,4.8,.008);
    }
    block(g,'edge',13.235,6.4+s*.67,.016,4.33,.044,.008);
    // Flare from the boarding hatch to meet the two oxide lines in the hall.
    const turnY = -7.3, wallY = -14.57;
    const dx = s*(1.45-.75), dy = -5.06-turnY;
    block(g,'oxide',s*1.1,turnY+dy/2,.009,.098,Math.hypot(dx,dy),.006,Math.atan2(dx,dy));
    block(g,'oxide',s*1.45,(turnY+wallY)/2,.009,.098,turnY-wallY,.006);
  }
  boardingChevrons(g,0);
  hatch(g,0,-4.83,1,-4.648);
  roof(g,-2.26,2.26,-14.55,-4.75,boardingHead);
}
