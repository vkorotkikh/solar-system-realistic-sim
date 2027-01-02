import { Mesh, PlaneGeometry } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { marineHall as hall } from './marineHallLayout.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1,1];
export const lockerY = n => -16.68-n*1.425;
const sheet = new PlaneGeometry();
export function marking(g, finish, x, y, z, w, d, angle = 0) {
  const strip = new Mesh(sheet,material(finish));
  strip.position.set(x,y,z);
  strip.rotation.z = angle;
  strip.scale.set(w,d,1);
  strip.userData.walkSurface = true;
  g.add(strip);
  return strip;
}

// The cargo hatch has the same opening in the lower stores roof and
// the embarkation slab. The four surrounding plates bear on the shaft.
export const lift = { x:4.12, y:-19.86, width:3.4, depth:2.2 };
export function liftSlab(g,s,inner,outer,front,end,top,thickness) {
  const a = lift.y+lift.depth/2, b = lift.y-lift.depth/2;
  const panel = (x0,x1,y0,y1) => {
    if (x1>x0) block(g,'steel',s*(x0+x1)/2,(y0+y1)/2,top-thickness/2,x1-x0,y1-y0,thickness);
  };
  panel(inner,outer,a,front);
  panel(inner,outer,end,b);
  panel(inner,lift.x-lift.width/2,b,a);
  panel(lift.x+lift.width/2,outer,b,a);
}

// Each pressure deck continues through a single full-beam hall. The
// wider inboard slab wraps around two flush lift lids, then narrows
// between the launch saddles to clear their jacks and the Chariot nose.
export function hallShell(g,floor,index) {
  const { innerY, outerY, dockY, half, apronHalf, wall, slab, apronTop, dockHalf, dockHead } = hall;
  const wing = half+wall, apron = apronHalf+wall;
  const roof = floor===layout.bridgeDeck ? layout.lifeSupportDeck-floor-slab : apronTop;
  const span = innerY-outerY, mid = (innerY+outerY)/2;
  const depth = outerY-dockY, center = (outerY+dockY)/2;
  // One unbroken tread along the centre, including the apron threshold.
  const lane = lift.x-lift.width/2;
  block(g,'steel',0,(innerY+dockY)/2,floor-slab/2,2*lane,innerY-dockY,slab);
  for (const s of sides) {
    liftSlab(g,s,lane,wing,innerY,outerY,floor,slab);
    block(g,'steel',s*(lane+apron)/2,center,floor-slab/2,apron-lane,depth,slab);
    block(g,'plate',s*(half+wall/2),mid,floor+(roof-wall)/2,wall,span,roof-wall);
    block(g,'slate',s*(wing+apron)/2,outerY-wall/2,floor+(roof-slab)/2,wing-apron,wall,roof+slab);
    block(g,'plate',s*(apronHalf+wall/2),center,floor+(apronTop-wall)/2,wall,depth,apronTop-wall);
    block(g,'steel',s*(apronHalf+dockHalf)/2,dockY+wall/2,floor+dockHead/2,
      apronHalf-dockHalf,wall,dockHead);
  }
  if (roof > apronTop) block(g,'slate',0,outerY-wall/2,floor+(apronTop+roof)/2,
    2*apron,wall,roof-apronTop);
  block(g,'steel',0,dockY+wall/2,floor+(dockHead+apronTop-wall)/2,
    2*apronHalf,wall,apronTop-wall-dockHead);

  beam(g,0,mid,floor+roof-wall/2,2*wing,span,wall);
  beam(g,0,center,floor+apronTop-wall/2,2*apron,depth,wall);
  for (const s of sides) {
    lighting(g,s,floor,roof);
    apronWall(g,s,floor);
    landing(g,s,floor,roof);
    dockFrame(g,s,floor);
    if (roof > apronTop) highReturn(g,s,floor);
    crossAisle(g,s,floor);
    callStation(g,s,floor);
    berthNumber(g,s*4.857,-23.79,floor,index);
    stationSigns(g,s,floor,index);
    bench(g,s,floor);
    marking(g,'oxide',s*1.45,(innerY+dockY)/2,floor+.009,.098,innerY-dockY);
    for (const y of [-16.35,-16.9,-21.4,-21.95,-26.45,-27]) {
      marking(g,'cream',s*.135,y,floor+.012,.401,.091,s*.793);
    }
  }
}

// Deck plans lift the roof and light tracks as two batched finishes.
// Their solids still limit free-fall travel under the lower apron roof.
const cover = material('slate').clone(), lamp = material('lamp').clone();
cover.name = 'Hall overhead';
lamp.name = 'Hall lighting';
function beam(g,x,y,z,w,d,h) {
  block(g,'slate',x,y,z,w,d,h).material = cover;
}

function light(g,x,y,z,w,d) {
  const lens = marking(g,'lamp',x,y,z,w,d);
  lens.rotation.x = Math.PI;
  lens.material = lamp;
}

function lighting(g,s,floor,roof) {
  const { innerY, outerY, dockY, apronTop, wall } = hall;
  const head = floor+roof-wall, apron = floor+apronTop-wall;
  // Recess replaceable diffuser lengths between two projecting guards.
  function channel(x,y,top,length) {
    beam(g,s*x,y,top-.108,.49,length,.216);
    for (const t of sides) beam(g,s*x+t*.177,y,top-.246,.066,length,.06);
    const n = Math.round(length/1.7), span = length/n;
    for (let i=0;i<n;i++) {
      light(g,s*x,y+(i+.5-n/2)*span,top-.222,.225,span-.15);
    }
  }
  const ribs = [-16.8,-20,-23.2], back = dockY+wall;
  for (const x of [5,11.1]) channel(x,(innerY+outerY)/2,head,innerY-outerY);
  channel(4.55,(outerY+back)/2,apron,outerY-back);
  for (const y of ribs) {
    beam(g,s*8.91,y,head-.069,17.78,.24,.138);
    beam(g,s*.986,y,head-.174,1.882,.215,.072);
    light(g,s*.986,y,head-.216,1.71,.096);
  }

  // Paired service mains feed the ramp. Their collars bridge the ribs
  // above the lane, with a separate run under the lower D09 deckhead.
  function mains(top,a,b,brackets) {
    for (const x of [2.31,2.49]) {
      const pipe = drum(g,'slate',s*x,(a+b)/2,top-.186,.074,a-b,8,.074,true);
      pipe.rotation.x = Math.PI/2;
      pipe.material = cover;
    }
    for (const y of brackets) beam(g,s*2.4,y,top-.147,.435,.154,.294);
  }
  mains(head,innerY,outerY,ribs);
  mains(apron,outerY,back,[outerY,-27.62]);
}

// D09 draws return air high on the wall. The grilles follow the
// step from the high training ceiling down to the standard ramp deck.
function highReturn(g,s,floor) {
  const x = s*4.94, z = floor+5.197;
  block(g,'steel',x,-24.832,z,4.889,.336,1.839);
  block(g,'black',x,-24.651,z,4.633,.059,1.556);
  for (let i=-3;i<=3;i++) {
    block(g,'plate',x,-24.536,z+i*.204,4.55,.214,.079).rotation.x = -.341;
  }
  for (const t of sides) {
    block(g,'edge',x+t*1.366,-24.499,z,.08,.303,1.551);
    block(g,'steel',x+t*2.61,-24.802,z,.179,.396,2.715);
    block(g,'oxide',x+t*2.61,-24.586,z,.089,.061,1.871);
  }
}

// The ramp narrows between two removable service trunks. Their
// recessed rail sockets keep a passing sling from catching on an end.
function apronWall(g,s,floor) {
  const { apronHalf, outerY, dockY, wall, apronTop } = hall;
  const length = outerY-dockY-wall, mid = outerY-length/2;
  const wallX = apronHalf-.088, h = apronTop-wall;
  const face = (finish,y,u,w,d,depth=.006) => {
    marking(g,finish,s*(wallX-depth),y,floor+u,d,w).rotation.y = -s*Math.PI/2;
  };
  block(g,'slate',s*(wallX+.044),mid,floor+h/2,.088,length,h);
  for (const v of [-1,0,1]) {
    const y = mid+v*1.27;
    face('plate',y,1.56,1.225,2.31);
    // Short louvres at the foot of each panel and a glove latch.
    for (let j=0;j<4;j++) face('black',y,.52+j*.067,.784,.04,.011);
    face('black',y+.451,1.34,.088,.226,.011);
    face('oxide',y+.451,1.34,.043,.121,.015);
    face('lamp',y,2.846,1.081,.049);
  }
  const rail = s*(apronHalf-.247);
  drum(g,'edge',rail,mid,floor+1.061,.029,3.504,8,.029,true).rotation.x = Math.PI/2;
  for (const t of sides) {
    const y = mid+t*1.717;
    block(g,'steel',s*(apronHalf-.209),y,floor+1.061,.263,.1,.142);
    block(g,'plate',s*(apronHalf-.482),y,floor+h-.448,.251,.163,1.026).rotation.y = -s*.681;
  }
  block(g,'oxide',s*(apronHalf-.158),mid,floor+.219,.155,length,.118);
}

// The inboard jambs leave both retracting leaves and the sign clear.
function landing(g,s,floor,roof) {
  const { innerY, gateHalf, gateJamb, wall } = hall;
  const x = s*(gateHalf+gateJamb+.206);
  block(g,'slate',x,innerY-.133,floor+1.71,.412,.266,3.42);
  block(g,'steel',x,innerY-.298,floor+1.716,.31,.092,3.269);
  for (const h of [.31,2.67]) {
    marking(g,'oxide',x,innerY-.348,floor+h,.272,.179).rotation.x = Math.PI/2;
  }
  drum(g,'edge',x,innerY-.479,floor+1.452,.031,1.551,8,.031,true);
  for (const t of sides) {
    block(g,'plate',x,innerY-.415,floor+1.452+t*.776,.147,.203,.098);
  }
  block(g,'slate',s*6.868,innerY-.115,floor+(roof-wall)/2,.316,.23,roof-wall);
  block(g,'steel',s*6.868,innerY-.5,floor+roof-wall-.569,.218,.215,1.245).rotation.x = .57;
}

function dockFrame(g,s,floor) {
  const { dockY, dockHalf, dockHead } = hall;
  // Expose the recessed status glass and seal dogs on the ramp jambs.
  // The leaves retract behind the landing bulkhead when docked.
  const jamb = s*(dockHalf+.19);
  block(g,'slate',jamb,dockY+.324,floor+1.35,.38,.26,2.7);
  block(g,'edge',s*(dockHalf+.05),dockY+.464,floor+1.315,.076,.046,2.55);
  block(g,'oxide',jamb,dockY+.459,floor+1.31,.148,.033,2.46);
  for (const h of [.325,1.167,2.24]) {
    block(g,'black',jamb,dockY+.482,floor+h,.203,.04,.224);
    block(g,'edge',jamb,dockY+.526,floor+h,.162,.092,.074);
  }
  block(g,'lamp',s*(dockHalf+.294),dockY+.471,floor+1.59,.029,.059,1.28);
  // Back the dogs with a braced jamb. The angled shoulder sits
  // outside the sliding leaf, with a fixed handhold over the sill.
  const grip = s*(dockHalf+.604);
  block(g,'steel',grip,dockY+.363,floor+1.215,.337,.329,2.43);
  block(g,'steel',s*(dockHalf+.468),dockY+.363,floor+2.771,.337,.329,.964).rotation.y = -s*.322;
  block(g,'plate',grip,dockY+.563,floor+.343,.379,.218,.686);
  marking(g,'black',grip,dockY+.531,floor+1.491,.265,1.312).rotation.x = -Math.PI/2;
  drum(g,'edge',grip,dockY+.646,floor+1.495,.034,1.106,8,.034,true);
  for (const t of sides) {
    block(g,'oxide',grip,dockY+.601,floor+1.495+t*.551,.154,.163,.1);
  }
  for (let i=0;i<3;i++) {
    marking(g,'slate',grip,dockY+.678,floor+.269+i*.084,.262,.044).rotation.x = -Math.PI/2;
  }
  if (s>0) {
    block(g,'plate',0,dockY+.303,floor+dockHead+.352,5.3,.207,.704);
    block(g,'black',0,-28.746,floor+2.96,4.68,.132,.5);
    block(g,'lamp',0,-28.708,floor+dockHead+.046,3.76,.07,.04);
  }
  for (let j=0;j<6;j++) {
    marking(g,'oxide',s*(1.73+j*.225),-28.27,floor+.012,.106,.49,s*.49);
  }
}

function crossAisle(g,s,floor) {
  // Break the transverse route markings at both hoist lids.
  for (const t of sides) {
    marking(g,'edge',s*10.165,-20+t*.95,floor+.009,8.47,.059);
    marking(g,'edge',s*1.928,-20+t*.95,floor+.009,.67,.059);
  }
  for (const x of [7,9.42,11.84,14.26]) for (const t of sides) {
    marking(g,'cream',s*x,-20+t*.157,floor+.01,.45,.092,t*s*.785);
  }
  for (let n=0;n<layout.dropshipSeats/2;n++) {
    const y = lockerY(n);
    marking(g,'black',s*15.741,y,floor+.01,.213,.871);
    marking(g,'cream',s*15.741,y,floor+.014,.103,.255);
  }
}

function callStation(g,s,floor) {
  const { innerY } = hall;
  // Call station at the head of the lift, outside the landing envelope.
  const call = s*lift.x;
  block(g,'slate',call,innerY-.168,floor+1.33,1.449,.336,2.66);
  block(g,'plate',call,innerY-.392,floor+1.317,1.258,.142,2.432);
  block(g,'black',call,innerY-.467,floor+1.521,.834,.053,.672);
  marking(g,'black',call,innerY-.47,floor+2.08,.934,.311).rotation.x = Math.PI/2;
  for (let i=0;i<5;i++) {
    marking(g,'slate',call,innerY-.469,floor+.41+i*.084,.821,.046).rotation.x = Math.PI/2;
  }
  for (const t of sides) {
    const key = call+t*.162;
    block(g,'steel',key,innerY-.54,floor+1.483,.253,.137,.237);
    for (const u of sides) marking(g,'ion',key+u*.04,innerY-.61,floor+1.484,.116,.031)
      .rotation.set(Math.PI/2,0,-u*t*.714);
    for (let j=-3;j<=3;j++) {
      marking(g,'oxide',call+j*.389,lift.y+t*.824,floor+.011,.152,.281,.471);
    }
  }
}

function stationSigns(g,s,floor,index) {
  // Raised signs and side task lights identify the two training bays.
  block(g,'slate',s*11.1,-24.818,floor+2.972,6.21,.37,.625);
  block(g,'black',s*11.1,-24.586,floor+2.97,6.06,.072,.48);
  block(g,'lamp',s*11.1,-24.59,floor+2.693,4.87,.128,.034);
  for (let i=0;i<=index;i++) {
    marking(g,'hot',s*(13.984-i*.157),-24.624,floor+3.245,.076,.038).rotation.x = -Math.PI/2;
  }
  // Reinforced plates close the cheeks between the launch guides.
  for (const x of [8.14,11.1,14.06]) {
    block(g,'steel',s*x,-24.85,floor+1.33,.152,.3,2.66);
    block(g,'oxide',s*x,-24.681,floor+1.36,.081,.054,2.33);
  }
}

function bench(g,s,floor) {
  // The apron carries two tip-up team benches clear of the ramp sweep.
  // Reinforced channels retain the hand rails and individual kit bins.
  const y = hall.dockY+hall.wall;
  block(g,'steel',s*5.21,y+.19,floor+.721,4.19,.38,1.442);
  for (const x of [3.21,5.21,7.21]) {
    block(g,'slate',s*x,y+.104,floor+2.454,.189,.208,2.132);
    for (const h of [1.64,2.31]) block(g,'plate',s*x,y+.307,floor+h,.154,.319,.142);
  }
  for (const h of [1.64,2.31]) {
    drum(g,'edge',s*5.21,y+.43,floor+h,.034,4.08,8,.034,true).rotation.y = Math.PI/2;
    for (const t of sides) {
      drum(g,'oxide',s*5.21+t*1.821,y+.43,floor+h,.041,.125,6,.041,true).rotation.y = Math.PI/2;
    }
  }
  block(g,'slate',s*5.21,y+.33,floor+2.58,4.201,.66,.134);
  for (const t of sides) {
    marking(g,'lamp',s*5.21+t*1.017,y+.665,floor+2.57,1.847,.034).rotation.x = -Math.PI/2;
  }
  for (let n=0;n<layout.dropshipSeats/2;n++) {
    const x = s*(3.51+n*.68);
    marking(g,'cream',x,-27.065,floor+.012,.491,.074);
    block(g,'slate',x,-28.296,floor+.412,.634,.62,.154);
    block(g,'edge',x,-28.056,floor+.329,.527,.104,.078);
    // Tapered bolsters leave elbow room. The shoulder straps fasten to
    // the release plate just above the folding seat, clear of its hinge.
    loft(g,'black',[
      [floor+.495,x,-28.484,.299,.093,.046],
      [floor+1.335,x,-28.484,.254,.093,.046],
    ]);
    for (const t of sides) {
      marking(g,'oxide',x+t*.131,-28.386,floor+.923,.057,.71)
        .rotation.set(-Math.PI/2,0,t*.14);
    }
    block(g,'edge',x,-28.37,floor+.633,.199,.049,.117);
    marking(g,'black',x,-28.341,floor+.633,.084,.07).rotation.x = -Math.PI/2;
    block(g,'slate',x,-28.487,floor+1.438,.392,.2,.219);
    // Return grilles below each bin. A short inventory strip and a
    // flush glove catch let the crew find and release each kit.
    block(g,'steel',x,y+.294,floor+2.957,.665,.588,.631);
    const face = (finish,u,h,w,d,offset) => {
      marking(g,finish,x+u,y+offset,floor+h,w,d).rotation.x = -Math.PI/2;
    };
    face('slate',0,1.977,.476,.472,.006);
    for (const h of [1.884,1.967,2.05]) face('black',0,h,.348,.042,.011);
    face('plate',0,2.96,.612,.578,.593);
    face('black',0,2.801,.193,.079,.597);
    face('edge',0,2.813,.148,.028,.601);
    face('cream',-.154,3.121,.195,.049,.597);
    face('oxide',-.031,3.121,.023,.049,.597);
  }
}

// Block numerals read from the lander and in the cutaway. Each one
// identifies the berth independently of the live signs in Walk.
function berthNumber(g,x,y,floor,index) {
  const plate = floor+.012;
  for (const t of sides) {
    marking(g,'oxide',x+t*1.879,y,plate,.085,2.21);
    for (const u of sides) marking(g,'oxide',x+t*1.611,y+u*1.065,plate,.452,.085);
  }
  // Horizontal bars from top to bottom, then the two pairs of uprights.
  const strokes = [
    [0,.915,.89,.191], [0,0,.89,.191], [0,-.915,.89,.191],
    [-.558,.46,.194,.836], [.558,.46,.194,.836],
    [-.558,-.46,.194,.836], [.558,-.46,.194,.836],
  ];
  const digits = ['023456','46','01245','01246'];
  for (const [i,digit] of [0,index+1].entries()) {
    const mid = x+(i ? .835 : -.835);
    for (const key of digits[digit]) {
      const [u,v,w,d] = strokes[key];
      marking(g,'cream',mid+u,y+v,plate,w,d);
    }
  }
}
