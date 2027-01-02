import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type: 'json' };

const coolant = material('plate').clone();
coolant.name = 'Coolant return';
coolant.color.setHex(0x3978ae);

// Match the paired keel lines in the hull framing. All fittings are in
// physical deck metres, including the taps on the drawing-scale pipes.
const feed = 18*hullScale, back = 20*hullScale;
const keel = -16.8*hullScale, crown = keel + .73*hullScale;
const deckZ = station => station*hullScale - layout.deckOffsetM;

function pipe(g, axis, paint, x, y, z, radius, length) {
  const tube = drum(g,paint===coolant?'plate':paint,x,y,z,radius,length,12);
  if (paint===coolant) tube.material = coolant;
  if (axis==='x') tube.rotation.y = Math.PI/2;
  if (axis==='y') tube.rotation.x = Math.PI/2;
}

// Interchangeable plate packs throughout the ship, each with two edge
// rails and thirteen fins. The pumps all have inboard inspection covers.
function exchanger(g, x, y, z) {
  block(g,'steel',x,y,z,6.65,2.74,3.52);
  for (let j=-6; j<=6; j++) block(g,'edge',x,y,z+j*.26,6.96,2.97,.09);
  for (const dy of [-1.14,1.14]) block(g,'slate',x,y+dy,z,7.04,.18,3.79);
}

function pump(g, side, x, y, z) {
  for (const [paint,offset,r,l] of [
    ['plate',0,1.05,1.55],['black',.82,.84,.13],['edge',.92,.62,.11],['oxide',1.01,.26,.12],
  ]) pipe(g,'x',paint,side*(x-offset),y,z,r,l);
  for (let j=0; j<6; j++) {
    const a = j*Math.PI/3;
    block(g,'steel',side*(x-1),y+.47*Math.cos(a),z+.47*Math.sin(a),.09,.1,.1);
  }
}

// Center the transverse pair between the third and fourth tank hoops.
// The pumps draw from the keel and discharge into the upper headers.
// The lower headers collect the returns from the three stacks.
function aftBank(g, s) {
  const z = deckZ(layout.tankAftM + 5*layout.tankLengthM/8), p = z-1.9;
  const start = deckZ(layout.tankAftM+1), end = deckZ(86-.44);
  for (const [x,paint] of [[feed,'oxide'],[back,coolant]]) {
    pipe(g,'z',paint,s*x,keel,(start+end)/2,.39,end-start);
    for (const u of [start+.21,end-.21]) drum(g,'steel',s*x,keel,u,.49,.42,12);
    drum(g,'steel',s*x,keel,p,.48,.91,12);
  }

  for (const dz of [-3.12,3.12]) block(g,'slate',s*12.2,-22.49,z+dz,21.6,4.28,.14);
  for (const x of [5.1,12.2,19.3]) {
    block(g,'plate',s*x,-24.49,z,7,.28,6.1);
    block(g,'black',s*x,-24.17,z,6.71,.36,6.1);
    exchanger(g,s*x,-22.71,z+.94);
    for (const dy of [1.17,-1.17]) {
      pipe(g,'z','plate',s*(x-1.1),keel+dy-.1,p+.68,.21,1.36);
      pipe(g,'x','edge',s*(x-1.1),keel+dy,p,.32,.18);
    }
  }
  pump(g,s,2.14,keel,p);
  block(g,'plate',s*2.14,-23.65,p,.95,.68,1.05);
  pipe(g,'x','steel',s*(feed+2.14)/2,keel,p,.55,feed-2.14);
  pipe(g,'y','plate',s*2.14,keel+.585,p,.22,1.17);
  pipe(g,'x','oxide',s*10.17,keel+1.17,p,.23,16.06);
  pipe(g,'x',coolant,s*(back+4)/2,keel-1.17,p,.23,back-4);
  pipe(g,'y','plate',s*back,keel-.585,p,.22,1.17);
  for (const x of [8.65,15.75]) {
    for (const dy of [-1.17,1.17]) pipe(g,'x','edge',s*x,keel+dy,p,.32,.18);
  }
  block(g,'plate',s*1.81,keel,z+1.91,.69,.85,.85);
  block(g,'black',s*1.42,keel,z+1.91,.1,.66,.68);
  for (let j=0; j<3; j++) block(g,j===2?'oxide':'edge',s*1.34,keel+.18-j*.18,z+1.91,.09,.08,.48);
}

// Alongside the boarding halls and forward stores the same packs sit
// in single file. Branches drop to the longitudinal pipes between frames,
// leaving the Marine staging areas and hoists clear.
function sideBank(g, s, z) {
  const x = s*26.4, y = -17.6, header = -20.12;
  const p = z-5.85, outlet = 25.65;
  block(g,'plate',x,-19.43,z,7.1,.26,14);
  for (const dz of [-6.96,6.96]) block(g,'slate',x,-17.66,z+dz,7.1,3.74,.12);
  for (const dx of [-2.85,2.85]) block(g,'black',x+dx,-19.19,z,.48,.22,13.84);
  for (const dz of [-6.52,6.52]) {
    for (const u of [feed,back]) block(g,'steel',s*u,(crown-19.56)/2,z+dz,.68,-19.56-crown,.4);
  }

  pump(g,s,24.75,y,p);
  pipe(g,'x','steel',s*25.2,y,p,.41,.9);
  pipe(g,'y','plate',s*outlet,(y+header)/2,p,.21,y-header);
  pipe(g,'x','oxide',s*(feed+24.75)/2,header,p,.23,24.75-feed);
  pipe(g,'y','plate',s*24.75,(y+header)/2,p,.23,y-header);
  for (const [u,paint] of [[feed,'oxide'],[back,coolant]]) {
    pipe(g,'y',paint,s*u,(crown+header)/2,p,.23,header-crown);
    pipe(g,'y','steel',s*u,crown+.12,p,.39,.24);
    pipe(g,'y','edge',s*u,header-.48,p,.31,.14);
    pipe(g,'z',paint,s*(u===feed?outlet:back),header,z-.48,.23,10.74);
  }
  for (const dz of [-2.89,1,4.89]) {
    exchanger(g,x,y,z+dz);
    for (const u of [outlet,back]) {
      pipe(g,'y','plate',s*u,header+.66,z+dz,.18,1.32);
      drum(g,'edge',s*u,header,z+dz,.31,.18,12);
    }
  }
}

export function coolingPlant(g) {
  for (const s of [-1,1]) {
    aftBank(g,s);
    for (const station of [100,112,159]) sideBank(g,s,deckZ(station));
  }
}
