import { Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';
import { poweredSuit } from './armor.mjs';
import { landingRamp } from './dropshipHull.mjs';

const sides = [-1, 1];
const graphite = new MeshStandardMaterial({
  name:'Marine hard shell', color:0x353d48, metalness:.38, roughness:.49,
});
const glass = new MeshStandardMaterial({
  name:'Polarized face shield', color:0x173746, emissive:0x08202b, metalness:.68, roughness:.18,
});
const visor = new SphereGeometry(1, 18, 8, .29, Math.PI-.58, .87, 1.4);

function joint(parent,x,y,z,pitch=0) {
  const g = new Group();
  g.position.set(x,y,z);
  g.rotation.x = pitch;
  parent.add(g);
  return g;
}

// Suit cross sections run up +Y, with the helmet and toes facing +Z.
// Each ring gives height, half-width, half-depth, chamfer and forward offset.
function shell(g,finish,...rings) {
  const mesh = loft(g,typeof finish === 'string' ? finish : 'slate',
    rings.map(([y,w,d,c,z=0]) => [y,0,-z,w,d,c]));
  mesh.rotation.x = -Math.PI/2;
  if (typeof finish !== 'string') mesh.material = finish;
}

function helmet(g,turn,flight=false) {
  drum(g,'black',0,.597,0,.137,.089,16).rotateX(-Math.PI/2);
  drum(g,'steel',0,.609,0,.151,.026,16).rotateX(-Math.PI/2);
  const head = joint(g,0,.625,.016,.055);
  head.rotation.y = turn;
  shell(head,'black',[0,.088,.102,.046],[.063,.118,.134,.058],
    [.194,.121,.131,.059],[.254,.09,.101,.057]);
  const shield = new Mesh(visor,glass);
  shield.scale.set(.128,.126,.14);
  shield.position.set(0,.145,.036);
  head.add(shield);
  // Raised brow, jaw guard, comms discs and a pair of recessed work lights.
  shell(head,flight?'cream':graphite,[.211,.135,.157,.076,.016],[.243,.129,.155,.069,.014],
    [.29,.093,.109,.059],[.304,.057,.074,.039]);
  if (flight) {
    head.name = 'Flight helmet';
    block(head,'oxide',0,.305,0,.053,.006,.15);
    block(head,'oxide',0,.298,-.092,.053,.039,.006).rotation.x = 1.19;
    block(head,'oxide',0,.267,-.126,.053,.061,.006).rotation.x = .598;
    block(head,'edge',0,.145,-.133,.108,.042,.015);
    block(head,'black',0,.145,-.143,.082,.018,.007);
    for (const s of sides) drum(head,'ion',s*.158,.136,.004,.018,.009,8).rotateY(Math.PI/2);
  }
  shell(head,graphite,[.004,.078,.092,.041,.017],[.046,.106,.133,.05,.039],
    [.08,.084,.065,.041,.111]);
  block(head,'black',0,.059,.176,.081,.033,.015);
  for (let i=-1;i<=1;i++) block(head,'steel',i*.022,.059,.185,.009,.023,.008);
  for (const s of sides) {
    drum(head,'steel',s*.123,.136,.004,.062,.039,12).rotateY(Math.PI/2);
    drum(head,'black',s*.142,.136,.004,.046,.012,12).rotateY(Math.PI/2);
    block(head,'oxide',s*.15,.139,.004,.009,.052,.021);
    const filter = joint(head,s*.088,.053,.14);
    filter.rotation.y = s*.72;
    drum(filter,'slate',0,0,0,.025,.043,10);
    drum(filter,'black',0,0,.024,.019,.009,10);
    drum(filter,'steel',0,0,.031,.012,.008,10);
    block(head,'black',s*.093,.22,.138,.063,.041,.061).rotation.y = s*.57;
    block(head,'lamp',s*.11,.22,.165,.044,.018,.012).rotation.y = s*.57;
  }
}

function harness(g) {
  // Flexible abdomen under overlapping plates, waist webbing and life support.
  shell(g,'black',[-.071,.131,.102,.048],[.025,.177,.124,.063],
    [.152,.145,.11,.051],[.48,.199,.123,.046]);
  shell(g,'steel',[.065,.177,.132,.053],[.129,.17,.13,.053]);
  for (let i=0;i<3;i++) {
    const y = .14+i*.056;
    shell(g,graphite,[y,.146,.113,.049,.008],[y+.048,.153,.125,.054,.009]);
  }
  block(g,'black',0,.096,.139,.106,.072,.03);
  block(g,'edge',0,.096,.156,.062,.04,.013);
  shell(g,graphite,[.29,.146,.132,.059,.014],[.405,.201,.161,.069,.019],
    [.526,.226,.153,.066,.009],[.608,.155,.112,.039]);
  shell(g,'steel',[.332,.097,.026,.019,.146],[.458,.176,.042,.026,.154],
    [.515,.164,.027,.019,.144]);
  block(g,'black',0,.457,.196,.083,.078,.023);
  block(g,'oxide',0,.46,.21,.053,.055,.011);
  block(g,'ion',0,.459,.217,.03,.009,.006);
  for (const s of sides) {
    for (let i=0;i<3;i++) block(g,'black',s*.09,.438+i*.016,.193+i*.002,.055,.008,.009);
  }
  shell(g,'slate',[.168,.098,.068,.029,-.154],[.25,.155,.094,.039,-.163],
    [.572,.159,.095,.045,-.172],[.624,.121,.062,.032,-.174]);
  for (const s of sides) {
    const pouch = joint(g,s*.132,.087,.104);
    pouch.rotation.y = s*.52;
    block(pouch,'slate',0,0,0,.101,.125,.089);
    block(pouch,'plate',0,.035,.044,.104,.045,.018);
    block(pouch,'black',0,.007,.053,.025,.053,.013);
    const strap = joint(g,s*.137,.551,.124,-.57);
    block(strap,'black',0,0,0,.059,.123,.028);
    block(strap,'edge',0,-.022,.014,.065,.041,.019);
    block(strap,'oxide',0,.024,.014,.031,.042,.014);
    drum(g,'steel',s*.135,.386,-.215,.052,.359,10).rotateX(-Math.PI/2);
    drum(g,'oxide',s*.135,.492,-.215,.055,.037,10).rotateX(-Math.PI/2);
  }
}

function arm(g,side,swing,bend) {
  const shoulder = joint(g,side*.231,.501,0,swing);
  shoulder.rotation.z = side*.17;
  shell(shoulder,'black',[-.331,.058,.069,.031],[-.15,.082,.093,.044],
    [.048,.083,.091,.044]);
  shell(shoulder,graphite,[-.115,.084,.104,.043],[-.053,.105,.122,.052],
    [.053,.099,.111,.048],[.103,.064,.073,.038]);
  shell(shoulder,'oxide',[-.107,.089,.109,.045],[-.082,.099,.117,.05]);
  block(shoulder,'black',side*.104,.004,0,.012,.069,.076);
  for (const s of sides) {
    block(shoulder,'cream',side*.111,.013,s*.015,.006,.012,.038).rotation.x = s*.43;
    block(shoulder,'oxide',side*.111,-.013,s*.015,.006,.012,.038).rotation.x = s*.43;
  }
  block(shoulder,'slate',side*.069,-.193,0,.039,.128,.114);
  const elbow = joint(shoulder,0,-.313,0,-bend);
  drum(elbow,'black',0,0,0,.076,.135,10).rotateY(Math.PI/2);
  drum(elbow,'steel',side*.065,0,0,.052,.02,10).rotateY(Math.PI/2);
  shell(elbow,graphite,[-.245,.057,.055,.027],[-.165,.074,.076,.034],
    [-.068,.078,.085,.041],[-.023,.061,.062,.032]);
  block(elbow,'steel',side*.067,-.152,.006,.028,.143,.102);
  block(elbow,'black',side*.082,-.151,.006,.008,.105,.078);
  block(elbow,'ion',side*.087,-.181,.006,.008,.014,.06);
  for (let i=-1;i<=1;i++) block(elbow,'plate',side*.087,-.131,i*.021,.008,.043,.012);
  drum(elbow,'black',0,-.253,0,.057,.068,12).rotateX(-Math.PI/2);
  const glove = joint(elbow,0,-.276,0,.11);
  shell(glove,'slate',[-.087,.041,.056,.023],[-.016,.041,.052,.023],[.014,.035,.039,.018]);
  for (let i=0;i<4;i++) {
    const z = i*.026-.039;
    block(glove,'black',0,-.108,z,.053,.061,.024,side*-.16);
    block(glove,'steel',side*.025,-.088,z,.024,.038,.023);
  }
  block(glove,'black',-side*.031,-.068,.048,.04,.079,.036,side*-.46);
}

const slope = Math.atan2(landingRamp.drop,landingRamp.run);
const legLength = .88;

function boot(g,side,z,roll) {
  // The leading sole lies on the cleats. Raise the trailing heel about
  // the toe while keeping the lower edge of the boot clear of the ramp.
  const pitch = slope+roll;
  const clearance = landingRamp.tread + .112*Math.cos(roll) + .212*Math.sin(roll);
  const h = clearance/Math.cos(slope)-z*Math.tan(slope);
  const ankle = joint(g,side*.106,h,z,pitch);
  ankle.name = 'Ramp boot';
  bootShell(ankle);
  return ankle.position;
}

function bootShell(ankle) {
  shell(ankle,'black',[-.112,.082,.156,.032,.056],[-.068,.086,.156,.034,.056]);
  shell(ankle,graphite,[-.068,.081,.151,.037,.056],[-.011,.078,.139,.037,.049],
    [.064,.068,.079,.029]);
  block(ankle,'steel',0,-.044,.178,.115,.052,.048);
  for (let i=-1;i<=1;i++) block(ankle,'black',.036*i,-.052,.2,.019,.042,.011);
}

function leg(g,hip,ankle) {
  // Equal thigh and shin lengths give a forward knee bend on either leg.
  const dy = hip-ankle.y;
  const angle = Math.atan2(-ankle.z,dy);
  const bend = Math.acos(Math.hypot(dy,ankle.z)/legLength);
  const thigh = joint(g,ankle.x,hip,0,angle-bend);
  shell(thigh,'black',[-.448,.065,.072,.033],[-.241,.082,.088,.039],[.03,.093,.097,.047]);
  shell(thigh,graphite,[-.345,.075,.088,.04],[-.218,.098,.104,.048],[-.091,.097,.108,.051]);
  shell(thigh,'steel',[-.325,.047,.021,.014,.074],[-.164,.069,.032,.021,.095],
    [-.1,.056,.023,.016,.086]);
  const side = Math.sign(ankle.x);
  block(thigh,'black',side*.092,-.211,0,.056,.157,.11);
  block(thigh,'slate',side*.119,-.226,0,.023,.116,.098);
  block(thigh,'steel',side*.123,-.16,0,.024,.043,.114);
  block(thigh,'oxide',side*.136,-.17,0,.009,.035,.031);
  const shin = joint(thigh,0,-legLength/2,0,2*bend);
  drum(shin,'black',0,0,0,.089,.151,12).rotateY(Math.PI/2);
  drum(shin,'steel',0,0,0,.052,.176,12).rotateY(Math.PI/2);
  const knee = joint(shin,0,0,.026,-bend);
  shell(knee,'plate',[-.091,.053,.031,.018,.056],[-.007,.082,.051,.032,.066],
    [.081,.071,.046,.026,.056]);
  block(knee,'black',0,0,.116,.081,.021,.011);
  shell(shin,'black',[-.44,.06,.072,.031],[-.046,.071,.083,.034]);
  shell(shin,graphite,[-.353,.066,.071,.029],[-.185,.086,.1,.041,-.01],
    [-.084,.075,.082,.033]);
  shell(shin,'steel',[-.333,.039,.021,.014,.067],[-.134,.06,.029,.018,.084]);
  block(shin,'oxide',0,-.178,.109,.075,.022,.01);
}

function runner(crew,x,position,{lead,stride,trail,roll,lean,turn,swing,bend,crouch}) {
  const { y,z,drop,run } = landingRamp;
  const g = joint(crew,x,y-position*drop,z+position*run);
  const front = boot(g,lead,stride,0);
  const rear = boot(g,-lead,-trail,roll);
  const hip = front.y+Math.sqrt(legLength**2-stride**2)-crouch;
  leg(g,hip,front);
  leg(g,hip,rear);
  const torso = joint(g,0,hip,0,lean);
  torso.rotation.y = lead*.16;
  torso.rotation.z = -lead*.085;
  harness(torso);
  helmet(torso,turn-torso.rotation.y);
  arm(torso,lead,swing,.82);
  arm(torso,-lead,-swing,bend);
}

export function landingCrew() {
  const crew = new Group();
  // Stagger the file with trailing toes on the extension's second cleat
  // and the hinge leaf's twelfth and third cleats respectively.
  runner(crew,-.58,.82,{
    lead:-1,stride:.245,trail:.44,roll:.27,lean:.29,turn:-.21,swing:.67,bend:1.58,crouch:.068,
  });
  runner(crew,1.33,.583,{
    lead:1,stride:.254,trail:.36,roll:.15,lean:.134,turn:.55,swing:.45,bend:.78,crouch:.042,
  });
  runner(crew,-.72,.152,{
    lead:-1,stride:.118,trail:.244,roll:.08,lean:.081,turn:.16,swing:.31,bend:1.31,crouch:.027,
  });
  const recon = joint(crew,-.36,landingRamp.y,landingRamp.z-.36,-Math.PI/2);
  recon.name = 'Airlock Goliath';
  poweredSuit(recon,0,0,0,.14);
  return crew;
}

// Flight gloves wrap the vertical yoke grips. Braced elbows sit inboard of
// the throttle quadrants so the forearms pass either side of the knees.
function pilotArm(pilot,s) {
  const shoulder = joint(pilot,s*.231,1.148,.326,.492);
  shoulder.rotation.z = s*.163;
  shell(shoulder,'black',[-.326,.059,.069,.031],[-.126,.084,.094,.044],[.056,.078,.085,.044]);
  shell(shoulder,graphite,[-.108,.082,.104,.043],[-.051,.099,.115,.052],
    [.053,.095,.108,.048],[.103,.062,.073,.038]);
  shell(shoulder,'oxide',[-.103,.085,.108,.045],[-.081,.097,.115,.05]);
  block(shoulder,'cream',s*.099,0,0,.008,.021,.089);
  drum(pilot,'black',s*.282,.881,.184,.074,.135,10).rotateY(Math.PI/2);
  drum(pilot,'steel',s*.348,.881,.184,.049,.013,10).rotateY(Math.PI/2);
  loft(pilot,'slate',[
    [.171,s*.281,.881,.065,.068,.029],[.249,s*.272,.883,.077,.079,.038],
    [.399,s*.219,.9,.062,.059,.028],[.451,s*.205,.906,.048,.051,.024],
  ]).material = graphite;
  drum(pilot,'black',s*.206,.906,.44,.058,.046,10);
  drum(pilot,'oxide',s*.206,.906,.456,.059,.013,10);
  const hand = joint(pilot,s*.201,.91,.541);
  hand.name = 'Flight glove';
  hand.rotation.z = -s*.22;
  block(hand,'black',s*.019,0,-.047,.074,.106,.052);
  block(hand,'plate',s*.043,0,-.021,.024,.085,.063);
  for (let i=0;i<4;i++) {
    block(hand,'black',s*.041,i*.025-.038,.011,.029,.023,.067);
    block(hand,'slate',s*.009,i*.025-.038,.04,.078,.023,.026);
  }
  block(hand,'black',-s*.036,.039,-.021,.033,.051,.078).rotation.x = -.4;
}

// Called only for the live landing, before the static cabin mesh is baked.
// The shipyard keeps empty seats and its separate disembarking crew.
export function seatPilots(cabin) {
  for (const station of cabin.getObjectsByProperty('name','Flight station')) {
    // Fit the tall suit cradle to the seated pilot's neck ring.
    station.getObjectByName('Harness frame').scale.y = .85;
    const pilot = joint(station,0,0,0);
    pilot.name = 'Chariot pilot';
    const hip = .626;
    const torso = joint(pilot,0,hip,.262,.085);
    torso.scale.y = 1.06;
    harness(torso);
    helmet(torso,-Math.sign(station.position.x)*.065,true);
    const legs = joint(pilot,0,0,.262);
    for (const s of sides) {
      // Seat the sole against the pedal's 0.55 rad inclined tread.
      const ankle = joint(legs,s*.124,.19,.508,.55-Math.PI/2);
      bootShell(ankle);
      leg(legs,hip,ankle.position);
      pilotArm(pilot,s);
    }
  }
}
