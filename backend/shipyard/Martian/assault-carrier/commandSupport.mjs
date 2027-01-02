import { Vector3 } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { potable } from './airDistribution.mjs';
import { supportPaint } from './lifeSupport.mjs';
import { glass } from './consoleControls.mjs';

// The same local glass planes drive the shipyard desks and Walk overlays.
// A desk faces the operator on local -Y before it turns to meet its wall.
export const supportScreens = [
  { x:10.4, y:9.5, yaw:0 },
  { x:16.9, y:6.4, yaw:-Math.PI/2 },
].map(face => ({ ...face, z:1.8, tilt:Math.PI/2, width:2.7, height:1.14 }));

const sides = [-1,1];
const up = new Vector3(0,0,1);

// Separate the runs at their bends so the collision bounds cover each
// pipe, never the space between the ends of a long dogleg.
function line(g, paint, r, ...points) {
  let start = new Vector3(...points[0]);
  for (const point of points.slice(1)) {
    const end = new Vector3(...point);
    const mid = start.clone().lerp(end,.5);
    const axis = end.clone().sub(start);
    const part = drum(g,'steel',mid.x,mid.y,mid.z,r,axis.length(),10);
    part.material = supportPaint(paint);
    part.quaternion.setFromUnitVectors(up,axis.normalize());
    if (point !== points.at(-1)) drum(g,'steel',...point,1.24*r,2.45*r,10);
    start = end;
  }
}

function station(g, { x,y,z,yaw,width,height }, response) {
  const box = (paint,u,v,h,w,d,t) =>
    block(g,paint,x,y,h,w,d,t,yaw).translateX(u).translateY(v);
  const color = response ? 'oxide' : 'ion';
  // Standing desk with a protected shelf, grab rails, selector keys
  // and a detachable screen. Leave three millimetres for the live face.
  box('black',0,.22,.08,3.48,.91,.16);
  box('slate',0,.27,1.29,3.39,.46,2.28);
  box('plate',0,.23,2.69,3.54,.46,.52);
  box('black',0,.014,2.73,3.44,.028,.35);
  box('lamp',0,-.026,2.462,2.86,.066,.026);
  // The backing spans the 7 mm between the glass and the desk carcass.
  box('black',0,.0365,z,width+.14,.007,height+.115);
  box('black',0,.018,z,width+.01,.03,height+.01).material = glass;
  box('plate',0,-.27,1.026,3.28,1.12,.132);
  box('black',0,-.391,1.098,1.38,.56,.012).material = glass;
  box(color,0,-.833,1.04,2.98,.012,.03);
  for (const s of sides) {
    box('steel',s*1.26,-.117,.542,.52,.648,.864);
    box('edge',s*1.58,-.051,1.743,.056,.08,1.322);
    box('black',s*1.58,-.053,1.727,.074,.094,.56);
    box(color,s*1.47,.003,2.188,.06,.092,.29);
    box('slate',s*1.084,-.37,1.114,.61,.465,.044);
    for (let j=0;j<4;j++) {
      const u = s*(.879+.136*j);
      box('black',u,-.41,1.144,.099,.215,.018);
      box(j===3 ? 'oxide' : 'edge',u,-.386,1.164,.08,.099,.029);
      box(j===3 ? 'hot' : 'ion',u,-.232,1.139,.058,.029,.009);
    }
  }
  // A radio spectrum or compartment strip is visible in the unpowered
  // model. The Walk instrumentation overlays it with current readings.
  for (let i=0;i<16;i++) {
    const h = response ? .3 : .42+.32*Math.sin(i*2.7);
    box(i%5 ? 'plate' : color,(i-7.5)*.148,.002,z-.406+h/2,.091,.001,h);
  }
}

function watchStores(g) {
  // Radio drawers beside the door and sealant cases behind the watch.
  // Both banks face the inboard aisle. Pulls clear the drawer catches.
  for (const y of [1.1,11.52]) {
    const radio = y < 2;
    block(g,'black',14.1,y,.09,1.82,3.81,.18);
    block(g,'slate',14.1,y,1.595,1.693,3.723,2.83);
    block(g,'plate',14.1,y,3.074,1.82,3.81,.148);
    for (let i=-1;i<=1;i++) {
      const v = y+1.196*i, n = radio ? 6 : 3;
      const pitch = 2.618/n;
      block(g,'black',13.245,v,1.579,.04,1.149,2.721);
      for (let j=0;j<n;j++) {
        const h = .28+pitch*(j+.5);
        block(g,radio ? 'steel' : 'plate',13.17,v,h,.135,1.09,pitch-.051);
        block(g,'black',13.093,v,h,.047,.764,.199);
        block(g,'edge',13.04,v,h,.085,.36,.054);
        block(g,radio ? 'ion' : 'oxide',13.082,v+.447,h,.048,.069,.249);
      }
    }
  }
  // A short cable raceway branches off the longer run to communications.
  // Keep the runs above the work lights and part of the removable roof.
  const first = g.children.length;
  for (const [x,y,w,d] of [[14.1,5.42,.19,8.62],[12.3,9.73,3.79,.19],[15.59,6.4,3.07,.19]]) {
    block(g,'slate',x,y,3.115,w,d,.148);
    block(g,'edge',x,y,3.034,w,d,.021);
  }
  block(g,'steel',10.4,9.73,3.04,.26,.28,.2);
  block(g,'steel',17.12,6.4,3.04,.28,.26,.2);
  for (const part of g.children.slice(first)) part.userData.canopy = true;
}

// Keep the full-height reserves beside the boarding passage. Each neck has
// its own isolator and the deck clamps tie into a common anchor rail.
function reserves(g, side, paint) {
  const y = -12.12, r = side > 0 ? .83 : 1.015;
  const x = side*6.56;
  block(g,'black',x,y,.116,7.58,2.58,.232);
  block(g,'plate',x,y-1.19,2.012,7.44,.158,3.56);
  for (const u of [x-2.51,x,x+2.51]) {
    drum(g,'steel',u,y,.389,r+.09,.314,16);
    drum(g,'steel',u,y,2.16,r,3.24,16).material = supportPaint('ceramic');
    drum(g,'steel',u,y,3.957,r,.356,16,.35);
    drum(g,'steel',u,y,2.74,r+.006,.51,16).material = supportPaint(paint);
    for (const z of [.9,3.381]) {
      drum(g,'plate',u,y,z,r+.052,.166,16);
      block(g,'steel',u,y-1.02,z,.31,.47,.224);
      block(g,'edge',u,y+r+.047,z,.326,.081,.201);
      for (const s of sides) {
        drum(g,'black',u+s*.107,y+r+.09,z,.036,.034,8).rotateX(Math.PI/2);
      }
    }
    drum(g,'plate',u,y,4.148,.28,.185,12);
    line(g,paint,.097,[u,y,4.21],[u,y,4.79]);
    drum(g,'steel',u,y,4.46,.17,.203,12);
    drum(g,'edge',u,y+.199,4.46,.067,.2,10).rotateX(Math.PI/2);
    block(g,'oxide',u+.122,y+.306,4.46,.431,.068,.083);
  }
  // Sight gauges at chest height on the aisle side of the manifold.
  block(g,'slate',x,y+1.16,1.624,7.53,.18,.66);
  for (const u of [x-2.51,x,x+2.51]) {
    drum(g,'plate',u,y+.919,1.624,.169,.488,12).rotateX(Math.PI/2);
    drum(g,'black',u,y+1.268,1.624,.269,.074,16).rotateX(Math.PI/2);
    drum(g,'edge',u,y+1.309,1.624,.205,.02,16).rotateX(Math.PI/2);
    block(g,'oxide',u,y+1.324,1.624,.043,.016,.342).rotateY(.53);
    for (const s of sides) block(g,'ion',u+s*.51,y+1.252,1.624,.112,.027,.068);
  }
  const tap = side*12.8;
  line(g,paint,.124,[side*4.05,y,4.79],[tap,y,4.79],[tap,y,3.12]);
}

function airBlowers(g,x) {
  for (const s of sides) {
    const u = x+s*.883;
    const face = (finish,y,r,h) =>
      drum(g,finish,u,y,1.67,r,h,20).rotateX(-Math.PI/2);
    face('steel',-10.485,.746,.311);
    face('edge',-10.344,.703,.087);
    face('black',-10.304,.634,.041);
    for (let i=0;i<9;i++) {
      const a = 2*Math.PI*i/9;
      block(g,'plate',u+.364*Math.sin(a),-10.257,1.67+.364*Math.cos(a),
        .168,.078,.438).rotateY(a+.38);
    }
    for (let j=-4;j<=4;j++) {
      block(g,'edge',u+.135*j,-10.192,1.67,.026,.034,2*Math.sqrt(.63**2-(j*.135)**2));
    }
    face('steel',-10.211,.229,.129).material = supportPaint('air');
    face('edge',-10.126,.123,.063);
    block(g,'black',u,-10.488,.561,1.493,.14,.473);
    for (let j=-1;j<=1;j++) {
      block(g,'plate',u,-10.405,.561+j*.126,1.418,.114,.049).rotateX(.43);
    }
  }
}

function waterFilters(g,x) {
  // Three spin-on filters between the boost pump and the outlet, with
  // a separate sampling cock and a drain tray for changing cartridges.
  for (let j=-1;j<=1;j++) {
    const u = x+j*.848;
    drum(g,'steel',u,-10.24,1.414,.285,1.292,14).material = supportPaint('ceramic');
    drum(g,'plate',u,-10.24,2.156,.307,.198,14);
    drum(g,'steel',u,-10.24,1.617,.298,.309,14).material = supportPaint('water');
    drum(g,'steel',u,-10.24,.781,.291,.127,14);
    block(g,'steel',u,-10.43,2.155,.19,.381,.174);
  }
  line(g,'water',.085,[x-1.54,-10.66,2.18],[x-1.54,-10.24,2.18],
    [x+1.54,-10.24,2.18],[x+1.54,-10.66,2.18]);
  line(g,'edge',.056,[x,-10.24,.774],[x,-10.24,.551],[x,-9.948,.551],[x,-9.948,.455]);
  block(g,'oxide',x,-10.171,.661,.309,.077,.048);
  block(g,'steel',x,-10.234,.261,2.963,.949,.096);
  block(g,'black',x,-10.234,.311,2.858,.881,.041);
  for (let j=-6;j<=6;j++) block(g,'plate',x+j*.218,-10.22,.338,.093,.84,.027);
}

function treatment(g, side) {
  const air = side > 0, paint = air ? 'air' : 'water';
  const x = side*12.8;
  reserves(g,side,paint);
  block(g,'black',x,-11.61,.101,3.93,2.44,.202);
  loft(g,'slate',[
    [.196,x,-11.67,1.857,1.095,.12],[2.766,x,-11.67,1.857,1.095,.12],
    [3.2,x,-11.67,1.726,.921,.1],
  ]);
  block(g,'plate',x,-10.583,2.87,3.76,.379,.533).material = supportPaint(paint);
  block(g,'black',x,-10.386,2.87,3.44,.052,.352);
  block(g,'lamp',x,-10.459,2.579,3.24,.078,.052);
  if (air) airBlowers(g,x);
  else waterFilters(g,x);
  // Removable filter packs or twin pump motors mount on the same rail.
  const bay = side*17.13;
  block(g,'steel',bay,-11.87,.172,3.02,2.43,.344);
  block(g,'slate',bay,-12.756,1.69,2.98,.516,2.72);
  for (const s of sides) {
    const u = bay+side*.688*s;
    if (air) {
      for (let j=0;j<4;j++) {
        const h = .681+j*.631;
        block(g,'plate',u,-11.677,h,1.326,1.867,.591);
        block(g,'black',u,-10.72,h,1.267,.077,.516);
        for (let t=-2;t<=2;t++) {
          block(g,'edge',u,-10.649,h+.083*t,.973,.106,.031).rotateX(.424);
        }
        block(g,'oxide',u+.548,-10.652,h,.095,.14,.334);
      }
    } else {
      block(g,'plate',u,-11.72,.65,1.031,1.882,.63);
      drum(g,'steel',u,-11.768,1.299,.558,1.845,16).rotateX(Math.PI/2).material = supportPaint(paint);
      for (let j=0;j<5;j++) {
        drum(g,'edge',u,-11.18-.196*j,1.299,.583,.06,16).rotateX(Math.PI/2);
      }
      drum(g,'slate',u,-10.891,1.299,.446,.263,16).rotateX(Math.PI/2);
      drum(g,'oxide',u,-10.752,1.299,.178,.051,12).rotateX(Math.PI/2);
      line(g,paint,.13,[u,-11.347,1.743],[u,-11.347,2.469],[u,-12.681,2.469]);
    }
    const z = 1.55+s*.86;
    line(g,paint,.143,[side*14.29,-12.61,z],[side*15.91,-12.61,z]);
    for (const v of [14.77,15.39]) {
      drum(g,'edge',side*v,-12.61,z,.194,.108,12).rotateY(Math.PI/2);
    }
  }
}

function serviceLines(g) {
  // Follow the starboard corridor, high enough to cross the D09
  // boarding passage. Keep the air return separate from the clean supply.
  const { x,y:main,height,radius } = potable;
  line(g,'water',radius,[x,14.56,height],[x,14.127,height],[x,14.127,6.13],
    [x,-7.42,6.13],[-12.8,-7.42,6.13],[-12.8,-11.1,6.13],[-12.8,-11.1,3.11]);
  for (const [port,h,u,z,y,tap,paint] of [
    [4.6,3.11,5.5,5.48,-7.09,12.12,'air'],
    [6.2,.55,6.42,4.284,-8.37,13.48,'steel'],
  ]) {
    line(g,paint,.157,[port,14.421,h],[port,14.079,h],[u,14.079,h],
      [u,14.079,z],[u,y,z],[tap,y,z],[tap,-11.1,z],[tap,-11.1,3.11]);
  }
  for (const y of [-5.81,-.39,5.43,11.6]) {
    block(g,'slate',6.36,y,4.023,2.359,.167,.214);
    for (const [u,z,r] of [[5.5,5.48,.197],[6.42,4.284,.197],[x,6.13,.112]]) {
      drum(g,'edge',u,y,z,r,.166,12).rotateX(Math.PI/2);
      block(g,'plate',u,y,(z+4.026)/2,.116,.148,z-4.026);
    }
    block(g,'steel',6.82,y,5.379,.098,.16,2.762);
  }
}

export function commandSupport(g) {
  station(g,supportScreens[0],false);
  station(g,supportScreens[1],true);
  watchStores(g);
  for (const side of sides) treatment(g,side);
  serviceLines(g);
}
