import { MathUtils } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { flightCell } from './dropshipHull.mjs';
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
  const {halfWidth} = flightCell;
  block(g,'steel',s*(halfWidth+1.3)/2,.14,4.24,halfWidth-1.3,.22,.96);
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
  block(g,'slate',s*1.32,.254,4.24,1.102,.008,.915);
  for (let i=-2;i<=2;i++) block(g,'black',s*1.32,.26,4.24+i*.142,.821,.004,.061);
  block(g,'oxide',s*(halfWidth-.403),.253,4.24,.038,.006,.915);
  for (const t of sides) {
    for (const x of [.83,1.81]) drum(g,'edge',s*x,.26,4.24+t*.402,.014,.004,6).rotation.x = Math.PI/2;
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

// The mount and stencil share the face plane of each removable case.
// Heavy loads ride low. Medical supplies are within reach from the aisle.
const binPitch = .825;
export function missionBins(s) {
  const loads = s < 0
    ? ['Recon gear','Ammunition','Ordnance']
    : ['Restraints','Medical','Suit service'];
  return loads.map((name,i)=>({name,x:s*1.533,y:-.45-i*binPitch,z:4.47}));
}

function binFittings(bin,name,x) {
  // Identify the load even in a cutaway without the printed placards.
  switch (name) {
    case 'Medical':
      block(bin,'cream',x,-.131,.008,.165,.165,.016);
      block(bin,'oxide',x,-.131,.018,.124,.043,.006);
      block(bin,'oxide',x,-.131,.019,.043,.124,.006);
      break;
    case 'Ordnance':
      block(bin,'black',x,-.131,.008,.173,.137,.016);
      for (const offset of [-.055,0,.055]) block(bin,'oxide',x+offset,-.131,.019,.028,.13,.007,-.4);
      break;
    case 'Ammunition':
      for (const offset of [-.052,0,.052]) {
        block(bin,'black',x+offset,-.131,.009,.04,.151,.018);
        block(bin,'cream',x+offset,-.095,.021,.032,.062,.006);
      }
      break;
    case 'Suit service':
      drum(bin,'black',x,-.131,.013,.082,.027,10);
      drum(bin,'edge',x,-.131,.034,.056,.022,10);
      block(bin,'slate',x,-.131,.047,.077,.016,.006,.52);
      break;
    case 'Restraints':
      block(bin,'black',x,-.131,.009,.083,.208,.018);
      block(bin,'edge',x,-.131,.024,.122,.087,.014);
      block(bin,'oxide',x,-.131,.034,.072,.053,.008);
      break;
    case 'Recon gear':
      block(bin,'black',x,-.131,.005,.151,.151,.01);
      for (let i=-1;i<=1;i++) block(bin,'steel',x,-.131+i*.043,.021,.135,.026,.036).rotation.x = -.5;
      break;
  }
}

function transferLocker(g,s) {
  const bins = missionBins(s);
  const rack = station(g,'Mission rack',bins[0].x,0,0);
  // The ladder-side stanchions and shelf noses stay behind the door pulls.
  block(rack,'black',0,-1.275,3.621,1.393,2.61,.042);
  for (const t of sides) {
    block(rack,'steel',t*.679,-1.275,4.046,.056,2.61,.863);
    block(rack,'slate',t*.679,-1.275,4.487,.034,2.56,.019);
  }
  for (let i=0;i<=bins.length;i++) {
    const y = bins[0].y+(.5-i)*binPitch;
    block(rack,'steel',0,y,4.043,1.303,.061,.802);
    block(rack,'edge',0,y,4.446,.727,.019,.008);
  }
  for (const {name,y,z} of bins) {
    const bin = station(rack,'Mission bin · '+name,0,y,z);
    const paint = name==='Medical' ? 'cream' : name==='Ordnance' ? 'oxide' : 'plate';
    loft(bin,'slate',[[-.825,0,-.003,.634,.379,.061],[-.166,0,-.003,.634,.379,.061]]);
    loft(bin,'black',[[-.166,0,0,.643,.37,.053],[-.094,0,0,.622,.354,.061]]);
    loft(bin,paint,[[-.094,0,0,.613,.344,.067],[0,0,0,.565,.303,.065]]);
    block(bin,'black',0,.108,.002,.852,.199,.005);
    // Paired over-centre catches lock the lid to the shell. The transverse
    // pull sits on a pair of lugs with a hand recess behind it.
    block(bin,'black',0,-.131,.005,.368,.144,.011);
    for (const t of sides) {
      const lock = station(bin,'Case latch',t*.502,0,0);
      block(lock,'steel',t*.118,0,.007,.137,.092,.035);
      drum(lock,'edge',t*.177,0,.032,.025,.021,6);
      block(lock,'slate',0,0,.016,.107,.459,.033);
      block(lock,'black',0,.025,.036,.086,.286,.015);
      block(lock,'edge',0,.025,.051,.059,.183,.018);
      block(lock,'oxide',0,-.019,.063,.068,.056,.009);
      drum(lock,'steel',0,.107,.063,.024,.092,8).rotateY(Math.PI/2);
      block(bin,'steel',t*.153,-.131,.043,.046,.069,.086);
      binFittings(bin,name,t*.317);
    }
    drum(bin,'edge',0,-.131,.086,.021,.354,8).rotateY(Math.PI/2);
    block(bin,'slate',0,.254,.006,.638,.023,.012);
  }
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
  const {halfWidth,forward} = flightCell;
  block(g,'plate',0,.14,3.68,2*halfWidth,.22,.16);
  block(g,'plate',0,.14,(4.72+forward)/2,2*halfWidth,.22,forward-4.72);
  for (const [i,s] of sides.entries()) {
    hatchFrame(g,s);
    hatchLeaf(leaves ? leaves[i] : g,s);
    transferLocker(g,s);
  }
  ladder(g);
}
