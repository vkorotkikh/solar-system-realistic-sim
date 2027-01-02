import { CylinderGeometry, Group, TorusGeometry } from 'three';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import { supportPaint } from './lifeFinishes.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1,1];
const button = new CylinderGeometry(1,1,1,8).rotateZ(Math.PI/2);
const vial = new CylinderGeometry(1,1,1,8).rotateX(Math.PI/2);
const seal = new TorusGeometry(1,.087,5,16).rotateY(Math.PI/2);
const mask = loft(new Group(),'steel',[
  [-.5,0,0,.5,.5,.16], [.5,0,0,.5,.5,.16],
]).geometry.rotateY(Math.PI/2);

// Hang the cabinets on the wet spine plinths. The sides and the bottom
// drawer bound the equipment even with the sampling tray fully stocked.
function cabinet(g,side,y,w,code) {
  function box(name,x,u,z,d,b,h,geometry) {
    const part = block(g,'steel',side*x,y+u,layout.lifeSupportDeck+z,d,b,h);
    if (geometry) part.geometry = geometry;
    part.material = supportPaint(name);
    return part;
  }
  function trim(...args) {
    box(...args).userData.walkSurface = true;
  }
  box('slate',1.535,0,1.35,.09,w,1.42);
  for (const s of sides) box('steel',1.715,s*(w/2-.018),1.35,.27,.036,1.42);
  box(code,1.715,0,2,.27,w-.072,.12);
  trim('lamp',1.798,0,1.928,.065,w-.156,.024);
  box('plate',1.715,0,.787,.27,w-.072,.294);
  trim('black',1.856,0,.811,.012,w*.54,.082);
  trim('edge',1.875,0,.821,.026,w*.46,.033);
  trim(code,1.857,w*.339,.811,.014,.052,.086);
  for (const h of [.953,1.394]) box('edge',1.715,0,h,.27,w-.072,.038);
  return trim;
}

// Paired respirators clip to the backboard above their sealed spare packs.
// The visor and twin filter cans face the receiver service aisle.
function respirators(trim) {
  for (const s of sides) {
    const u = s*.136;
    trim('steel',1.628,u,1.658,.096,.112,.23);
    trim('ceramic',1.708,u,1.658,.064,.19,.258,mask);
    trim('black',1.75,u,1.702,.026,.178,.117,mask);
    trim('air',1.766,u,1.727,.006,.134,.012);
    for (const t of sides) {
      trim('black',1.752,u+t*.078,1.593,.07,.051,.051,button);
      trim('reject',1.8,u+t*.078,1.593,.03,.048,.048,button);
      trim('slate',1.817,u+t*.078,1.593,.006,.032,.032,button);
      for (const z of [1.585,1.601]) trim('edge',1.823,u+t*.078,z,.006,.046,.005);
    }
    trim('steel',1.762,u,1.614,.044,.034,.034,button);
    trim('cream',1.684,u,1.116,.198,.232,.288);
    trim('air',1.786,u,1.148,.012,.231,.093);
    trim('steel',1.784,u,1.223,.006,.198,.014);
    trim('reject',1.792,u+.075,1.223,.01,.034,.04);
  }
  trim('steel',1.805,0,1.071,.026,.552,.038);
}

// Store two gasket sizes on captive pins. The comparison scale sits on
// the strip dispenser beside a separate rack of capped sample tubes.
function waterTests(trim) {
  trim('edge',1.606,0,1.666,.052,.676,.418);
  for (const s of sides) {
    const u = s*.174, r = s>0 ? .128 : .097;
    trim('black',1.673,u,1.766-r,r,r,r,seal);
    trim('steel',1.68,u,1.728,.096,.068,.064);
    trim('reject',1.74,u,1.74,.024,.072,.096);
    trim('slate',1.754,u,1.735,.004,.043,.012);
  }
  trim('ceramic',1.682,-.179,1.19,.204,.308,.394);
  trim('black',1.79,-.179,1.193,.012,.222,.043);
  for (const u of [-.236,-.176]) {
    trim('cream',1.803,u,1.127,.014,.04,.138);
    trim('reject',1.812,u,1.084,.004,.038,.033);
  }
  for (const [i,tint] of ['oxide','reject','cream','air','water'].entries()) {
    trim(tint,1.79,-.287+i*.054,1.296,.012,.049,.055);
  }
  trim('steel',1.688,.171,1.019,.216,.331,.094);
  for (const [i,tint] of ['water','water','reject'].entries()) {
    const u = .072+i*.099;
    trim('ceramic',1.735,u,1.169,.037,.037,.22,vial);
    trim(tint,1.735,u,1.304,.042,.042,.05,vial);
    for (let j=0;j<3;j++) trim('steel',1.771,u,1.197+j*.025,.007,j===1?.017:.031,.006);
  }
  trim('steel',1.783,.175,1.146,.024,.378,.04);
}

// Recess two hose reels and sealed absorbent packs into a common rack
// at the wet end of the service aisle. The frame sets the collision face.
function spillKit(g) {
  function box(name,x,y,z,w,d,h,trim=false) {
    const part = block(g,'steel',x,y,layout.lifeSupportDeck+z,w,d,h);
    part.material = supportPaint(name);
    if (trim) part.userData.walkSurface = true;
    return part;
  }
  box('slate',0,-14.55,1.4,2.16,.04,2.6);
  box('steel',0,-14.385,2.51,2.16,.29,.38);
  box('lamp',0,-14.31,2.307,1.92,.08,.026,true);
  box('plate',0,-14.48,.56,2.06,.1,.92);
  const coil = new TorusGeometry(.375,.033,6,28).rotateX(Math.PI/2);
  for (const s of sides) {
    const x = s*.51;
    box('edge',s*1.055,-14.385,1.21,.05,.29,2.22);
    box('reject',x,-14.34,.573,.974,.18,.823,true);
    box('slate',x,-14.247,.586,.36,.006,.102,true);
    box('edge',x,-14.238,.598,.305,.012,.036,true);
    for (const t of sides) box('steel',x+t*.36,-14.241,.924,.09,.018,.132,true);
    for (let i=0;i<3;i++) {
      const loop = box('water',x,-14.474+i*.072,1.654,1,1,1,true);
      loop.geometry = coil;
    }
    for (const t of sides) {
      box('steel',x,-14.416,1.654+t*.423,.116,.228,.03,true);
      box('reject',x,-14.27,1.654+t*.375,.116,.064,.13,true);
    }
  }
}

export function lifeLockers(g) {
  spillKit(g);
  for (const side of sides) {
    respirators(cabinet(g,side,-2.685,.624,'air'));
    waterTests(cabinet(g,side,-5.515,.8,'water'));
  }
}
