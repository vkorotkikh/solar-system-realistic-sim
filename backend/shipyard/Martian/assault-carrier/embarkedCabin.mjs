import { Box3, Group } from 'three';
import { block, drum } from '../battlecruiser-precursor/forms.mjs';
import { berthSternY } from './bay.mjs';
import { aftDoor, flightLanding, landingRamp, marineCell, pressureHull, rampDoor, rampLeafLength } from './dropshipHull.mjs';
import { setHatch } from './companionway.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { chariotFinishes } from './goliath/chariotFinish.mjs';
import { seatPilots } from './landingCrew.mjs';
import { marineHall } from './marineHallLayout.mjs';

// The Chariot's +Z points inboard. Its deck is level with the carrier
// walking surface, so all three berths can share one set of buffers.
const { floor, roof, halfWidth } = marineCell;
const { dockY, dockHalf, dockHead } = marineHall;
const sides = [-1,1];
export const cabinLayout = {
  dockY, sternY:berthSternY, hingeY:berthSternY+landingRamp.z, rampDoorY:berthSternY+rampDoor,
  aftDoorY:berthSternY+aftDoor, aisleY:berthSternY+10, backY:berthSternY+marineCell.aft,
  doorHalf:1.472, aisleHalf:1.81, head:roof-floor,
};

// Lower the real hinge leaf onto the carrier sill. Its telescoping
// ground extension and landing legs stay retracted at the berth.
export function boardingRamp(craft) {
  const ramp = craft.getObjectByName('Boarding ramp');
  ramp.rotation.x = 0;
  const run = rampLeafLength;
  const reach = dockY-cabinLayout.hingeY;
  const sill = reach-run;
  block(ramp,'steel',0,-.08,run+sill/2,2*dockHalf,.16,sill);
  block(ramp,'black',0,.004,run+sill/2,4.1,.008,sill-.04);
  // Seal the chamfered nose against the apron, with two handrails and
  // recessed lights over the pressure door. The toe carries no step.
  block(ramp,'slate',0,dockHead+.052,reach/2,2*dockHalf,.12,reach);
  for (const s of sides) {
    block(ramp,'oxide',s*1.45,.009,run+sill/2,.098,.004,sill);
    block(ramp,'black',s*(dockHalf+.03),dockHead/2,reach/2,.112,dockHead,reach);
    for (let i=0;i<3;i++) {
      const z = (i+.5)*reach/3;
      block(ramp,'steel',s*2.203,1.32,z,.055,2.33,reach/3-.024);
      block(ramp,'plate',s*2.166,1.31,z,.038,2.04,reach/3-.132);
      block(ramp,'oxide',s*2.139,.43,z,.019,.124,reach/3-.142);
      block(ramp,'black',s*1.19,dockHead-.045,z,.224,.092,reach/3-.04);
      block(ramp,'lamp',s*1.19,dockHead-.097,z,.092,.019,reach/3-.18);
    }
    drum(ramp,'edge',s*2.057,1.07,reach/2,.033,reach-.34,10);
    for (const z of [.19,reach/2,reach-.19]) {
      block(ramp,'black',s*2.102,1.07,z,.142,.094,.064);
      block(ramp,'ion',s*2.128,1.94,z,.04,.41,.041);
    }
    for (const z of [reach/4,3*reach/4]) {
      drum(ramp,'black',s*2.057,1.07,z,.037,.67,10);
      for (const t of sides) drum(ramp,'oxide',s*2.057,1.07,z+t*.33,.039,.043,10);
    }
    for (let i=0;i<14;i++) {
      const z = .15+i*(run-.3)/13;
      block(ramp,'oxide',s*1.45,landingRamp.tread+.001,z,.098,.002,.091);
    }
    // Carry the apron arrows through the airlock, pointing into the cabin.
    for (const z of [-.275,.275]) {
      block(craft,'cream',s*.135,floor+.002,(rampDoor+aftDoor)/2+z,.401,.004,.091).rotation.y = -s*.793;
    }
  }
}

// Use the actual furniture envelopes before batching. A single box around
// either door would seal the opening, so split off its jambs and lintel.
function cabinObstacles(craft) {
  const solids = [];
  const { rampDoorY, aftDoorY, backY, doorHalf } = cabinLayout;
  function span(behind,ahead,half,head) {
    const y = (ahead+behind)/2, hy = (ahead-behind)/2;
    for (const s of sides) {
      solids.push({x:s*(halfWidth+half)/2, y, hx:(halfWidth-half)/2, hy, angle:0});
    }
    solids.push({x:0,y,hx:half,hy,angle:0,minZ:head});
  }
  // Stop at the footplate. The first step of the climb moves into the
  // narrow gap between the cases, directly under the hatch.
  solids.push({x:0,y:berthSternY+4.72-.1,hx:halfWidth,hy:.1,angle:0});
  span(backY,aftDoorY,halfWidth-.072,2.42);
  span(aftDoorY,rampDoorY,dockHalf,2.47);
  span(rampDoorY,dockY,2.018,dockHead-.107);
  for (const y of [aftDoorY,rampDoorY]) span(y-.262,y+.262,doorHalf,2.4175);
  const box = new Box3();
  for (const part of craft.children) {
    if (!/^(Marine seat \d+|Goliath clamp|Mission rack|Airlock lining|Descent monitor)$/.test(part.name)) continue;
    const { min,max } = box.setFromObject(part,true);
    solids.push({
      x:-(min.x+max.x)/2, y:berthSternY+(min.z+max.z)/2,
      hx:(max.x-min.x)/2, hy:(max.z-min.z)/2, angle:0, minZ:min.y-floor,
    });
  }
  // End the cabin solids at the interdeck slab. Upstairs the side liners,
  // open shaft and seated pilots define a separate walkable rectangle.
  const { aft, forward, halfWidth:half, floor:minZ } = flightLanding;
  const walls = solids.map(o => ({...o,maxZ:minZ}));
  for (const side of sides) {
    walls.push({x:side*(half+.1),y:berthSternY+(aft+forward)/2,hx:.1,hy:(forward-aft)/2,angle:0,minZ});
    walls.push({x:0,y:berthSternY+(side<0 ? aft-.1 : forward+.1),hx:half+.2,hy:.1,angle:0,minZ});
  }
  return walls;
}

export function embarkedCabin() {
  const craft = pressureHull();
  boardingRamp(craft);
  const leaves = [new Group(), new Group()];
  dropshipInterior(craft,true,false,leaves,{stowed:true});
  seatPilots(craft);
  const obstacles = cabinObstacles(craft);
  const {bake,bakeCabin} = chariotFinishes();
  bakeCabin(craft);
  for (const leaf of leaves) {
    leaf.name = 'Pressure hatch leaf';
    bake(leaf,false);
    craft.add(leaf);
  }
  craft.rotation.set(Math.PI/2,Math.PI,0);
  craft.position.set(0,berthSternY,-floor);
  const root = new Group();
  root.name = 'Chariot · Marine cabin';
  root.add(craft);
  return {root,obstacles, moveHatch:progress => setHatch(leaves,progress)};
}

export function disposeCabin(root) {
  const resources = new Set();
  root.traverse(part => {
    if (!part.isMesh) return;
    if (part.isInstancedMesh) resources.add(part);
    resources.add(part.geometry);
    resources.add(part.material);
    for (const map of Object.values(part.material)) if (map?.isTexture) resources.add(map);
  });
  for (const resource of resources) resource.dispose();
}
