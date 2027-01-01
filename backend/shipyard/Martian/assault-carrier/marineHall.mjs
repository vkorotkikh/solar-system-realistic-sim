import { Mesh, PlaneGeometry } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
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
function beam(g,x,y,z,w,d,h,lit = false) {
  block(g,'slate',x,y,z,w,d,h).material = lit ? lamp : cover;
}

function lighting(g,s,floor,roof) {
  const { innerY, outerY, apronTop, wall } = hall;
  const head = floor+roof-wall, apron = floor+apronTop-wall;
  // Three independent lighting circuits run along either side of the lane.
  for (const x of [5,11.1]) {
    beam(g,s*x,(innerY+outerY)/2,head-.123,.49,innerY-outerY,.246);
    beam(g,s*x,-20,head-.26,.245,5.42,.032,true);
    for (const t of sides) beam(g,s*x,-20+t*3.79,head-.26,.245,1.31,.032,true);
  }
  beam(g,s*4.55,-26.5,apron-.123,.49,2.96,.246);
  beam(g,s*4.55,-26.5,apron-.26,.245,2.65,.032,true);
  for (const y of [-16.8,-20,-23.2]) {
    beam(g,s*8.91,y,head-.069,17.78,.24,.138);
    beam(g,s*1.033,y,head-.153,1.81,.105,.03,true);
  }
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
    block(g,'hot',s*(13.984-i*.157),-24.54,floor+3.084,.076,.027,.163);
  }
  // Reinforced plates close the cheeks between the launch guides.
  for (const x of [8.14,11.1,14.06]) {
    block(g,'steel',s*x,-24.85,floor+1.33,.152,.3,2.66);
    block(g,'oxide',s*x,-24.681,floor+1.36,.081,.054,2.33);
  }
}

function bench(g,s,floor) {
  // The apron carries two tip-up team benches clear of the ramp sweep.
  block(g,'steel',s*5.21,-28.76,floor+.721,4.19,.36,1.442);
  for (let n=0;n<layout.dropshipSeats/2;n++) {
    const x = s*(3.51+n*.68);
    marking(g,'cream',x,-27.065,floor+.012,.491,.074);
    block(g,'slate',x,-28.296,floor+.412,.634,.62,.154);
    block(g,'edge',x,-28.056,floor+.329,.527,.104,.078);
    block(g,'black',x,-28.484,floor+.94,.569,.186,.856);
    for (const t of sides) {
      block(g,'oxide',x+t*.139,-28.379,floor+.923,.057,.033,.71).rotation.y = t*.14;
    }
    block(g,'edge',x,-28.351,floor+.633,.167,.041,.117);
  }
  for (const h of [1.64,2.31]) {
    drum(g,'steel',s*5.21,-28.52,floor+h,.057,4.14,8).rotation.y = Math.PI/2;
    for (const x of [3.21,5.21,7.21]) {
      block(g,'plate',s*x,-28.723,floor+h,.164,.447,.162);
    }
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
