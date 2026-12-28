import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { landingRamp, landingStations, rampLatch } from './dropshipHull.mjs';
import { shell, strip } from './panels.mjs';
import { hullScale } from './scale.mjs';

const sides = [-1,1];
const stopLamp = material('hot').clone();
stopLamp.name = 'Fork stop lights';
stopLamp.color.setHex(0xc31c12);
stopLamp.emissive.setHex(0xe30e05);

// In this frame +Z points out into space. The Chariot's closed ramp slopes
// the other way, rising from its low hinge towards the carrier. The gasket
// lands on the exposed steel around the recessed panels, 16 cm off the tread.
function boardingSleeve(g, stern) {
  const rise = rampLatch.y - landingRamp.y;
  const run = rampLatch.z - landingRamp.z;
  const face = y => stern - landingRamp.z -
    ((y-landingRamp.y)*run + .16*Math.hypot(run,rise)) / rise;
  const top = -.075, floor = -2.545;
  const section = (w,low,high,c,depth) => [
    [-w+c,low],[w-c,low],[w,low+c],[w,high-c],
    [w-c,high],[-w+c,high],[-w,high-c],[-w,low+c],
  ].map(([x,y]) => [x,y,depth(y)]);

  // Transition from the carrier's round pressure lock to a wide, raked
  // opening. Both ends are hollow. The ramp itself is the pressure door.
  const flange = section(1.82,-1.82,1.82,.91,()=>.76);
  const shape = new Shape(flange.map(([x,y]) => new Vector2(x,y)));
  shape.holes.push(new Path().absarc(0,0,1.58,0,Math.PI*2,true));
  g.add(new Mesh(new ExtrudeGeometry(shape,{depth:.8,bevelEnabled:false}),material('steel')));
  const knee = section(2.19,-2.41,top,.26,()=>2.81);
  const rim = section(2.2,floor,top,.12,y=>face(y)-.24);
  shell(g,[flange,knee,rim],Array(8).fill('steel'),.12);

  // Four continuous sealing strips keep the boarding path open. The
  // narrower top and bottom strips clear the raised cladding on the door.
  const seal = (a,b,lo,hi) => strip(g,'black',
    [a,lo,face(lo)],[b,lo,face(lo)],[b,hi,face(hi)],[a,hi,face(hi)],[0,0,.3]);
  seal(-2.2,2.2,floor,floor+.035);
  seal(-2.2,2.2,top-.08,top);
  for (const s of sides) {
    seal(s*2.15-.05,s*2.15+.05,floor+.035,top-.08);
    block(g,'oxide',s*2.2,-1.16,2.59,.16,1.67,.42);
    block(g,'lamp',s*2.045,-1.16,2.83,.05,1.27,.11);
    block(g,'plate',s*2.24,-1.16,2.06,.48,1.43,.68);
    for (const y of [-1.68,-.64]) drum(g,'edge',s*2.35,y,2.51,.105,.24,10);
  }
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
  boardingSleeve(gear, stern);
  for (const s of sides) fork(gear,s,lip);
}
