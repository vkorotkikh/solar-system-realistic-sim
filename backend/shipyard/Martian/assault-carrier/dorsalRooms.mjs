import { Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { dorsalLevels, dorsalOpenings, dorsalRoom } from './dorsalLayout.mjs';

export { dorsalRoom, hasDorsal } from './dorsalLayout.mjs';

const sides = [-1,1];
const { hatch, wallY, shoulder, half, end, wall } = dorsalRoom;
const outside = half+wall, neck = hatch+wall;
const head = 2.78;
const pitch = 4;

// Insert this detour between the two dorsal corners of the main room.
// Its floor, pressure skin and the Walk lining use identical inner faces.
export const dorsalOutline = [
  [hatch,wallY], [hatch,shoulder], [half,shoulder], [half,end],
  [-half,end], [-half,shoulder], [-hatch,shoulder], [-hatch,wallY],
].map(([x,y]) => new Vector2(x,y));

// Replace the single dorsal bulkhead with jambs and webs. The collar
// extends through the old wall and meets the pressure shell at its sides.
export function dorsalWall(g,start,finish,topWidth) {
  const depth = .32, edge = topWidth+depth/2;
  const panel = (x,w,a,b) => block(g,'plate',x,wallY+depth/2,(a+b)/2,w,depth,b-a);
  let low = start;
  for (const { aft, fore } of dorsalOpenings) {
    panel(0,2*edge,low,aft);
    for (const s of sides) panel(s*(edge+neck)/2,edge-neck,aft,fore);
    low = fore;
  }
  panel(0,2*edge,low,finish);
}

// The spine floor opens around the narrow armored sleeve. Its pressure
// chamber widens only after clearing both cable trays and their clamps.
export function dorsalRooms(g) {
  const sill = shoulder-wall;
  // A roof ends each pair. Keep it in a distinct batch so the D13 and
  // D17 plans do not show an inaccessible ledge behind the closed wall.
  const cap = material('steel').clone();
  cap.name = 'Dorsal roof';
  function slab(top,paint) {
    block(g,'steel',0,(wallY+sill)/2,top-wall/2,2*neck,sill-wallY,wall).material = paint;
    block(g,'steel',0,(sill+end+wall)/2,top-wall/2,2*outside,end+wall-sill,wall).material = paint;
  }
  for (const z of dorsalLevels) {
    slab(z,material('steel'));
    if (!dorsalLevels.includes(z+pitch)) slab(z+pitch,cap);
    const height = pitch-wall, mid = z+height/2;
    for (const s of sides) {
      block(g,'plate',s*(hatch+wall/2),(wallY+shoulder)/2,mid,wall,shoulder-wallY,height);
      block(g,'plate',s*(neck+outside)/2,shoulder-wall/2,mid,outside-neck,wall,height);
      block(g,'plate',s*(half+wall/2),(shoulder+end)/2,mid,wall,end-shoulder,height);
    }
    block(g,'plate',0,end+wall/2,mid,2*outside,wall,height);
    block(g,'plate',0,wallY+.16,z+(head+height)/2,2*hatch,.32,height-head);
  }
}

function passage(g,z) {
  // Sliding pressure hatch parked open with the locking dogs withdrawn.
  // A 2.4 m wide pallet route continues past the paired handrails.
  for (const face of [-.072,.392]) block(g,'black',0,wallY+face,z+head+.18,3,.144,.36);
  block(g,'edge',0,wallY-.16,z+head+.28,3,.07,.14);
  block(g,'lamp',0,wallY-.16,z+head+.075,2.2,.06,.06);
  block(g,'slate',0,wallY+.16,z+.012,2.4,.51,.024);
  for (const s of sides) {
    block(g,'steel',s*1.39,wallY+.16,z+head/2,.22,.58,head);
    block(g,'black',s*1.24,wallY+.16,z+head/2,.08,.26,head);
    block(g,'oxide',s*1.287,wallY-.14,z+head/2,.046,.05,head);
    block(g,'slate',s*1.385,wallY-.17,z+1.35,.225,.1,.45);
    block(g,'ion',s*1.385,wallY-.23,z+1.43,.133,.03,.062);
    for (const h of [.23,.82,2.33]) {
      block(g,'edge',s*1.38,wallY-.15,z+h,.2,.078,.15);
    }
    const low = wallY+.6, high = shoulder-.16, run = high-low, mid = (low+high)/2;
    block(g,'oxide',s*1.13,mid,z+.01,.083,run,.012);
    block(g,'slate',s*1.441,mid,z+.21,.102,run,.38);
    drum(g,'edge',s*1.323,mid,z+1.12,.038,run,8).rotation.x = Math.PI/2;
    for (let i=0; i<=4; i++) {
      const y = low+.08+i*(run-.16)/4;
      block(g,'steel',s*1.412,y,z+1.12,.176,.102,.12);
      block(g,'oxide',s*1.323,y,z+1.12,.09,.105,.084);
    }
    // Recessed inspection faces back onto the duct bay and cable covers.
    for (const y of [17.9,23.5]) {
      block(g,'steel',s*1.46,y,z+2.11,.08,2.85,1.26);
      block(g,'slate',s*1.415,y,z+2.11,.03,2.63,1.07);
      block(g,'edge',s*1.393,y,z+1.82,.022,1.41,.056);
      for (const t of sides) block(g,'oxide',s*1.391,y+t*1.16,z+2.11,.026,.075,.23);
      block(g,'plate',s*1.43,y,z+2.95,.14,2.97,.16);
      block(g,'lamp',s*1.354,y,z+2.95,.027,2.75,.076);
    }
  }
}

// Three bays on either side, each with three individually latched cases.
// Keep the top tier visible from above with a pair of tie bars per case.
function rack(g,z,s,trim) {
  const x = s*2.59, center = 29.2, spacing = 1.82;
  for (const y of [-1.5,-.5,.5,1.5]) {
    for (const edge of [1.98,3.19]) {
      block(g,'steel',s*edge,center+spacing*y,z+1.52,.114,.11,3.04);
      block(g,'oxide',s*edge,center+spacing*y,z+.13,.196,.19,.26);
    }
  }
  for (let tier=0; tier<3; tier++) {
    const bottom = z+.14+tier;
    block(g,'slate',x,center,bottom-.07,1.46,5.56,.14);
    block(g,'edge',s*1.858,center,bottom-.07,.045,5.57,.08);
    for (let bay=-1; bay<=1; bay++) {
      const y = center+bay*spacing;
      const body = block(g,tier===1?'plate':'cream',x,y,bottom+.35,1.22,1.56,.7);
      body.name = 'Dorsal stores case';
      block(g,'steel',x,y,bottom+.735,1.25,1.58,.07);
      for (const t of sides) {
        const band = y+t*.52;
        block(g,trim,x,band,bottom+.8,1.26,.098,.06);
        block(g,trim,s*1.947,band,bottom+.41,.056,.098,.82);
        block(g,'edge',s*1.905,band,bottom+.598,.051,.165,.152);
      }
      block(g,'black',s*1.964,y,bottom+.432,.041,.626,.235);
      block(g,'edge',s*1.927,y,bottom+.479,.062,.461,.055);
      block(g,'oxide',x,y,bottom+.78,.51,.212,.025);
    }
  }
}

// Field crimping bench. A cable drum on a captive spindle feeds the
// press at left. Test sockets and an indicator panel face the operator.
function bench(g,z,trim) {
  const y = end-.61;
  block(g,'slate',0,end-.11,z+1.38,3.54,.22,2.76);
  block(g,'edge',0,y,z+1.005,3.57,1.12,.126);
  block(g,'steel',0,end-.28,z+2.64,3.57,.56,.14);
  block(g,'lamp',0,end-.46,z+2.563,3.31,.094,.033);
  for (const s of sides) {
    const x = s*1.228;
    block(g,trim,x,y,z+.471,.974,.941,.942);
    for (const h of [.19,.479,.768]) {
      block(g,'plate',x,y-.477,z+h,.886,.076,.249);
      block(g,'edge',x,y-.54,z+h+.045,.54,.075,.055);
    }
    block(g,'steel',s*.635,end-.287,z+1.75,.286,.134,.846);
    for (let i=0; i<3; i++) {
      drum(g,i ? 'black' : 'ion',s*.635,end-.37,z+1.536+i*.23,.077,.075,10).rotation.x = Math.PI/2;
    }
    block(g,'steel',1.135+s*.364,y,z+1.31,.076,.307,.49);
    drum(g,trim,1.135+s*.267,y,z+1.493,.403,.058,16).rotation.y = Math.PI/2;
  }
  drum(g,'black',1.135,y,z+1.493,.317,.476,16).rotation.y = Math.PI/2;
  drum(g,'edge',1.135,y,z+1.493,.083,.883,10).rotation.y = Math.PI/2;
  block(g,'black',0,end-.273,z+1.799,.803,.106,.601);
  for (let i=0; i<4; i++) {
    block(g,i===1?'ion':'edge',-.063,end-.339,z+1.98-.118*i,.47-.061*i,.029,.042);
  }
  block(g,'steel',-1.17,y,z+1.137,.933,.748,.138);
  block(g,'oxide',-1.17,y+.21,z+1.545,.56,.251,.68);
  block(g,'steel',-1.17,y,z+1.866,.56,.707,.14);
  drum(g,'edge',-1.17,y-.165,z+1.634,.118,.322,12);
  block(g,'black',-1.17,y-.165,z+1.296,.284,.267,.18);
}

export function dorsalFittings(g) {
  for (const z of dorsalLevels) {
    const trim = z===90 ? 'oxide' : 'edge';
    passage(g,z);
    for (const side of sides) rack(g,z,side,trim);
    bench(g,z,trim);
  }
}
