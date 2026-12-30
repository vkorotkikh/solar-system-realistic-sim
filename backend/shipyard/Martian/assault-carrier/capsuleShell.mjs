import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Shape, Vector2 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';

const sides = [-1, 1];
const frames = [3.16, 5.18, 7.22, 9.34, 11.34, 12.85];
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
    block(g, 'steel', s*3.925, y, 1.968, .178, .18, 3.936);
    block(g, 'plate', s*3.822, y, 1.958, .062, .24, 3.916);
    for (const z of [.23,2.55,3.73]) block(g, 'slate', s*3.815, y, z, .09, .266, .155);
  }
}

function bay(g, s, y, length, door) {
  shoulder(g,s,'slate',y,-.055,span-.06,length,.098,true);
  // Slotted wall return, task strip and the conduit feeding it.
  block(g, 'black', s*3.936, y, 3.314, .145, length, 1.12);
  for (let i = -2; i <= 2; i++) {
    block(g, 'steel', s*3.857, y, 3.36+i*.158, .1, length-.14, .079).rotation.y = s*.43;
  }
  block(g, 'steel', s*3.9, y, 2.69, .206, length, .218);
  block(g, 'black', s*3.789, y, 2.69, .034, length-.083, .164);
  for (const t of sides) {
    block(g, 'lamp', s*3.768, y+t*length*.23, 2.69, .022, length*.41, .061);
  }
  if (door) return;
  block(g, 'black', s*3.976, y, 1.258, .08, length, 2.456);
  for (const t of sides) {
    const v = y+t*length*.25;
    block(g, 'plate', s*3.929, v, 1.264, .064, length*.5-.032, 2.192);
    block(g, 'slate', s*3.89, v, 1.164, .038, length*.5-.102, 1.792);
    block(g, 'black', s*3.863, v-t*.16, 1.43, .036, .086, .265);
  }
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
    block(g, 'black', s*3.759, y+t*.253, 1.31, .055, .179, .557);
    block(g, 'edge', s*3.728, y+t*.256, 1.31, .047, .042, .39);
    block(g, 'oxide', s*4.477, y, 1.185, .105, .173, 2.348);
  }
  block(g, 'steel', s*4.17, 6.2, 2.444, .702, 2.15, .188);
  block(g, 'black', s*3.8, 6.2, 2.45, .09, .874, .15);
  block(g, 'ion', s*3.74, 6.2, 2.45, .036, .532, .053);
  block(g, 'plate', s*4.431, 6.2, 3.37, .207, 1.98, 1.655);
  block(g, 'black', s*4.541, 6.2, 2.869, .065, 1.611, .349);
  block(g, 'lamp', s*4.584, 6.2, 2.869, .037, 1.293, .061);
}

// Wall seen looking back across the command table from the gallery.
function lockers(g) {
  block(g, 'black', 0, 3.035, 1.53, 7.64, .096, 3.06);
  block(g, 'steel', 0, 3.09, .249, 7.61, .136, .482);
  for (const s of sides) {
    for (const x of [.55,1.625,3.22]) {
      for (const z of [.998,2.028]) {
        block(g, 'plate', s*x, 3.116, z, 1.04, .132, 1.005);
        block(g, 'steel', s*x, 3.192, z, .869, .045, .837);
        block(g, 'black', s*(x-.262), 3.22, z-.226, .139, .021, .318);
        block(g, 'edge', s*(x-.262), 3.243, z-.22, .042, .03, .223);
        block(g, 'slate', s*(x+.193), 3.226, z+.303, .326, .031, .089);
        block(g, 'edge', s*(x+.193), 3.247, z+.303, .247, .018, .029);
      }
    }
    for (const x of [2.264,2.404,2.557]) {
      drum(g, 'steel', s*x, 3.131, 1.742, .059, 2.633, 10);
    }
    for (const z of [.513,1.543,2.5]) block(g, 'edge', s*2.408, 3.175, z, .481, .111, .074);
    block(g, 'slate', s*1.863, 3.168, 2.793, 3.683, .238, .32);
    block(g, 'lamp', s*1.629, 3.298, 2.794, 2.72, .035, .088);
    block(g, 'steel', s*1.892, 3.104, 3.527, 3.706, .217, 1.047);
    for (let i=-3; i<=3; i++) {
      block(g, 'black', s*1.879, 3.218, 3.555+i*.101, 3.294, .077, .059);
    }
    block(g, 'plate', s*1.58, 3.118, 4.442, 3.103, .276, .693);
  }
  block(g, 'steel', 0, 3.137, 5.158, 4.601, .246, .652);
}

// The avionics bay is sealed behind the two pairs of sunken displays.
function watchBulkhead(g) {
  for (const base of [0,2.65]) {
    const light = base ? material('lamp') : red;
    block(g, 'black', 0, 13.117, base+1.243, base ? 6.06 : 7.84, .089, 2.481);
    block(g, 'steel', 0, 13.067, base+1.226, 1.01, .041, 2.262);
    for (let i=-3; i<=3; i++) {
      block(g, 'black', 0, 13.043, base+1.274+i*.13, .714, .033, .064);
    }
    for (const s of sides) {
      block(g, 'plate', s*1.799, 13.064, base+1.244, 2.381, .06, 2.272);
      block(g, 'slate', s*1.799, 13.027, base+1.255, 2.256, .048, 2.083);
      block(g, 'lamp', s*2.716, 13.02, base+1.344, .071, .038, 1.613).material = light;
      block(g, 'lamp', s*1.589, 13.02, base+2.133, 1.518, .038, .057).material = light;
      for (const x of [3.134,3.299,3.46]) {
        const height = base ? 1.685 : 2.276;
        drum(g, 'steel', s*x, 13.069, base+.074+height/2, .063, height, 10);
      }
    }
  }
}

function ceiling(g) {
  // The paired utility bundles run on either side of the air trunk.
  block(g, 'steel', 0, 8, 5.629, .912, 10, .336);
  block(g, 'slate', 0, 8, 5.478, .628, 10, .102);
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
      block(g, 'steel', s*1.424, y, 5.693, .822, dy, .238);
      block(g, 'black', s*1.424, y, 5.563, .549, dy-.139, .059);
      for (const t of sides) block(g, 'lamp', s*1.424+t*.111, y, 5.517, .075, dy-.295, .042);
    }
  }

  // A caged, three-lamp alarm bank above the plotting table. Its low
  // position keeps the indicators in the watch officer's line of sight.
  const y = 5.66;
  block(g, 'slate', 0, y, 5.212, 1.793, .744, .628);
  block(g, 'black', 0, y, 4.958, 2.437, .941, .356);
  block(g, 'plate', 0, y, 4.523, 2.095, .817, .546);
  block(g, 'steel', 0, y, 4.25, 2.179, .881, .107);
  for (const s of sides) {
    for (const x of [-.59,0,.59]) {
      block(g, 'black', x, y+s*.422, 4.515, .537, .086, .319);
      block(g, 'hot', x, y+s*.473, 4.515, .427, .033, .228).material = red;
      for (let i=-2; i<=2; i++) block(g, 'steel', x+i*.081, y+s*.496, 4.515, .012, .023, .259);
      block(g, 'steel', x, y+s*.496, 4.515, .441, .025, .014);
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
    if (part.position.z > 4.1 || part.geometry.type === 'ExtrudeGeometry') part.userData.canopy = true;
  }
}
