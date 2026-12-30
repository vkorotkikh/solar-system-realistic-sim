import { MathUtils } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { station } from './panels.mjs';

const sides = [-1,1];

// Drop clear of the compression seal before sliding under the deck. Both
// transforms are absolute so reversing or resetting never accumulates drift.
export function setHatch(leaves,progress) {
  const t = Number.isFinite(progress) ? progress : 0;
  const drop = .036*MathUtils.smoothstep(t,0,.23);
  const travel = .644*MathUtils.smoothstep(t,.23,1);
  for (const [i,s] of sides.entries()) leaves[i].position.set(s*travel,-drop,0);
}

function hatchLeaf(g,s) {
  const x = s*.313;
  // A full-width flange seats against the gasket. Only the bevelled
  // tread rises through the rebate to the finished deck surface.
  block(g,'black',x,.164,4.24,.626,.104,.946);
  block(g,'slate',s*.014,.228,4.24,.028,.024,.87);
  loft(g,'plate',[[.216,s*.304,-4.24,.273,.432,.045],[.242,s*.304,-4.24,.254,.416,.052]])
    .rotation.x = -Math.PI/2;
  for (let n=-3;n<=3;n++) {
    block(g,'steel',s*.337,.244,4.24+n*.109,.323,.004,.047).rotation.y = s*.14;
  }
  block(g,'oxide',s*.091,.244,4.24,.038,.004,.746);
  // The underside is visible at arm's length from the ladder. The lit
  // indicators travel with the centre seam and disappear into the pocket.
  loft(g,'steel',[[-.112,x,4.24,.283,.442,.057],[-.101,x,4.24,.263,.421,.069]])
    .rotation.x = Math.PI/2;
  block(g,'plate',s*.367,.099,4.24,.354,.004,.729);
  block(g,'black',s*.09,.098,4.24,.071,.006,.691);
  for (const t of sides) {
    // The rollers settle onto the cross rails at the end of the drop.
    for (const dx of [.066,.56]) drum(g,'edge',s*dx,.108,4.24+t*.46,.008,.018,8);
    block(g,'hot',s*.09,.093,4.24+t*.208,.028,.004,.193);
    for (const z of [3.98,4.5]) drum(g,'edge',s*(.363+t*.139),.096,z,.015,.006,6).rotation.x = Math.PI/2;
    for (const dx of [.266,.391]) block(g,'cream',s*dx,.095,4.24+t*.057,.033,.004,.155)
      .rotation.y = -s*t*.621;
  }
}

function hatchFrame(g,s) {
  // Leave a real hollow track between Y .052 and .216. At full stroke
  // the outboard end of the plug stops 30 mm short of the pocket wall.
  block(g,'steel',s*1.725,.14,4.24,.85,.22,.96);
  block(g,'slate',s*.943,.041,4.24,.714,.022,.96);
  block(g,'plate',s*.943,.238,4.24,.714,.024,.96);
  block(g,'black',s*.606,.221,4.24,.04,.01,.96);
  block(g,'oxide',s*.606,.251,4.24,.036,.002,.84);
  const z = 4.24+s*.46;
  block(g,'steel',0,.041,z,1.172,.022,.04);
  block(g,'steel',0,.238,z,1.172,.024,.04);
  block(g,'black',0,.221,z,1.172,.01,.04);
  drum(g,'edge',0,.058,z,.006,2.6,8).rotation.y = Math.PI/2;
  block(g,'black',0,.14,4.24+s*.477,2.6,.09,.006);
  block(g,'edge',0,.14,4.24+s*.476,2.6,.025,.005);
  // Removable actuator covers double as tread plates beside the rail.
  block(g,'slate',s*1.215,.254,4.24,.892,.008,.915);
  for (let i=-2;i<=2;i++) block(g,'black',s*1.215,.26,4.24+i*.142,.611,.004,.061);
  block(g,'oxide',s*1.747,.253,4.24,.038,.006,.915);
  for (const t of sides) {
    for (const x of [.83,1.6]) drum(g,'edge',s*x,.26,4.24+t*.402,.014,.004,6).rotation.x = Math.PI/2;
    // Wear-resistant guide shoe under the outboard end of each leaf.
    block(g,'black',s*.991,.053,4.24+t*.317,.612,.002,.035);
    block(g,'steel',s*.675,.317,4.24+t*.473,.119,.134,.124);
    drum(g,'edge',s*.675,.761,4.24+t*.473,.025,.787,10).rotation.x = Math.PI/2;
    for (const y of [.383,.72,1.149]) {
      drum(g,'black',s*.675,y,4.24+t*.473,.038,.055,10).rotation.x = Math.PI/2;
    }
  }
  for (const y of [.72,1.149]) {
    drum(g,'edge',s*.675,y,4.24,.023,1.014,10);
    for (const t of sides) {
      drum(g,'oxide',s*.675,y,4.24+t*.21,.028,.336,10,.028,true);
      for (const d of sides) drum(g,'black',s*.675,y,4.24+t*.21+d*.165,.03,.016,10);
    }
  }
}

function transferLocker(g,s,y) {
  const locker = station(g,'Transfer locker',s*1.533,y,4.409);
  block(locker,'steel',0,0,-.404,1.342,1.083,.808);
  loft(locker,'black',[[0,0,0,.631,.508,.043],[.023,0,0,.616,.493,.056]]);
  loft(locker,'plate',[[.023,0,0,.584,.464,.066],[.062,0,0,.549,.432,.067]]);
  // Angled louvres, a recessed pull and a flat strip below for the stencil.
  loft(locker,'slate',[[.062,0,.234,.445,.112,.035],[.077,0,.234,.423,.099,.032]]);
  block(locker,'black',0,.234,.078,.796,.168,.006);
  for (let i=-2;i<=2;i++) block(locker,'steel',0,.234+i*.032,.087,.753,.018,.026).rotation.x = -.48;
  block(locker,'oxide',0,.036,.066,.88,.026,.008);
  loft(locker,'slate',[[.062,0,-.113,.229,.095,.032],[.084,0,-.113,.206,.081,.021]]);
  block(locker,'black',0,-.113,.088,.349,.125,.012);
  for (const t of sides) {
    block(locker,'steel',t*.646,0,.088,.05,1.083,.176);
    block(locker,'steel',t*.136,-.113,.123,.04,.059,.082);
    drum(locker,'edge',t*.136,-.113,.169,.013,.011,6);
    block(locker,'black',s*.552,t*.294,.057,.093,.181,.072);
    drum(locker,'steel',s*.569,t*.294,.097,.023,.152,8).rotation.x = Math.PI/2;
    drum(locker,'edge',-s*.478,t*.294,.068,.021,.011,6);
  }
  drum(locker,'edge',0,-.113,.149,.021,.31,8).rotation.y = Math.PI/2;
  block(g,'slate',s*.847,y,4.093,.063,.906,.826);
  block(g,'oxide',s*.81,y+.26,4.093,.021,.053,.782);
  for (let i=0; i<4; i++) block(g,'black',s*.805,y-.29+.058*i,4.093,.02,.035,.469);
}

function ladder(g) {
  // Recessed cable bay behind the steel stiles. Leave space for fingers
  // and boot toes behind the rungs, with shielded work strips either side.
  loft(g,'slate',[[3.6,0,-1.28,.795,1.297,.119],[3.653,0,-1.28,.759,1.258,.132]]);
  for (let i=0;i<3;i++) {
    const y = -2.128+i*.804;
    loft(g,'black',[[3.653,0,y,.269,.39,.053],[3.669,0,y,.255,.377,.056]]);
    loft(g,'plate',[[3.669,0,y,.222,.346,.044],[3.682,0,y,.211,.334,.043]]);
    // Space the markings to read through the rungs on approach.
    const arrow = -2.33+i*.892;
    for (const s of sides) block(g,'cream',s*.084,arrow,3.684,.191,.022,.004,-s*.434);
  }
  // The foot plate meets the grated aisle between the two locker banks.
  block(g,'slate',0,-2.573,4.359,1.565,.014,.719);
  for (const s of sides) {
    for (let i=-1;i<=1;i++) block(g,'black',s*.324,-2.564,4.359+i*.161,.536,.004,.056);
    block(g,'oxide',s*.697,-2.564,4.359,.047,.004,.684);
    const x = s*.301;
    block(g,'steel',x,-1.277,3.883,.049,2.606,.069);
    block(g,'black',x,-1.277,3.92,.021,2.606,.012);
    block(g,'plate',x,-2.542,3.884,.128,.076,.214);
    for (let i=0; i<5; i++) {
      const y = -2.325+i*.54;
      block(g,'steel',x,y,3.746,.068,.074,.224);
      block(g,'black',x,y,3.667,.096,.126,.042);
    }
    drum(g,'steel',s*.427,-1.274,3.693,.022,2.557,8).rotation.x = Math.PI/2;
    block(g,'black',s*.58,-.785,3.687,.16,1.35,.092);
    block(g,'lamp',s*.58,-.785,3.737,.044,1.107,.021);
    for (const y of [-1.352,-.784,-.218]) {
      block(g,'steel',s*.58,y,3.751,.109,.041,.033);
      block(g,'steel',s*.427,y,3.695,.079,.039,.083);
    }
    for (const t of sides) block(g,'edge',s*.58+t*.052,-.785,3.744,.012,1.23,.03);
  }
  for (let i=0; i<9; i++) {
    const y = -2.299+i*.268;
    block(g,'steel',0,y,3.942,.675,.048,.137);
    for (const z of [3.901,3.936,3.971]) block(g,'edge',0,y+.026,z,.564,.008,.013);
    block(g,'oxide',0,y+.017,3.999,.558,.032,.038);
    for (const s of sides) drum(g,'edge',s*.301,y,4.011,.016,.012,6);
  }
}

export function companionway(g,leaves) {
  block(g,'plate',0,.14,3.68,4.3,.22,.16);
  block(g,'plate',0,.14,6.72,4.3,.22,4);
  for (const [i,s] of sides.entries()) {
    hatchFrame(g,s);
    hatchLeaf(leaves ? leaves[i] : g,s);
    block(g,'black',s*1.533,-1.275,3.994,1.28,2.61,.788);
    for (const y of [-1.87,-.721]) transferLocker(g,s,y);
  }
  ladder(g);
}
