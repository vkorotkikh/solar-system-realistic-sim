import { CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { graphite } from './consoleControls.mjs';
import { fascia, testBench } from './marineChecks.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const up = new Vector3(0,0,1);
const lockerY = i => -6.72-i*1.06;
const kit = new MeshStandardMaterial({
  name:'Marine kit webbing', color:0xb94b2e, roughness:.9, metalness:0,
});
const visor = new MeshStandardMaterial({
  name:'Marine face shield', color:0x163041, emissive:0x061824, roughness:.17, metalness:.67,
});
const red = new MeshStandardMaterial({
  name:'Boarding lamps', color:0xe76536, emissive:0xff531d, emissiveIntensity:1.08,
});

// Local +Y points out of a locker or frame. Preserve each solid separately
// for the walker's collision check before the deck is batched by finish.
function install(g,assembly,x,y,yaw=0) {
  const origin = new Vector3(x,y,layout.troopDecks[0]);
  for (const part of assembly.children) {
    const mesh = part.clone();
    mesh.rotateOnWorldAxis(up,yaw);
    mesh.position.applyAxisAngle(up,yaw).add(origin);
    g.add(mesh);
  }
}

const webbing = new MeshStandardMaterial({
  name:'Pressure harness webbing', color:0x242831, roughness:.89,
});

// The back, posts and pan already bound each locker in Walk. Individual
// belt catches, fingers and valve details sit inside that footprint.
function trim(g,details) {
  for (const mesh of [...details.children]) {
    mesh.userData.walkSurface = true;
    g.add(mesh);
  }
}

function pressureKit(g) {
  const centre = -.178;
  block(g,'steel',centre,-.18,1.27,.486,.168,1.16);
  loft(g,'oxide',[
    [.754,centre,-.006,.157,.127,.053],[.834,centre,.015,.195,.158,.064],
    [1.055,centre,.015,.167,.151,.064],[1.352,centre,.015,.2,.169,.068],
    [1.512,centre,.01,.229,.146,.066],[1.603,centre,-.005,.147,.127,.055],
  ]).material = kit;
  drum(g,'black',centre,-.005,1.612,.129,.081,12);
  drum(g,'edge',centre,-.005,1.652,.134,.024,12);
  drum(g,'black',centre,-.005,1.665,.114,.017,12);
  block(g,'black',centre,.172,1.344,.018,.042,.416);
  // The empty sleeves fold forward. Straps splay over the shoulder
  // guards, then tighten down to a single quick-release hip belt.
  for (const s of sides) {
    const arm = centre+s*.221;
    loft(g,'oxide',[
      [.992,arm-s*.042,.08,.048,.057,.019],[1.122,arm,.091,.064,.083,.027],
      [1.288,arm+s*.01,.039,.057,.094,.036],[1.449,arm,.053,.071,.097,.046],
      [1.536,arm-s*.023,.039,.046,.061,.031],
    ]).material = kit;
    fascia(g,'steel',arm,.145,1.445,.123,.065,.164,.036,1).material = graphite;
    block(g,'cream',arm,.179,1.424,.097,.008,.014);
    block(g,'black',arm,.127,1.187,.116,.073,.066).material = webbing;
    const x = centre+s*.124;
    block(g,'black',x,.185,1.31,.05,.034,.513).rotation.y = s*.14;
    const strap = block(g,'black',x,.203,1.31,.038,.01,.5);
    strap.material = webbing;
    strap.rotation.y = s*.14;
    block(g,'black',x+s*.039,.126,1.545,.083,.178,.065).rotation.y=s*.31;
    block(g,'edge',x+s*.012,.211,1.396,.065,.024,.059).rotation.y=s*.14;
    block(g,'black',x+s*.012,.224,1.396,.039,.008,.029).rotation.y=s*.14;

    // Tethered glove, with a cuff clip and four articulated knuckles.
    const glove = centre+s*.109;
    fascia(g,'black',glove,.19,.877,.12,.084,.142,.025,1);
    block(g,'steel',glove,.23,.896,.101,.028,.053);
    for (let i=0; i<4; i++) {
      const h = [.079,.091,.087,.07][i];
      block(g,'black',glove+s*(i-1.5)*.026,.211,.826-h/2,.023,.052,h).rotation.x = .12;
    }
    block(g,'steel',glove-s*.062,.206,.842,.034,.058,.083).rotation.y = s*.39;
    block(g,'black',glove,.196,.949,.14,.104,.054).material = webbing;
    block(g,'edge',glove,.25,.951,.048,.017,.034);
    block(g,'oxide',glove,.26,.951,.027,.009,.012);
  }
  block(g,'black',centre,.194,1.046,.419,.037,.076).material = webbing;
  fascia(g,'edge',centre,.221,1.046,.119,.033,.091,.018,1);
  block(g,'black',centre,.239,1.046,.084,.012,.066);
  block(g,'oxide',centre,.247,1.046,.066,.014,.047);
  fascia(g,'steel',centre,.209,1.247,.173,.073,.152,.023,1).material = graphite;
  drum(g,'edge',centre,.247,1.247,.055,.028,10).rotation.x = Math.PI/2;
  drum(g,'black',centre,.263,1.247,.039,.013,10).rotation.x = Math.PI/2;
  for (let i=-1;i<=1;i++) block(g,'steel',centre,.27,1.247+i*.014,.047,.007,.006);
  block(g,'cream',centre-.071,.186,1.453,.082,.015,.029);
  block(g,'black',centre+.071,.188,1.453,.081,.021,.041);
  for (const s of sides) block(g,'edge',centre+.071+s*.015,.2,1.453,.012,.008,.023);
}

function lifeSupport(g) {
  const x = .284;
  drum(g,'steel',x,.014,1.034,.102,.514,12);
  drum(g,'edge',x,.014,1.32,.102,.061,12,.044);
  drum(g,'black',x,.014,1.37,.036,.045,10);
  block(g,'oxide',x,.014,1.397,.115,.033,.018);
  for (const h of [.875,1.188]) {
    block(g,'black',x,-.135,h,.174,.255,.051);
    drum(g,'black',x,.014,h,.108,.054,12);
    block(g,'edge',x,.121,h,.062,.024,.042);
    block(g,'black',x,.136,h,.038,.01,.016);
  }
  block(g,'cream',x,.115,1.099,.078,.009,.046);
  block(g,'oxide',x,.118,1.056,.078,.009,.012);
  fascia(g,'steel',x,-.003,1.446,.338,.521,.057,.021,1);
  drum(g,'black',x,.027,1.5,.142,.059,12);
  drum(g,'edge',x,.027,1.52,.149,.016,12);
  loft(g,'steel',[
    [1.523,x,.034,.102,.112,.052],[1.581,x,.027,.131,.131,.065],
    [1.746,x,.007,.14,.125,.067],[1.808,x,.02,.096,.107,.058],
    [1.819,x,.02,.063,.071,.04],
  ]);
  // A curved lens and a wider rubber seal share the shell's ear pivots.
  for (const seal of [true,false]) {
    const a = seal ? .72 : .64;
    const lens = new Mesh(new SphereGeometry(1,10,4,.34,Math.PI-.68,Math.PI/2-a,2*a),
      seal ? material('black') : visor);
    lens.position.set(x,.074,1.667);
    lens.rotation.x = -Math.PI/2;
    lens.scale.set(.142,.126,.153).multiplyScalar(seal ? .973 : 1);
    g.add(lens);
  }
  fascia(g,'black',x,.172,1.569,.104,.042,.055,.015,1);
  block(g,'oxide',x,.194,1.574,.058,.009,.013);
  block(g,'steel',x,.168,1.76,.141,.052,.038);
  block(g,'lamp',x,.196,1.76,.102,.009,.011);
  for (const s of sides) {
    drum(g,'black',x+s*.137,.043,1.657,.058,.034,8).rotation.y = Math.PI/2;
    drum(g,'edge',x+s*.155,.043,1.657,.032,.01,8).rotation.y = Math.PI/2;
    block(g,'oxide',x+s*.09,.132,1.751,.047,.057,.023,-s*.57);
  }
}

function locker() {
  const g = new Group();
  block(g,'black',0,-.309,1.386,1.052,.105,2.772);
  block(g,'steel',0,.218,.194,1.023,.916,.388);
  block(g,'steel',0,-.004,2.367,1.016,.593,.784);
  const details = new Group();
  pressureKit(details);
  lifeSupport(details);

  // Padded hinged seat and a recessed pull above the ventilated chest.
  fascia(details,'black',0,.68,.21,.961,.039,.287,.033,1);
  for (let i=-1;i<=1;i++) {
    block(details,'steel',0,.697,.154+i*.041,.645,.029,.016).rotation.x = -.4;
  }
  block(details,'edge',0,.724,.282,.222,.028,.026);
  loft(g,'black',[[.387,0,.425,.507,.316,.06],[.449,0,.425,.498,.307,.064],
    [.477,0,.425,.468,.278,.082]]).material = webbing;
  for (const s of sides) {
    block(g,'steel',s*.503,.005,1.578,.045,.581,2.389);
    block(details,'edge',s*.503,.289,1.24,.027,.039,1.462);
    block(details,'steel',s*.102,.708,.282,.024,.04,.028);
    block(details,'steel',s*.10,.354,2.18,.026,.047,.037);
  }

  // Keep the engraved crew tag below the tactile place marks.
  fascia(details,'black',0,.295,2.389,.961,.026,.627,.052,1);
  fascia(details,'plate',0,.315,2.389,.929,.034,.588,.042,1);
  block(details,'black',0,.333,2.408,.45,.008,.144);
  fascia(details,'black',0,.333,2.18,.29,.021,.093,.017,1);
  block(details,'edge',0,.372,2.18,.223,.027,.031);
  block(details,'black',-.366,.334,2.575,.115,.012,.054);
  block(details,'hot',-.366,.342,2.575,.077,.009,.018).material = red;
  for (let j=0; j<3; j++) block(details,'black',.307,.332,2.178+j*.041,.182,.011,.014);
  block(details,'black',0,.213,1.95,.866,.135,.055);
  block(details,'lamp',0,.213,1.918,.754,.055,.012);
  trim(g,details);
  return g;
}

function prepFrame() {
  const g = new Group();
  // A Marine arriving from the armor shop backs into an empty frame.
  // Boot tracks align the pack with two pressure couplers on the spine.
  block(g,'black',0,-.643,1.442,1.733,.225,2.884);
  fascia(g,'steel',0,-.504,1.468,1.364,.103,2.46,.101,1);
  fascia(g,'black',0,-.412,1.48,.722,.107,1.963,.069,1);
  fascia(g,'steel',0,-.354,1.48,.651,.079,1.862,.061,1).material = graphite;
  const hardware = new Group();
  // The recessed central spine guides the pack between the two rails.
  fascia(hardware,'black',0,-.309,1.48,.158,.026,1.646,.032,1);
  block(hardware,'steel',0,-.294,1.48,.092,.024,1.566);
  for (let i=0;i<11;i++) {
    block(hardware,'black',0,-.282,.781+i*.138,.063,.012,.046);
  }
  loft(g,'plate',[[0,0,.083,.824,.746,.114],[.111,0,.057,.778,.724,.118]]);
  for (const s of sides) {
    const foot = s*.182, x = s*.673;
    block(g,'black',foot,.082,.127,.279,.697,.034);
    block(g,'edge',foot,-.243,.17,.283,.069,.117);
    block(g,'oxide',foot,.419,.164,.292,.065,.092);
    for (const t of sides) block(g,'steel',foot+t*.135,.071,.169,.026,.591,.063);
    for (let i=0;i<4;i++) block(g,'oxide',s*(.127+i*.142),.621,.119,.061,.173,.018,-s*.45);
    for (let i=0;i<5;i++) block(g,'steel',foot,-.137+i*.112,.147,.201,.061,.007);
    const rail = s*.192;
    block(g,'edge',rail,-.319,1.54,.108,.127,1.316);
    block(hardware,'black',rail,-.255,1.54,.042,.014,1.287);
    for (const h of [.865,2.196]) fascia(hardware,'steel',rail,-.278,h,.159,.107,.087,.013,1);
    fascia(g,'steel',rail,-.23,1.793,.188,.121,.351,.029,1);
    fascia(hardware,'oxide',rail,-.168,1.806,.151,.029,.273,.021,1);
    drum(g,'black',rail,-.145,1.842,.068,.042,12).rotation.x = Math.PI/2;
    drum(hardware,'edge',rail,-.123,1.842,.054,.027,12).rotation.x = Math.PI/2;
    drum(hardware,'black',rail,-.108,1.842,.04,.014,12).rotation.x = Math.PI/2;
    for (const t of sides) {
      block(hardware,'black',rail+t*.036,-.15,1.711,.043,.016,.035);
      block(hardware,t>0?'ion':'edge',rail+t*.036,-.14,1.711,.027,.007,.009);
    }

    // Opposed waist jaws, overhead suspension arms and inspection lamps.
    block(g,'black',x,-.093,1.428,.216,.927,2.793);
    block(g,'steel',x,.178,1.433,.156,.71,2.682);
    block(g,'black',x,.537,1.511,.114,.043,2.284);
    for (const z of [.771,2.312]) {
      for (const t of sides) {
        block(hardware,'edge',x+t*.044,.555,z,.012,.052,.694);
        block(hardware,'lamp',x,.562,z+t*.164,.042,.022,.313);
        block(hardware,'steel',x,.558,z+t*.344,.126,.054,.039);
      }
    }
    // Retract the capture pads clear of the suited waist. A U-shaped
    // grab rail leaves the controls free on the right jamb.
    block(g,'steel',s*.613,.074,1.34,.154,.597,.18);
    drum(g,'edge',s*.581,.206,1.34,.071,.121,10).rotation.y = Math.PI/2;
    block(g,'oxide',s*.521,.205,1.34,.071,.236,.118);
    block(g,'black',s*.492,.205,1.34,.023,.208,.098);
    drum(hardware,'edge',s*.521,.323,1.34,.022,.015,8).rotation.x = Math.PI/2;
    const handle = s*.566;
    for (const h of [1.048,1.826]) {
      block(g,'steel',x,.491,h,.19,.127,.148);
      drum(g,'edge',handle,.595,h,.041,.226,8).rotation.x = Math.PI/2;
    }
    drum(g,'edge',handle,.702,1.437,.023,.809,10);
    drum(g,'black',handle,.702,1.437,.028,.398,10);
    for (const t of sides) drum(hardware,'oxide',handle,.702,1.437+t*.209,.029,.023,10);
    block(g,'steel',s*.555,.423,.166,.249,.15,.147);
    block(g,'lamp',s*.555,.51,.207,.194,.042,.057);
    block(g,'steel',s*.371,.013,2.683,.132,.945,.153);
    fascia(hardware,'black',s*.371,.485,2.683,.116,.028,.123,.017,1);
    drum(hardware,'edge',s*.371,.499,2.683,.035,.022,6).rotation.x = Math.PI/2;
    drum(hardware,'steel',s*.371,.126,2.59,.093,.074,12);
    drum(g,'black',s*.371,.126,2.505,.069,.227,8);
    drum(g,'edge',s*.371,.126,2.345,.039,.203,8);
    fascia(g,'oxide',s*.371,.126,2.233,.156,.208,.082,.016,1);
    block(g,'black',s*.371,.126,2.185,.137,.18,.031);

    // The disconnected test hoses hang back against the frame.
    const path = new CatmullRomCurve3([
      [s*.546,-.312,2.252],[s*.411,-.296,2.031],[s*.416,-.32,.672],
      [s*.387,-.305,.558],[s*.298,-.272,.513],[s*.203,-.268,.558],
      [s*.158,-.266,.691],[s*.158,-.276,1.022],
    ].map(p => new Vector3(...p)));
    g.add(new Mesh(new TubeGeometry(path,24,.02,6,false),material('oxide')));
    drum(g,'steel',s*.568,-.312,2.252,.056,.103,10).rotation.y = Math.PI/2;
    fascia(g,'black',s*.158,-.265,1.068,.107,.116,.151,.021,1);
    drum(hardware,'edge',s*.158,-.276,.989,.035,.037,8);
    block(hardware,'oxide',s*.158,-.204,1.088,.068,.017,.024);
  }

  // Glove-operated release. The orange rocker has guards on both sides.
  fascia(g,'black',.749,.617,1.493,.268,.204,.592,.027,1);
  fascia(g,'steel',.749,.728,1.493,.244,.035,.566,.019,1);
  block(g,'black',.749,.752,1.566,.212,.019,.303);
  for (const t of sides) {
    block(hardware,'black',.749+t*.111,.755,1.566,.009,.031,.308);
    for (const h of [1.235,1.747]) {
      drum(hardware,'edge',.749+t*.091,.749,h,.007,.011,6).rotation.x = Math.PI/2;
    }
  }
  for (let i=0;i<3;i++) {
    const u = .682+i*.064;
    block(hardware,'black',u,.749,1.315,.05,.022,.102);
    fascia(hardware,i?'steel':'oxide',u,.764,1.304,.039,.033,.066,.005,1);
    block(hardware,i?'ion':'hot',u,.761,1.353,.031,.006,.009);
    for (let j=-1;j<=1;j++) block(hardware,'edge',u,.78,1.304+j*.012,.025,.007,.003);
  }
  for (const t of sides) block(hardware,'black',.682+t*.031,.764,1.304,.007,.052,.087);
  fascia(g,'steel',0,.056,2.962,1.751,1.642,.389,.057,1);
  block(g,'black',0,.879,2.95,1.587,.049,.27);
  for (const s of sides) {
    block(g,'black',s*.299,.61,2.751,.579,.136,.052);
    block(g,'lamp',s*.299,.61,2.719,.526,.064,.015);
  }
  // Overhead contact display above the station number. Keep the air
  // returns behind it clear and the inward face free for the Walk graphic.
  fascia(g,'steel',0,.541,3.398,1.383,.257,.514,.045,1);
  fascia(g,'black',0,.674,3.401,1.291,.052,.452,.025,1);
  for (const s of sides) {
    block(hardware,'edge',s*.656,.683,3.401,.017,.046,.371);
    block(hardware,'oxide',s*.827,.875,2.95,.026,.023,.207);
  }
  trim(g,hardware);
  return g;
}

// Local +Y points back through the gate toward the lift and boarding aisle.
// The side opening beyond the lifeline connects back to the rack aisle.
function lane(g,s) {
  const x = s*2.61;
  for (const end of [2.61,7.09]) {
    block(g,'slate',s*end,-6.024,1.465,.417,.582,2.93);
    fascia(g,'steel',s*end,-5.741,1.468,.346,.104,2.844,.053,1);
    fascia(g,'black',s*end,-5.674,1.988,.167,.051,1.587,.031,1);
    for (let i=0;i<4;i++) {
      block(g,'hot',s*end,-5.647,1.362+i*.392,.047,.022,.325).material = red;
    }
    for (const t of sides) block(g,'edge',s*end+t*.069,-5.645,1.988,.014,.036,1.479);
    block(g,'steel',s*end,-6.024,.154,.518,.676,.308);
    block(g,'steel',s*end,-9.808,3.435,.31,7.859,.287);
    drum(g,'oxide',s*end,-9.808,3.625,.063,7.859,8).rotation.x = Math.PI/2;
  }
  for (const y of [-7.912,-11.358]) {
    block(g,'black',x,y,3.278,.262,3.294,.079);
    block(g,'lamp',x,y,3.225,.096,2.821,.039);
    // Inboard handholds over the lifeline, beyond the suited walking lane.
    for (const t of sides) {
      const v = y+t*.771;
      for (const u of sides) drum(g,'steel',x,v+u*.251,2.865,.026,.752,8);
      drum(g,'oxide',x,v,2.504,.038,.567,8).rotation.x = Math.PI/2;
    }
  }

  // Gate header and a parallel, recessed muster list for each lane.
  block(g,'steel',s*4.85,-6.024,3.12,4.961,.78,.449);
  block(g,'black',s*4.85,-5.626,3.12,3.807,.046,.384);
  for (const t of sides) {
    block(g,'hot',s*4.85+t*2.177,-5.608,3.12,.417,.077,.069).material = red;
    block(g,'lamp',s*4.85+t*.894,-5.895,2.877,1.567,.114,.043);
    block(g,'plate',s*4.85+t*1.89,-6.043,2.584,.191,.417,1.089).rotation.y = -t*.785;
  }
  fascia(g,'black',x,-5.818,1.37,.564,.321,.819,.051,1);
  fascia(g,'steel',x,-5.616,1.374,.518,.104,.683,.036,1);
  block(g,'black',x,-5.555,1.438,.451,.024,.376);
  for (const t of sides) {
    block(g,'black',x+t*.236,-5.549,1.438,.017,.047,.39);
    for (const h of [1.079,1.668]) {
      drum(g,'edge',x+t*.21,-5.566,h,.011,.017,6).rotation.x = Math.PI/2;
    }
  }
  fascia(g,'black',x,-5.559,1.153,.397,.029,.142,.012,1);
  for (let i=0;i<4;i++) {
    const u = x-.151+i*.1;
    fascia(g,i?'steel':'oxide',u,-5.538,1.144,.063,.043,.069,.009,1);
    block(g,i?'ion':'hot',u,-5.541,1.198,.04,.012,.008);
    block(g,'edge',u,-5.514,1.143,.04,.009,.006);
  }
  for (const t of sides) block(g,'edge',x-.151+t*.04,-5.533,1.144,.008,.064,.088);
  // A rigid rail for clipping in during free fall. It stops ahead of the
  // cross passage so a suited pair can turn toward the hall.
  for (const y of [-7.256,-8.648]) {
    block(g,'steel',x,y,.064,.235,.208,.128);
    drum(g,'edge',x,y,.602,.042,1.082,8);
    block(g,'oxide',x,y,1.074,.107,.165,.113);
  }
  for (const h of [.563,1.081]) drum(g,'edge',x,-7.487,h,.034,2.397,8).rotation.x = Math.PI/2;
  for (const y of [-6.806,-7.952]) drum(g,'oxide',x,y,1.081,.041,.632,8).rotation.x = Math.PI/2;

  // Enclose the backs of the open lockers and feed the empty prep frames
  // from a bank of banded cylinders in the corner.
  block(g,'slate',s*7.307,-9.37,1.433,.183,6.539,2.866);
  block(g,'steel',s*6.983,-9.37,2.996,.968,6.431,.472);
  block(g,'oxide',s*6.495,-9.37,3.069,.046,6.403,.129);
  for (const y of [-6.185,-9.37,-12.555]) block(g,'steel',s*7.395,y,1.523,.154,.103,3.046);
  block(g,'slate',s*6.746,-14.103,1.568,1.433,.398,3.136);
  for (const u of [6.436,7.061]) {
    drum(g,'steel',s*u,-13.564,1.287,.259,2.364,16);
    drum(g,'edge',s*u,-13.564,2.557,.258,.176,16,.103);
    drum(g,'oxide',s*u,-13.564,2.936,.077,.609,8);
    drum(g,'black',s*u,-13.564,.087,.277,.174,16);
    for (const h of [.377,2.139]) {
      drum(g,'black',s*u,-13.564,h,.276,.148,16);
      drum(g,'edge',s*u,-13.564,h,.279,.061,16);
      block(g,'steel',s*u,-13.282,h,.122,.056,.135);
      block(g,'oxide',s*u,-13.246,h,.076,.034,.047);
    }
    drum(g,'oxide',s*u,-13.564,2.357,.26,.074,16);
    drum(g,'steel',s*u,-13.564,2.742,.115,.126,10);
  }
  for (const h of [.377,2.139]) block(g,'black',s*6.746,-13.874,h,1.4,.294,.159);
  block(g,'steel',s*4.849,-13.56,3.216,5.125,.659,.204);
  block(g,'oxide',s*4.849,-13.211,3.235,5.001,.059,.089);

  // Return air passes through three banks of louvers above the couplers.
  block(g,'slate',s*4.893,-14.232,3.235,5.13,.288,.89);
  for (const [u,w] of [[3.34,1.706],[5.14,1.706],[6.743,1.295]]) {
    block(g,'plate',s*u,-14.075,3.408,w,.132,.535);
    block(g,'black',s*u,-13.984,3.408,w-.165,.093,.421);
    for (let i=-2;i<=2;i++) {
      block(g,'steel',s*u,-13.919,3.408+i*.074,w-.237,.056,.042).rotation.x = .42;
    }
  }

  // Guide marks sit above the tread plates. Both lines of chevrons
  // point back through the gates and turn toward Chariot 02 at the lift.
  block(g,'oxide',s*5.841,-8.945,.015,.094,6.566,.028);
  block(g,'oxide',s*4.157,-12.181,.015,3.274,.091,.028);
  for (let i=0;i<layout.dropshipSeats/2;i++) {
    const y = lockerY(i);
    block(g,'cream',s*5.649,y,.015,.259,.054,.024);
    block(g,'black',s*6.064,y,.016,.164,.574,.029);
    // Tactile place marks above the stowage latch, one to six per side.
    for (let j=0;j<=i;j++) block(g,'cream',s*6.561,y+s*(.344-j*.058),2.561,.019,.031,.094);
  }
  for (const y of [-10.71,-10.16,-5.1,-4.55,-3.1,-2.55]) for (const t of sides) {
    block(g,'cream',s*4.85+t*.135,y,.018,.401,.091,.023,-t*.793);
  }
  for (const y of [-6.73,-7.405,-8.08]) {
    block(g,'black',s*2.381,y,.021,.139,.531,.035);
    block(g,'hot',s*2.381,y,.042,.064,.318,.012).material = red;
  }
}

// Fit the two exposed cabin backs alongside the Chariot 02 approach.
// Keep even the grab handles outside the 3.6 m opening into the hall.
function transferAisle(g,s) {
  const deck = layout.troopDecks[0];
  const trim = (paint,x,y,z,w,d,h) => block(g,paint,s*x,-y,deck+z,w,d,h);
  const cover = (paint,x,y,z,height,width,depth,corner) => {
    const panel = loft(g,paint,[
      [0,0,0,height/2,width/2,corner],
      [depth,0,0,height/2-.014,width/2-.014,corner],
    ]);
    panel.position.set(s*x,-y,deck+z);
    // Local X runs along the height and local Y along the passage.
    panel.rotation.set(0,-s*Math.PI/2,0);
  };
  trim('steel',2.106,11.47,.225,.065,3.44,.45);
  trim('black',2.087,11.47,.31,.057,3.42,.108);
  trim('slate',2.086,11.47,3.304,.118,3.44,.64);
  for (const y of [9.82,10.92,12.02,13.12]) {
    trim('steel',2.069,y,1.731,.102,.118,2.62);
    trim('slate',2.001,y,1.731,.046,.076,2.62);
    for (const h of [.64,2.66]) trim('oxide',1.979,y,h,.021,.083,.112);
  }
  for (const y of [10.37,11.47,12.57]) {
    // Independent bolted access covers, return vents and foot lights.
    cover('black',2.12,y,2.088,1.426,1.018,.036,.081);
    cover('plate',2.089,y,2.088,1.348,.946,.041,.066);
    cover('slate',2.051,y,2.21,.813,.758,.022,.071);
    trim('black',2.027,y,1.551,.044,.238,.082);
    trim('edge',1.995,y,1.558,.031,.169,.022);
    for (const sign of sides) for (const z of [1.528,2.646]) {
      drum(g,'edge',s*2.045,-y+sign*.367,deck+z,.019,.018,6).rotation.y = Math.PI/2;
    }
    trim('black',2.073,y,.792,.09,.883,.423);
    for (let i=-2;i<=2;i++) {
      trim('steel',2.011,y,.792+i*.064,.064,.794,.036).rotation.y = .48*s;
    }
    trim('ion',2.05,y,.31,.026,.631,.029);
    trim('black',2.006,y,3.19,.068,.9,.134);
    trim('lamp',1.969,y,3.18,.017,.786,.04);
    for (const z of [1.183,2.913]) {
      for (const dy of [-.35,.35]) trim('steel',1.995,y+dy,z,.256,.062,.098);
      drum(g,'edge',s*1.874,-y,deck+z,.029,.767,12).rotation.x = Math.PI/2;
      drum(g,'oxide',s*1.874,-y,deck+z,.032,.49,12).rotation.x = Math.PI/2;
    }
  }
}

function chevron(g,x,y,z,yaw=0) {
  for (const s of sides) {
    block(g,'cream',x+s*.135*Math.cos(yaw),y+s*.135*Math.sin(yaw),
      z+.018,.401,.091,.023,yaw+s*.793);
  }
}

// Continue the stripes between the two rows of suits around the lift to
// the prep gates. Break the lines at the transverse freight crossing.
function armorApproach(g,z) {
  for (const s of sides) {
    const x = 3.45+s*.926, y = 5.95-s*.926;
    block(g,'oxide',(4.45+x)/2,y,z+.026,4.45-x,.077,.041);
    block(g,'oxide',x,(y+1.76)/2,z+.026,.077,y-1.76,.041);
    block(g,'oxide',x,-2.84,z+.026,.077,2.16,.041);
  }
  for (const x of [8.85,8.3,5.5,4.95]) chevron(g,x,5.95,z,-Math.PI/2);
  for (const y of [4.28,3.73,.275,-.275,-3,-3.55]) chevron(g,3.45,y,z);
}

// Follow each lane to the lift, then turn down the centreline to the hall.
export function boardingChevrons(g,z) {
  for (const y of [-6.6,-7.15,-9.8,-10.35,-13,-13.55]) chevron(g,0,y,z);
}

export function marinePrep(g) {
  armorApproach(g,layout.troopDecks[0]);
  boardingChevrons(g,layout.troopDecks[0]);
  const kitLocker = locker(), frame = prepFrame();
  for (const s of sides) {
    // Run athwartships between the reserve berths and the lift cross-aisle.
    // Keep a clear centreline from the armor shop to the Chariot 02 ramp.
    transferAisle(g,s);
    const fittings = new Group();
    lane(fittings,-s);
    install(g,fittings,0,0,s*Math.PI/2);
    install(g,testBench(s>0),s*10.7,-2.42);
    for (let i=0;i<layout.dropshipSeats/2;i++) install(g,kitLocker,-s*lockerY(i),-6.897);
    for (let i=0;i<layout.dropshipClamps/2;i++) install(g,frame,s*13.49,-3.34-i*1.8,s*Math.PI/2);
  }
}
