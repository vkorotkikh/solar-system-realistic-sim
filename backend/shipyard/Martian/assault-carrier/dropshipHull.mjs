import { ExtrudeGeometry, Group, Mesh, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { sideArmor, landingStations } from './skiffArmor.mjs';
import { sensorHouse } from './skiffTower.mjs';
import { addSkiffFittings, remotePadRadius } from './skiffFittings.mjs';
export { towerAngle } from './skiffTower.mjs';
export { landingStations };
import { addSkiffPDC } from './skiffPDC.mjs';
import layout from './layout.json' with { type: 'json' };

const length = layout.dropshipLengthM;
export const touchdownY = -4.94;
// Keep the forward bulkhead and the ramp hinge fixed at the docking collar.
// Airlock length is measured between pressure door centre planes.
export const lockLength = 3.5, rampDoor = length-3.35, aftDoor = rampDoor-lockLength;
// Inside faces in skiff coordinates. The lower compartment steps back in
// for the ladder bay and docking collar. The upper shell stays straight.
export const marineCell = { halfWidth:3, aft:4.6, forward:aftDoor-.19, floor:-2.58, roof:.03 };
export const flightCell = { halfWidth:2.36, aft:2.8, forward:8.72, floor:.25, roof:2.65 };
// Between the rail ends and the pilot cradles. Leave room for the sloping
// light brackets at the sides and the trays hanging under the deckhead.
export const flightLanding = {
  aft:4.8, forward:6.9, halfWidth:flightCell.halfWidth-.42,
  floor:flightCell.floor-marineCell.floor, ceiling:flightCell.roof-marineCell.floor-.14,
};

export const landingRamp = { y:marineCell.floor, z:length-3.05, run:4.25, drop:2.23, tread:.024 };
const sides = [-1,1];
export const rampLatch = { y:.03, z:length-1.43 };
export const rampLeafLength = Math.hypot(rampLatch.y-landingRamp.y,rampLatch.z-landingRamp.z);

// Draw a profile in the same Z/Y coordinates as the production side section.
// Extruding separate sill, roof and side plates keeps both cabins hollow.
function profile(g, finish, x, width, points) {
  const outline = new Shape(points.map(([z,y]) => new Vector2(z,y)));
  const geometry = new ExtrudeGeometry(outline,{depth:width,bevelEnabled:false});
  const part = new Mesh(geometry.rotateY(-Math.PI/2),material(finish));
  part.position.x = x + width/2;
  g.add(part);
}

function vertical(g, finish, x, y, z, radius, height, top = radius) {
  return drum(g,finish,x,y,z,radius,height,16,top).rotateX(-Math.PI/2);
}

// The ramp docks inboard. A solid, chamfered engine bulkhead with a
// recessed red position light faces out between the departure nozzles.
function stern(g) {
  loft(g,'slate',[
    [.14,0,.38,2.59,1.12,.39],[1.75,0,-.73,3.04,2.23,.46],
    [2.32,0,-.16,3.03,2.87,.42],[2.8,0,-.235,2.98,2.895,.39],
  ]);
  loft(g,'steel',[
    [.09,0,.4,2.3,1.025,.34],[.19,0,.4,2.44,1.085,.36],
  ]);
  loft(g,'black',[
    [.047,0,0,.72,.29,.115],[.215,0,0,.93,.406,.16],
  ]);
  const light = block(g,'hot',0,0,.03,1.08,.226,.06);
  light.name = 'Stern signal';
  light.material = light.material.clone();
  light.material.name = 'Chariot red';
  light.material.color.setHex(0xbe0d08);
  light.material.emissive.setHex(0xff0b04);
  for (const s of sides) {
    // Flank radiator fins and a recessed service cover on the aft bevel.
    block(g,'black',s*1.54,.42,.088,1.06,1.34,.067);
    for (let i=0;i<7;i++) block(g,'steel',s*1.54,-.07+i*.154,.052,.88,.078,.045);
    // The exhaust apertures are outboard of these maintenance latches.
    block(g,'plate',s*2.76,.31,.147,.86,.98,.082);
    for (const t of sides) block(g,'black',s*2.76,.31+t*.31,.093,.66,.065,.039);
  }
}

function cabin(parent) {
  stern(parent);
  const g = new Group();
  g.name = 'Chariot pressure hull';
  parent.add(g);
  block(g,'steel',0,-1.415,3.2,5.84,3.33,.8);
  const {halfWidth, aft, forward, floor, roof} = marineCell;
  const outer = halfWidth + .32;
  const upper = flightCell;
  for (const [from,to,edge] of [[3.6,aft,2.9],[aft,forward,outer],[forward,landingRamp.z,2.9]]) {
    block(g,'steel',0,floor-.25,(from+to)/2,2*edge,.5,to-from);
  }
  // The companionway adds the interdeck slab and its ladder aperture.
  // The rest of the roof steps down above the ramp.
  profile(g,'slate',0,5.8,[
    [upper.forward,roof],[upper.forward,2.71],[12.37,2.71],[12.94,2.08],[15.87,1.89],[18.82,1.51],
    [20.46,1.51],[21.08,.84],[21.08,.03],
  ]);
  for (const s of sides) {
    // Reclaim 210 mm per side inside the same 5.86 m outer shell.
    block(g,'plate',s*(upper.halfWidth+2.93)/2,(upper.floor+upper.roof)/2,(upper.aft+upper.forward)/2,
      2.93-upper.halfWidth,upper.roof-upper.floor,upper.forward-upper.aft);
    const hinge = [landingRamp.z,landingRamp.y];
    const latch = [rampLatch.z,rampLatch.y];
    // The ladder bay keeps the original width beside the aft lift engines.
    block(g,'plate',s*2.59,(floor+roof)/2,(3.6+aft)/2,.68,roof-floor,aft-3.6);
    block(g,'plate',s*(upper.halfWidth+2.93)/2,(roof+upper.floor)/2,(3.6+aft)/2,
      2.93-upper.halfWidth,upper.floor-roof,aft-3.6);
    profile(g,'plate',s*2.59,.68,[[forward,floor],[forward,roof],latch,hinge]);
    block(g,'plate',s*(halfWidth+.16),(floor+roof)/2,(aft+forward)/2,.32,roof-floor,forward-aft);
    // Return each wall to its narrower neighbor and extend the roof on
    // either side of the cockpit slab, leaving its ladder hatch intact.
    for (const z of [aft-.07,forward+.07]) {
      block(g,'steel',s*(2.25+outer)/2,(floor+roof)/2,z,outer-2.25,roof-floor,.14);
    }
    for (const [from,to,edge] of [[aft,upper.forward,upper.halfWidth],[upper.forward,forward,2.9]]) {
      block(g,'slate',s*(edge+outer)/2,(roof+upper.floor)/2,(from+to)/2,outer-edge,upper.floor-roof,to-from);
    }
    profile(g,'slate',s*2.46,.42,[
      hinge,latch,[21.08,.03],[21.08,-.26],[19.42,-2.72],[landingRamp.z,-2.72],
    ]);
    profile(g,'oxide',s*2.258,.038,[
      [19.27,-2.36],[20.64,-.18],[20.81,-.18],[19.44,-2.36],
    ]);
    block(g,'black',s*3.53,.12,21.85,1.29,1.18,.065);
    block(g,'steel',s*3.53,.12,21.91,1.15,.78,.042);
    for (const d of sides) {
      drum(g,'black',s*3.53+d*.236,.18,21.98,.22,.035,12);
      drum(g,d===-s?'lamp':'hot',s*3.53+d*.236,.18,length-.011,.149,.022,12);
    }
    for (let i=0; i<4; i++) block(g,'steel',s*3.53,-.37-i*.08,21.92,1.08,.036,.045);
  }
  loft(g,'plate',[
    [17,0,.89,2.89,.65,.24],[20.37,0,.89,2.89,.65,.24],
    [21.11,0,.51,2.86,.47,.19],
  ]);
  block(g,'black',0,.48,21.125,4.31,.37,.043);
  for (let i=-5; i<=5; i++) block(g,'steel',i*.37,.48,21.15,.25,.24,.03);
  block(g,'slate',0,1.54,19.88,4.91,.11,1.21);
  for (const s of sides) {
    block(g,'plate',s*1.21,1.601,19.88,2.31,.075,1.17);
    block(g,'steel',s*1.21,1.65,19.95,2.31,.034,.16);
    for (let i=0;i<4;i++) block(g,'steel',s*1.66,1.652,19.47+i*.12,.85,.037,.10);
  }
}

// The hinge leaf always spans the same distance from sill to latch. Only the
// narrower sliding leaf projects beyond it when the ramp is on its stops.
function ramp(g, open) {
  const panel = new Group();
  panel.name = 'Boarding ramp';
  g.add(panel);
  const { y, z, tread } = landingRamp;
  const reach = open ? landingRamp.run : rampLatch.z - z;
  const drop = open ? landingRamp.drop : y - rampLatch.y;
  panel.position.set(0,y,z);
  panel.rotation.x = Math.atan2(drop,reach);
  const run = rampLeafLength;
  block(panel,'steel',0,-.08,run/2,4.5,.16,run);
  block(panel,'black',0,-.171,run/2,4.11,.05,run-.45);
  for (const s of sides) {
    block(panel,'slate',s, -.217,run/2,1.95,.071,run-.57);
    block(panel,'oxide',s,-.259,run-.65,1.95,.033,.24);
    block(panel,'plate',s*2.14,.04,run/2,.18,.18,run);
    for (let i=0;i<5;i++) block(panel,'lamp',s*2.14,.139,.31+i*(run-.62)/4,.064,.02,.13);
    drum(g,'steel',s*1.9,-2.68,z-.02,.23,.65,12).rotateY(Math.PI/2);
  }
  for (let i=0;i<14;i++) block(panel,'slate',0,tread/2,.15+i*(run-.3)/13,4.05,tread,.093);
  if (!open) return;

  const leaf = new Group();
  leaf.name = 'Ramp extension';
  leaf.position.z = run;
  panel.add(leaf);
  const span = Math.hypot(drop,reach)-run;
  // The toe has a level bearing face at the same height as the skid soles.
  const depth = (y-drop-touchdownY)/Math.cos(panel.rotation.x);
  const flat = .1, base = depth+flat*drop/reach;
  profile(leaf,'steel',0,4.19,[
    [0,0],[span,0],[span,-depth],[span-flat,-base],[0,-base],
  ]);
  block(leaf,'black',0,.003,.021,4,.006,.042);
  block(leaf,'edge',0,.005,.068,4,.01,.052);
  for (let i=1;i<=7;i++) block(leaf,'slate',0,tread/2,i*span/8,3.88,tread,.093);
  for (const s of sides) {
    // Overlapping side runners and stop collars carry the outer leaf.
    block(leaf,'black',s*2.108,-.133,-.17,.238,.178,.49);
    block(leaf,'edge',s*2.108,-.063,.016,.24,.207,.104);
    block(leaf,'plate',s*2.024,.035,span/2,.134,.134,span);
    block(leaf,'oxide',s*2.024,.108,.16,.118,.012,.16);
    for (const pos of [.35,span-.22]) {
      block(leaf,'black',s*2.024,.106,pos,.093,.013,.162);
      block(leaf,'lamp',s*2.024,.115,pos,.058,.012,.114);
    }
    block(leaf,'oxide',s*.982,.006,span-.078,1.92,.012,.084);
  }
}

function thruster(g, side) {
  const x = layout.dropshipJetOffsetM*side;
  // Recess the throat in the aft plate. Only the rim stands proud.
  drum(g,'steel',x,0,.155,.715,.103,20,.749,true);
  drum(g,'black',x,0,.338,.689,.45,20,.318,true);
  drum(g,'edge',x,0,.131,.659,.027,20,.69,true);
  drum(g,'black',x,0,.59,.321,.08,20);
  for (const r of [.36,.44,.53]) drum(g,'steel',x,0,.94-r,r,.052,20,r,true);
  for (let i=0;i<8;i++) {
    const a = i*Math.PI/4;
    block(g,'steel',x+.596*Math.cos(a),.596*Math.sin(a),.182,.124,.031,.074,a);
  }
}

function gear(g,side,open) {
  for (const [,,skid,station] of landingStations) {
    const leg = side*skid;
    block(g,'black',leg,-3.21,station,.94,.39,2.21);
    block(g,'steel',leg,-3.407,station,.72,.24,1.89);
    if (open) {
      vertical(g,'slate',leg,-3.83,station,.37,.64,.46);
      vertical(g,'edge',leg,-4.34,station,.253,.62);
      vertical(g,'oxide',leg,-4.51,station,.32,.17);
      for (const s of sides) {
        block(g,'steel',leg,-4.06,station+s*.48,.25,1.37,.19).rotation.x=s*.51;
      }
    }
    const foot = open ? -4.78 : -3.62;
    block(g,'steel',leg,foot+.07,station,1.1,.24,1.63);
    block(g,'black',leg,foot-.095,station,1.12,.13,1.7);
    for (const end of sides) block(g,'oxide',leg,foot+.02,station+end*.825,1.07,.18,.085);
  }
}

function belly(g) {
  // Segmented wear plates protect the pressure floor at touchdown.
  block(g,'black',0,-3.11,10.92,3.82,.14,15.56);
  block(g,'slate',0,-3.197,17.54,3.65,.096,2.23);
  for (let i=0;i<4;i++) {
    const z=4.86+i*3.22;
    block(g,'slate',0,-3.197,z,3.65,.096,3.12);
    for (const s of sides) {
      block(g,'steel',s*.94,-3.25,z,1.63,.094,2.94);
      block(g,'oxide',s*1.69,-3.31,z,.067,.035,2.94);
      block(g,'black',s*1.21,-3.306,z-.91,.47,.024,.69);
      for (let j=0;j<3;j++) block(g,'plate',s*1.21,-3.334,z-.70-j*.2,.39,.049,.1);
    }
  }
}

// The flight deck behind the tower also forms the narrow upper spine.
// Its roof hatches and stowed equipment sit below the PDC's line of sight.
function spine(g) {
  // Loft across horizontal slices. The aft bevel stops at the edge of
  // the vents. The underside above the pilot pair stays level at 2.65 m.
  const section = (y, aft, fore, radius, cut) => [y,0,-(aft+fore)/2,radius,(fore-aft)/2,cut];
  loft(g,'slate',[
    section(1.45,1.75,2.8,3.15,.31),section(2.65,2.01,2.8,3.15,.31),
  ]).rotateX(-Math.PI/2);
  loft(g,'slate',[
    section(2.65,2.01,12.3,3.15,.31),section(3.99,2.31,12.3,2.14,.29),
  ]).rotateX(-Math.PI/2).name = 'Flight deck roof';
}

// The two smaller guns occupy opposite corners. In transit the tips
// withdraw inside the docking envelope of the 22 m hull.
function remoteGun(g,side,open) {
  const turret = new Group();
  turret.name = side<0 ? 'Port remote gun' : 'Starboard remote gun';
  turret.position.set(side*4.12,1.55,side<0?length-2.45:2.45);
  if (side>0) turret.rotation.y = Math.PI;
  g.add(turret);
  vertical(turret,'black',0,.042,0,remotePadRadius,.114,.835);
  for (let i=0;i<3;i++) {
    const brace = new Group();
    brace.rotation.y = i*2*Math.PI/3;
    turret.add(brace);
    block(brace,'steel',0,.355,.49,.158,.75,.159).rotation.x = -Math.atan2(.46,.56);
    block(brace,'slate',0,.123,.707,.237,.115,.215);
  }
  vertical(turret,'steel',0,.659,0,.439,.142,.388);
  vertical(turret,'black',0,.803,0,.311,.168);
  vertical(turret,'slate',0,1.024,0,.252,.342,.31);
  loft(turret,'slate',[
    [-.725,0,1.49,.312,.253,.103],[-.53,0,1.5,.442,.37,.128],
    [.52,0,1.5,.442,.37,.128],[.725,0,1.50,.285,.229,.098],
  ]);
  for (const s of sides) {
    block(turret,'steel',s*.357,1.154,-.088,.192,.657,.35);
    drum(turret,'steel',s*.448,1.5,-.088,.191,.119,12).rotateY(Math.PI/2);
    drum(turret,'black',s*.514,1.5,-.088,.133,.041,12).rotateY(Math.PI/2);
    block(turret,'black',s*.443,1.556,.265,.047,.214,.247);
  }
  loft(turret,'black',[
    [-.465,0,1.947,.221,.126,.071],[-.281,0,2.07,.278,.26,.072],
    [.307,0,2.07,.278,.26,.072],[.42,0,2.068,.228,.183,.051],
  ]);
  drum(turret,'steel',0,2.084,.45,.158,.12,12);
  drum(turret,'ion',0,2.084,.517,.089,.024,12);
  drum(turret,'black',0,1.5,.797,.138,.271,12);
  const extension = open ? .88 : 0;
  drum(turret,'steel',0,1.5,1.621+extension/2,.052,1.403+extension,12);
  drum(turret,'black',0,1.5,2.337+extension,.081,.166,12);
}

function dorsal(g, open) {
  addSkiffFittings(g,open);
  sensorHouse(g);
  addSkiffPDC(g, open);
  for (const side of sides) remoteGun(g,side,open);
}

// A berthed cabin needs the spine too. It closes the roof above the
// flight deck, between the overhead trays and behind the ladder.
export function pressureHull(open = false) {
  const craft = new Group();
  cabin(craft);
  ramp(craft,open);
  spine(craft);
  return craft;
}

export function lander(open = false) {
  const craft = pressureHull(open);
  belly(craft);
  dorsal(craft,open);
  for (const side of sides) {
    thruster(craft,side);
    sideArmor(craft,side,open);
    gear(craft,side,open);
  }
  return craft;
}
