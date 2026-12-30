import {
  CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Mesh, Path, Shape, Vector2,
} from 'three';
import { box, loft, material, rod } from './kit.mjs';

// Local millimetres, +Z up. The origin is the closed trigger palm.
export const muzzleTip = [0,-478,132];

const path = points => points.map(([y,z]) => new Vector2(y,z));

// Side elevations of the mouldings. Cut the vents through both skins
// before adding the inner sleeve, so they have real returns at a grazing angle.
function panel(g,finish,width,bevel,outline,x=0,holes=[]) {
  const shape = new Shape(path(outline));
  for (const hole of holes) shape.holes.push(new Path(path(hole)));
  const depth = width-2*bevel;
  const geometry = new ExtrudeGeometry(shape,{
    depth, bevelEnabled:bevel>0, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
  });
  geometry.translate(0,0,-depth/2).rotateX(Math.PI/2).rotateZ(Math.PI/2);
  const mesh = new Mesh(geometry,material(finish));
  mesh.position.x = x;
  g.add(mesh);
}

function slot(y,z,length,height) {
  const r = height/2, points = [];
  for (const s of [-1,1]) for (let i=0;i<=5;i++) {
    const a = Math.PI*i/5;
    points.push([y+s*((length-height)/2+r*Math.sin(a)),z-s*r*Math.cos(a)]);
  }
  return points;
}

function socket(g,s,x,y,z,r=3.3) {
  rod(g,'edge',[s*(x-.3),y,z],[s*(x+.7),y,z],r*.78,8);
  for (const [d,radius,n] of [[.12,r,10],[.82,r*.42,6]]) {
    const disc = new Mesh(new CircleGeometry(radius,n),material('rubber'));
    disc.rotation.y = s*Math.PI/2;
    disc.position.set(s*(x+d),y,z);
    g.add(disc);
  }
}

// The silver guard fits under the black side caps. Four transverse
// notches are open to the underside behind the short accessory rail.
function foreEnd(g) {
  const rim = [[-416,99],[-416,74],[-409,71]];
  for (let i=0;i<4;i++) {
    const y = -301+11*i;
    rim.push([y,71],[y,79],[y+5,79],[y+5,71]);
  }
  panel(g,'steel',65,.9,[...rim,[-258,71],[-258,99]]);
  panel(g,'shadow',31,1.5,[[-421,83],[-421,109],[-404,120],[-401,82],[-416,78]]);
  box(g,'shadow',0,-362,71,27,93,5);
  for (let i=0;i<8;i++) box(g,'plate',0,-404+12*i,68,32,8.5,4);
  for (const s of [-1,1]) {
    panel(g,'shadow',5,1,[
      [-417,96],[-417,120],[-415,123],[-365,123],[-365,115],
      [-369,113],[-369,109],[-365,107],[-365,96],[-369,93],[-413,93],
    ],s*32.5);
    for (const y of [-406,-375]) socket(g,s,35,y,96.5,2);
    for (const y of [-363,-276]) socket(g,s,30.5,y,111);
    rod(g,'shadow',[29*s,-253,111],[31.3*s,-253,111],6);
    box(g,'rubber',30.5*s,-244,111,1,5,13);
  }
}

// A sloped bridge on the lower receiver carries the selector and
// serrated release. The angled front edge sweeps up behind the guard.
function receiver(g) {
  panel(g,'plate',61,.8,[
    [-414,98],[-261,98],[-226,89],[-162,89],[-135,101],[4,101],
    [-15,124],[-411,124],
  ],0,Array.from({length:5},(_,i) => slot(-216+41*i,113,34,12)));
  panel(g,'plate',62,.8,[
    [-240,80],[-223,91],[-167,102],[-134,102],[151,102],[191,87],
    [190,72],[175,72],[173,79],[78,79],[61,82],[24,82],[-6,78],
    [-151,78],[-162,75],[-222,75],[-227,78],
  ],0,Array.from({length:5},(_,i) => slot(12+31*i,92,25.5,11)));
  // Recess liners keep light out of the receiver even with the magazine off.
  panel(g,'shadow',57,1,[
    [-410,95],[-285,95],[-266,77],[-227,77],[-161,81],[180,84],[182,115],[-405,126],
  ]);
  for (const s of [-1,1]) {
    for (const y of [-218,-10]) socket(g,s,31,y,89,4.5);
    panel(g,'shadow',4,1,[[-203,79],[-203,91],[-198,95],[-173,95],[-170,92],[-170,79]],31*s);
    box(g,'rubber',33*s,-186,86,3,22,12);
    for (let i=0;i<7;i++) box(g,'plate',35*s,-194+2.7*i,86,1.4,1.3,10);
    rod(g,'shadow',[30*s,-72,86],[34*s,-72,86],7);
    panel(g,'shadow',5,.8,[[-76,89],[-69,83],[-48,101],[-48,105],[-51,106],[-55,105]],33*s);
    rod(g,'plate',[s*35,-72,86],[s*36,-72,86],5,10);
    box(g,'rubber',36*s,-72,86,1,8,1.4).rotation.x = -.26;
  }
}

// A longitudinal extrusion of the cross-section gives both shoulders a
// continuous rolled edge. The ends rake away from the flat rail landing.
function bridge(g) {
  const section = [[-30,123],[30,123],[26,128],[18,131],[18,149],
    [14,160],[14,166],[-14,166],[-14,160],[-18,149],[-18,131],[-26,128]];
  const shell = new ExtrudeGeometry(new Shape(path(section)),{depth:1,bevelEnabled:false});
  const p = shell.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), z = p.getY(i);
    const y = p.getZ(i) ? -370-(166-z) : -69+2.4*(166-z);
    p.setXYZ(i,x,y,z);
  }
  shell.computeVertexNormals();
  g.add(new Mesh(shell,material('shadow')));
  panel(g,'plate',44,.8,[
    [-407,129],[-385,150],[-38,150],[-3,135],[-3,129],
  ],0,Array.from({length:4},(_,i) => slot(-345+80*i,139.5,62,11)));
}

// Both rails of the carriage and its shutter move on the same joint as
// the top bolt witness. Allow the full 65 mm stroke under the port lands.
function action(g,slide) {
  for (const s of [-1,1]) {
    box(slide,'plate',s*18.4,-347,139.5,1.4,55,10);
    box(slide,'shadow',s*19.5,-350,139.5,1.2,1.8,11);
    box(g,'plate',s*13,-29,165,7,91,8,1.4);
    box(g,'edge',s*9.5,-29,167,1,88,2);
  }
  box(g,'shadow',0,-29,158,32,92,14,2);
  box(g,'rubber',0,-27,165,19,83,2);
  box(g,'edge',0,-29,166,3,83,1);
  box(slide,'plate',0,-61,168,17.5,17,4,1.2);
  box(slide,'edge',0,-56,170,15,3,1.4);
  for (let i=0;i<3;i++) box(slide,'shadow',0,-59-3*i,170,12,1.2,.7);
  box(g,'orange',0,14,166,13,2,1);
}

// The proof plate bridges the curved comb behind the moving bolt.
// Face it in matte rubber to keep glare out of the operator's eye.
function proofPlate(g) {
  for (const [finish,w,h,z,depth,bevel] of [['shadow',11,28,155,2.4,0],['rubber',9,26,157,1,.55]]) {
    const outline = new Shape(path([
      [3-w,-h],[w-3,-h],[w,3-h],[w,h-3],[w-3,h],[3-w,h],[-w,h-3],[-w,3-h],
    ]));
    const cover = new ExtrudeGeometry(outline,{
      depth, bevelEnabled:bevel>0, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
    });
    g.add(new Mesh(cover.translate(0,55,z),material(finish)));
  }
  for (const y of [34,76]) {
    for (const [finish,r,z,n] of [['rubber',3.5,158.6,12],['steel',2.8,158.8,10],['shadow',1.45,159,6]]) {
      const head = new CircleGeometry(r,n);
      g.add(new Mesh(head.translate(0,y,z),material(finish)));
    }
  }
}

function cheek(g) {
  // Stepped lower edge and the long tinted inspection window. The arched
  // comb extends over the full shoulder, dropping into a separate heel.
  panel(g,'steel',68,1,[
    [-20,141],[-20,132],[-16,126],[5,107],[132,107],[140,105],[155,93],
    [161,91],[196,91],[198,141],
  ],0,[[[2,139],[2,130],[14,117],[92,117],[105,129],[105,139]]]);
  panel(g,'edge',65.2,.5,[[-2,139],[14,114],[96,114],[109,127],[109,140]]);
  const roof = new CylinderGeometry(1,1,218,24,1,false,-Math.PI/2,Math.PI);
  roof.scale(34,1,16).translate(0,89,141);
  g.add(new Mesh(roof,material('steel')));
  proofPlate(g);

  // The retaining key and its shadow line are visible from under the visor.
  for (const [finish,d,z] of [['shadow',1.8,156],['steel',0,156.6]]) {
    box(g,finish,0,148,z,21+d,11+d,2);
    box(g,finish,0,157,z,6+d,9+d,2);
  }
  rod(g,'edge',[0,148,157.5],[0,148,157.8],3.8,16);
  rod(g,'steel',[0,148,157.8],[0,148,158],3,16);
  box(g,'shadow',0,148,158,3.8,.65,.2).rotation.z = .44;
  panel(g,'plate',60,4,[
    [154,109],[166,40],[181,-16],[187,-20],[202,-20],[213,99],[199,128],
  ]);
  panel(g,'shadow',58,5,[
    [197,145],[201,151],[209,149],[220,119],[218,101],[208,-14],
    [203,-20],[196,-20],[197,97],
  ]);
  for (const s of [-1,1]) socket(g,s,30,193,61,4.5);
}

function well(g) {
  // The sleeve stops above the feed lips. Front and rear stops leave a
  // straight passage at either end of the 59 mm magazine stem.
  panel(g,'shadow',53,2,[[48,87],[74,62],[77,48],[88,48],[88,87]]);
  panel(g,'shadow',53,2,[[161,86],[161,38],[182,38],[184,89]]);
  for (const s of [-1,1]) {
    panel(g,'steel',9,1,[
      [74,46],[74,53],[81,56],[81,75],[84,78],[167,78],[181,31],[175,31],
    ],29.5*s);
    panel(g,'steel',2,.65,[
      [87,56],[87,72],[89,74],[161,74],[167,56],[165,54],[89,54],
    ],34.2*s);
    for (const [y,z] of [[90,58],[90,70],[159,70],[162,58]]) socket(g,s,35.2,y,z,2.4);
    for (const [y,z] of [[80,50],[123,46],[174,36]]) socket(g,s,34,y,z,2.8);
  }
  // Sling swivel on the right only. It sits entirely above the release.
  rod(g,'shadow',[-35,138,64],[-41,138,64],6.2);
  socket(g,-1,41,138,64,4.2);
  panel(g,'shadow',3,.5,slot(138,59,36,13),-39,[slot(138,59,32,9)]);
}

function grips(g) {
  // The original rake and paired moulded finger pads, opened up for
  // pressure gloves. Both grips pass through the tracked palm centres.
  for (const y of [0,-340]) {
    const rake = y===0 ? .34 : -.08;
    const heel = y+67*rake;
    loft(g,'shadow',[
      [-72,20,25,0,heel,.67],[-63,21,26,0,heel,.64],[-42,20,24,0,y+42*rake,.66],
      [0,19,22,0,y,.68],[38,19,22,0,y-38*rake,.7],[57,18,21,0,y-54*rake,.72],
      [65,19,24,0,y-59*rake,.7],[72,23,30,0,y-60*rake,.6],[81,25,35,0,y-60*rake,.55],
    ],16);
    for (const z of [-44,-15,14]) {
      const at = y-z*rake;
      for (const s of [-1,1]) {
        const pad = loft(g,'rubber',[
          [3,18,2],[7,21,6,0,0,.4],[15,19,6,0,0,.4],[21,15,6,0,0,.46],[25,6,4],
        ],10);
        pad.position.set(0,at,z);
        pad.rotation.x = -s*Math.PI/2+Math.atan(rake);
        if (z<-20) pad.scale.set(1.08,1,1.1);
      }
    }
    loft(g,'rubber',[
      [-76,19,25,0,heel,.5],[-73,22,27,0,heel,.6],[-67,22,27,0,heel,.63],
    ],12);
    if (y===0) {
      panel(g,'orange',39,1.5,[[-2,-76],[49,-71],[51,-81],[45,-84],[3,-84]]);
      for (const s of [-1,1]) box(g,'orange',22*s,heel,-71,2,15,3);
    }
  }

  // Flatten the return between the first two fingers of the closed glove.
  panel(g,'plate',17,.7,[
    [-157,80],[-129,19],[-124,14],[-119,12],[-90,8],[-84,9],[-61,25],
    [-19,25],[-19,27],[-62,27],[-85,15],[-90,14],[-118,18],[-123,22],[-150,80],
  ]);
  panel(g,'shadow',13,.6,[
    [-65,80],[-63,57],[-64,38],[-60,36],[-52,45],[-49,59],[-49,80],
  ],0,[[[-61,74],[-59,57],[-61,41],[-55,49],[-53,59],[-53,74]]]);
}

function muzzle(g) {
  const [x,y,z] = muzzleTip;
  // One continuous machined lip and dark recessed bore, sharing the
  // centre of the flash marker. The red heat shield covers only the crown.
  const barrel = new LatheGeometry(path([
    [10,17],[10,2],[12,0],[16,0],[18,2],[18,78],
  ]),24);
  g.add(new Mesh(barrel.translate(x,y,z),material('edge')));
  rod(g,'rubber',[x,y+16,z],[x,y+80,z],13,20);
  const hood = new LatheGeometry(path([[17,32],[19,32],[20,33],[20,96],[17,96]]),
    16,-Math.PI/2,Math.PI);
  const p = hood.attributes.position;
  for (let i=0;i<p.count;i++) {
    if (p.getY(i)<40) p.setY(i,p.getY(i)-.65*p.getZ(i));
  }
  hood.computeVertexNormals();
  g.add(new Mesh(hood.translate(x,y,z),material('orange')));
  rod(g,'shadow',[0,-398,149],[0,-398,153],3.8,10);
  // Staggered rows of dark ports follow the barrel curvature below the wrap.
  const port = new CircleGeometry(1.6,8);
  for (const s of [-1,1]) for (let row=-1;row<=1;row++) {
    const a = s*(Math.PI/2+.29*row);
    for (let i=0;i<(row<0 ? 3 : 7);i++) {
      const mark = new Mesh(port,material('rubber'));
      mark.rotation.y = a;
      mark.position.set(18.1*Math.sin(a),y+9+i*6+3*Math.abs(row),z+18.1*Math.cos(a));
      g.add(mark);
    }
  }
}

export function buildShell(g,slide) {
  foreEnd(g);
  receiver(g);
  bridge(g);
  action(g,slide);
  cheek(g);
  well(g);
  grips(g);
  muzzle(g);
}
