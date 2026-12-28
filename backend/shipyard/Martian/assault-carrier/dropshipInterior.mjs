import { Group } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { poweredSuit } from './armor.mjs';
import { stencil } from './panels.mjs';

// Dropship axes. The ramp faces +Z, the flight deck is above the cabin
// along +Y. Cutting away the -X side shows the starboard row in elevation.
const sides = [-1, 1];
const deck = -2.58;
const signal = material('hot').clone();
signal.name = 'Jump lights';
signal.color.setHex(0xff230a);
signal.emissive.setHex(0xff1708);
const webbing = material('oxide').clone();
webbing.name = 'Restraint webbing';
webbing.color.setHex(0xff932e);
webbing.metalness = 0;
webbing.roughness = .86;

function station(g,name,x,y,z,yaw=0) {
  const frame = new Group();
  frame.name = name;
  frame.position.set(x,y,z);
  frame.rotation.y = yaw;
  g.add(frame);
  return frame;
}

// Seat-local axes face +Z. Only the seat pan pivots up. The slots in
// the upper frame carry the restraint reels and suit attachment rail.
function seat(g, folded, pilot=false) {
  const tilt = pilot ? -.22 : -.09;
  const back = station(g,'Harness frame',0,.51,0);
  back.rotation.x = tilt;
  loft(back,'black',[[-.13,0,.58,.355,.635,.102],[.015,0,.58,.35,.635,.102]]);
  loft(back,'plate',[[.015,0,.59,.322,.61,.085],[.067,0,.59,.30,.57,.065]]);
  for (const [y,w,h] of [[.205,.247,.172],[.603,.269,.204],[1.007,.206,.134]]) {
    loft(back,'slate',[[.064,0,y,w,h,.057],[.118,0,y,w-.027,h-.024,.046]]);
  }
  for (const s of sides) {
    block(back,'steel',s*.313,.52,.071,.059,.81,.15);
    block(back,'oxide',s*.25,1.006,.121,.065,.29,.235);
    block(back,'oxide',s*.119,.414,.139,.059,.802,.024,s*-.185).material = webbing;
    block(back,'edge',s*.162,.647,.158,.073,.046,.022,s*-.185);
    block(back,'black',s*.19,.847,.151,.099,.075,.054);
    block(back,'edge',s*.184,.842,.184,.062,.027,.01);
  }
  drum(back,'steel',0,.073,.152,.079,.063,10);
  drum(back,'oxide',0,.073,.194,.047,.029,10);
  const pan = station(g,folded?'Folded pan':'Seat pan',0,.476,.212);
  pan.rotation.x = folded ? -Math.PI/2 : 0;
  block(pan,'steel',0,-.065,.205,.625,.081,.437);
  block(pan,'black',0,.005,.213,.556,.063,.397);
  for (const s of sides) {
    block(pan,'plate',s*.264,-.121,.209,.04,.033,.381);
    drum(g,'edge',s*.314,.433,.191,.066,.068,12).rotation.y = Math.PI/2;
    if (!folded) block(g,'steel',s*.272,.274,.168,.046,.05,.594).rotation.x = -.591;
  }
  if (folded) block(pan,'oxide',0,-.114,.368,.34,.03,.046);
}

function marineBay(g,s,open,loaded) {
  // Six folding seats and two separately clamped suits per side.
  const face = -s*Math.PI/2;
  block(g,'slate',s*2.213,-1.27,9.23,.072,2.54,9.08);
  for (const y of [-2.387,-.617]) block(g,'steel',s*2.105,y,9.23,.15,.087,9.08);
  for (let i=0; i<6; i++) {
    const z = 5.22+i*.94;
    const chair = station(g,'Marine seat '+(i+1),s*1.914,deck,z,face);
    block(chair,'plate',0,1.305,-.231,.877,2.452,.053);
    for (const t of sides) {
      block(chair,'black',t*.29,.972,-.169,.134,1.69,.105);
      block(chair,'edge',t*.29,1.929,-.101,.036,1.025,.048);
      block(chair,'steel',t*.041,2.024,-.16,.044,.815,.062,t*-.736);
      block(chair,'black',t*.203,2.304,-.08,.167,.062,.024);
    }
    block(chair,'steel',.431,1.319,-.142,.086,2.402,.222);
    for (const y of [.281,1.8,2.343]) block(chair,'edge',.431,y,-.017,.104,.086,.044);
    block(chair,'black',.431,1.974,-.02,.147,.168,.095);
    block(chair,'hot',.431,1.974,.037,.103,.07,.021).material = signal;
    block(chair,'black',0,2.502,.003,.721,.127,.529);
    block(chair,'lamp',0,2.424,.14,.423,.03,.09);
    seat(chair,i===0);
  }
  for (const z of [11.265,12.76]) {
    const rack = station(g,'Goliath clamp',s*1.53,deck,z,face);
    block(rack,'black',0,1.283,-.536,1.384,2.566,.206);
    block(rack,'steel',0,.052,-.054,1.207,.104,1.032);
    block(rack,'oxide',0,.083,.454,.921,.051,.037);
    for (const t of sides) {
      block(rack,'oxide',t*.153,1.658,-.383,.076,.302,.105);
      block(rack,'edge',t*.592,1.32,-.32,.066,2.473,.158);
      block(rack,'plate',t*.607,1.905,-.066,.155,1.125,.429);
      for (const y of [.335,1.426,2.193]) {
        block(rack,'steel',t*.568,y,-.005,.165,.162,.676);
        block(rack,'oxide',t*.557,y,.343,.138,.118,.062);
      }
      block(rack,'hot',t*.613,1.967,.163,.066,.088,.039).material = signal;
    }
    block(rack,'edge',0,2.475,-.015,1.307,.178,.784);
    block(rack,'black',0,2.445,.394,.69,.119,.054);
    block(rack,'lamp',0,2.444,.43,.435,.042,.031);
    // On landing the foremost starboard suit has moved to the airlock.
    if (!loaded || (open && s>0 && z===12.76)) continue;
    const suit = station(rack,'Goliath',0,.107,0);
    suit.rotation.x = -Math.PI/2;
    poweredSuit(suit,0,0,0);
  }
}

function companionway(g) {
  // The upper deck stops short of the nose. The gasketed sliding hatch
  // occupies the slot between the ladder and the cockpit floor.
  block(g,'plate',0,.14,3.68,4.3,.22,.16);
  block(g,'plate',0,.14,6.72,4.3,.22,4);
  block(g,'black',0,.134,4.24,1.252,.165,.96);
  for (const s of sides) {
    block(g,'steel',s*1.387,.14,4.24,1.526,.22,.96);
    block(g,'oxide',s*.605,.201,4.24,.055,.089,.96);
    block(g,'edge',s*.305,.224,4.24,.527,.039,.862);
    for (const z of [3.767,4.713]) {
      block(g,'black',s*.675,.699,z,.052,.9,.056);
      block(g,'edge',s*.675,.331,z,.106,.163,.109);
    }
    for (const y of [.72,1.149]) drum(g,'edge',s*.675,y,4.24,.027,1,8);
    block(g,'steel',s*.301,-1.277,3.883,.049,2.606,.069);
    for (let i=0; i<5; i++) block(g,'steel',s*.301,-2.325+i*.54,3.746,.068,.074,.224);
    // Transfer-lock lockers sit outside the climb path.
    for (const y of [-1.87,-.721]) {
      block(g,'steel',s*1.533,y,4.093,1.342,1.083,.983);
      block(g,'slate',s*.847,y,4.093,.063,.906,.826);
      block(g,'oxide',s*.81,y+.26,4.093,.021,.053,.782);
      for (let i=0; i<4; i++) block(g,'black',s*.805,y-.29+.058*i,4.093,.02,.035,.469);
    }
  }
  for (let i=0; i<9; i++) {
    const y = -2.299+i*.268;
    block(g,'edge',0,y,3.942,.675,.048,.137);
    block(g,'oxide',0,y+.017,3.993,.594,.033,.053);
  }
}

function flightDeck(g,s) {
  block(g,'slate',s*2.101,1.437,5.775,.092,2.348,5.874);
  block(g,'oxide',s*2.041,1.117,5.775,.043,.113,5.874);
  stencil(g,'MCRN',.23,s*2.015,1.551,4.185,-s);
  for (const z of [3.706,5.56,7.565]) {
    block(g,'black',s*1.27,2.562,z,.812,.176,1.782);
    for (const d of sides) block(g,'lamp',s*1.27+d*.287,2.464,z,.082,.03,1.448);
    block(g,'steel',s*1.934,2.244,z-.554,.189,.783,.198,s*.268);
    block(g,'steel',s*2.011,1.057,z-.449,.074,1.55,.121);
    block(g,'black',s*1.986,2.133,z+.348,.142,.198,1.16);
    for (let i=0;i<3;i++) block(g,'steel',s*1.913,2.072+i*.061,z+.348,.044,.025,1.08);
    block(g,'steel',s*2.017,.585,z+.274,.088,.456,1.123);
    block(g,'black',s*1.965,.677,z+.274,.039,.053,.34);
  }
  for (const z of [5.34,7.375]) {
    const cockpit = station(g,'Flight station',s*1.187,.25,z);
    drum(cockpit,'black',0,.139,.18,.259,.263,12).rotation.x = Math.PI/2;
    block(cockpit,'plate',0,.31,.16,.624,.109,.713);
    seat(cockpit,false,true);
    for (const t of sides) {
      block(cockpit,'black',t*.425,.615,.325,.154,.25,.714);
      block(cockpit,'oxide',t*.425,.771,.543,.138,.058,.203);
      block(cockpit,'black',t*.425,.86,.543,.069,.138,.079,-t*.152);
      block(cockpit,'plate',t*.405,.392,.918,.116,.784,.298);
      block(cockpit,'black',t*.467,.409,.922,.026,.531,.136);
      block(cockpit,'ion',t*.598,.851,.931,.019,.027,.39);
    }
    block(cockpit,'slate',0,.852,.917,1.196,.172,.578);
    for (let i=-5; i<=5; i++) {
      block(cockpit,i%5===0?'hot':'edge',i*.086,.952,.76,.057,.033,.132);
    }
    const panel = station(cockpit,'Flight instruments',0,1.214,1.011);
    panel.rotation.x = .223;
    block(panel,'steel',0,0,0,1.202,.621,.129);
    block(panel,'black',0,0,-.079,1.118,.529,.044);
    for (const t of sides) {
      block(panel,'ion',t*.31,.151,-.109,.411,.033,.025);
      for (let row=0;row<4;row++) {
        block(panel,row===2?'hot':'edge',t*.31,.049-row*.062,-.11,.335-row*.064,.022,.024);
      }
    }
  }
}

function airlock(g,open) {
  // Forward pressure doors isolate the ramp vestibule from the squad.
  for (const z of [13.85,16.65]) {
    block(g,'steel',0,-.055,z,4.482,.16,.291);
    block(g,'lamp',0,-.148,z,1.721,.029,.063);
    for (const s of sides) {
      block(g,'steel',s*1.697,-1.344,z,1.106,2.409,.241);
      block(g,'edge',s*1.13,-1.344,z,.06,2.426,.284);
      if (!open) {
        block(g,'plate',s*.554,-1.351,z,1.106,2.43,.16);
        block(g,'oxide',s*.048,-1.351,z,.081,2.43,.217);
      }
    }
  }
  for (const s of sides) {
    block(g,'plate',s*2.147,-1.277,15.25,.17,2.605,2.618);
    block(g,'black',s*2.026,-1.274,15.25,.094,2.308,1.824);
    block(g,'steel',s*1.959,-1.275,15.25,.076,2.156,1.734);
    for (const t of sides) {
      block(g,'edge',s*1.923,-1.275,15.25+t*.762,.053,2.05,.061);
      for (let i=0;i<5;i++) {
        drum(g,'black',s*1.894,-2.013+i*.369,15.25+t*.633,.031,.035,8).rotation.y = Math.PI/2;
      }
    }
    block(g,'black',s*1.898,-1.268,15.25,.087,.215,.209);
    block(g,'hot',s*1.838,-1.268,15.25,.042,.093,.105);
    stencil(g,'MCRN',.152,s*1.892,-.777,15.25,-s);
    block(g,'lamp',s*1.394,-.021,15.25,.102,.081,2.251);
    for (let i=0;i<10;i++) block(g,'oxide',s*1.174,-2.542,14.144+i*.241,.096,.028,.09);
  }
}

export function dropshipInterior(g,open=false,loaded=true) {
  companionway(g);
  airlock(g,open);
  for (const s of sides) {
    marineBay(g,s,open,loaded);
    flightDeck(g,s);
    block(g,'oxide',s*.894,-2.553,8.739,.061,.033,9.951);
    for (let i=0;i<18;i++) {
      block(g,'edge',s*.967,-2.55,4.113+i*.537,.059,.042,.138);
      block(g,'lamp',s*.743,-.022,4.113+i*.537,.078,.076,.35);
    }
  }
}
