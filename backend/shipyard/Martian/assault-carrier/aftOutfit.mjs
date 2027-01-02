import { CatmullRomCurve3, Mesh, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { carrierDecks, isAftDeck } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1,1];
const bays = [6.7,8.9,11.1];
const quarter = Math.PI/2;

// Measure outward from the crossing in each quadrant. Keep individual solids
// on the fitting group so both the crew colliders and deck batches see them.
function fittings(g, sx, sy, floor) {
  function box(paint,x,y,h,w,d,t,angle=0) {
    return block(g,paint,sx*x,sy*y,floor+h,w,d,t,sx*sy*angle);
  }
  function round(paint,x,y,h,r,length,axis='z',top=r) {
    const part = drum(g,paint,sx*x,sy*y,floor+h,r,length,12,top);
    if (axis === 'x') part.rotation.y = sx*quarter;
    if (axis === 'y') part.rotation.x = -sy*quarter;
    return part;
  }
  function hose(paint,r,points) {
    const curve = new CatmullRomCurve3(points.map(([x,y,h]) => new Vector3(sx*x,sy*y,floor+h)));
    g.add(new Mesh(new TubeGeometry(curve,points.length*3,r,8),material(paint)));
  }
  function rim(paint,x,y,h,r,t,segments=6) {
    const part = new Mesh(new TorusGeometry(r,t,segments,24),material(paint));
    part.position.set(sx*x,sy*y,floor+h);
    g.add(part);
  }
  return {box,round,hose,rim};
}

function bank(g, sx, sy, floor) {
  const parts = fittings(g,sx,sy,floor), {box} = parts;
  box('slate',3.65,8.9,.08,2.8,6.8,.16);
  // The inboard posts carry the Walk nameplate and work light.
  for (const end of sides) {
    box('steel',2.32,8.9+end*1.63,1.595,.14,.12,2.87);
    box('oxide',2.235,8.9+end*1.63,.79,.04,.13,1.06);
    box('edge',2.31,8.9+end*2.5,.175,.12,1.39,.03);
  }
  box('black',2.21,8.9,2.87,.08,3.4,.32);
  box('steel',2.35,8.9,2.68,.31,3.4,.06);
  box('lamp',2.39,8.9,2.636,.14,2.94,.028);
  return parts;
}

// Two separated first-response stations per level. The paired bottles are
// retained at shoulder and heel, with a medical chest on the same bracket.
function response(g,side,z) {
  const x = 10*side, y = n => n*side;
  block(g,'slate',x,y(2.72),z+1.19,2.9,.26,2.38);
  block(g,'steel',x,y(2.45),z+.22,2.9,.8,.44);
  block(g,'oxide',x,y(2.45),z+2.4,2.9,.8,.2);
  block(g,'lamp',x,y(2.16),z+2.27,2.36,.12,.06);
  const chest = x+.61*side;
  block(g,'cream',chest,y(2.39),z+1.33,1.31,.4,1.33);
  block(g,'oxide',chest,y(2.17),z+1.33,.68,.04,.22);
  block(g,'oxide',chest,y(2.17),z+1.33,.22,.04,.68);
  for (const sign of sides) {
    const u = x+side*(-.73+sign*.285);
    drum(g,'oxide',u,y(2.36),z+1.09,.218,1.3,10);
    drum(g,'black',u,y(2.36),z+1.83,.194,.18,10,.09);
    block(g,'edge',u,y(2.36),z+1.98,.34,.11,.12);
    for (const h of [.69,1.57]) {
      drum(g,'edge',u,y(2.36),z+h,.24,.08,10);
    }
    block(g,'black',chest+sign*.55,y(2.14),z+1.33,.1,.1,.3);
  }
  // The grab rail opposite the cabinet stops short of the freight portal.
  for (const u of [7.21,10.84,14.47]) block(g,'steel',side*u,-y(2.67),z+1.09,.12,.36,.18);
  drum(g,'oxide',side*10.84,-y(2.49),z+1.09,.044,7.38,8).rotation.y = quarter;
}

// Stagger the worktops across the aisle, opposite the fire stations.
// Their drawer pulls sit under the front lip. A strip under the slab
// lights the parts tray without bridging the shutter at |y| = 3.5.
function workbench({box}, ceiling) {
  box('slate',2.34,2.12,.05,1.08,.62,.1);
  box('steel',2.34,2.15,.495,1.02,.54,.79);
  for (const h of [.25,.5,.75]) {
    box('plate',2.34,1.865,h,.94,.03,.224);
    box('black',2.34,1.835,h,.44,.03,.096);
    box('edge',2.34,1.805,h+.024,.4,.03,.036);
    box('cream',2.68,1.844,h,.144,.012,.078);
  }
  box('edge',2.34,2.12,.925,1.12,.66,.07);
  box('black',2.34,2.12,.97,1,.54,.02);
  for (const x of [1.81,2.87]) box('oxide',x,2.12,.99,.06,.66,.06);
  box('slate',2.34,2.35,ceiling-.07,1.12,.16,.14);
  box('lamp',2.34,2.35,ceiling-.155,.92,.11,.03);
}

// A pair of screw clamps for holding hull patches on the repair bench.
function clamps({box,round}) {
  for (const x of [2.1,2.58]) {
    box('steel',x,2.12,1.02,.18,.46,.08);
    box('steel',x,2.31,1.15,.18,.08,.18);
    box('edge',x,2.15,1.28,.18,.4,.08);
    round('oxide',x,2.04,1.09,.08,.06);
    round('black',x,2.04,1.18,.028,.12);
    round('black',x,2.04,1.36,.028,.08);
    round('oxide',x,2.04,1.422,.022,.28,'x');
  }
}

// Eight sides put vertices at the top and bottom of each seated ring.
function filterSeals({box,rim}) {
  for (const x of [2.1,2.58]) {
    box('plate',x,2.12,1,.43,.43,.04);
    for (const h of [1.045,1.095,1.145]) rim('cream',x,2.12,h,.163,.025,8);
    box('oxide',x,2.12,1.185,.053,.42,.03);
    for (const s of sides) box('oxide',x,2.12+s*.2,1.095,.053,.02,.15);
  }
}

// Keep the lockout tags and padlocks together beside the switchgear.
function lockout({box}) {
  box('plate',2.34,2.24,1.16,.94,.08,.36);
  box('steel',2.34,2.12,1.01,.94,.16,.06);
  for (const x of [2.01,2.23,2.45,2.67]) {
    box('oxide',x,2.126,1.11,.155,.148,.14);
    box('cream',x,2.042,1.107,.09,.02,.117);
    for (const s of sides) box('edge',x+s*.044,2.126,1.233,.022,.022,.106);
    box('edge',x,2.126,1.297,.11,.022,.022);
  }
}

function bearings({round,rim}) {
  for (const x of [2.1,2.58]) {
    round('steel',x,2.12,1.036,.21,.112);
    rim('edge',x,2.12,1.112,.183,.02,8);
    round('edge',x,2.12,1.112,.098,.04);
    for (let i=0;i<10;i++) {
      const a = Math.PI*i/5;
      round('plate',x+.13*Math.cos(a),2.12+.13*Math.sin(a),1.112,.028,.04);
    }
    round('oxide',x,2.12,1.15,.061,.036);
  }
}

function cleaners({box,round}) {
  for (const x of [2.04,2.34,2.64]) {
    round('cream',x,2.12,1.116,.103,.272);
    round('edge',x,2.12,1.285,.103,.066,'z',.048);
    round('oxide',x,2.12,1.34,.048,.044);
  }
  for (const s of sides) {
    box('plate',2.34+s*.443,2.12,1.07,.07,.264,.18);
    box('steel',2.34,2.12+s*.117,1.135,.816,.028,.05);
  }
}

function plates({box}) {
  for (const y of bays) {
    for (let i=0;i<7;i++) {
      const h = .16+.3*i;
      box('black',3.72,y,h+.04,2.26,1.9,.08);
      box(i%2 ? 'plate':'edge',3.72,y,h+.19,2.4,2.03,.22);
    }
    box('cream',3.72,y,2.32,2.4,2.03,.12);
    for (const end of sides) {
      const v = y+end*.61;
      box('oxide',3.72,v,2.41,2.49,.14,.06);
      for (const s of sides) box('oxide',3.72+s*1.22,v,1.27,.05,.14,2.22);
      box('steel',2.455,v,1.27,.05,.22,.29);
      box('edge',2.418,v,1.31,.036,.18,.07);
    }
  }
}

function shores({box,round}) {
  for (const x of [3.1,4.32]) {
    for (const y of [6.3,7.6,8.9,10.2,11.5]) {
      box('black',x,y,.25,.94,.94,.18);
      round('steel',x,y,.965,.358,1.25);
      round('oxide',x,y,1.66,.38,.14);
      round('edge',x,y,2.035,.21,.61);
      round('slate',x,y,2.4,.21,.12,'z',.37);
      box('plate',x,y,2.53,.94,.94,.14);
      box('cream',x,y-.34,2.608,.54,.069,.016);
    }
    for (const end of sides) box('steel',x,8.9+end*3.23,.94,.12,.12,1.56);
    box('oxide',x-.373,8.9,1.21,.07,6.6,.09);
  }
}

function cartridges({box,round}) {
  // Capped water cartridges sit in individual sockets. A common quick
  // release bar holds down the row without concealing the end plugs.
  for (const x of [3.1,4.32]) {
    for (const y of [6.6,8.1,9.6,11.1]) {
      round('steel',x,y,.28,.56,.24);
      round('cream',x,y,1.31,.493,1.82);
      round('edge',x,y,2.32,.494,.2,'z',.31);
      round('black',x,y,2.465,.217,.09);
      round('oxide',x,y,2.56,.145,.1);
      for (const h of [.62,2.02]) round('plate',x,y,h,.514,.11);
    }
    for (const v of [5.73,12.07]) box('steel',x,v,1.295,.14,.14,2.27);
    box('slate',x-.34,8.9,2.305,.14,6.42,.14);
    for (const v of [5.73,12.07]) box('edge',x-.17,v,2.4,.48,.14,.08);
  }
}

function filters({box}) {
  // The filter frames withdraw into the aisle. Show a pleated element in
  // the upper frame with both rails and its two retaining clips exposed.
  for (const y of bays) {
    for (const end of sides) box('steel',4.88,y+end*.95,1.38,.19,.11,2.44);
    for (let i=0;i<5;i++) {
      const h = .16+.48*i;
      box('slate',3.7,y,h+.197,2.33,1.98,.394);
      box('edge',2.51,y,h+.197,.05,1.91,.34);
      box('black',2.46,y,h+.197,.08,.79,.16);
      box('plate',2.405,y,h+.229,.05,.6,.06);
      box(i===0?'oxide':'cream',2.47,y-.74,h+.16,.05,.23,.13);
    }
    for (let i=0;i<16;i++) {
      box('cream',3.7,y-.87+i*.116,2.538,2.08,.096,.093).rotation.x = .45;
    }
    for (const end of sides) {
      box('edge',3.7+end*1.1,y,2.535,.12,1.99,.13);
      box('oxide',3.7,y+end*.637,2.621,2.32,.08,.042);
    }
  }
}

function switchgear({box,round,hose}, transfer) {
  // An insulated bus runs the length of each bank. Three separate
  // braid pairs link it to the draw-out units at the back of the cells.
  box('steel',4.82,8.9,1.4,.31,6.36,2.48);
  for (const s of sides) {
    const x = 4.7+s*.139, paint = s<0 ? 'oxide':'edge';
    round(paint,x,8.9,2.73,.088,6.32,'y');
    for (const y of bays) {
      const v = y+s*.369;
      hose(paint,.068,[[x,v,2.73],[x-.13,v,2.81],[4.09,v,2.79],[3.99,v,2.55]]);
      round('black',3.99,v,2.605,.111,.093);
    }
  }
  for (const y of bays) {
    box('slate',3.5,y,1.37,2,2.07,2.42);
    box('plate',2.47,y,1.37,.06,1.94,2.27);
    box('black',2.414,y,1.924,.054,1.51,.57);
    box('ion',2.374,y-.28,1.924,.031,.69,.329);
    for (const s of sides) {
      box('edge',2.37,y+.436,1.925+s*.099,.042,.42,.079);
      box('steel',2.39,y+s*.795,1.28,.106,.134,.759);
      box('black',2.31,y+s*.795,1.28,.082,.063,.52);
    }
    for (let i=0;i<4;i++) box('black',2.423,y,.42+i*.09,.036,1.23,.044);
    if (transfer) {
      box('black',2.4,y,1.167,.1,1.09,.641);
      for (const s of sides) {
        box('edge',2.33,y+s*.32,1.164,.068,.157,.5);
        box('oxide',2.243,y+s*.32,1.32,.112,.246,.129);
      }
    } else {
      round('black',2.395,y,1.17,.34,.104,'x');
      round('edge',2.32,y,1.17,.242,.071,'x');
      box('oxide',2.235,y,1.17,.118,.123,.784).rotation.x = .64;
      // The outgoing connector seats on a sealed deck gland.
      round('steel',4.587,y,1.122,.119,2.244);
      round('oxide',4.587,y,.221,.157,.122);
    }
    box('hot',2.384,y+.521,2.283,.08,.28,.053);
  }
  if (transfer) {
    // Register the bulkhead gland with the ship feeder in powerFeeds.
    const end = layout.aftRoom.spanY;
    round('black',3.65,(end+12.11)/2,2,.16,end-12.11,'y');
    for (const v of [12.22,end-.095]) round('edge',3.65,v,2,.25,.19,'y');
    round('oxide',3.65,12.47,2,.177,.129,'y');
    // Feed the opposite bank above suit head height on the same side
    // of the crossing. End boxes sit on the first pair of bus terminals.
    round('black',4.65,0,3.12,.122,13.4,'y');
    for (const s of sides) {
      box('steel',4.65,s*6.7,2.949,.58,.406,.626);
      box('oxide',4.65,s*6.7,3.269,.491,.231,.02);
      box('edge',4.65,s*3.58,3.351,.32,.103,.818);
    }
  }
}

// A closed test loop lets a removed pump run against an adjustable
// restriction. The motor, flexible coupling and pump share one bedplate.
function testStand({box,round,hose,rim}) {
  for (const d of sides) {
    box('steel',3.65+d*.53,8.9,.255,.22,6.5,.19);
    for (const y of [8.9,10.35,11.56]) box('plate',3.65+d*.411,y,.63,.26,.34,.56);
  }
  box('slate',3.57,6.51,.976,1.88,1.45,1.252);
  box('edge',3.57,6.51,1.648,1.93,1.48,.092);
  box('steel',2.63,6.51,1.21,.15,1.23,.63);
  box('black',2.542,6.51,1.21,.052,1.12,.54);
  box('ion',2.51,6.32,1.21,.02,.61,.401);
  for (const h of [1.09,1.31]) round('oxide',2.442,6.91,h,.079,.093,'x');
  round('steel',3.65,8.9,1.28,.82,.916,'y');
  round('plate',3.65,7.851,1.28,.19,1.276,'y');
  round('edge',3.65,9.634,1.28,.192,.672,'y');
  round('oxide',3.65,9.639,1.28,.319,.235,'y');
  round('slate',3.65,10.96,1.28,.636,2,'y');
  for (const v of [7.36,8.28,9.07,10.08,11.84]) {
    round('edge',3.65,v,1.28,v<8.4 ? .291:v<9.1 ? .858:.664,.133,'y');
  }
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    round('steel',3.65+.623*Math.cos(a),10.96,1.28+.623*Math.sin(a),.059,1.66,'y');
  }
  // Discharge returns through a hand valve to the inlet reservoir.
  hose('plate',.145,[[4.25,8.9,1.28],[4.65,8.9,1.28],[4.827,8.578,1.28],
    [4.827,6.685,1.28],[4.658,6.51,1.28],[4.49,6.51,1.28]]);
  round('slate',4.65,8.9,1.38,.242,.472);
  round('edge',4.65,8.9,1.943,.076,.654);
  rim('oxide',4.65,8.9,2.298,.347,.041);
  for (const angle of [0,Math.PI/3,-Math.PI/3]) box('oxide',4.65,8.9,2.298,.69,.04,.057,angle);
  round('steel',4.65,8.9,2.31,.088,.08);
  hose('black',.064,[[3.69,10.67,1.74],[3.25,10.27,1.98],[2.798,9.58,1.22],
    [2.732,7.62,.678],[2.899,7.18,.98]]);
}

function impellers({box,round,rim}) {
  box('plate',3.65,8.9,.602,2.26,6.54,.884);
  box('edge',3.65,8.9,1.092,2.39,6.58,.096);
  for (const y of bays) {
    box('black',2.488,y,.581,.083,1.94,.671);
    box('steel',2.43,y,.78,.08,1.52,.083);
    round('black',3.65,y,1.208,.985,.136);
    round('steel',3.65,y,1.34,.95,.128);
    for (let i=0;i<9;i++) {
      const a = 2*Math.PI*i/9;
      box('edge',3.65+.545*Math.cos(a),y+.545*Math.sin(a),1.498,.745,.095,.211,a+.416);
    }
    rim('plate',3.65,y,1.55,.91,.047);
    round('plate',3.65,y,1.515,.312,.239,'z',.2);
    round('oxide',3.65,y,1.687,.136,.126);
  }
}

function returns({box,round,rim}) {
  for (const y of bays) {
    const x = 3.7;
    round('black',x,y,.268,1.021,.216);
    round('plate',x,y,.514,.789,.276,'z',.94);
    round('steel',x,y,1.349,.94,1.394);
    round('edge',x,y,2.173,.94,.254,'z',.76);
    round('black',x,y,2.38,.893,.16);
    round('cream',x,y,2.515,.872,.11);
    round('plate',x,y,2.61,.359,.08);
    rim('oxide',x,y,2.425,.886,.055);
    for (const h of [.779,1.82]) round('oxide',x,y,h,.969,.119);
    for (const d of sides) {
      box('slate',x+d*.866,y,2.403,.176,.422,.416);
      box('edge',x+d*.762,y,2.586,.385,.273,.051);
    }
    box('cream',2.727,y,1.314,.098,.688,.443);
    box('black',2.669,y,1.314,.024,.529,.144);
  }
}

function washdown({box,round,hose}) {
  // A raised lip encloses each grated drain. Supply and recovery lines
  // terminate separately at the deck behind the splash shield.
  box('slate',4.708,8.9,1.374,.128,6.58,2.428);
  for (const x of [4.809,4.968]) {
    round('steel',x,8.9,.52,.072,6.36,'y');
    round('edge',x,11.98,.26,.073,.52);
  }
  for (const y of bays) {
    box('steel',3.5,y,.928,2.178,2.117,.104);
    for (const s of sides) {
      box('edge',3.5+s*1.044,y,1.119,.093,2.117,.294);
      box('plate',3.5,y+s*1.012,1.119,2.0,.092,.294);
      box('steel',2.57,y+s*.856,.522,.161,.154,.724);
    }
    round('black',3.5,y,.99,.248,.02);
    for (let i=-2;i<=2;i++) box('plate',3.5+i*.078,y,1.008,.026,.384,.016);
    hose('black',.084,[[3.5,y,.911],[3.5,y,.616],[3.685,y,.52],[4.81,y,.52]]);
    hose('edge',.061,[[4.968,y,.52],[4.968,y,1.789],[4.794,y,1.929],
      [4.55,y,1.919],[3.941,y,2.358],[3.9,y,2.219]]);
    round('steel',3.9,y,2.174,.232,.172,'z',.123);
    round('black',3.9,y,2.065,.211,.046);
    for (const s of sides) {
      round('black',4.56,y+s*.436,1.923,.123,.175,'x');
      round(s<0?'ion':'oxide',4.45,y+s*.436,1.923,.08,.059,'x');
    }
    box('lamp',4.617,y,2.457,.071,1.69,.059);
  }
}

export function aftOutfit(g) {
  const work = [[plates,shores,clamps],[cartridges,filters,filterSeals],[switchgear,switchgear,lockout],
    [testStand,impellers,bearings],[returns,washdown,cleaners]];
  for (const [i,{z,height}] of carrierDecks.filter(isAftDeck).entries()) {
    const [forward,aft,kit] = work[i];
    for (const side of sides) {
      response(g,side,z);
      const bench = fittings(g,side,-side,z);
      workbench(bench,height-.24);
      kit(bench);
      forward(bank(g,side,1,z),true);
      aft(bank(g,side,-1,z),false);
    }
  }
}
