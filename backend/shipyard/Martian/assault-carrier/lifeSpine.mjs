import { CylinderGeometry, Mesh, PlaneGeometry } from 'three';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import { lifeGlass, supportPaint } from './lifeFinishes.mjs';
import layout from './layout.json' with { type: 'json' };

const floor = layout.lifeSupportDeck, top = 3.76;
const stripe = new PlaneGeometry();
const tube = new CylinderGeometry(1,1,1,8,1,true);

// Measure both runs outwards from the transverse lift passage. The watch
// booths face the dry run, the receiver servicing stations face the wet one.
function partition(g,side,end) {
  const air = end > 0, code = air ? 'air' : 'water';
  function panel(name,a,b,lo,hi,inside=1.35,outside=1.47) {
    const mesh = block(g,'steel',side*(inside+outside)/2,end*(a+b)/2,
      floor+(lo+hi)/2,outside-inside,b-a,hi-lo);
    mesh.material = name === 'glass' ? lifeGlass : supportPaint(name);
    return mesh;
  }
  function trim(...args) {
    panel(...args).userData.walkSurface = true;
  }
  function paint(name,x,a,b,lo,hi) {
    const mark = new Mesh(stripe,supportPaint(name));
    mark.scale.set(hi-lo,b-a,1);
    mark.position.set(side*x,end*(a+b)/2,floor+(lo+hi)/2);
    mark.rotation.y = -side*Math.PI/2;
    mark.userData.walkSurface = true;
    g.add(mark);
  }

  // The four pairs of extinguishers face inboard. Recess them behind the
  // kickplate with a full-height slot for lifting out either bottle.
  panel('steel',1.31,1.38,0,1.71,1.33,1.49);
  panel('steel',2.22,2.26,0,1.71,1.33,1.49);
  panel('slate',1.38,2.22,0,.23,1.33,1.49);
  panel('plate',1.31,2.26,1.71,top);
  trim('oxide',1.31,2.26,1.71,1.88,1.33,1.35);
  paint('lamp',1.328,1.61,1.99,1.77,1.82);
  paint('oxide',1.328,1.41,2.19,.153,.193);

  function entrance(a,b) {
    // The slate lintel backs the aisle sign, clear of the downlight.
    panel('slate',a,b,2.65,3.09);
    panel('plate',a,b,3.09,top);
    trim('steel',a,b,2.56,2.65,1.32,1.49);
    trim('lamp',a+.12,b-.12,2.534,2.56,1.345,1.465);
    paint(code,1.348,a,b,2.65,2.745);
    for (const u of [a-.12,b]) {
      panel('steel',u,u+.12,0,top,1.33,1.49);
      trim('black',u+.02,u+.10,.18,2.47,1.315,1.33);
      paint('edge',1.313,u+.032,u+.088,.37,1.03);
      paint('ion',1.313,u+.032,u+.088,1.39,1.74);
      for (const h of [.22,.28,2.31,2.37]) paint('hot',1.313,u+.018,u+.102,h,h+.032);
    }
  }

  function kickplate(a,b) {
    trim('slate',a,b,.02,.24,1.324,1.35);
    trim('edge',a,b,.24,.27,1.324,1.35);
    paint(code,1.348,a,b,.91,1.045);
  }

  function grille(y) {
    const cover = loft(g,'steel',[
      [0,0,0,.205,.88,.065],[.02,0,0,.18,.855,.051],
    ]);
    cover.position.set(side*1.35,end*y,floor+.595);
    cover.rotation.y = -side*Math.PI/2;
    cover.userData.walkSurface = true;
    paint('black',1.328,y-.76,y+.76,.449,.741);
    for (const h of [.486,.566,.646]) paint('edge',1.326,y-.735,y+.735,h,h+.041);
    for (const u of [y-.805,y+.805]) {
      paint('black',1.328,u-.026,u+.026,.569,.621);
      paint('edge',1.326,u-.015,u+.015,.589,.601);
    }
  }

  // Rebate the top against the pressure hull's sloped cable cover.
  function crown(a,b,back=1.47) {
    panel('plate',a,b,2.31,3.47,1.35,back);
    panel('plate',a,Math.min(b,14.28),3.47,top,1.35,back);
  }

  // The first air-side pane lines up with the opening through the watch
  // booth lockers. The wet side has twin panes opposite the service racks.
  function windows(a,b,left,right,booth=false) {
    const back = booth ? 1.49 : 1.47;
    // Carry the lower panel out to the base of the receiver frames.
    panel('ceramic',a,b,0,1.06,1.35,1.49);
    crown(a,b,back);
    panel('ceramic',a,left-.06,1.06,2.31,1.35,back);
    panel('ceramic',right+.06,b,1.06,2.31,1.35,back);
    panel('steel',left-.06,left,1.06,2.31,1.33,back);
    panel('steel',right,right+.06,1.06,2.31,1.33,back);
    panel('steel',left,right,1.06,1.12,1.33,back);
    panel('steel',left,right,2.25,2.31,1.33,back);
    if (air) panel('glass',left,right,1.12,2.25,1.398,1.422);
    else {
      panel('glass',left,11.47,1.12,2.25,1.398,1.422);
      panel('steel',11.47,11.58,1.12,2.25,1.33,back);
      panel('glass',11.58,right,1.12,2.25,1.398,1.422);
    }
    trim('edge',left-.06,right+.06,1.06,1.092,1.308,1.33);
    kickplate(a,b);
    for (const y of air ? [(left+right)/2] : [10.2,12.85]) grille(y);
  }

  if (air) {
    windows(2.26,6.86,3.1,5.6,true);
    entrance(6.98,8.6);
    // Direct access to the duct faces behind the return blowers.
    windows(8.72,12.13,9.06,11.82);
    entrance(12.25,14);
    panel('ceramic',14.12,14.57,0,2.31);
    crown(14.12,14.57);
    kickplate(14.12,14.57);
  } else {
    // Outboard mounting plates support the two consumables cabinets on
    // either side of the shorter path to the greywater receivers.
    panel('ceramic',2.26,3.04,0,top);
    panel('ceramic',5.07,6.37,0,top);
    trim('steel',2.35,3.02,.6,2.1,1.47,1.49);
    trim('steel',5.09,5.94,.6,2.1,1.47,1.49);
    kickplate(2.26,3.04);
    kickplate(5.07,6.37);
    entrance(3.16,4.95);
    entrance(6.49,8.53);
    windows(8.65,14.57,9.06,14);
  }

  // The instrument line passes above the headers. Each section seats
  // in the next saddle, clear of the projecting door jambs.
  function line(a,b) {
    const pipe = new Mesh(tube,supportPaint(code));
    pipe.scale.set(.013,b-a,.013);
    pipe.position.set(side*1.316,end*(a+b)/2,floor+3.31);
    pipe.userData.walkSurface = true;
    g.add(pipe);
  }
  let start = 1.31;
  for (const y of [1.5,4.48,7.61,10.42,13.32,14.46]) {
    line(start,y-.039);
    trim('edge',y-.039,y+.039,3.263,3.357,1.302,1.35);
    start = y+.039;
  }
  line(start,14.57);
}

export function lifeSpine(g) {
  for (const side of [-1,1]) for (const end of [-1,1]) partition(g,side,end);
}
