import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { stencil, strip } from './panels.mjs';
import { hatchFittings, shieldFittings } from './skiffFittings.mjs';
import layout from './layout.json' with { type:'json' };

const beam = layout.dropshipWidthM / 2;
const aft = .21, fore = layout.dropshipLengthM - .14;
const knuckle = 3, waist = .42, hingeInset = .4, soleInset = 2.18;
const shoulders = [7.36,14.64];
const hingeY = -.48, soleY = -3.3;
const hingeRadius = knuckle/2 + hingeInset;
const stroke = Math.SQRT2 * (soleInset-hingeInset);
const sides = [-1,1];

// A station contains the nozzle centre (X, Z) and the skid (X, Z).
// The shader, berth guides and landing geometry all use these same stations.
export const landingStations = [
  [beam-4.16, aft+3.56, 5.32, 6.35],
  [beam-4.16, fore-3.56, 5.32, 15.65],
];

// Looking down on one bank, work around the outside from transom to bow.
// The four diagonal faces keep a constant hinge width through the taper.
function section(side, y, inset) {
  const x = beam-inset, a = aft+inset, f = fore-inset;
  return [
    [2.32,a], [x-knuckle,a], [x,a+knuckle], [x,shoulders[0]],
    [x-waist,shoulders[0]+waist], [x-waist,shoulders[1]-waist],
    [x,shoulders[1]], [x,f-knuckle], [x-knuckle,f], [2.32,f],
  ].map(([u,z]) => [side*u,y,z]);
}

function plate(g, paint, ring, thickness) {
  const outline = new Shape(ring.map(([x,,z]) => new Vector2(x,-z)));
  const surface = new ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false});
  const part = new Mesh(surface.rotateX(-Math.PI/2),material(paint));
  part.position.y = ring[0][1]-thickness;
  g.add(part);
}

function plating(g, side) {
  const ridge = section(side, .63, 0);
  const deck = section(side, 1.55, .58);
  const belt = section(side, .16, .22);
  const hinge = section(side, hingeY, hingeInset);
  const bottom = section(side, soleY, soleInset);
  // A fixed end plate carries the lamps and cruise nozzles. The chines
  // below it rake in, leaving a separate opening at each lift engine.
  for (const i of [0,1,8,9]) belt[i][2] = i<2 ? aft : fore;
  const connect = (lo,hi,finish,skip=[]) => {
    for (let i=0;i<lo.length-1;i++) {
      if (skip.includes(i)) continue;
      const a=lo[i], b=hi[i], c=hi[i+1], d=lo[i+1];
      const delta = [side*(c[2]-b[2]),0,side*(b[0]-c[0])];
      const depth = delta.map(n=>.055*n/Math.hypot(...delta));
      if (side===1) strip(g,finish,a,b,c,d,depth);
      else strip(g,finish,d,c,b,a,depth);
    }
  };
  plate(g,'slate',deck,.098);
  connect(ridge,deck,'plate');
  connect(belt,ridge,'steel',[0,8]);
  connect(hinge,belt,'slate',[0,8]);
  connect(bottom,hinge,'slate',[0,1,7,8]);
  for (const sign of sides) {
    const end = sign===1 ? fore : aft;
    const w = beam-knuckle;
    const shape = new Shape([[2.32,-.85],[w-.84,-.85],[w-.22,.16],[w,.63],
      [2.32,.63]].map(([x,y])=>new Vector2(x*side,y)));
    if (sign===-1) shape.holes.push(new Path().absarc(side*layout.dropshipJetOffsetM,0,.705,0,2*Math.PI,true));
    const cap = new Mesh(new ExtrudeGeometry(shape,{depth:.089,bevelEnabled:false}),material('steel'));
    cap.position.z = end-.0445;
    g.add(cap);
    const x = side*(w-soleInset);
    const sill = end-sign*soleInset;
    const inner = side*2.32;
    const edge = side*(w-.84);
    const corners = [[inner,-.85,end],[edge,-.85,end],[x,soleY,sill],[inner,soleY,sill]];
    if (side===sign) corners.reverse();
    strip(g,'slate',...corners,[0,0,sign*.08]);
    // Return the raked plate to the pressure cell. Close the seam at
    // the outer corner where the fixed end meets the hinged shield.
    strip(g,'slate',[inner,-.85,end],[inner,soleY,sill],
      [inner,soleY,sill-sign*2],[inner,-.85,end-sign*2],[-side*.16,0,0]);
    const k = sign<0 ? 1 : 8;
    const jamb = [belt[k],hinge[k],bottom[k],[edge,-.85,end]];
    if (side!==sign) jamb.reverse();
    strip(g,'steel',...jamb,[side*.07,0,0]);
  }
  // The underside stops short of the ducts. The inner leaves cover the
  // remaining slot when the engines withdraw for atmospheric entry.
  const sole = bottom.flatMap(([x,y,z],i) => {
    const corner = [x,y,z];
    if (![1,2,7,8].includes(i)) return [corner];
    const notch = [x-side*.82,y,z+(i<3?.82:-.82)];
    return i===1 || i===7 ? [corner,notch] : [notch,corner];
  });
  plate(g,'steel',sole,.092);
}

function engine(g,side,index,open) {
  const sign = index===0 ? -1 : 1;
  const [nozzle,station] = landingStations[index];
  const corner = new Group();
  const label = (side<0?'Port':'Starboard') + (index?' forward':' aft');
  corner.name = label + ' lift bay';
  corner.position.set(side*(beam-hingeRadius),hingeY,(index?fore:aft)-sign*hingeRadius);
  corner.rotation.y = Math.atan2(side,sign);
  g.add(corner);
  const width = Math.SQRT2*knuckle;
  const reach = Math.hypot(hingeY-soleY,stroke);
  const panel = new Group();
  panel.name = label + ' shield';
  panel.rotation.x = open ? .078 : Math.atan2(stroke,hingeY-soleY);
  corner.add(panel);
  block(panel,'black',0,-reach/2,-.076,width-.02,reach,.135);
  block(panel,'plate',0,-reach/2,.011,width-.10,reach-.11,.057);
  block(panel,'slate',0,-reach/2,.048,width-.35,reach-.39,.036);
  block(panel,'steel',0,-reach/2,.075,width-.45,reach-.52,.024);
  block(panel,'black',0,-.355,.091,2.32,.067,.016);
  for (const s of sides) {
    block(panel,'oxide',s*1.44,-reach+.48,.09,.33,.076,.012);
    drum(corner,'steel',s*1.33,0,0,.098,1.18,12).rotateY(Math.PI/2);
    block(panel,'slate',s*1.39,-reach/2,-.19,.17,reach-.25,.12);
    // Recessed jambs and the armored back of the lift well.
    const x = s*(width/2-.035);
    strip(corner,'black',[x,.01,-.11],[x,-2.81,-stroke-.05],
      [x,-2.81,-3.67],[x,.01,-3.67],[s*.068,0,0]);
    block(corner,'steel',s*1.45,-1.27,-3.51,.25,2.45,.22);
    for (let i=0; i<4;i++) block(corner,'plate',s*1.45,-.6-i*.52,-3.37,.38,.18,.095);
  }
  shieldFittings(panel,reach);
  block(corner,'black',0,-1.4,-3.64,width,2.83,.09);
  block(corner,'black',0,.05,-1.9,width,.14,3.68);
  block(corner,'steel',0,soleY-hingeY+(open?.09:-.041),open?-4.3:-stroke-.59,width,.082,1.19)
    .name = label + ' lower seal';

  const lift = new Group();
  lift.name = label + ' lift engine';
  lift.position.set(side*nozzle,open?-3.61:-2.16,station);
  g.add(lift);
  const turn = (paint,y,r,h,top=r,hollow=false) =>
    drum(lift,paint,0,y,0,r,h,20,top,hollow).rotateX(-Math.PI/2);
  turn('black',open?2.13:1.52,.29,open?2.34:1.11);
  turn('steel',1.02,.434,.46,.31);
  turn('black',.7,.539,.51,.48);
  turn('plate',.368,.695,.533,.528,true);
  turn('steel',.68,.578,.098);
  turn('oxide',.521,.609,.085);
  turn('black',.3,.633,.52,.345,true);
  turn('steel',.073,.694,.113,.672,true);
  turn('edge',.042,.646,.048,.613,true);
  turn(open?'lamp':'black',.015,.448,.03);
}

// A single deep, recessed rectangular door lies between the two projecting
// armor banks. Align the entire frame and the latches to the raked side.
function cargoHatch(g, side) {
  const face = new Group();
  face.name = (side<0?'Port':'Starboard') + ' side hatch';
  const slope = (soleInset-hingeInset)/(hingeY-soleY);
  face.position.set(side*(beam-waist-hingeInset-.012),hingeY,11);
  face.rotation.z = -side*Math.atan(slope);
  g.add(face);
  block(face,'black',0,-1.17,0,.089,3.84,6.25);
  block(face,'plate',side*.048,-1.17,0,.082,3.66,6.09);
  for (const [y,h] of [[-.648,2.14],[-2.367,1.13]]) {
    block(face,'steel',side*.101,y,0,.036,h,5.92);
    block(face,'slate',side*.129,y,0,.021,h-.12,5.8);
  }
  block(face,'plate',side*.152,-.644,0,.037,1.92,2.43);
  for (const d of sides) {
    block(face,'black',side*.137,-2.53,d*2.49,.046,.217,.26);
    drum(face,'edge',side*.165,-2.53,d*2.49,.072,.042,8).rotateY(Math.PI/2);
    block(face,'oxide',side*.153,.28,d*2.19,.02,.065,1.1);
    drum(g,'steel',side*(beam-.55),.927,11+d*1.89,.132,1.88,12);
    for (const t of sides) block(g,'black',side*(beam-.55),.92,11+d*1.89+t*.67,.285,.316,.126);
  }
  hatchFittings(face,side);
  block(g,'steel',side*(beam-.86),1.43,11,.35,.4,5.57);
  for (const z of [9,11,13]) block(g,'slate',side*(beam-.86),1.649,z,.39,.04,1.64);
}

export function sideArmor(g,side,open) {
  plating(g,side);
  cargoHatch(g,side);
  for (const i of [0,1]) engine(g,side,i,open);
  for (const z of [3.69,7.09,14.91,18.31]) {
    block(g,'black',side*(beam-.06),.55,z,.081,.29,.49);
    block(g,'steel',side*(beam-.022),.55,z,.044,.2,.38);
    for (const dy of [-.061,.061])
      drum(g,'black',side*(beam-.013),.55+dy,z,.047,.026,8).rotateY(Math.PI/2);
    block(g,'black',side*(beam-.995),1.56,z,.39,.032,.45);
    block(g,'plate',side*(beam-.995),1.59,z,.29,.056,.315);
  }
  for (const z of [4.26,17.74]) {
    block(g,'oxide',side*(beam-1.98),1.555,z,2.81,.019,.113);
    block(g,'oxide',side*(beam-.291),1.085,z,1.058,.015,.113,-side*Math.atan2(.92,.58));
  }
  const marking = new Group();
  marking.position.set(side*(beam-.118),.378,5.68);
  marking.rotation.z = -side*Math.atan2(.22,.47);
  g.add(marking);
  stencil(marking,'MCRN',.31,0,0,0,side);
  for (const z of [3.27,7.28,14.72,18.76]) block(g,'black',side*(beam-3.15),1.552,z,5.08,.009,.022);
  for (const sign of sides) for (const d of sides) {
    const x=side*(beam-2.38+d*1.02), z=(sign<0?aft:fore)-sign*(2.38+d*1.02);
    const latch=block(g,'steel',x,1.568,z,.36,.079,.53);
    latch.rotation.y=-sign*side*Math.PI/4;
    block(g,'black',x,1.615,z,.21,.023,.37).rotation.y=latch.rotation.y;
    block(g,'plate',x,1.638,z,.14,.04,.248).rotation.y=latch.rotation.y;
  }
}
