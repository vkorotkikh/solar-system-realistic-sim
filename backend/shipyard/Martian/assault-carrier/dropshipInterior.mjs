import { Group } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { poweredSuit } from './armor.mjs';
import { stencil } from './panels.mjs';
import { aftDoor, lockLength, marineCell, rampDoor } from './dropshipHull.mjs';

// Dropship axes. The ramp faces +Z, the flight deck is above the cabin
// along +Y. Cutting away the -X side shows the starboard row in elevation.
const sides = [-1, 1];
const { floor:deck, halfWidth, aft, forward } = marineCell;
const seatPitch = 1.05;
const suitStations = [11.98, 13.67];
const signal = material('hot').clone();
signal.name = 'Jump lights';
signal.color.setHex(0xff230a);
signal.emissive.setHex(0xff1708);
const webbing = material('oxide').clone();
webbing.name = 'Restraint webbing';
webbing.color.setHex(0x965638);
webbing.metalness = 0;
webbing.roughness = .86;
const pad = material('slate').clone();
pad.name = 'Marine seat bolsters';
pad.color.setHex(0x26313a);
pad.metalness = 0;
pad.roughness = .94;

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
    loft(back,'slate',[[.064,0,y,w,h,.057],[.118,0,y,w-.027,h-.024,.046]]).material = pad;
    for (const t of sides) block(back,'black',0,y+t*.036,.118,w*1.26,.008,.006);
  }
  for (const s of sides) {
    block(back,'steel',s*.313,.52,.071,.059,.81,.15);
    loft(back,'slate',[
      [.065,s*.255,1.006,.053,.158,.033],[.202,s*.255,1.006,.052,.142,.024],
      [.254,s*.255,.987,.04,.094,.019],
    ]).material = pad;
    block(back,'oxide',s*.255,.989,.253,.054,.091,.015);
    block(back,'black',s*.318,.604,.142,.054,.55,.071);
    for (const h of [.415,.811]) block(back,'steel',s*.316,h,.184,.061,.041,.027);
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
  block(pan,'black',0,.005,.213,.556,.063,.397).material = pad;
  for (const h of [.136,.269]) block(pan,'black',0,.037,h,.431,.007,.008);
  for (const s of sides) {
    block(pan,'plate',s*.264,-.121,.209,.04,.033,.381);
    block(pan,'slate',s*.286,.007,.19,.077,.092,.418).material = pad;
    drum(g,'steel',s*.314,.433,.191,.072,.068,12).rotation.y = Math.PI/2;
    drum(g,'black',s*.352,.433,.191,.041,.016,8).rotation.y = Math.PI/2;
    if (folded) continue;
    block(g,'steel',s*.272,.254,.215,.078,.067,.603).rotation.x = -.549;
    if (!pilot) {
      block(g,'edge',s*.266,.077,.419,.046,.045,.755);
      block(g,'steel',s*.266,.099,.727,.081,.082,.168);
    }
  }
  if (!folded && !pilot) {
    block(g,'black',0,.124,.744,.598,.07,.174);
    for (const z of [.69,.743,.796]) block(g,'edge',0,.156,z,.554,.009,.013);
  }
  if (folded) block(pan,'oxide',0,-.114,.368,.34,.03,.046);
}

// Articulated restraint jaws stow above the folding seats. The clear
// central aisle extends past their tips, through the two pressure doors.
function restraint(chair) {
  block(chair,'black',0,2.486,.281,.864,.158,.995);
  block(chair,'steel',0,2.402,.124,.659,.084,.629);
  for (const t of sides) {
    const x = t*.271;
    const pivot = station(chair,'Restraint hinge',x,2.339,.211);
    drum(pivot,'steel',0,0,0,.091,.137,10).rotation.y = Math.PI/2;
    drum(pivot,'black',0,0,0,.052,.149,10).rotation.y = Math.PI/2;
    // Chamfered arms bend down and then return toward the ceiling rail.
    loft(pivot,'slate',[
      [.012,0,0,.059,.071,.022],[.178,0,-.125,.068,.087,.025],
      [.334,0,-.125,.068,.087,.025],[.499,0,-.033,.052,.059,.019],
    ]);
    block(pivot,'edge',0,-.201,.255,.097,.035,.141);
    loft(pivot,'oxide',[[.463,0,-.042,.056,.058,.014],[.52,0,-.042,.049,.043,.012]]);
    block(pivot,'black',0,-.042,.525,.064,.046,.011);
    block(pivot,'edge',0,-.042,.531,.043,.009,.004);
  }
  block(chair,'black',0,2.299,.699,.443,.073,.074);
}

// A fixed saddle and telescoping jaw. The axle and wear shoe are visible
// from the length of the aisle even when a suit hides the back plate.
function clampJaw(rack,t,y) {
  const x = t*.568;
  loft(rack,'steel',[
    [-.343,x,y,.083,.128,.024],[-.058,x,y,.079,.106,.017],[.089,x,y,.069,.077,.026],
  ]);
  // The ram ends are buried inside the two castings.
  drum(rack,'edge',x,y,.16,.046,.186,8,.046,true);
  for (const z of [.086,.202]) drum(rack,'black',x,y,z,.062,.033,8);
  loft(rack,'plate',[
    [.21,x,y,.081,.085,.028],[.293,x,y,.086,.081,.027],[.347,t*.547,y,.07,.065,.018],
  ]);
  drum(rack,'black',x,y,.267,.053,.187,8).rotation.y = Math.PI/2;
  drum(rack,'edge',x,y,.267,.03,.193,6).rotation.y = Math.PI/2;
  loft(rack,'oxide',[[.347,t*.547,y,.07,.065,.018],[.361,t*.547,y,.061,.059,.018]]);
  block(rack,'black',t*.547,y,.368,.079,.061,.014);
  for (const h of [-.013,.013]) block(rack,'edge',t*.547,y+h,.376,.051,.006,.003);
}

function suitClamp(rack) {
  loft(rack,'black',[[-.639,0,1.283,.692,1.283,.091],[-.433,0,1.283,.68,1.279,.116]]);
  loft(rack,'steel',[[-.433,0,1.28,.53,1.149,.132],[-.396,0,1.28,.502,1.124,.154]]);
  loft(rack,'slate',[[-.396,0,1.28,.47,1.069,.143],[-.381,0,1.28,.437,1.036,.135]]);
  // Umbilical coupling and its spring shutters, recessed between the guides.
  block(rack,'black',0,1.318,-.376,.564,1.913,.029);
  for (const [finish,r,z] of [['steel',.163,-.35],['edge',.127,-.33],['black',.106,-.315]]) {
    drum(rack,finish,0,1.349,z,r,.036,14);
  }
  for (const x of [-.048,0,.048]) drum(rack,'steel',x,1.349,-.296,.017,.007,6);
  for (let i=0;i<6;i++) block(rack,'steel',0,.618+i*.065,-.358,.462,.024,.029).rotation.x = .47;
  block(rack,'steel',0,.052,-.054,1.207,.104,1.032);
  block(rack,'oxide',0,.083,.454,.921,.051,.037);
  for (const t of sides) {
    // Colour-coded feeds run into a pair of captive couplings.
    drum(rack,t>0?'oxide':'steel',t*.141,1.798,-.337,.023,.502,8,.023,true).rotation.x = Math.PI/2;
    for (const y of [1.578,2.018]) {
      block(rack,'plate',t*.141,y,-.337,.079,.068,.087);
      block(rack,'edge',t*.141,y,-.293,.045,.013,.006);
    }
    for (const x of [.151,.355]) block(rack,'black',x*t,.106,-.012,.058,.008,.727);
    block(rack,'black',t*.592,1.32,-.32,.138,2.473,.158);
    drum(rack,'edge',t*.572,1.295,-.221,.036,2.39,8,.036,true).rotation.x = Math.PI/2;
    for (const y of [.335,1.426,2.193]) clampJaw(rack,t,y);
    loft(rack,'steel',[[-.285,t*.606,1.967,.078,.159,.021],[.138,t*.606,1.967,.064,.113,.023]]);
    block(rack,'black',t*.606,1.967,.145,.112,.182,.018);
    for (const h of [-.034,0,.034]) {
      block(rack,'hot',t*.606,1.967+h,.163,.061,.019,.019).material = signal;
    }
  }
  loft(rack,'steel',[[-.407,0,2.475,.653,.089,.036],[.313,0,2.475,.65,.087,.032],
    [.393,0,2.468,.576,.064,.027]]);
  loft(rack,'black',[[.39,0,2.453,.448,.065,.021],[.418,0,2.453,.412,.055,.019]]);
  block(rack,'edge',0,2.453,.417,.556,.067,.009);
  block(rack,'lamp',0,2.453,.423,.493,.039,.008);
  for (const t of sides) {
    for (const x of [.127,.228]) block(rack,'steel',t*x,2.453,.427,.011,.058,.012);
    drum(rack,'steel',t*.353,2.454,.423,.027,.013,8);
    drum(rack,'edge',t*.353,2.454,.431,.012,.007,6);
  }
}

function marineBay(g,s,open,loaded) {
  // Six folding seats and two separately clamped suits per side.
  const face = -s*Math.PI/2;
  const mid = (aft+forward)/2;
  block(g,'slate',s*(halfWidth-.036),-1.27,mid,.072,2.54,forward-aft).name = 'Marine cabin lining';
  for (const y of [-2.387,-.617]) block(g,'steel',s*(halfWidth-.145),y,mid,.15,.087,forward-aft);
  for (let i=0; i<6; i++) {
    const z = 5.23+i*seatPitch;
    const chair = station(g,'Marine seat '+(i+1),s*(halfWidth-.336),deck,z,face);
    loft(chair,'plate',[[-.258,0,1.305,.504,1.226,.075],[-.206,0,1.305,.477,1.19,.082]]);
    loft(chair,'slate',[[-.206,0,1.932,.335,.26,.043],[-.185,0,1.932,.298,.221,.037]]);
    for (const t of sides) {
      block(chair,'black',t*.29,.972,-.169,.134,1.69,.105);
      block(chair,'edge',t*.29,1.929,-.101,.036,1.025,.048);
      block(chair,'steel',t*.041,2.024,-.16,.044,.815,.062,t*-.736);
      block(chair,'black',t*.203,2.304,-.08,.167,.062,.024);
    }
    block(chair,'steel',.453,1.319,-.142,.102,2.402,.222);
    block(chair,'slate',.453,1.14,-.021,.084,1.336,.036);
    for (const y of [.281,.447,1.767,2.343]) block(chair,'edge',.453,y,-.017,.122,.086,.044);
    block(chair,'edge',.453,1.063,.102,.042,.883,.049);
    for (const y of [.631,1.497]) block(chair,'steel',.453,y,.054,.071,.063,.162);
    for (let n=0;n<4;n++) block(chair,'black',.451,1.573+n*.039,.007,.065,.017,.013);
    loft(chair,'black',[[-.083,.435,1.974,.099,.095,.021],[.054,.435,1.974,.087,.087,.02]]);
    block(chair,'steel',.435,1.974,.058,.143,.124,.018);
    for (const t of sides) block(chair,'hot',.435+t*.036,1.974,.068,.047,.083,.014).material = signal;
    block(chair,'black',.435,1.974,.076,.149,.012,.01);
    restraint(chair);
    seat(chair,i===0);
  }
  for (const z of suitStations) {
    const rack = station(g,'Goliath clamp',s*(halfWidth-.72),deck,z,face);
    suitClamp(rack);
    // On landing the foremost starboard suit has moved to the airlock.
    if (!loaded || (open && s>0 && z===suitStations[1])) continue;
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
    // Recess the locker pulls behind the original forward edge at Z 4.585.
    for (const y of [-1.87,-.721]) {
      const locker = station(g,'Transfer locker',s*1.533,y,4.409);
      block(locker,'steel',0,0,-.404,1.342,1.083,.808);
      loft(locker,'black',[[0,0,0,.631,.508,.043],[.023,0,0,.616,.493,.056]]);
      loft(locker,'plate',[[.023,0,0,.584,.464,.066],[.062,0,0,.549,.432,.067]]);
      block(locker,'black',0,.233,.066,.806,.178,.024);
      for (let i=-2;i<=2;i++) block(locker,'steel',0,.233+i*.032,.078,.753,.018,.026).rotation.x = -.48;
      block(locker,'oxide',0,-.19,.068,.881,.037,.014);
      block(locker,'slate',0,-.113,.077,.382,.171,.054);
      for (const t of sides) {
        block(locker,'steel',t*.646,0,.088,.05,1.083,.176);
        block(locker,'steel',t*.13,-.113,.117,.046,.063,.091);
      }
      drum(locker,'edge',0,-.113,.155,.021,.308,8).rotation.y = Math.PI/2;
      block(g,'slate',s*.847,y,4.093,.063,.906,.826);
      block(g,'oxide',s*.81,y+.26,4.093,.021,.053,.782);
      for (let i=0; i<4; i++) block(g,'black',s*.805,y-.29+.058*i,4.093,.02,.035,.469);
    }
  }
  // The landing light marks the hatch, outboard of the ladder grips.
  for (const s of sides) {
    block(g,'black',s*.58,-.785,3.661,.16,1.35,.127);
    block(g,'lamp',s*.58,-.785,3.729,.044,1.107,.021);
    for (const y of [-1.256,-.784,-.312]) block(g,'steel',s*.58,y,3.742,.099,.041,.033);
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
  // One pair abreast. The space aft of the pilots is the landing for the
  // interdeck ladder, with a clear approach to both seats from the center.
  for (const x of [.43,1.63]) {
    block(g,'steel',s*x,.254,6.12,.074,.012,2.66);
    for (let n=0;n<6;n++) block(g,'black',s*x,.261,4.98+.432*n,.039,.007,.169);
  }
  const cockpit = station(g,'Flight station',s*1.03,.25,7.375);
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

// Three overlapping leaves per side nest in a 780 mm pocket. The same
// door frames stay in the model when open, leaving 2.94 × 2.42 m clear.
function pressureDoor(g,z,open) {
  const door = station(g,'Pressure door',0,deck,z);
  block(door,'steel',0,2.534,0,4.49,.151,.36);
  block(door,'black',0,2.438,0,3.06,.041,.331);
  for (const s of sides) {
    block(door,'black',s*1.89,1.226,0,.707,2.452,.351);
    block(door,'edge',s*1.51,1.22,0,.076,2.44,.371);
    for (const t of sides) {
      const face = t*.179;
      block(door,'plate',s*1.872,1.219,face,.642,2.405,.03);
      block(door,'slate',s*1.884,1.273,t*.201,.506,1.91,.038);
      block(door,'steel',s*1.884,1.294,t*.228,.316,.623,.043);
      block(door,open?'ion':'hot',s*1.884,1.464,t*.254,.214,.079,.015);
      for (const y of [.259,1.084,2.27]) block(door,'black',s*1.588,y,t*.213,.135,.097,.062);
      block(door,'lamp',s*.787,2.517,t*.181,1.334,.033,.02);
    }
    for (let i=0;i<3;i++) {
      const x = s*(open ? 1.735+.052*i : .245+.49*i);
      const track = -.04 + (i-1)*.087;
      block(door,'slate',x,1.214,track,.501,2.428,.08);
      for (const y of [.52,1.77]) block(door,'plate',x,y,track-.043,.381,.785,.012);
      if (i===0) block(door,'oxide',x-s*.218,1.215,track-.045,.051,2.43,.019);
    }
  }
}

function airlock(g,open) {
  // Keep the full-width threshold flush for the foot of a Goliath.
  pressureDoor(g,aftDoor,open);
  pressureDoor(g,rampDoor,open);
  const mid = (aftDoor+rampDoor)/2;
  const panel = lockLength-.42;
  for (const s of sides) {
    const wall = station(g,'Airlock lining',s*2.247,deck,mid,-s*Math.PI/2);
    block(wall,'slate',0,1.305,.043,panel,2.61,.086);
    loft(wall,'plate',[[.086,0,1.304,panel/2-.104,1.268,.15],[.168,0,1.304,panel/2-.176,1.203,.174]]);
    loft(wall,'black',[[.168,0,1.316,.891,1.171,.156],[.193,0,1.316,.868,1.149,.156]]);
    loft(wall,'steel',[[.193,0,1.316,.818,1.108,.129],[.225,0,1.316,.761,1.055,.115]]);
    stencil(g,'MCRN',.137,s*2.015,-.604,mid,-s);
    for (const t of sides) {
      block(wall,'black',t*1.168,1.292,.192,.272,1.878,.065);
      block(wall,'edge',t*1.168,1.326,.343,.059,1.489,.064);
      for (const h of [.59,2.064]) block(wall,'steel',t*1.168,h,.298,.116,.098,.243);
      for (const y of [.42,.823,1.226,1.629,2.032]) {
        drum(wall,'black',t*.644,y,.228,.028,.013,8);
      }
    }
    loft(wall,'black',[[.223,0,.66,.527,.216,.062],[.24,0,.66,.48,.192,.048]]);
    for (let i=0;i<6;i++) block(wall,'steel',0,.531+.052*i,.254,.834,.028,.045).rotation.x = .51;
    block(wall,'black',0,1.307,.243,1.318,.242,.038);
    block(wall,'edge',0,1.307,.271,1.194,.067,.046);
    loft(wall,'oxide',[[.29,0,1.307,.147,.099,.038],[.324,0,1.307,.114,.083,.029]]);
    drum(wall,'black',0,1.307,.327,.07,.019,12);
    drum(wall,'edge',0,1.307,.34,.048,.01,10);
    block(wall,'slate',0,1.307,.346,.067,.012,.005,.69);
    loft(wall,'black',[[.223,0,2.342,.681,.078,.025],[.255,0,2.342,.645,.058,.019]]);
    block(wall,'lamp',0,2.342,.263,1.186,.046,.022);
    block(g,'slate',s*1.316,-.07,mid,.261,.034,panel-.2);
    for (let i=-2;i<=2;i++) {
      block(wall,'steel',i*.23,2.342,.273,.019,.096,.018);
      block(g,'steel',s*1.316,-.099,mid+i*.55,.134,.017,.029);
    }
    block(g,'black',s*1.316,-.024,mid,.184,.106,panel-.11);
    block(g,'lamp',s*1.316,-.084,mid,.078,.024,panel-.282);
    for (let i=0;i<14;i++) {
      block(g,'oxide',s*1.391,deck+.006,mid+(i-6.5)*(panel-.3)/13,.154,.012,.095).rotation.y = -s*.57;
    }
  }
}

// A shallow, aft-facing descent display hangs beneath the overhead trunk.
// Keep the centerline clear to suit height, including beneath the bezel.
function descentDisplay(g) {
  const screen = station(g,'Descent monitor',0,-.126,8.024);
  screen.rotation.x = -.278;
  loft(screen,'steel',[[-.076,0,0,.344,.123,.026],[.081,0,0,.376,.133,.025]]);
  block(screen,'black',0,0,-.078,.646,.209,.011);
  for (const s of sides) {
    block(screen,'steel',s*.348,-.026,.002,.062,.183,.18);
    block(screen,'edge',s*.348,-.019,-.09,.032,.11,.012);
    for (const n of [0,1,2]) block(screen,'ion',s*(.271-n*.047),.074,-.085,.034,.008,.004);
  }
  block(screen,'ion',0,.073,-.085,.227,.006,.004);
  for (let i=0;i<9;i++) {
    const x = -.27+i*.0675;
    block(screen,'plate',x,.003,-.085,.003,.124,.002);
    block(screen,'hot',x,-.075,-.085,.045,.012,.002).material = signal;
  }
  const points = [.046,.039,.013,.019,-.013,-.035,-.003,.005,-.035];
  for (let i=1;i<points.length;i++) {
    const dy = points[i]-points[i-1];
    block(screen,'ion',-.27+(i-.5)*.0675,points[i]-dy/2,-.087,
      Math.hypot(.0675,dy),.009,.003,Math.atan2(dy,.0675));
  }
}

// Turn the service plates face down. The central return duct breaks at
// the monitor, and its forward cover leaves room for the jump beacon.
function deckhead(g,start,length) {
  const tray = station(g,'Marine overhead',0,0,0);
  tray.rotation.x = Math.PI/2;
  for (let i=0;i<10;i++) {
    const z = start+(i+.5)*length/10;
    if (i!==3) {
      loft(tray,'steel',[[.095,0,z,.453,.473,.073],[.122,0,z,.425,.451,.069]]);
      loft(tray,'slate',[[.122,0,z,.389,.41,.049],[.13,0,z,.374,.397,.054]]);
      if (i!==9) {
        block(tray,'black',0,z,.131,.484,.609,.018);
        for (let j=-3;j<=3;j++) {
          block(tray,'plate',0,z+j*.082,.142,.458,.036,.022).rotation.x = -.39;
        }
      }
      for (const s of sides) {
        block(tray,'black',s*.317,z,.134,.047,.491,.017);
        block(tray,'edge',s*.317,z,.146,.022,.21,.012);
        for (const t of sides) block(tray,'edge',s*.296,z+t*.34,.134,.048,.029,.01);
      }
    }
    for (const s of sides) {
      // Captive end caps and a centre guard across each light lens.
      const x = s*.617;
      loft(tray,'steel',[[.095,x,z,.103,.407,.039],[.122,x,z,.084,.372,.034]]);
      block(tray,'black',x,z,.123,.113,.641,.014);
      block(tray,'lamp',x,z,.132,.071,.593,.014);
      for (const t of [-1,0,1]) block(tray,'edge',x,z+t*.296,.14,.114,.017,.016);
      // Hose saddles retain both runs at the transverse frames.
      block(tray,'steel',s*.872,z,.083,.293,.087,.116);
      block(tray,'edge',s*.872,z,.142,.226,.047,.024);
      block(tray,'black',s*1.347,z,.086,.346,.919,.047);
      loft(tray,'plate',[[.109,s*1.347,z,.149,.42,.054],[.135,s*1.347,z,.132,.381,.047]]);
      block(tray,'steel',s*1.347,z,.139,.101,.55,.014);
      block(tray,'oxide',s*1.347,z+.242,.146,.098,.055,.008);
    }
  }
}

function aisle(g) {
  const start = 4.66, end = aftDoor-.22, mid = (start+end)/2, length = end-start;
  block(g,'black',0,-.012,mid,2*(halfWidth-1.085),.078,length);
  // Recess the monitor into a break in the duct rather than reducing headroom.
  for (const [a,b] of [[start,7.692],[8.355,end]]) {
    block(g,'slate',0,-.068,(a+b)/2,.985,.083,b-a);
  }
  descentDisplay(g);
  deckhead(g,start,length);
  for (const s of sides) {
    // Follow the rack fronts with a second strip of deck plates. Keep the
    // lighted egress lines inside both pressure door jambs.
    const rail = halfWidth-1.28;
    block(g,'steel',s*rail,deck+.008,mid,.08,.016,length);
    block(g,'black',s*(rail-.056),deck+.008,mid,.044,.016,length);
    drum(g,'steel',s*(rail-.116),-.083,mid,.046,length,10);
    block(g,'steel',s*1.334,-.051,mid,.406,.062,length);
    drum(g,'edge',s*.824,-.101,mid,.034,length,10);
    drum(g,'oxide',s*.918,-.101,mid,.032,length,10);
    block(g,'black',s*.617,-.061,mid,.162,.104,length);
    block(g,'oxide',s*.894,deck+.006,mid,.041,.012,length);
    block(g,'black',s*.702,deck+.006,mid,.141,.012,length);
    for (let i=0;i<10;i++) {
      const z = start+(i+.5)*length/10;
      block(g,'slate',s*1.28,deck+.008,z,.673,.016,length/10-.027);
      for (const end of [-1,1]) {
        block(g,'black',s*1.45,deck+.017,z+end*.342,.186,.009,.087);
        block(g,'steel',s*1.45,deck+.021,z+end*.342,.109,.008,.043);
        block(g,'lamp',s*(rail-.055),deck+.019,z+end*.194,.032,.009,.074);
      }
      block(g,'slate',s*.388,deck+.008,z,.462,.016,length/10-.031);
      block(g,'edge',s*.702,deck+.016,z,.07,.008,.657);
      for (let n=-2;n<=2;n++) {
        block(g,'black',s*.388,deck+.017,z+n*.181,.286,.006,.048);
      }
    }
  }
}

export function dropshipInterior(g,open=false,loaded=true) {
  companionway(g);
  aisle(g);
  airlock(g,open);
  for (const s of sides) {
    marineBay(g,s,open,loaded);
    flightDeck(g,s);
  }
}
