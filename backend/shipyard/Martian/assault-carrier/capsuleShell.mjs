import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
const frames = [3.16, 5.18, 7.22, 9.34, 11.34, 12.85];
const planCut = 4.1;
const rake = Math.atan2(1.85, 1.65);
const span = Math.hypot(1.85, 1.65);
const sin = Math.sin(rake), cos = Math.cos(rake);

const fabric = material('plate').clone();
fabric.name = 'Quilted thermal blanket';
fabric.color.setHex(0x75828a);
fabric.roughness = .94;
fabric.metalness = .03;
const red = material('hot').clone();
red.name = 'CIC annunciator';
red.color.setHex(0xb62016);
red.emissive.setHex(0xff230f);
red.emissiveIntensity = .85;

// The inward face of a blanket is below its backing. A diamond stitch
// pulls the padding back to the liner along both sets of bias seams.
function blanket() {
  const surface = [];
  // Every cell contains two opposing quarters of a diamond. Recess the
  // shared diagonal and give each quarter a slightly rounded shoulder.
  const wedge = (x,y,dx,dy) => {
    const point = (u,v,z) => [(x+dx*u)/6-.5,(y+dy*v)/12-.5,z];
    const a = point(1,0,0), b = point(0,1,0);
    const c = point(.83,0,-.012), d = point(0,.83,-.012);
    const centre = point(0,0,-.019);
    if (dx===dy) surface.push(...c,...b,...a, ...d,...b,...c, ...centre,...d,...c);
    else surface.push(...a,...b,...c, ...c,...b,...d, ...c,...d,...centre);
  };
  for (let i=0; i<6; i++) {
    for (let j=0; j<12; j++) {
      if ((i+j)%2) {
        wedge(i+1,j,-1,1);
        wedge(i,j+1,1,-1);
      } else {
        wedge(i,j,1,1);
        wedge(i+1,j+1,-1,-1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(surface,3));
  geometry.computeVertexNormals();
  return geometry;
}
const quilt = blanket();

// Longitudinal coordinates on one sloping shoulder. Positive offset
// points into the pressure shell, negative toward the watchkeepers.
function shoulder(g, s, finish, y, depth, width, length, thickness, lining=false) {
  // Split the bevel into three strips so conservative collision boxes do
  // not close off the walkable ends of the upper gallery.
  for (let i=-1; i<=1; i++) {
    const along = i*width/3;
    const x = 3.175 + cos*along + sin*depth;
    const z = 4.875 - sin*along + cos*depth;
    const part = block(g, finish, s*x, y, z, width/3, length, thickness);
    part.rotation.y = s*rake;
    part.userData.canopy = true;
    if (!lining) continue;
    const pad = new Mesh(quilt,fabric);
    pad.position.copy(part.position);
    pad.rotation.copy(part.rotation);
    pad.translateX(-s*i*.22/3).translateZ(-.056);
    pad.scale.set((width-.22)/3,length-.13,1);
    pad.userData.canopy = true;
    g.add(pad);
  }
}

function endCap(g, s) {
  const y = 8 + s*5.22;
  // The shoulders of the end plates close the cavity up to the main beam.
  const thickness = s>0 ? .29 : .44;
  block(g, 'slate', 0, y+.22-thickness/2, 2, 8.7, thickness, 4);
  block(g, 'steel', 0, y+s*.236, 4, 8.57, .093, .169);
  const path = new Shape([[-4.35,4],[4.35,4],[2.32,6.28],[-2.32,6.28]].map(([x,z]) => new Vector2(x,z)));
  const cap = new Mesh(new ExtrudeGeometry(path, { depth:thickness, bevelEnabled:false }).rotateX(Math.PI/2), material('slate'));
  cap.position.y = y+.22;
  g.add(cap);

  for (const side of sides) {
    const x = side*2.09;
    block(g, 'steel', x, y+s*.25, 2.1, 4.13, .09, 3.85);
    block(g, 'plate', x, y+s*.3, 2.13, 3.76, .095, 3.4);
    block(g, 'black', x, y+s*.351, 2.8, 2.6, .015, .6);
    for (let i = -2; i <= 2; i++) {
      block(g, 'steel', x, y+s*.36, 2.8+i*.105, 2.47, .026, .065);
    }
    block(g, 'oxide', x, y+s*.355, 1.83, 3.76, .03, .135);
    block(g, 'plate', side*1.18, y+s*.265, 5.07, 2.3, .11, 1.83);
    block(g, 'black', side*1.18, y+s*.32, 5.51, 1.74, .04, .32);
    block(g, 'edge', side*1.18, y+s*.35, 5.51, 1.52, .027, .046);
  }
  // Centreline armored seam, with separate ribs protecting the clamps.
  block(g, 'black', 0, y+s*.31, 2.13, .35, .1, 3.74);
  block(g, 'black', 0, y+s*.31, 5.1, .35, .1, 2.2);
  for (const z of [.48, 2.25, 4, 5.8]) block(g, 'edge', 0, y+s*.348, z, .47, .045, .24);
}

function armor(g) {
  for (const s of sides) {
    endCap(g,s);
    // Backing plates stop at the jambs of the transverse passage.
    for (const [a,b] of [[2.7,5.33],[7.07,13.3]]) {
      block(g, 'slate', s*4.195, (a+b)/2, 2, .39, b-a, 4);
    }
    block(g, 'slate', s*4.195, 6.2, 3.225, .39, 1.74, 1.55);
    shoulder(g,s,'slate',8,.19,span+.46,10.56,.38);
    for (let i=1; i<frames.length; i++) {
      const length = frames[i]-frames[i-1]-.032, y = frames[i]-length/2-.016;
      if (i !== 2) {
        block(g, 'plate', s*4.43, y, 2.01, .175, length, 3.78);
        block(g, 'slate', s*4.52, y, 1.86, .08, length-.27, 2.31);
        block(g, 'steel', s*4.51, y, .34, .18, length, .42);
        block(g, 'oxide', s*4.53, y, 3.59, .07, length, .18);
      }
      shoulder(g,s,'plate',y,.445,span+.34,length,.17);
    }
  }
  block(g, 'slate', 0, 8, 6.04, 5.08, 10.56, .48);
  for (const y of [4,6,8,10,12]) {
    block(g, 'plate', 0, y, 6.33, 5, 1.96, .22);
    block(g, 'steel', 0, y, 6.45, 3.68, 1.58, .12);
  }
  for (const y of frames) {
    block(g, 'steel', 0, y, 6.52, 4.98, .17, .16);
    for (const s of sides) {
      shoulder(g,s,'steel',y,.57,span+.34,.17,.14);
      block(g, 'steel', s*4.508, y, 2.167, .24, .17, 4.27);
      for (const z of [.44,3.82]) block(g, 'edge', s*4.59, y, z, .09, .27, .24);
    }
  }
}

// Reinforced ring frames continue across the ceiling and down each wall.
function frame(g, y) {
  block(g, 'steel', 0, y, 5.738, 4.78, .194, .172);
  block(g, 'plate', 0, y, 5.63, 4.69, .224, .08);
  for (const s of sides) {
    shoulder(g,s,'steel',y,-.069,span+.095,.192,.158);
    shoulder(g,s,'plate',y,-.165,span+.02,.23,.061);
    // The inner flange follows the octagonal arch. Each splice seats
    // the angled beam in a contrasting socket at the ends of the quilt.
    const flange = (finish,along,offset,width,depth,thickness) => {
      const x = 3.175 + cos*along + sin*offset;
      const z = 4.875 - sin*along + cos*offset;
      const part = block(g,finish,s*x,y,z,width,depth,thickness);
      part.rotation.y = s*rake;
      part.userData.canopy = true;
    };
    flange('black',0,-.199,1.81,.148,.02);
    flange('edge',0,-.211,1.68,.038,.012);
    for (const t of sides) {
      flange('steel',t*1.026,-.221,.313,.297,.078);
      flange('oxide',t*1.026,-.264,.104,.293,.019);
    }
    block(g, 'steel', s*3.925, y, 1.968, .178, .18, 3.936);
    block(g, 'plate', s*3.822, y, 1.958, .062, .24, 3.916);
    for (const z of [.23,2.55,3.73]) block(g, 'slate', s*3.815, y, z, .09, .266, .155);
  }
}

// A pressed access cover, facing -Y before the rotation about the deck.
function cover(g, finish, x, y, z, w, h, depth, corner, yaw=0) {
  const rim = loft(g,finish,[
    [-depth/2,0,0,w/2,h/2,corner],
    [depth/2,0,0,w/2-.012,h/2-.012,corner-.006],
  ]);
  rim.position.set(x,y,z);
  return rim.rotateZ(yaw).rotateX(Math.PI/2);
}

// The flared feet leave 33 mm of finger clearance behind the grip.
function pull(g, x, y, z, yaw, half=.092) {
  block(g,'black',x,y,z,.086,.012,2*half+.042,yaw).translateY(-.004);
  const handle = loft(g,'edge',[
    [-half,0,-.024,.016,.027,.004], [.024-half,0,-.054,.011,.011,.006],
    [half-.024,0,-.054,.011,.011,.006], [half,0,-.024,.016,.027,.004],
  ]);
  handle.position.set(x,y,z);
  handle.rotation.z = yaw;
}

function bay(g, s, y, length, door) {
  shoulder(g,s,'slate',y,-.055,span-.06,length,.098,true);
  // Slotted wall return, screened task strip and the conduit feeding it.
  block(g, 'slate', s*3.936, y, 3.314, .145, length-.006, 1.12);
  block(g, 'black', s*3.855, y, 3.36, .028, length-.17, .538);
  for (let i = -3; i <= 3; i++) {
    block(g, 'steel', s*3.831, y, 3.36+i*.07, .045, length-.2, .018).rotation.y = s*.53;
  }
  block(g,'plate',s*3.815,y,3.36,.042,.032,.538);
  block(g, 'steel', s*3.9, y, 2.69, .206, length, .218);
  block(g, 'black', s*3.789, y, 2.69, .034, length-.083, .164);
  for (const t of sides) {
    block(g, 'lamp', s*3.768, y+t*length*.23, 2.69, .015, length*.38, .021);
    block(g, 'steel', s*3.76, y, 2.69+t*.05, .072, length-.054, .018);
  }
  if (door) return;
  block(g, 'black', s*3.976, y, 1.258, .08, length, 2.456);
  for (const t of sides) {
    const v = y+t*length*.25;
    block(g, 'plate', s*3.929, v, 1.264, .064, length*.5-.032, 2.192);
    cover(g,'slate',s*3.89,v,1.164,length*.5-.102,1.792,.038,.058,-s*Math.PI/2);
    pull(g,s*3.871,y+t*.16,1.29,-s*Math.PI/2);
    block(g,'steel',s*3.867,v,1.88,.014,length*.5-.27,.029);
    // Pocketed identification slips sit above each folding handle.
    const first = g.children.length;
    block(g,'black',s*3.865,v,1.746,.019,.257,.064);
    block(g,'cream',s*3.854,v,1.748,.006,.164,.02);
    block(g,'oxide',s*3.854,v-t*.105,1.748,.006,.021,.032);
    for (const u of sides) block(g,'steel',s*3.868,v+t*(length*.25-.092),1.164+u*.566,.038,.04,.118);
    for (const part of g.children.slice(first)) part.userData.walkSurface = true;
  }
  block(g,'black',s*3.902,y,.121,.134,length,.16);
  block(g,'hot',s*3.831,y,.127,.012,length*.61,.012).material = red;
}

// The recessed pull and roller shoes belong to the same moving leaf.
// Their seals and telltales stay inside the existing collision envelope.
function doorHardware(g,s,t,y) {
  const first = g.children.length;
  const yaw = -s*Math.PI/2;
  const stile = (finish,x,offset,z,depth,w,h) =>
    block(g,finish,s*x,y+t*offset,z,depth,w,h);
  // Nickel return on the jamb and a rubber wipe along the polished rail.
  stile('steel',4.385,-.131,1.176,.116,.006,2.289);
  stile('black',4.385,-.1345,1.176,.034,.004,2.27);
  for (const z of [.319,2.014]) {
    cover(g,'edge',s*3.765,y+t*.32,z,.516,.224,.037,.041,yaw);
    stile('black',3.742,.32,z,.011,.323,.076);
    stile('edge',3.732,.32,z,.013,.204,.027);
    for (const k of [-1,1]) {
      drum(g,'steel',s*3.744,y+t*(.32+k*.213),z,.026,.018,6).rotation.y=Math.PI/2;
    }
    stile('black',4.477,0,z,.124,.187,.068);
    stile('edge',4.548,0,z,.021,.132,.026);
  }

  // A three-window local indicator sits above the hand release.
  cover(g,'slate',s*3.759,y+t*.291,1.716,.323,.162,.031,.028,yaw);
  stile('black',3.739,.291,1.716,.015,.233,.083);
  for (const k of [-1,0,1]) stile(k===0?'ion':'steel',3.729,.291+k*.066,1.716,.007,.043,.023);
  for (const z of [.536,.601,.666]) stile('steel',3.751,.325,z,.04,.358,.023);
  // The exterior status lamp faces the short pressure collar.
  stile('black',4.525,0,1.631,.027,.153,.254);
  stile('ion',4.544,0,1.651,.015,.057,.102);
  for (const part of g.children.slice(first)) part.userData.walkSurface = true;
}

function doorway(g, s) {
  // Both leaves are withdrawn. Their leading edges and grab handles are
  // exposed beside the seals, leaving the 1.60 × 2.35 m passage open.
  for (const t of sides) {
    const y = 6.2 + t*.937;
    block(g, 'black', s*4.177, y, 1.175, .61, .262, 2.35);
    block(g, 'edge', s*4.174, y-t*.109, 1.175, .29, .056, 2.35);
    block(g, 'slate', s*3.908, y+t*.326, 1.193, .143, .774, 2.365);
    block(g, 'steel', s*3.817, y+t*.32, 1.196, .099, .667, 2.231);
    block(g, 'oxide', s*3.747, y+t*.041, 1.177, .051, .074, 2.154);
    pull(g,s*3.77,y+t*.256,1.31,-s*Math.PI/2,.193);
    block(g, 'oxide', s*4.477, y, 1.185, .105, .173, 2.348);
    doorHardware(g,s,t,y);
  }
  block(g, 'steel', s*4.17, 6.2, 2.444, .702, 2.15, .188);
  block(g, 'black', s*3.8, 6.2, 2.45, .09, .874, .15);
  block(g, 'ion', s*3.749, 6.2, 2.45, .018, .292, .016);
  block(g, 'plate', s*4.431, 6.2, 3.37, .207, 1.98, 1.655);
  block(g, 'black', s*4.541, 6.2, 2.869, .065, 1.611, .349);
  block(g, 'lamp', s*4.584, 6.2, 2.869, .037, 1.293, .061);
  // A flush lintel light on the approach side, clear of the 2.35 m head.
  const first = g.children.length;
  block(g,'black',s*4.53,6.2,2.447,.055,1.632,.104);
  for (const t of sides) {
    block(g,'lamp',s*4.562,6.2+t*.365,2.447,.014,.608,.022);
    block(g,'edge',s*4.554,6.2+t*.744,2.447,.022,.038,.106);
  }
  for (const part of g.children.slice(first)) part.userData.walkSurface = true;
}

// Both the watch and the ready bay carry the same three charging cradles.
// Measure outward from the steel backing toward the operator.
export function handsetRack(g, x, y, z, face) {
  block(g,'plate',x,y,z,1.04,.041,1.005);
  cover(g,'slate',x,y+face*.03,z,.929,.807,.048,.048,face>0 ? Math.PI : 0);
  block(g,'black',x,y+face*.056,z-.058,.747,.024,.459);
  for (const offset of [-.226,0,.226]) {
    const u = x+offset;
    block(g,'steel',u,y+face*.08,z-.077,.144,.058,.351);
    block(g,'slate',u,y+face*.106,z-.071,.093,.042,.24);
    block(g,'black',u,y+face*.127,z-.07,.066,.027,.143);
    block(g,'oxide',u,y+face*.128,z+.023,.03,.009,.02);
    block(g,'ion',u,y+face*.11,z+.072,.012,.005,.006);
  }
  block(g,'edge',x,y+face*.109,z-.211,.732,.028,.018);
}

// Wall seen looking back across the command table from the gallery.
function lockers(g) {
  block(g, 'black', 0, 3.035, 1.53, 7.64, .096, 3.06);
  block(g, 'steel', 0, 3.09, .249, 7.61, .136, .482);
  for (const s of sides) {
    for (const x of [.55,1.625,3.22]) {
      for (const z of [.998,2.028]) {
        if (x === 1.625 && z === 2.028) {
          // Two independent banks of handsets and charging contacts
          // opposite the chart. Recess the gear behind the locker pulls.
          handsetRack(g,s*x,3.1,z,1);
          continue;
        }
        block(g, 'plate', s*x, 3.106, z, 1.04, .11, 1.005);
        cover(g,'steel',s*x,3.171,z,.917,.879,.045,.052,Math.PI);
        pull(g,s*(x-.328),3.193,z+(z<1.5 ? .187 : -.227),Math.PI);
        for (const t of sides) block(g,'slate',s*(x+.454),3.189,z+t*.276,.035,.029,.109);
        block(g,'black',s*(x+.207),3.197,z+.301,.214,.011,.051);
        block(g,'cream',s*(x+.217),3.203,z+.301,.143,.004,.017);
        block(g,'oxide',s*(x+.123),3.203,z+.301,.015,.004,.029);
      }
    }
    for (const x of [2.264,2.404,2.557]) {
      drum(g, 'steel', s*x, 3.131, 1.742, .059, 2.633, 10);
    }
    for (const z of [.513,1.543,2.5]) block(g, 'edge', s*2.408, 3.175, z, .481, .111, .074);
    block(g,'oxide',s*2.408,3.223,1.532,.478,.042,.164);
    block(g,'cream',s*2.408,3.248,1.532,.185,.018,.047);
    block(g, 'slate', s*1.863, 3.168, 2.793, 3.683, .238, .32);
    block(g, 'black', s*1.629, 3.295, 2.794, 2.86, .029, .104);
    block(g, 'lamp', s*1.629, 3.31, 2.794, 2.72, .011, .027);
    block(g, 'steel', s*1.892, 3.104, 3.527, 3.706, .217, 1.047);
    for (let i=-3; i<=3; i++) {
      block(g, 'black', s*1.879, 3.219, 3.555+i*.071, 3.294, .022, .028);
    }
    cover(g,'plate',s*1.58,3.118,4.442,3.103,.693,.276,.088,Math.PI);
  }
  block(g, 'steel', 0, 3.137, 5.158, 4.601, .246, .652);
}

// Local isolation switches can be operated from the aisle without
// reaching past a seated watchkeeper. The face points down local -Y.
export function watchPanel(g,x,y,z,yaw=0) {
  const part = (finish,u,v,d,w,h,t) =>
    block(g,finish,x,y,z,w,t,h,yaw).translateX(u).translateY(-d).translateZ(v);
  const first = g.children.length;
  cover(g,'steel',x,y,z,.548,.384,.068,.034,yaw).translateZ(.026);
  part('black',0,0,.062,.474,.312,.014);
  const rows = [-.023,.05];
  for (const v of rows) part('slate',0,v,.069,.39,.058,.011);
  // Two independently guarded isolation levers under the breaker rows.
  for (const s of sides) {
    part('steel',s*.102,-.104,.073,.134,.062,.014);
    for (const t of sides) part('edge',s*.102+t*.048,-.104,.087,.006,.063,.028);
    part('oxide',s*.102,-.104,.089,.055,.019,.022);
  }
  for (let i=0;i<5;i++) {
    const u = .079*(i-2);
    part(i===0?'hot':'ion',u,.117,.07,.012,.006,.005);
    for (const v of rows) {
      part('black',u,v,.076,.031,.042,.009);
      part('edge',u,v,.083,.022,.032,.012).rotateX(i===0 ? -.24 : .24);
    }
  }
  // The gallery switchboard straddles the plan cut. Lift it in one piece.
  if (z > planCut) for (const mesh of g.children.slice(first)) mesh.userData.canopy = true;
}

// The avionics bay is sealed behind the two pairs of sunken displays.
function watchBulkhead(g) {
  for (const base of [0,2.65]) {
    const light = base ? material('lamp') : red;
    block(g, 'black', 0, 13.117, base+1.243, base ? 6.06 : 7.84, .089, 2.481);
    cover(g,'steel',0,13.067,base+1.226,.974,2.262,.041,.062);
    watchPanel(g,0,13.043,base+1.529);
    cover(g,'slate',0,13.041,base+.739,.738,.647,.024,.04);
    for (let i=-3; i<=3; i++) {
      block(g,'black',0,13.028,base+.739+i*.046,.524,.011,.017);
    }
    for (const s of sides) {
      block(g, 'plate', s*1.799, 13.064, base+1.244, 2.381, .06, 2.272);
      cover(g,'slate',s*1.799,13.027,base+1.255,2.256,2.083,.048,.126);
      // A recessed L-shaped wash points down across the avionics face,
      // warm at the low watch and cool above the gallery.
      block(g,'black',s*2.716,12.996,base+1.344,.082,.038,1.704);
      block(g,'black',s*1.589,12.996,base+2.133,1.635,.038,.082);
      block(g,'lamp',s*2.716,12.973,base+1.344,.017,.014,1.597).material = light;
      block(g,'lamp',s*1.589,12.973,base+2.133,1.518,.014,.018).material = light;
      for (const h of [1.019,1.669]) block(g,'steel',s*2.716,12.972,base+h,.086,.023,.018);
      const height = base ? 1.685 : 2.276;
      for (const x of [3.134,3.299,3.46]) {
        drum(g, 'steel', s*x, 13.069, base+.074+height/2, .063, height, 10);
      }
      for (const h of [.214,height-.076]) block(g,'plate',s*3.269,13.081,base+h,.586,.177,.043);
    }
  }
}

function ceiling(g) {
  // The paired utility bundles run on either side of the air trunk.
  block(g, 'steel', 0, 8, 5.629, .912, 10, .336);
  block(g, 'slate', 0, 8, 5.478, .628, 10, .102);
  for (const y of frames) block(g,'plate',0,y,5.443,.876,.092,.063);
  for (const s of sides) {
    for (const x of [.568,.711,.854,1.944,2.092]) {
      drum(g, x===.711 ? 'steel' : 'black', s*x, 8, 5.574, .063, 10, 10).rotation.x = Math.PI/2;
    }
    for (const y of frames) {
      block(g, 'plate', s*.722, y, 5.518, .509, .11, .096);
      block(g, 'plate', s*2.012, y, 5.511, .392, .11, .098);
    }
    for (let i=1; i<frames.length; i++) {
      const dy = frames[i]-frames[i-1]-.32, y = frames[i]-dy/2-.16;
      loft(g,'steel',[
        [-.104,0,0,.302,dy/2-.053,.044],
        [.111,0,0,.403,dy/2,.072],
      ]).position.set(s*1.424,y,5.7);
      block(g,'black',s*1.424,y,5.572,.549,dy-.139,.057);
      for (const t of sides) {
        block(g,'lamp',s*1.424+t*.111,y,5.532,.032,dy-.295,.025);
        block(g,'steel',s*1.424,y+t*(dy-.281)*.25,5.529,.546,.019,.043);
      }
    }
  }

  // Recessed diffusers between the hangers feed the upper watch. Slats
  // face the central aisle, leaving a solid land under the alarm bracket.
  const first = g.children.length;
  for (let i=1;i<frames.length;i++) {
    const mid = (frames[i]+frames[i-1])/2;
    if (i===2) continue;
    block(g,'black',0,mid,5.425,.474,.704,.026);
    for (let j=-3;j<=3;j++) block(g,'steel',0,mid+j*.089,5.396,.421,.052,.026).rotation.x = .41;
    for (const s of sides) block(g,'plate',s*.22,mid,5.402,.036,.734,.072);
  }
  for (const part of g.children.slice(first)) part.userData.walkSurface = true;

  // A two-sided alarm bank hangs on splayed brackets above the plot.
  // The white table lights face down, clear of the red signal lenses.
  const y = 5.66;
  drum(g,'black',0,y,5.043,.043,.815,10);
  block(g,'plate',0,y,5.22,.706,.147,.059);
  loft(g,'steel',[
    [-.138,0,0,.82,.121,.048],[-.101,0,0,.878,.162,.07],
    [.084,0,0,.878,.162,.07],[.139,0,0,.806,.126,.046],
  ]).position.set(0,y,4.515);
  block(g,'black',0,y,4.373,1.357,.188,.022);
  for (const s of sides) {
    loft(g,'steel',[
      [-.413,s*.083,0,.083,.087,.025],[-.345,s*.083,0,.042,.058,.015],
      [.343,-s*.083,0,.042,.058,.015],[.428,-s*.083,0,.074,.087,.024],
    ]).position.set(s*.351,y,5.05);
    block(g,'lamp',s*.348,y,4.361,.566,.025,.009);
    for (const x of [-.59,0,.59]) {
      cover(g,'black',x,y+s*.168,4.515,.419,.121,.028,.025,s>0 ? Math.PI : 0);
      block(g,'hot',x,y+s*.19,4.515,.296,.018,.044).material = red;
      block(g,'slate',x,y+s*.188,4.579,.414,.063,.014);
      for (let i=-1; i<=1; i++) block(g,'steel',x+i*.091,y+s*.192,4.515,.009,.029,.082);
    }
  }
}

// Everything is deck-local until mounted. The open plan lifts the upper
// vault as a unit, retaining the shoulder line, transverse doors and armor.
export function capsuleShell(g) {
  const first = g.children.length;
  armor(g);
  for (const y of frames) frame(g,y);
  for (const s of sides) {
    for (let i=1; i<frames.length; i++) {
      const a = frames[i-1], b = frames[i];
      bay(g,s,(a+b)/2,b-a-.214,i===2);
    }
    doorway(g,s);
  }
  lockers(g);
  watchBulkhead(g);
  ceiling(g);
  for (const part of g.children.slice(first)) {
    if (part.position.z > planCut || part.geometry.type === 'ExtrudeGeometry') part.userData.canopy = true;
  }
}
