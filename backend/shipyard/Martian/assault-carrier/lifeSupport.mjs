import { CurvePath, LineCurve3, Mesh, PlaneGeometry, QuadraticBezierCurve3, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

// D08. Mirrored machinery trains on opposite sides of the lift. Local +Y is
// the air side, -Y is the wet side. Leave both cross aisles open.
const floor = layout.lifeSupportDeck;
const casework = new RoundedBoxGeometry(1,1,1,1,.068);
const finishes = { air:0x167f7f, water:0x2372b0, ceramic:0xbbccd1, reject:0xcf872b };
for (const [name,rgb] of Object.entries(finishes)) {
  const paint = material('plate').clone();
  paint.name = 'ECLSS ' + name;
  paint.color.setHex(rgb);
  paint.roughness = .45;
  finishes[name] = paint;
}
const paint = name => finishes[name] ?? material(name);

// Fold a single sheet across the face of each removable prefilter.
// Split the normals at the folds so the pleats stay visible from the aisle.
function pleatedSheet() {
  const segments = 32;
  const sheet = new PlaneGeometry(.84,.184,segments,1).rotateX(Math.PI/2);
  const p = sheet.attributes.position;
  for (let i=0; i<p.count; i++) {
    const column = i%(segments+1);
    p.setY(i,column%2 ? .048 : 0);
  }
  const folds = sheet.toNonIndexed();
  folds.computeVertexNormals();
  return folds;
}
const filterMedia = pleatedSheet();

// Radius elbows keep flexible lines tangent to the straight runs.
function conduit(g, name, radius, points) {
  const path = new CurvePath();
  let from = points[0];
  for (let i=1; i<points.length-1; i++) {
    const b = points[i], c = points[i+1];
    const r = Math.min(.33, from.distanceTo(b)*.48, b.distanceTo(c)*.48);
    const start = b.clone().lerp(from,r/from.distanceTo(b));
    const end = b.clone().lerp(c,r/b.distanceTo(c));
    path.add(new LineCurve3(from,start));
    path.add(new QuadraticBezierCurve3(start,b,end));
    from = end;
  }
  path.add(new LineCurve3(from,points.at(-1)));
  g.add(new Mesh(new TubeGeometry(path,path.curves.length*5,radius,8),paint(name)));
}

function train(g,s) {
  function box(name,x,y,z,w,d,h,rounded=false) {
    const part = block(g,'slate',s*x,y,floor+z,w,d,h);
    part.material = paint(name);
    if (rounded) part.geometry = casework;
    return part;
  }
  function cylinder(name,x,y,z,r,h,axis='z',end=r) {
    // Use fewer facets on small unions and valve stems than on vessels.
    const radius = Math.max(r,end);
    const part = drum(g,'steel',s*x,y,floor+z,r,h,radius<.1?8:radius<.33?16:24,end);
    part.material = paint(name);
    if (axis === 'y') part.rotation.x = -Math.PI/2;
    if (axis === 'x') part.rotation.y = s*Math.PI/2;
    return part;
  }
  function pipe(name,r,...points) {
    conduit(g,name,r,points.map(([x,y,z])=>new Vector3(s*x,y,floor+z)));
  }

  // A common skid with independent service disconnects at each end.
  function rack(x,y,w,code) {
    const f = Math.sign(y);
    box('black',x,y,.11,w,2.28,.22);
    box('slate',x,y+f*.999,1.51,w-.12,.23,2.82,true);
    for (const sign of [-1,1]) {
      const u = x+sign*(w*.5-.096);
      box('steel',u,y,1.59,.19,2.31,2.98);
      box('edge',u,y-f*1.17,1.63,.13,.075,2.93);
      for (const z of [.48,2.33]) box(code,u,y-f*1.215,z,.136,.022,.18);
      // Lifting frame, knee and captive locks remain inside the marked
      // service boundary. The braces clear the filter drawer tracks.
      for (const z of [.333,2.749]) {
        box('plate',u,y-f*1.157,z,.206,.146,.222);
        cylinder('black',u,y-f*1.243,z,.046,.033,'y');
        box('edge',u,y-f*1.264,z,.057,.012,.013);
      }
      box('steel',u-sign*.181,y-f*1.02,2.659,.087,.182,.583).rotation.y = -s*sign*.774;
      box('plate',u-sign*.184,y+f*.839,1.57,.147,.156,2.565);
    }
    box('slate',x,y,3.04,w,2.4,.34,true);
    box(code,x,y-f*1.19,3.04,w-.28,.06,.29);
    box('lamp',x,y-f*1.12,2.855,w*.8,.09,.038);
    box('steel',x,y-f*1.15,.245,w,.16,.19);
    for (let i=0;i<5;i++) box(i===0?'hot':'edge',x-w*.37+i*.17,y-f*1.242,.24,.094,.027,.088);
  }
  // Quick-release bands and threaded caps on upright service vessels.
  function tank(x,y,r,code) {
    const f = Math.sign(y);
    const base = y < -12 ? 0 : .22;
    cylinder('steel',x,y,(.565+base)/2,r*.82,.565-base,'z',r*.75);
    cylinder('slate',x,y,base+.04,r*.93,.08);
    cylinder('edge',x,y,.633,r*.77,.19,'z',r);
    cylinder('ceramic',x,y,1.48,r,1.51);
    cylinder(code,x,y,1.71,r+.006,.46);
    for (const z of [.76,1.09,2.16]) {
      cylinder('slate',x,y,z,r+.028,.109);
      cylinder('edge',x,y,z,r+.039,.052);
      box('steel',x,y-f*(r+.045),z,.125,.062,.099);
      if (base && z>.76) {
        // Clamp the thin filter bottles and larger separator shells to
        // the rear frame independently of their service connections.
        const gap = 1.031-r;
        box('steel',x,y+f*(r+gap/2),z,r*.716,gap,.161);
      }
    }
    cylinder('edge',x,y,2.34,r,.21,'z',r*.64);
    cylinder('black',x,y,2.51,r*.67,.135);
    cylinder(code,x,y,2.615,r*.34,.09);
    cylinder('steel',x,y,2.755,.098,.21);
    if (base) {
      cylinder('black',x,y,2.821,.133,.057);
      cylinder('steel',x,y,2.871,.106,.051);
    }
  }
  function blower(x,y,z) {
    cylinder('slate',x,y,z,.99,1.39,'y');
    cylinder('edge',x,y-.74,z,.96,.14,'y');
    cylinder('black',x,y-.84,z,.86,.11,'y');
    for (let i=0;i<12;i++) {
      const a = i*Math.PI/6;
      const blade = box('steel',x+.53*Math.cos(a),y-.926,z+.53*Math.sin(a),.61,.061,.163);
      blade.rotation.y = -s*(a+.26);
      cylinder('black',x+.913*Math.cos(a),y-.82,z+.913*Math.sin(a),.028,.038,'y');
    }
    for (let i=-5;i<=5;i++) {
      box('plate',x+.145*i,y-1,z,.029,.038,2*Math.sqrt(.85**2-(i*.145)**2));
    }
    cylinder('air',x,y-1.027,z,.264,.131,'y');
    cylinder('edge',x,y-1.106,z,.165,.061,'y');
  }
  function prefilters(x,y) {
    // The ten cassettes open into a common plenum beside the return fan.
    // The rails and catches stay behind the service line on the deck.
    box('steel',x-.61,y,1.66,.4,.81,.86);
    box('steel',x,y-.25,.339,.94,1.64,.238);
    box('slate',x,y-.16,1.569,.94,1.47,2.22);
    box('air',x,y-.25,2.746,.94,1.64,.134);
    for (const sign of [-1,1]) box('plate',x+sign*.446,y-.49,1.569,.052,1.16,2.22);
    for (let i=0; i<=10; i++) {
      const z = .459+i*.222;
      box('steel',x,y-.49,z,.84,1.16,.038);
      if (i===10) break;
      const sheet = new Mesh(filterMedia,paint('ceramic'));
      sheet.position.set(s*x,y-1.045,floor+z+.111);
      g.add(sheet);
      box('air',x-.399,y-1.084,z+.111,.106,.045,.158);
      box('edge',x-.399,y-1.118,z+.111,.044,.026,.089);
      box('black',x+.416,y-1.081,z+.111,.096,.056,.153);
      box('reject',x+.397,y-1.115,z+.111,.095,.022,.043);
    }
  }
  // Return duct, blower and prefilter, condensate separator, alternating
  // molecular sieve beds and final trace-contaminant filters.
  const airY = 10.34, wetY = -10.34;
  rack(4.28,airY,3.88,'air');
  blower(3.78,airY,1.66);
  prefilters(5.39,airY);
  rack(8.68,airY,4.68,'air');
  for (const x of [7.55,9.81]) {
    tank(x,airY,.833,'air');
    pipe('steel',.098,[x,airY,.51],[x,8.87,.51],[x,8.87,2.58],[x,airY,2.58]);
    for (const z of [.91,2.21]) cylinder('slate',x,8.87,z,.142,.13);
    const wheel = new Mesh(new TorusGeometry(.206,.021,8,28),material('oxide'));
    wheel.position.set(s*x,8.726,floor+1.21);
    wheel.rotation.x = Math.PI/2;
    g.add(wheel);
    for (let i=0; i<3; i++) box('oxide',x,8.726,1.21,.393,.038,.024).rotation.y=i*Math.PI/3;
    // Inspection hatch with captive fasteners, feedback line and latch.
    const hatch = x+.516;
    cylinder('steel',hatch,9.63,1.403,.218,.228,'y');
    cylinder('edge',hatch,9.5,1.403,.197,.045,'y');
    cylinder('slate',hatch,9.469,1.403,.142,.03,'y');
    for (let i=0; i<8; i++) {
      const a=i*Math.PI/4;
      cylinder('black',hatch+.171*Math.cos(a),9.46,1.403+.171*Math.sin(a),.018,.032,'y');
    }
    box('edge',hatch,9.44,1.403,.037,.044,.195);
    pipe('edge',.026,[hatch,9.56,1.4],[hatch,9.258,1.4],[hatch,9.258,2.29],[x+.24,9.258,2.29],[x+.24,9.258,2.69],[x+.24,10.34,2.69]);
    for (const h of [.545,2.51]) {
      cylinder('steel',x,8.87,h,.141,.055);
      cylinder('edge',x,8.87,h+.057,.137,.056);
    }
    cylinder('steel',x,8.78,1.21,.058,.241,'y');
    cylinder('edge',x,8.657,1.21,.081,.05,'y');
    box('slate',x,8.809,1.73,.46,.31,.34,true);
    box('black',x,8.647,1.75,.388,.021,.211);
    for (let i=0; i<8; i++) box(i<6?'ion':'plate',x-.14+.04*i,8.627,1.762,.029,.019,.062);
    for (let i=0; i<3; i++) box(i===0?'hot':'edge',x-.14+.05*i,8.627,1.689,.03,.02,.019);
    box('air',x+.108,8.627,1.689,.1,.02,.019);
  }
  rack(13.48,airY,4.68,'air');
  for (const x of [11.94,12.97,14,15.03]) tank(x,airY,.399,'slate');
  // A removable retainer spans the trace filter bank at each band.
  for (const z of [1.09,2.16]) {
    box('steel',13.48,airY-.494,z,4.435,.085,.109);
    for (const x of [11.94,12.97,14,15.03]) {
      box('black',x,airY-.565,z,.14,.086,.145);
      box('reject',x,airY-.622,z,.088,.043,.045);
    }
  }
  // Low return air enters the blower. The supply duct rises behind the
  // trace filters and crosses above the return to reach the clean riser.
  box('steel',6.2,13.7,1.03,1.16,1.68,1.78);
  box('slate',5,12.68,1.29,3.34,1.04,1.02);
  box('steel',3.78,11.79,1.29,1.01,1.56,.96);
  box('air',4.6,13.74,2.9,1.12,1.52,.9);
  box('steel',9.04,12.85,2.86,9.99,1,.83);
  box('air',13.48,11.89,2.17,1.1,1.93,1.96);
  // The discharge starts at the prefilter plenum, clear of the fan inlet.
  box('steel',9.44,11.74,1.28,9,.68,.68);
  for (const x of [5.39,7.55,9.81,13.48]) box('plate',x,11.38,1.32,1.02,1.51,1.02);
  for (const y of [airY,wetY]) {
    const code = y>0?'air':'water';
    cylinder(code,9.11,y,3.415,.157,13.32,'x');
    for (let x=3;x<=15;x+=2) {
      cylinder('steel',x,y,3.415,.19,.103,'x');
      box('edge',x,y,3.62,.116,.19,.266);
    }
    // Sleeve each end of the elevated header and connect the tank
    // discharge ports to it through the cap of the lifting frame.
    for (const x of [2.45,15.77]) cylinder('slate',x,y,3.415,.183,.103,'x');
    const taps = y>0 ? [7.55,9.81,11.94,12.97,14,15.03] : [11.97,12.96];
    for (const x of taps) cylinder(code,x,y,3.068,.085,.446);
  }

  // Condensate and distillate join upstream of filtration. Grey water and
  // brine use a separate return. Product water feeds storage and electrolysis.
  rack(4.28,wetY,3.88,'reject');
  for (const x of [3.42,5.11]) {
    tank(x,wetY,.688,'reject');
    // Guarded sight glass with a graduated reference beside the vessel.
    const front = wetY+.778;
    for (const z of [1.079,2.157]) {
      box('steel',x,front-.087,z,.244,.214,.15);
      box('reject',x,front+.032,z,.163,.054,.077);
    }
    box('black',x,front,1.617,.186,.069,.938);
    box('ceramic',x-.036,front+.038,1.617,.039,.017,.901);
    for (let i=0;i<9;i++) box('edge',x+.044,front+.038,1.218+i*.1,i%2?.038:.077,.018,.018);
  }
  rack(8.68,wetY,4.68,'water');
  // Two removable uprights carry the membrane housings. Individual
  // saddles restrain the cylinders while leaving their ends accessible.
  for (const x of [7.58,9.76]) {
    box('steel',x,wetY-.681,1.583,.214,.51,2.737);
    box('plate',x,wetY-.126,1.583,.096,.126,2.737);
    for (const z of [.365,2.721]) {
      box('steel',x,wetY-.023,z,.292,.934,.136);
      box('edge',x,wetY+.414,z,.133,.087,.072);
    }
    for (let i=0;i<6;i++) {
      const z = .63+i*.385;
      cylinder('slate',x,wetY-.39,z,.181,.137,'x');
      box('steel',x,wetY-.203,z,.15,.096,.132);
      box('edge',x,wetY-.058,z,.122,.045,.119);
      box('water',x,wetY-.029,z,.052,.018,.062);
    }
  }
  for (let i=0;i<6;i++) {
    const z = .63+i*.385;
    cylinder('ceramic',8.67,wetY-.39,z,.158,3.73,'x');
    for (const x of [6.83,10.51]) cylinder('water',x,wetY-.39,z,.179,.204,'x');
    if (i===5) continue;
    const x = i%2 ? 10.51 : 6.83;
    const u = x+(i%2?.23:-.23);
    pipe('edge',.084,[x,wetY-.39,z],[u,wetY-.39,z],[u,wetY-.39,z+.385],[x,wetY-.39,z+.385]);
  }
  rack(13.48,wetY,4.68,'water');
  for (const x of [11.97,12.96]) tank(x,wetY,.406,'water');
  box('slate',14.42,wetY,1.58,2.07,1.51,2.44,true);
  for (let i=0;i<17;i++) box('edge',13.61+i*.1,wetY+.65,1.51,.056,.54,1.55);
  for (const z of [.61,2.43]) box('water',14.42,wetY+.94,z,1.94,.16,.19);

  // Reject and distillate leave the vapor separator on independent headers.
  // The brine connection goes out through a separate wet-side penetration.
  pipe('reject',.084,[3.42,-10.34,2.62],[3.42,-10.34,3.11],[3.42,-14.46,3.11]);
  pipe('edge',.079,[5.11,-10.34,2.62],[5.11,-10.34,3.04],[5.11,-11.42,3.04],[10.51,-11.42,3.04],[10.51,-11.42,2.555],[10.51,-10.73,2.555]);
  pipe('water',.08,[10.51,-10.73,.63],[10.87,-10.73,.63],[10.87,-10.73,.44],[11.97,-10.73,.44],[11.97,-10.34,.44]);
  // Hydrogen leaves via a dedicated line to the external service space.
  // Keep it apart from the oxygen and potable water headers.
  pipe('reject',.063,[14.89,-10.47,2.6],[14.89,-10.47,2.96],[14.89,-11.61,2.96],
    [14.89,-11.61,3.57],[14.89,-14.49,3.57]);
  cylinder('steel',14.89,-14.41,3.57,.157,.21,'y');
  for (const f of [-1,1]) {
    // Mark the service clearance on deck. No raised sill across the aisle.
    const stripe = f>0?'air':'water';
    for (const y of [8.08,8.19]) box(stripe,9.09,f*y,.011,13.55,.044,.022);
    for (const x of [2.42,6.22,11.08,15.73]) {
      for (let i=0;i<5;i++) box('cream',x,f*(8.36+i*.13),.014,.216,.059,.027).rotation.z=s*f*.39;
    }
    for (const x of [6.24,11.08,15.77]) {
      for (const h of [.713,2.28]) {
        box('steel',x,f*9.12,h,.128,.215,.183);
        cylinder('edge',x,f*9.007,h,.052,.109,'y');
      }
      pipe('edge',.04,[x,f*9.142,.713],[x,f*8.795,.713],[x,f*8.795,2.28],[x,f*9.142,2.28]);
      cylinder('slate',x,f*8.795,1.5,.054,.742);
      for (const h of [1.115,1.887]) cylinder('reject',x,f*8.795,h,.056,.064);
    }
  }

  // Cross-aisle overhead lines and supports. Atmospheric regeneration stays
  // physically separate from the main propellant circuit aft of engineering.
  // The air return joins the header above the trace bank. Condensate
  // drains from the plenum and filter neck into the wet-side receivers.
  for (const [x,name,source,destination] of [
    [5.39,'water',[5.39,9.9,2.64],[5.11,wetY,2.64]],
    [14.42,'air',[14.42,airY,3.415],[14.42,-9.87,2.66]],
    [14.84,'water',[15.03,airY,2.64],[14.84,-9.87,2.66]],
  ]) {
    const start = name==='air' ? [source] : [source,[x,9.9,3.36]];
    pipe(name,.086,...start,[x,8.6,3.36],[x,8.6,3.21],[x,-9.87,3.21],destination);
    for (const y of [-7,-3,3,7]) {
      cylinder('steel',x,y,3.21,.122,.112,'y');
      box('edge',x,y,3.481,.081,.091,.511);
    }
  }
  // Potable buffer vessels against the wet bulkhead, and a pair of
  // dedicated emergency gas racks with guards and independent regulators.
  for (const x of [7.5,10.28,13.06,15.84]) {
    tank(x,-13.03,1.16,'water');
    cylinder('water',x,-13.03,3.04,.102,.64);
  }
  cylinder('water',11.65,-13.03,3.29,.118,8.66,'x');
  pipe('water',.118,[12,-13.03,3.29],[12,-10.34,3.29],[12,-10.34,2.66]);
  for (const f of [-1,1]) {
    const x = 18.27;
    box('steel',x,f*5.18,.17,1.26,6.31,.34);
    box('slate',x+.56,f*5.18,1.52,.16,6.31,2.93);
    for (let i=0;i<8;i++) {
      const y = f*(2.56+i*.748);
      cylinder('ceramic',x,y,1.32,.306,1.97);
      cylinder(f>0?'air':'plate',x,y,2.15,.317,.26);
      cylinder('edge',x,y,2.415,.31,.22,'z',.13);
      cylinder('oxide',x,y,2.61,.102,.18);
      cylinder('steel',x,y,2.775,.052,.181);
    }
    cylinder('edge',x,f*5.18,2.856,.082,6.23,'y');
    cylinder('plate',x,f*5.18,3.123,.16,.413);
    cylinder('edge',x-.14,f*5.18,3.142,.123,.144,'x');
    cylinder('cream',x-.219,f*5.18,3.142,.093,.02,'x');
    const u = f > 0 ? 16.52 : 16.86;
    pipe('edge',.054,[x,f*5.18,3.28],[x,f*5.18,3.484],[u,f*5.18,3.484],
      [u,f*5.18,3.08],[u,10.34,3.08],[u,10.34,3.415],[f>0?15.73:16.5,10.34,3.415]);
    for (const z of [.89,1.85,2.99]) box('slate',x-.51,f*5.18,z,.12,6.31,.11);
    for (const y of [2.09,5.18,8.27]) box('edge',x-.51,f*y,1.68,.13,.14,2.76);
  }
  // Cable ladder and maintenance lighting across the service bays.
  for (const f of [-1,1]) {
    for (const y of [6.84,7.37]) box('steel',9.12,f*y,3.573,13.42,.078,.256);
    for (const x of [2.62,6.23,11.08,15.62]) {
      box('slate',x,f*7.105,3.699,.166,.792,.122);
      for (const y of [6.817,7.393]) box('edge',x,f*y,3.558,.103,.134,.219);
    }
    for (let i=0;i<25;i++) box('plate',2.64+i*.542,f*7.105,3.481,.062,.511,.069);
    for (const x of [4.28,8.68,13.48]) {
      box('black',x,f*7.105,3.416,3.24,.336,.093,true);
      box('lamp',x,f*7.105,3.361,2.88,.146,.036);
    }
  }
  // Service station with recessed process board, interlock and stowage.
  box('slate',4.14,6.62,1.099,2.76,.76,2.16,true);
  box('air',4.14,6.2,.91,2.58,.096,.11);
  box('black',4.14,6.174,1.613,2.54,.12,.929,true);
  box('edge',4.14,6.13,1.016,2.85,.69,.11,true);
  for (let i=0;i<6;i++) {
    box('plate',3.16+.391*i,6.161,.561,.366,.18,.497,true);
    box('black',3.16+.391*i,6.048,.71,.202,.052,.041);
  }
  // Keep the process schematic behind the live overlay at y=6.102.
  // The two rows correspond to the air and wet treatment lines.
  for (const [row,name] of ['air','water'].entries()) {
    const z = 1.737-row*.295;
    box(name,4.14,6.111,z,1.965,.007,.023);
    for (let i=0;i<4;i++) {
      const x = 3.302+i*.559;
      box('plate',x,6.11,z,.416,.009,.198);
      box(name,x,6.106,z,.31,.005,.11);
    }
    for (let i=0;i<4;i++) {
      const x=3.32+row*.91+i*.209;
      box('black',x,6.002,1.082,.18,.18,.025);
      box('slate',x,6.002,1.106,.154,.147,.031);
      box(name,x,6.039,1.124,.107,.025,.013);
    }
  }
  for (const x of [3.076,5.204]) {
    for (const t of [-1,1]) box('steel',x+t*.104,6.005,1.134,.035,.248,.137);
    cylinder('black',x,6.005,1.105,.091,.063);
    cylinder('oxide',x,6.005,1.158,.072,.059);
  }
  for (const t of [-1,1]) {
    const x = 4.14+t*1.296;
    box('steel',x,6.164,1.622,.122,.129,.946);
    for (const z of [1.301,1.949]) box('plate',x,6.037,z,.076,.189,.085);
    cylinder('edge',x,5.964,1.625,.028,.654);
    cylinder('slate',x,5.964,1.625,.036,.462);
    box('black',x,6.423,.548,.134,.57,.92);
  }
  box('slate',4.14,6.549,.053,2.695,.831,.106);
  box('black',4.14,6.075,2.119,2.713,.373,.077);
  box('lamp',4.14,5.971,2.074,1.839,.044,.026);
}

export function lifeSupport(g) {
  for (const side of [-1,1]) train(g,side);
}
