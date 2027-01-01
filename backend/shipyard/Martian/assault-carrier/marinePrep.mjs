import { CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { testBench } from './marineChecks.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const up = new Vector3(0,0,1);
const lockerY = i => -6.72-i*1.06;
const kit = new MeshStandardMaterial({
  name:'Marine kit webbing', color:0xc53923, roughness:.9, metalness:0,
});
const visor = new MeshStandardMaterial({
  name:'Marine face shield', color:0x15334b, emissive:0x072331, roughness:.17, metalness:.67,
});
const red = new MeshStandardMaterial({
  name:'Boarding lamps', color:0xe5230e, emissive:0xff240d, emissiveIntensity:1.15,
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

function locker() {
  const g = new Group();
  // The padded pan lifts to reach the vented boot chest.
  block(g,'black',0,-.309,1.386,1.052,.105,2.772);
  block(g,'steel',0,.218,.194,1.023,.916,.388);
  block(g,'slate',0,.677,.212,.944,.038,.286);
  for (let i=-1;i<=1;i++) block(g,'black',0,.701,.158+i*.048,.558,.017,.023);
  block(g,'edge',0,.727,.288,.209,.066,.04);
  loft(g,'black',[[.387,0,.425,.507,.316,.06],[.477,0,.425,.468,.292,.082]]);
  for (const s of sides) {
    block(g,'plate',s*.503,.005,1.578,.045,.581,2.389);
    block(g,'edge',s*.503,.289,1.24,.032,.039,1.462);
  }

  // Red pressure kit cinched against the backing. The straps terminate
  // at metal catches, with the release buckle in reach above the bench.
  block(g,'steel',-.178,-.18,1.27,.486,.168,1.16);
  loft(g,'oxide',[
    [.751,-.178,-.006,.176,.127,.053],[.828,-.178,.015,.227,.168,.064],
    [1.055,-.178,.015,.201,.167,.064],[1.352,-.178,.015,.237,.168,.069],
    [1.518,-.178,.015,.269,.157,.076],[1.61,-.178,-.005,.172,.135,.054],
  ]).material = kit;
  // Shoulder yoke, rolled neck seal and folded gloves clipped at the hips.
  drum(g,'black',-.178,-.005,1.615,.127,.076,12);
  drum(g,'edge',-.178,-.005,1.654,.134,.025,12);
  for (const s of sides) {
    const x = -.178+s*.144;
    block(g,'black',x,.183,1.186,.056,.039,.711).rotation.y = s*.049;
    block(g,'slate',x+s*.017,.13,1.535,.095,.16,.086).rotation.y=s*.23;
    block(g,'edge',x,.206,1.398,.072,.021,.066);
    block(g,'black',x,.22,1.398,.044,.01,.023);
    const glove = -.178+s*.105;
    loft(g, 'slate', [
      [.752,glove-s*.013,.188,.062,.041,.018],[.795,glove,.194,.076,.045,.024],
      [.941,glove,.19,.065,.035,.017],
    ]);
    block(g,'black',glove,.196,.929,.149,.095,.06);
    block(g,'edge',glove,.249,.938,.054,.021,.042);
  }
  block(g,'black',-.178,.203,1.046,.393,.031,.076);
  block(g,'edge',-.178,.23,1.046,.118,.031,.095);
  block(g,'oxide',-.178,.252,1.046,.062,.018,.059);
  block(g,'slate',-.178,.204,1.247,.191,.076,.157);
  block(g,'steel',-.178,.235,1.278,.196,.048,.072);
  block(g,'black',-.178,.259,1.247,.046,.022,.064);
  block(g,'cream',-.178,.189,1.467,.135,.017,.035);
  block(g,'black',-.178,.003,1.661,.217,.044,.042);
  for (const s of sides) block(g,'black',-.178+s*.091,.003,1.62,.036,.044,.09);

  // Captive air bottle below a helmet on its neck seal.
  drum(g,'edge',.266,.014,1.036,.105,.516,10);
  drum(g,'steel',.266,.014,1.328,.104,.069,10,.046);
  block(g,'oxide',.266,.014,1.382,.117,.058,.045);
  for (const h of [.875,1.188]) block(g,'black',.266,-.067,h,.225,.409,.056);
  block(g,'plate',.266,-.006,1.446,.412,.521,.057);
  drum(g,'edge',.266,.027,1.5,.145,.056,12);
  loft(g,'plate',[
    [1.523,.266,.034,.102,.112,.052],[1.581,.266,.05,.131,.151,.065],
    [1.746,.266,.036,.143,.149,.067],[1.808,.266,.02,.096,.107,.058],
    [1.819,.266,.02,.063,.071,.04],
  ]);
  loft(g,'black',[
    [1.604,.266,.137,.089,.074,.048],[1.673,.266,.135,.13,.092,.068],
    [1.732,.266,.125,.131,.097,.063],
  ]).material = visor;
  block(g,'black',.266,.203,1.577,.096,.029,.033);
  block(g,'oxide',.266,.186,1.747,.134,.042,.027);
  block(g,'edge',.266,.225,1.709,.121,.009,.008);
  for (const s of sides) {
    drum(g,'black',.266+s*.137,.043,1.657,.058,.034,8).rotation.y = Math.PI/2;
    block(g,'edge',.266+s*.154,.047,1.657,.018,.061,.041);
    block(g,'lamp',.266+s*.096,.157,1.751,.038,.036,.018,-s*.57);
  }

  // Overhead stowage, recessed lamp and individual readiness tab.
  block(g,'steel',0,-.004,2.367,1.016,.593,.784);
  block(g,'plate',0,.308,2.389,.937,.046,.574);
  block(g,'black',0,.338,2.26,.29,.026,.105);
  block(g,'edge',0,.365,2.26,.209,.042,.046);
  block(g,'hot',-.368,.341,2.589,.094,.024,.035).material = red;
  for (let j=0; j<3; j++) block(g,'slate',.307,.339,2.201+j*.054,.209,.02,.021);
  block(g,'lamp',0,.213,1.965,.758,.089,.028);
  return g;
}

function prepFrame() {
  const g = new Group();
  // A Marine arriving from the armor shop backs into an empty frame.
  // Boot tracks align the pack with two pressure couplers on the spine.
  block(g,'black',0,-.643,1.442,1.733,.225,2.884);
  block(g,'slate',0,-.504,1.468,1.364,.103,2.46);
  block(g,'steel',0,-.386,1.48,.651,.142,1.862);
  loft(g,'plate',[[0,0,.083,.824,.746,.114],[.111,0,.057,.778,.724,.118]]);
  for (const s of sides) {
    const foot = s*.182, x = s*.673;
    block(g,'black',foot,.082,.127,.279,.697,.034);
    block(g,'edge',foot,-.243,.17,.283,.069,.117);
    block(g,'oxide',foot,.419,.164,.292,.065,.092);
    for (const t of sides) block(g,'steel',foot+t*.135,.071,.169,.026,.591,.063);
    for (let i=0;i<4;i++) block(g,'oxide',s*(.127+i*.142),.621,.119,.061,.173,.018,-s*.45);
    block(g,'edge',s*.192,-.319,1.54,.108,.127,1.316);
    block(g,'oxide',s*.192,-.246,1.793,.15,.068,.324);
    drum(g,'black',s*.192,-.184,1.842,.054,.067,10).rotation.x = Math.PI/2;

    // Opposed waist jaws, overhead suspension arms and inspection lamps.
    block(g,'black',x,-.093,1.428,.216,.927,2.793);
    block(g,'steel',x,.178,1.433,.156,.71,2.682);
    block(g,'edge',x,.537,1.511,.092,.043,2.284);
    for (const z of [.784,2.283]) block(g,'lamp',x,.572,z,.054,.032,.693);
    // Retract the capture pads clear of the suited waist. A U-shaped
    // grab rail leaves the controls free on the right jamb.
    block(g,'steel',s*.613,.074,1.34,.154,.597,.18);
    drum(g,'edge',s*.581,.206,1.34,.071,.121,10).rotation.y = Math.PI/2;
    block(g,'oxide',s*.521,.205,1.34,.071,.236,.118);
    const handle = s*.566;
    for (const h of [1.048,1.826]) {
      block(g,'steel',x,.491,h,.19,.127,.148);
      drum(g,'edge',handle,.595,h,.041,.226,8).rotation.x = Math.PI/2;
    }
    drum(g,'edge',handle,.702,1.437,.038,.836,10);
    drum(g,'black',handle,.702,1.437,.043,.398,10);
    block(g,'steel',s*.555,.423,.166,.249,.15,.147);
    block(g,'lamp',s*.555,.51,.207,.194,.042,.057);
    block(g,'plate',s*.371,.013,2.683,.132,.945,.153);
    drum(g,'black',s*.371,.126,2.505,.069,.227,8);
    drum(g,'edge',s*.371,.126,2.345,.039,.203,8);
    block(g,'oxide',s*.371,.126,2.233,.156,.208,.082);

    // The disconnected test hoses hang back against the frame.
    const path = new CatmullRomCurve3([
      [s*.569,-.312,2.252],[s*.411,-.296,2.031],[s*.416,-.32,.672],
      [s*.298,-.272,.501],[s*.158,-.266,.691],[s*.158,-.276,1.022],
    ].map(p => new Vector3(...p)));
    g.add(new Mesh(new TubeGeometry(path,17,.024,6,false),material('oxide')));
    block(g,'black',s*.158,-.265,1.068,.089,.116,.151);
  }

  // Pressure and power bars above the guarded release switch.
  block(g,'black',.749,.617,1.493,.252,.204,.592);
  block(g,'steel',.749,.727,1.493,.233,.031,.568);
  block(g,'black',.749,.749,1.566,.209,.024,.311);
  for (let i=0;i<4;i++) {
    const w = [.164,.107,.126,.077][i];
    block(g,i===3?'hot':'ion',.664+w/2,.768,1.652-i*.058,w,.021,.022);
    block(g,i?'edge':'oxide',.675+i*.049,.757,1.314,.034,.041,.062);
  }
  block(g,'plate',0,.056,2.962,1.751,1.642,.389);
  block(g,'black',0,.879,2.95,1.587,.049,.27);
  block(g,'lamp',0,.61,2.757,1.106,.095,.041);
  // Above the station number, two hardwired silhouettes show the front
  // and side contacts checked by the rig. Keep the return grille clear.
  block(g,'steel',0,.541,3.398,1.383,.257,.514);
  block(g,'black',0,.674,3.401,1.291,.052,.452);
  for (const s of sides) {
    const a = s*.194, width = s>0 ? .101 : .163;
    block(g,'hot',a,.707,3.552,.069,.021,.059).material = red;
    block(g,'hot',a,.707,3.461,width,.021,.098).material = red;
    block(g,'hot',a,.707,3.379,width*.76,.021,.044).material = red;
    for (const t of sides) {
      const arm = block(g,'hot',a+t*(width*.5+.04),.707,3.432,.029,.021,.132);
      arm.rotation.y = -t*.28;
      arm.material = red;
      block(g,'hot',a+t*width*.27,.707,3.29,width*.35,.021,.115).material = red;
    }
    for (let i=0; i<4; i++) {
      block(g,'plate',s*.47,.707,3.528-i*.08,.189,.018,.043);
      block(g,i === 2 ? 'hot' : 'edge',s*.425,.721,3.528-i*.08,.075,.014,.022);
    }
  }
  return g;
}

// Local +Y points back through the gate toward the lift and boarding aisle.
// The side opening beyond the lifeline connects back to the rack aisle.
function lane(g,s) {
  const x = s*2.61;
  for (const end of [2.61,7.09]) {
    block(g,'slate',s*end,-6.024,1.465,.417,.582,2.93);
    block(g,'plate',s*end,-5.741,1.468,.346,.104,2.844);
    block(g,'black',s*end,-5.674,1.988,.167,.051,1.587);
    block(g,'hot',s*end,-5.637,1.988,.079,.031,1.419).material = red;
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

  // High-visibility gate header and status glass angled up toward the crew.
  block(g,'steel',s*4.85,-6.024,3.12,4.961,.78,.449);
  block(g,'black',s*4.85,-5.626,3.12,3.807,.046,.384);
  for (const t of sides) {
    block(g,'hot',s*4.85+t*2.177,-5.608,3.12,.417,.077,.069).material = red;
    block(g,'lamp',s*4.85+t*.894,-5.895,2.877,1.567,.114,.043);
    block(g,'plate',s*4.85+t*1.89,-6.043,2.584,.191,.417,1.089).rotation.y = -t*.785;
  }
  block(g,'black',x,-5.818,1.37,.564,.321,.819);
  block(g,'steel',x,-5.661,1.374,.518,.102,.683).rotation.x = .169;
  block(g,'black',x,-5.607,1.438,.458,.091,.399).rotation.x = .169;
  for (let i=0;i<4;i++) {
    const w = [.276,.234,.18,.269][i];
    block(g,i===3?'hot':'ion',x-.114+w/2,-5.579+i*.013,1.563-i*.077,w,.018,.027);
    block(g,'edge',x-.158,-5.579+i*.013,1.563-i*.077,.038,.018,.027);
    block(g,i?'black':'oxide',x-.151+i*.1,-5.542,1.134,.079,.05,.069);
  }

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
    drum(g,'edge',s*u,-13.564,1.287,.259,2.364,12);
    drum(g,'steel',s*u,-13.564,2.557,.258,.176,12,.103);
    drum(g,'oxide',s*u,-13.564,2.936,.077,.609,8);
  }
  for (const h of [.377,2.139]) block(g,'slate',s*6.746,-13.612,h,1.4,.753,.159);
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
