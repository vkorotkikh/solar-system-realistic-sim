import { Group } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { landingRamp, landingStations, rampLatch } from './dropshipHull.mjs';
import { marineHall } from './marineHallLayout.mjs';
import { shell, strip } from './panels.mjs';
import { keel } from './section.mjs';
import { hullScale } from './scale.mjs';

const sides = [-1,1];
const stopLamp = material('hot').clone();
stopLamp.name = 'Fork stop lights';
stopLamp.color.setHex(0xc31c12);
stopLamp.emissive.setHex(0xe30e05);

// The apron projects through the keel. Wrap its four outer faces and
// split the armored end plate around the level doorway in the hall wall.
function apronArmor(g) {
  const { apronHalf, wall, dockHalf, dockHead, dockY, slab, apronTop } = marineHall;
  const reach = keel.y*hullScale - dockY;
  const half = apronHalf + wall;
  const floor = landingRamp.y;
  const sill = floor - slab, crown = floor + apronTop;
  const thickness = .16;
  const edge = half + thickness, low = sill - thickness, high = crown + thickness;
  const ring = z => [[-edge,low,z],[edge,low,z],[edge,high,z],[-edge,high,z]];
  shell(g,[ring(.92*hullScale),ring(reach)],Array(4).fill('steel'),thickness);
  const mid = reach + thickness/2;
  block(g,'slate',0,(floor+low)/2,mid,2*edge,floor-low,thickness);
  block(g,'slate',0,(floor+dockHead+high)/2,mid,2*edge,high-floor-dockHead,thickness);
  for (const s of sides) {
    block(g,'plate',s*(edge+dockHalf)/2,floor+dockHead/2,mid,edge-dockHalf,dockHead,thickness);
    // Lock indicators and recessed dog drives fit behind the nose lamps.
    block(g,'black',s*2.71,-1.25,reach+.18,.68,2.16,.04);
    block(g,'oxide',s*2.71,-1.25,reach+.21,.48,1.87,.035);
    block(g,'lamp',s*2.71,-1.25,reach+.23,.055,.86,.02);
    for (const y of [-1.98,-.52]) drum(g,'edge',s*2.71,y,reach+.24,.128,.03,10);
  }
  return reach + thickness;
}

// In this frame +Z points out into space. The Chariot's closed ramp slopes
// the other way, rising from its low hinge towards the carrier. The gasket
// lands on the exposed steel around the recessed panels, 16 cm off the tread.
function rampSeal(g, stern, reach) {
  const rise = rampLatch.y - landingRamp.y;
  const run = rampLatch.z - landingRamp.z;
  const face = y => stern - landingRamp.z -
    ((y-landingRamp.y)*run + .16*Math.hypot(run,rise)) / rise;
  const top = rampLatch.y - .1, floor = landingRamp.y, skin = .045;
  // The sill is level with the hinge. The raked gasket retracts against
  // the jambs as the door opens onto the apron.
  const frame = (w,h,depth) => [
    [-w,floor-skin],[w,floor-skin],[w,h],[-w,h],
  ].map(([x,y]) => [x,y,depth(y)]);
  const jamb = frame(marineHall.dockHalf+skin,floor+marineHall.dockHead+skin,()=>reach);
  const rim = frame(2.2,top,y=>face(y)-.24);
  shell(g,[jamb,rim],Array(4).fill('steel'),skin);

  // Four continuous sealing strips keep the boarding path open. The
  // narrower top and bottom strips clear the raised cladding on the door.
  const seal = (a,b,lo,hi) => strip(g,'black',
    [a,lo,face(lo)],[b,lo,face(lo)],[b,hi,face(hi)],[a,hi,face(hi)],[0,0,.3]);
  seal(-2.2,2.2,floor,floor+.07);
  seal(-2.2,2.2,top-skin,top);
  for (const s of sides) seal(s*2.15-.05,s*2.15+.05,floor+.07,top-skin);
}

// Two slim guide forks seat below the rear skids. All parts stay with
// the ship, including the exposed actuator rods and the red tip lamps.
function fork(g, side, lip) {
  const arm = new Group();
  arm.position.set(side*landingStations[0][2],-4.63,lip);
  g.add(arm);
  const end = 19.8*hullScale-lip;
  // Load-bearing knee bolted to the transverse beam at the mouth.
  loft(arm,'slate',[
    [-1.22,0,-1.65,1.36,1.83,.27],[-.26,0,-1.65,1.36,1.88,.26],
    [1.71,0,-.29,1.13,.61,.19],
  ]);
  block(arm,'steel',0,-1.55,.05,1.92,2.41,.4);
  loft(arm,'plate',[
    [-.48,0,0,1.21,.37,.16],[1.84,0,0,1.21,.37,.16],
    [end-.76,0,0,1.08,.29,.12],[end-.13,0,0,.93,.23,.1],
  ]);
  block(arm,'black',0,.34,5.7,1.83,.13,9.69);
  for (const s of sides) {
    const x = s*.71;
    drum(arm,'steel',x,.518,1.18,.24,2.23,12);
    drum(arm,'oxide',x,.518,2.21,.25,.29,12);
    drum(arm,'edge',x,.518,(end+1.44)/2,.139,end-2.02,12);
    for (const z of [5.6,end-.87]) {
      block(arm,'steel',x,.526,z,.49,.44,.64);
      block(arm,'edge',x,.751,z,.36,.064,.47);
    }
    drum(arm,'steel',s*1.36,-2.65,-.65,.56,.26,16).rotation.y = Math.PI/2;
    drum(arm,'edge',s*1.53,-2.65,-.65,.32,.12,12).rotation.y = Math.PI/2;

    // Hydraulic returns run along the exposed lower edges of the fork.
    drum(arm,'edge',s*.91,-.476,(end+1)/2,.107,end-2,12);
    for (const z of [1.65,5.6,end-1.06]) {
      block(arm,'steel',s*.91,-.4,z,.38,.55,.49);
      block(arm,'oxide',s*.91,-.68,z,.33,.042,.19);
    }
  }
  block(arm,'slate',0,-.323,5.98,1.43,.13,8.18);
  for (let i=0;i<5;i++) block(arm,'steel',0,-.401,2.61+i*1.57,1.17,.066,1.39);
  block(arm,'steel',0,.01,end-.54,2.12,.73,.79);
  block(arm,'black',0,0,end-.135,1.79,.49,.14);
  block(arm,'hot',0,0,end-.05,1.28,.26,.1).material = stopLamp;
  block(arm,'hot',0,-.37,end-.44,1.28,.067,.15).material = stopLamp;
}

export function dockingGear(dock, stern, lip) {
  // Match the unscaled Chariot and the deck passages in physical metres.
  const gear = new Group();
  gear.scale.setScalar(1/hullScale);
  dock.add(gear);
  const reach = apronArmor(gear);
  rampSeal(gear, stern, reach);
  for (const s of sides) fork(gear,s,lip);
}
