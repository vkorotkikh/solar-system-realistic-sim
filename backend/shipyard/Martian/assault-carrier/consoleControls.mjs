import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';

export const glass = new MeshStandardMaterial({
  name:'Command glass', color:0x061822, roughness:.18, metalness:.27, emissive:0x092738,
});
// Keep the cabin liner's projected panel seams off the control surfaces.
export const graphite = new MeshStandardMaterial({
  name:'Console graphite', color:0x313a43, roughness:.63, metalness:.29,
});
const ink = new MeshStandardMaterial({
  name:'Key lettering', color:0xc8d5df, roughness:.74, emissive:0x38464f,
});
const stroke = new PlaneGeometry();

// Pad legends are part of the offline model too. Use fine flat strokes
// here since deck batching projects the hull finish over authored UVs.
function mark(g, x, y, z, w, h, angle = 0, paint = ink) {
  const line = new Mesh(stroke,paint);
  line.position.set(x,y,z);
  line.rotation.z = angle;
  line.scale.set(w,h,1);
  g.add(line);
}

const digits = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
function numeral(g, digit, x, y, z) {
  const segments = digits[digit];
  for (const [i,key] of [...'adg'].entries()) {
    if (segments.includes(key)) mark(g,x,y+[.005,-.005,0][i],z,.006,.0012);
  }
  for (const [i,key] of [...'bcef'].entries()) {
    const dx = i<2 ? .003 : -.003, dy = i===0 || i===3 ? .0025 : -.0025;
    if (segments.includes(key)) mark(g,x+dx,y+dy,z,.0012,.0044);
  }
}

function keypad(g, x) {
  // Numerals, decimal and a return arrow on a 30 mm pitch.
  block(g,'black',x,-.033,.001,.103,.134,.004);
  for (let i=0; i<12; i++) {
    const u = x + (i%3-1)*.03, v = .012 - Math.floor(i/3)*.03;
    loft(g,i===11?'oxide':'plate',[
      [.003,u,v,.0126,.0126,.0025],[.009,u,v,.0108,.0108,.0025],
    ]);
    const z = .0092;
    if (i===11) {
      mark(g,u,v,z,.011,.0014);
      for (const sign of [-1,1]) mark(g,u-.003,v+sign*.002,z,.006,.0014,sign*.78);
    } else if (i===9) {
      mark(g,u,v-.003,z,.0025,.0025);
    } else {
      numeral(g,i===10 ? 0 : i+1,u,v,z);
    }
  }
}

function encoder(g, x, y, angle) {
  // Index ticks live on the fixed scale, the pointer on the rotating cap.
  drum(g,'black',x,y,.003,.021,.006,16);
  drum(g,'edge',x,y,.008,.016,.006,16,.014);
  // A ribbed rubber sleeve and a bright chamfer stay distinct when viewed
  // across the desk. Alternate ribs are exposed by the facets of the cap.
  drum(g,'black',x,y,.018,.014,.017,12);
  drum(g,'edge',x,y,.026,.014,.003,12,.012);
  drum(g,'slate',x,y,.028,.011,.002,12);
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    block(g,'slate',x-.014*Math.sin(a),y+.014*Math.cos(a),.018,.003,.002,.014,a);
  }
  for (let i=-5; i<=5; i++) {
    const a = i*.43;
    mark(g,x-Math.sin(a)*.026,y+Math.cos(a)*.026,.002,.0016,i%5 ? .004 : .008,a);
  }
  mark(g,x-Math.sin(angle)*.006,y+Math.cos(angle)*.006,.0293,.0025,.012,angle);
}

function selectors(g, side) {
  // Three short-throw rockers. The raised cheeks shield the end switch.
  for (let i=0; i<3; i++) {
    const x = side*(.015+i*.047);
    block(g,'black',x,-.032,.003,.033,.09,.006);
    block(g,'steel',x,-.032,.007,.007,.071,.004);
    const v = -.032 + (i-1)*.018;
    loft(g,i===2?'oxide':'plate',[
      [.008,x,v,.013,.017,.003],[.019,x,v,.012,.014,.003],
    ]);
    for (const step of [-1,0,1]) block(g,'edge',x,v+step*.006,.020,.017,.002,.002);
    for (const step of [-1,0,1]) mark(g,x-side*.019,-.032+step*.026,.002,.004,.0015);
    block(g,'black',x,.031,.003,.026,.01,.003);
    mark(g,x,.031,.0046,.014,.0035,0,material(i===0?'ion':i===2?'hot':'slate'));
  }
  // Hazard stripes sit just below the guarded switch.
  for (const x of [.087,.131]) {
    block(g,'steel',side*x,-.032,.013,.005,.098,.026);
    mark(g,side*x,-.032,.0263,.003,.088,0,material('oxide'));
  }
  block(g,'black',side*.109,-.097,.002,.044,.018,.003);
  for (let i=-2;i<=2;i++) mark(g,side*.109+i*.008,-.097,.0038,.004,.014,-.43,material('hot'));
  for (const x of [.015,.062]) {
    const u = side*x;
    mark(g,u,-.097,.002,.012,.002);
    if (x===.062) mark(g,u,-.097,.002,.002,.012);
  }
}

function makePad(side) {
  const g = new Group();
  loft(g,'steel',[
    [-.021,0,0,.157,.1375,.013],[-.004,0,0,.157,.1375,.013],
    [-.001,0,0,.154,.1345,.012],
  ]);
  block(g,'slate',0,0,0,.296,.252,.003).material = graphite;
  for (const x of [-.137,.137]) for (const y of [-.114,.114]) {
    drum(g,'edge',x,y,.002,.0045,.002,6);
    mark(g,x,y,.0032,.005,.0012,.6,material('black'));
  }
  keypad(g,-side*.075);
  selectors(g,side);
  mark(g,0,.05,.002,.26,.001);
  for (const i of [-1,1]) encoder(g,side*(-.079+.04*i),.089,i*.93);
  for (let i=0; i<4; i++) {
    const x = side*(.012+i*.034);
    block(g,'black',x,.087,.003,.031,.051,.005);
    block(g,'steel',x,.079,.007,.025,.025,.006);
    // Stepped trim keys have chevrons rather than blank caps.
    const direction = i<2 ? 1 : -1;
    for (let j=0;j<(i===0 || i===3 ? 2 : 1);j++) {
      for (const s of [-1,1]) {
        mark(g,x+s*.0036,.079+direction*(.002-j*.006),.0103,.009,.0018,-s*direction*.6);
      }
    }
    mark(g,x,.104,.0057,.012,.003,0,material(i===1?'ion':'plate'));
  }
  return g;
}

// The joint between the two screens carries two banks of tactile page
// keys, flanked by removable cooling inserts on the electronics cassette.
function makeRail(key) {
  const g = new Group();
  const flight = key === 'flight';
  // The flight desk has a smaller gap between the two panes. Seat the
  // cassette upright and drop the foot into the desk, retaining key pitch.
  block(g,'slate',0,flight ? -.012 : 0,-.033,1.527,flight ? .198 : .27,.061).material = graphite;
  block(g,'black',0,.002,-.003,.793,.164,.008);
  for (const s of [-1,1]) {
    block(g,'steel',s*.2,.002,.001,.378,.146,.006);
    block(g,'black',s*.2,.012,.005,.339,.061,.005);
    for (const sign of [-1,1]) {
      // A raised fence under each bank of three keys helps a gloved
      // operator locate a page by touch.
      const u = s*.2+sign*.0825;
      block(g,'slate',u,-.043,.007,.155,.012,.007);
      mark(g,u,-.043,.0108,.11,.002,0,material('edge'));
    }
    for (const side of [-1,1]) {
      drum(g,'edge',s*.2+side*.174,-.043,.005,.0045,.003,6);
      mark(g,s*.2+side*.174,-.043,.0067,.005,.0013,-.65,material('black'));
    }
    for (let i=0;i<6;i++) {
      const x = s*(.062+.055*i), page = s>0 ? 7+i : 6-i;
      loft(g,'slate',[
        [.007,x,.009,.021,.016,.003],[.016,x,.009,.019,.014,.003],
      ]);
      numeral(g,Math.floor(page/10),x-.005,.009,.0162);
      numeral(g,page%10,x+.005,.009,.0162);
      block(g,'black',x,.055,.004,.028,.008,.002);
      mark(g,x,.055,.0052,.021,.004,0,material(i===1 ? 'ion' : 'plate'));
      if (i===1) mark(g,x,-.012,.008,.027,.003,0,material('oxide'));
    }

    const x = s*.578;
    block(g,'black',x,0,-.001,.306,.165,.007);
    block(g,'steel',x,0,.002,.292,.151,.006);
    for (const t of [-1,1]) {
      for (const k of [-1,1]) {
        drum(g,'edge',x+t*.133,k*.06,.005,.0045,.002,6);
        mark(g,x+t*.133,k*.06,.0062,.005,.0013,.65,material('black'));
      }
      // Recessed, staggered slots on each half of the vent.
      for (let i=-9;i<=9;i++) {
        mark(g,x+i*.012+t*.003,t*.027,.0052,.006,.043,s*.29,material('black'));
      }
    }
  }
  return g;
}

// Bake each design once. Crew collision sees the bounds of the pad
// instead of hundreds of individual key strokes.
const assemblies = new Map();
function install(g, key, build, x, y, z, tilt) {
  if (!assemblies.has(key)) {
    const source = build(key);
    batch(source);
    assemblies.set(key,source);
  }
  for (const part of assemblies.get(key).children) {
    const copy = part.clone();
    copy.position.set(x,y,z);
    copy.rotation.x = tilt;
    g.add(copy);
  }
}

export function controlPad(g,x,y,z,tilt,side) {
  install(g,side,makePad,x,y,z,tilt);
}

export function selectorRail(g,y,z,tilt) {
  install(g,'rail',makeRail,0,y,z,tilt);
}

export function flightRail(g) {
  install(g,'flight',makeRail,0,1.31,1.082,1.24);
}
