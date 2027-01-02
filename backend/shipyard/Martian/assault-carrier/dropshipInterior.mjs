import { companionway } from './companionway.mjs';
import { flightDeck } from './flightDeck.mjs';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { poweredSuit } from './armor.mjs';
import { station, stencil } from './panels.mjs';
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

// A shoulder belt follows the curve of the cushions through the slider,
// then drops to the rotary lock. Each cross section is just 8 mm thick.
function harness(back) {
  for (const s of sides) {
    loft(back,'oxide',[
      [.103,s*.041,-.161,.027,.004,.002],
      [.316,s*.083,-.148,.031,.004,.002],
      [.422,s*.105,-.144,.031,.004,.002],
      [.661,s*.154,-.159,.034,.004,.002],
      [.819,s*.184,-.154,.03,.004,.002],
    ]).rotateX(-Math.PI/2).material = webbing;
    block(back,'black',s*.184,.842,.145,.108,.083,.063);
    block(back,'edge',s*.184,.836,.177,.076,.034,.014);
    block(back,'black',s*.184,.834,.186,.059,.012,.007);
    const slider = station(back,'Belt slider',s*.15,.64,.164);
    slider.rotation.z = -s*.204;
    block(slider,'steel',0,0,0,.087,.095,.01);
    block(slider,'oxide',0,0,.007,.062,.067,.008).material = webbing;
    block(slider,'edge',0,.014,.014,.069,.012,.01);
    block(back,'oxide',s*.168,.123,.155,.229,.052,.012,s*.238).material = webbing;
    block(back,'steel',s*.08,.102,.166,.061,.048,.022,s*.238);
  }
  drum(back,'black',0,.089,.153,.076,.062,10);
  drum(back,'edge',0,.089,.185,.062,.013,10);
  drum(back,'oxide',0,.089,.199,.049,.019,10);
  block(back,'black',0,.089,.211,.057,.017,.009,.54);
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
    loft(back,'slate',[
      [.064,0,y,w,h,.057],[.107,0,y,w-.009,h-.01,.055],
      [.132,0,y,w-.047,h-.036,.046],
    ]).material = pad;
    for (const t of sides) block(back,'black',0,y+t*.036,.133,w*1.26,.006,.005);
  }
  for (const s of sides) {
    block(back,'steel',s*.313,.52,.071,.059,.81,.15);
    loft(back,'slate',[
      [.065,s*.255,1.006,.053,.158,.033],[.202,s*.255,1.006,.052,.142,.024],
      [.254,s*.255,.987,.04,.094,.019],
    ]).material = pad;
    block(back,'oxide',s*.255,.989,.253,.054,.091,.015);
    // Tapered side bolsters cup the ribs below the reel housing.
    loft(back,'slate',[
      [.106,s*.287,.523,.061,.327,.046],[.178,s*.297,.532,.056,.294,.04],
      [.235,s*.306,.566,.035,.196,.032],
    ]).material = pad;
  }
  harness(back);
  const pan = station(g,folded?'Folded pan':'Seat pan',0,.476,folded ? .307 : .212);
  pan.rotation.x = folded ? -Math.PI/2 : 0;
  loft(pan,'steel',[[-.106,0,-.205,.28,.197,.04],[-.025,0,-.205,.319,.221,.052]])
    .rotateX(-Math.PI/2);
  loft(pan,'slate',[
    [-.025,0,-.213,.271,.216,.034],[.026,0,-.213,.278,.209,.045],
    [.048,0,-.205,.237,.179,.043],
  ]).rotateX(-Math.PI/2).material = pad;
  for (const h of [.136,.269]) block(pan,'black',0,.048,h,.431,.006,.006);
  for (const s of sides) {
    block(pan,'plate',s*.264,-.121,.209,.04,.033,.381);
    loft(pan,'slate',[
      [.004,s*.276,.031,.041,.056,.018],[.191,s*.286,.028,.045,.061,.021],
      [.399,s*.281,.013,.039,.037,.014],
    ]).material = pad;
    drum(g,'steel',s*.314,.433,.191,.072,.068,12).rotation.y = Math.PI/2;
    drum(g,'black',s*.352,.433,.191,.041,.016,8).rotation.y = Math.PI/2;
    if (folded) {
      // Offset the folded pan on a short link to clear the lap buckle.
      block(g,'steel',s*.294,.471,.273,.051,.086,.218).rotation.x = -.35;
      continue;
    }
    block(g,'steel',s*.272,.254,.215,.078,.067,.603).rotation.x = -.549;
    if (!pilot) {
      for (const z of [.081,.722]) block(g,'black',s*.266,.033,z,.101,.066,.157);
      block(g,'edge',s*.266,.077,.419,.046,.045,.755);
      block(g,'steel',s*.266,.099,.727,.081,.082,.168);
    }
  }
  if (!folded && !pilot) {
    block(g,'black',0,.124,.744,.598,.07,.174);
    for (const z of [.69,.743,.796]) block(g,'edge',0,.156,z,.554,.009,.013);
  }
  if (folded) {
    block(pan,'black',0,-.111,.19,.425,.017,.248);
    for (let i=-2;i<=2;i++) block(pan,'plate',i*.079,-.125,.19,.045,.022,.202);
    block(pan,'oxide',0,-.114,.368,.34,.03,.046);
  }
}

// A strapped soft pack slides over the boot bar on two short runners.
// Keep the runners on the fixed frame so the pan can fold independently.
function seatKit(chair) {
  const kit = station(chair,'Underseat kit',0,.247,.55);
  loft(kit,'slate',[
    [-.644,0,0,.19,.074,.021],[-.013,0,0,.202,.074,.021],[.021,0,0,.191,.064,.016],
  ]).material = pad;
  block(kit,'slate',0,.018,.021,.344,.073,.011).material = pad;
  for (const t of sides) {
    const x = t*.131;
    // Tie into the fore-aft wall rail just behind the rear strap.
    block(chair,'steel',x,.16,.237,.047,.026,.706);
    block(kit,'oxide',x,.076,-.313,.039,.008,.684).material = webbing;
    for (const z of [-.65,.028]) block(kit,'oxide',x,.002,z,.039,.152,.011).material = webbing;
    block(kit,'edge',x,.016,.038,.052,.04,.011);
    block(kit,'black',x,.016,.046,.032,.018,.007);
    block(kit,'black',t*.072,-.013,.046,.017,.024,.051);
  }
  block(kit,'oxide',0,-.013,.072,.16,.027,.017);
}

// Articulated restraint jaws stow above the folding seats. The clear
// central aisle extends past their tips, through the two pressure doors.
function restraint(chair) {
  loft(chair,'black',[
    [-.217,0,2.486,.429,.079,.032],[.608,0,2.486,.412,.079,.041],
    [.773,0,2.49,.355,.064,.032],
  ]);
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
  drum(chair,'black',0,2.299,.699,.041,.449,8,.041,true).rotateY(Math.PI/2);
  for (const t of sides) block(chair,'steel',t*.171,2.299,.699,.029,.082,.082);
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

// Each seat frame has a knee brace, a roof gusset and a handhold.
// The outer corners of the gussets follow the suit rack clearance.
function seatSupport(chair) {
  const x = .453;
  block(chair,'steel',x,1.319,-.142,.102,2.402,.222);
  block(chair,'slate',x,1.14,-.021,.084,1.336,.036);
  for (const y of [.281,.447,1.767,2.343]) block(chair,'edge',x,y,-.017,.122,.086,.044);
  loft(chair,'steel',[
    [-.192,x,2.279,.065,.217,.039],[.167,x,2.28,.063,.161,.036],
    [.657,x,2.451,.058,.09,.031],[.804,x,2.482,.056,.051,.023],
  ]);
  block(chair,'edge',x,2.246,.385,.073,.027,.579).rotation.x = -.455;
  loft(chair,'steel',[
    [-.176,x,.269,.066,.259,.041],[.488,x,.132,.049,.105,.034],
    [.723,x,.073,.042,.043,.017],
  ]);
  block(chair,'oxide',x,.173,.599,.053,.018,.153).rotation.x = .466;
  drum(chair,'edge',x,1.063,.102,.027,.883,8,.027,true).rotateX(Math.PI/2);
  drum(chair,'black',x,1.063,.102,.031,.421,8).rotateX(Math.PI/2);
  for (const y of [.631,1.497]) block(chair,'steel',x,y,.054,.071,.063,.162);
  for (let n=0;n<3;n++) block(chair,'black',x,1.557+n*.029,.007,.065,.014,.013);
  // Recessed station ID plate just below the red, caged jump indicator.
  loft(chair,'black',[[-.04,.429,1.738,.096,.101,.018],[.084,.429,1.738,.086,.089,.017]]);
  block(chair,'slate',.429,1.738,.089,.149,.145,.016);
  loft(chair,'black',[[-.083,.435,1.974,.099,.095,.021],[.054,.435,1.974,.087,.087,.02]]);
  block(chair,'steel',.435,1.974,.058,.143,.124,.018);
  for (const t of sides) block(chair,'hot',.435+t*.036,1.974,.068,.047,.083,.014).material = signal;
  block(chair,'black',.435,1.974,.076,.149,.012,.01);
}

function marineBay(g,s,open,loaded,stowed) {
  // Six folding seats and two separately clamped suits per side.
  const face = -s*Math.PI/2;
  const mid = (aft+forward)/2;
  block(g,'slate',s*(halfWidth-.036),-1.27,mid,.072,2.54,forward-aft).name = 'Marine cabin lining';
  // Cover the overlapping wall returns at both steps in hull width.
  for (const [z,d] of [[aft,1],[forward,-1]]) {
    const x = s*2.599;
    block(g,'black',x,-1.275,z+.014*d,.739,2.61,.028);
    block(g,'slate',x,-1.262,z+.036*d,.661,2.531,.024);
    block(g,'steel',s*2.281,-1.271,z+.053*d,.072,2.582,.069);
    for (const y of [-.282,-2.233]) {
      block(g,'plate',x,y,z+.055*d,.652,.123,.027);
      block(g,'oxide',x,y,z+.072*d,.438,.041,.013);
    }
  }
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
    seatSupport(chair);
    restraint(chair);
    seat(chair,stowed || i===0);
    seatKit(chair);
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
      // The corner webs carry each handle to the pressure frame. The
      // door release and the gripped section stay accessible in a suit.
      loft(wall,'black',[[.103,t*1.168,1.292,.169,1.038,.084],
        [.226,t*1.168,1.292,.128,.959,.067]]);
      drum(wall,'edge',t*1.168,1.326,.343,.031,1.489,10,.031,true).rotateX(Math.PI/2);
      drum(wall,'black',t*1.168,1.326,.343,.036,.607,10).rotateX(Math.PI/2);
      for (const h of [.59,2.064]) {
        loft(wall,'steel',[[.215,t*1.168,h,.108,.097,.035],[.393,t*1.168,h,.059,.051,.022]]);
        drum(wall,'edge',t*1.168,h,.394,.024,.013,6);
      }
      for (const v of sides) {
        const y = 1.306+v*1.013;
        block(wall,'steel',t*.922,y,.236,.092,.531,.091,-t*v*.71);
        block(wall,'oxide',t*.922,y,.285,.031,.338,.012,-t*v*.71);
      }
      for (const y of [.42,.823,1.226,1.629,2.032]) {
        drum(wall,'black',t*.644,y,.228,.028,.013,8);
      }
    }
    loft(wall,'steel',[[.091,0,.136,1.374,.135,.078],[.338,0,.083,1.286,.072,.036]]);
    block(wall,'black',0,.083,.342,2.263,.055,.012);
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

// A two-sided instrument pod recessed under the overhead trunk. The face
// visible on the way back from the ramp carries the flight deck sign.
function descentDisplay(g) {
  const pod = station(g,'Descent monitor',0,-.126,8.024);
  block(pod,'black',0,.023,0,.768,.21,.132);
  for (const s of sides) {
    const x = s*.395;
    block(pod,'plate',x,.041,0,.049,.173,.176);
    drum(pod,'edge',x,0,0,.057,.061,10).rotation.y = Math.PI/2;
    drum(pod,'black',x+s*.037,0,0,.033,.017,8).rotation.y = Math.PI/2;
  }
  const sign = station(pod,'Flight deck direction',0,0,.105);
  sign.rotation.x = .278;
  loft(sign,'steel',[[-.076,0,0,.368,.13,.032],[-.009,0,0,.345,.122,.024]]);
  block(sign,'black',0,0,-.006,.646,.207,.012);
  for (const s of sides) {
    block(sign,'edge',s*.354,0,-.013,.021,.158,.038);
    block(sign,'lamp',s*.354,0,.007,.013,.091,.009);
  }
  const screen = station(pod,'Descent instruments',0,0,0);
  screen.rotation.x = -.278;
  loft(screen,'steel',[[-.076,0,0,.344,.123,.026],[.024,0,0,.376,.133,.025]]);
  block(screen,'black',0,0,-.078,.646,.209,.011);
  for (const s of sides) {
    block(screen,'steel',s*.348,-.026,-.028,.062,.183,.12);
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
    if (i!==3 && i!==4) {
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
  const start = 4.745, end = aftDoor-.22, mid = (start+end)/2, length = end-start;
  // The sign is read looking aft from suit eye height. Recess one
  // complete panel in front of it so the duct cannot mask the top line.
  const recess = start+length/2, outer = halfWidth-1.085;
  for (const s of sides) {
    block(g,'black',s*(outer+.5)/2,-.012,mid,outer-.5,.078,length);
  }
  block(g,'black',0,.013,mid,1,.025,length);
  for (const [a,b] of [[start,7.777],[recess,end]]) {
    block(g,'slate',0,-.049,(a+b)/2,.985,.121,b-a);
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
      // Bevel the removable floor covers up to the scuff strips.
      loft(g,'slate',[
        [deck,s*1.28,-z,.336,length/20-.013,.061],
        [deck+.016,s*1.28,-z,.319,length/20-.03,.055],
      ]).rotateX(-Math.PI/2);
      for (const end of [-1,1]) {
        block(g,'black',s*1.45,deck+.017,z+end*.342,.186,.009,.087);
        block(g,'steel',s*1.45,deck+.021,z+end*.342,.109,.008,.043);
        block(g,'lamp',s*(rail-.055),deck+.019,z+end*.194,.032,.009,.074);
      }
      // Drop-in grilles rest on a dark seal, captured by two runners.
      block(g,'black',s*.388,deck+.005,z,.483,.01,length/10-.019);
      block(g,'slate',s*.388,deck+.013,z,.444,.01,length/10-.057);
      for (const t of sides) {
        block(g,'steel',s*.388+t*.219,deck+.016,z,.026,.011,length/10-.066);
        block(g,'black',s*.388,deck+.018,z+t*.415,.176,.007,.029);
      }
      block(g,'edge',s*.702,deck+.016,z,.07,.008,.657);
    }
  }
}

export function dropshipInterior(g,open=false,loaded=true,leaves,{stowed=false}={}) {
  companionway(g,leaves);
  aisle(g);
  airlock(g,open);
  for (const s of sides) {
    marineBay(g,s,open,loaded,stowed);
    flightDeck(g,s,seat);
  }
}
