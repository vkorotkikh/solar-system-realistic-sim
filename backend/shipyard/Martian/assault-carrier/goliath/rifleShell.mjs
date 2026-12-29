import { ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, Vector2 } from 'three';
import { stencil } from '../panels.mjs';
import { box, loft, material, rod } from './kit.mjs';

// Local millimetres, +Z up. The origin is the closed trigger palm.
export const muzzleTip = [0,-478,132];

// Draw the ceramic panels in side elevation. The bevel grows out from
// the outline, but stays within the specified width across the rifle.
function panel(g,finish,width,bevel,points,x=0) {
  const shape = new Shape(points.map(([y,z]) => new Vector2(y,z)));
  const depth = width-2*bevel;
  const geometry = new ExtrudeGeometry(shape,{
    depth, bevelEnabled:bevel>0, bevelThickness:bevel, bevelSize:bevel, bevelSegments:1,
  });
  geometry.translate(0,0,-depth/2).rotateX(Math.PI/2).rotateZ(Math.PI/2);
  const part = new Mesh(geometry,material(finish));
  part.position.x = x;
  g.add(part);
}

function stud(g,s,x,y,z) {
  rod(g,'rubber',[(x-1)*s,y,z],[(x+.6)*s,y,z],4.8);
  rod(g,'edge',[(x+.6)*s,y,z],[(x+1.5)*s,y,z],3.2,6);
  rod(g,'rubber',[(x+1.5)*s,y,z],[(x+1.8)*s,y,z],1.65,6);
}

function countersunk(g,x,y,z) {
  rod(g,'rubber',[x,y,z-.5],[x,y,z+.25],3.3);
  rod(g,'edge',[x,y,z+.25],[x,y,z+.7],2.55,10);
  rod(g,'shadow',[x,y,z+.7],[x,y,z+.9],1.35,6);
}

function stock(g) {
  // The underside of the continuous spine is the ceiling of the rear
  // socket. Only its cheeks extend down either side of the moving box.
  panel(g,'shadow',54,4,[
    [-401,115],[-387,98],[-358,87],[-178,87],[-130,80],[-96,77],[48,77],
    [75,85],[177,85],[191,94],[191,143],[176,150],[25,150],[-32,156],
    [-372,156],[-401,145],
  ]);
  panel(g,'plate',58,3,[
    [-51,109],[-18,85],[32,81],[58,72],[76,58],[83,58],[83,87],[15,129],
  ]);
  panel(g,'shadow',52,3,[[164,88],[164,49],[177,44],[190,98],[190,132],[153,132],[153,88]]);

  // Flared lip and enamel stripe wrap around an open four-sided well.
  for (const s of [-1,1]) {
    panel(g,'plate',10,2,[
      [48,93],[63,74],[81,53],[91,48],[151,45],[168,49],[182,92],[178,129],[81,129],
    ],30*s);
    panel(g,'edge',11,1.5,[
      [78,57],[90,46],[155,43],[165,48],[165,53],[91,54],
    ],31.5*s);
    panel(g,'orange',3,1,[
      [57,91],[80,62],[91,58],[130,58],[126,63],[93,66],[82,71],[67,91],
    ],35*s);
    for (const y of [139,149,159]) box(g,'rubber',35*s,y,65,2,5,14).rotation.x = -.44;
    for (const [y,z] of [[79,96],[165,92]]) stud(g,s,35,y,z);
  }
  box(g,'rubber',0,83,66,53,9,39,2);
  box(g,'rubber',0,165,66,53,9,42,2);

  // Slim cheek rest and a raked heel follow the shoulder armour.
  panel(g,'plate',64,3,[[-18,148],[16,123],[162,123],[185,137],[182,151],[12,156]]);
  panel(g,'rubber',50,4,[[20,150],[28,156],[157,155],[176,151],[160,144],[27,144]]);
  // Replaceable cheek pad. The paired ramps keep a drainage channel
  // down the middle and stop short of the moulded side seams.
  for (const s of [-1,1]) {
    box(g,'shadow',22*s,91,159.3,2.4,114,2).rotation.x = -.008;
    for (let i=0;i<9;i++) {
      const y = 44+12*i;
      box(g,'rubber',10.5*s,y,160-.095*i,17.5,5,1.15).rotation.z = -.31*s;
    }
    countersunk(g,s*18,32,160);
    // Serrations on the outboard latch catch the light on the draw.
    panel(g,'rubber',4,1,[[24,132],[41,128],[77,128],[85,141],[24,141]],32*s);
    for (let i=0;i<6;i++) box(g,'edge',34*s,39+6*i,135,2,2.5,10).rotation.x = -.38;
  }
  panel(g,'rubber',58,3,[
    [173,44],[179,36],[188,37],[205,104],[205,144],[198,151],[183,151],[187,105],
  ]);
  for (let i=0;i<10;i++) {
    const z = 49+10*i;
    box(g,'shadow',0,209-Math.max(0,104-z)*17/67,z,44,3,6).rotation.x = z<104 ? -.25 : 0;
  }

  const labels = new Group();
  labels.rotation.x = Math.PI/2;
  for (const s of [-1,1]) stencil(labels,'MCRN',12,35*s,101,-123,s);
  // Embed the fine strokes in the armour so they remain visible at range.
  for (const face of labels.children) face.scale.z = 12;
  labels.traverse(part => {
    if (part.isMesh) part.material = material('steel');
  });
  g.add(labels);
}

// Bolt witness on top of the receiver. The exposed carriage and both
// side handles are on the same joint, including in the visor copy.
function action(g,slide) {
  box(g,'shadow',0,-29,160,42,91,13,3);
  box(g,'rubber',0,-29,167,22,85,2);
  for (const s of [-1,1]) {
    box(g,'plate',s*16,-29,167.2,9,89,4,1.4);
    box(g,'edge',s*10,-29,168.1,1.6,84,1.5);
    for (const y of [-65,7]) countersunk(g,16*s,y,169.2);
  }
  box(g,'edge',0,-29,168.2,4,83,.8);
  box(slide,'plate',0,-61,170.35,17.5,17,3.5,1.2);
  box(slide,'edge',0,-56,172.3,15,3,1.4);
  for (let i=0;i<3;i++) box(slide,'shadow',0,-59-3*i,172.2,12,1.2,.7);
  box(g,'plate',0,14,167.4,19,2.5,3);
  box(g,'orange',0,14,169,13,2,1);
}

function handguard(g,slide) {
  panel(g,'plate',62,3,[
    [-401,118],[-384,101],[-289,101],[-266,105],[-99,105],[-63,99],
    [-20,94],[0,104],[26,124],[12,144],[-365,144],[-395,141],
  ]);
  // A single flat landing at Z = 166 carries the separate optic.
  panel(g,'shadow',60,3,[
    [-388,142],[-368,157],[-346,163],[-50,163],[-17,157],[13,147],[3,144],
  ]);
  panel(g,'edge',58,2,[
    [-387,97],[-366,80],[-312,80],[-291,91],[-278,103],[-376,103],
  ]);
  action(g,slide);
  for (const s of [-1,1]) {
    // Louvered side insets, with the leading accent repeated on the stock.
    for (let i=0;i<5;i++) {
      const y = -370+18*i;
      panel(g,'rubber',2,0,[[y,110],[y+11,131],[y+22,131],[y+11,110]],31*s);
      box(g,i ? 'edge' : 'orange',32*s,y+8,119,2,3,19).rotation.x = -.48;
    }
    for (const [y,z] of [[-384,122],[-275,120],[-49,115]]) stud(g,s,31,y,z);
    panel(g,'edge',3,1,[[-348,152],[-339,157],[-76,157],[-66,152]],30*s);
    for (const y of [-321,-183,-104]) box(g,'shadow',31*s,y,154,2,4,7).rotation.x = -.54;

    // Keep the full return stroke on the dark inset, clear of the fasteners.
    panel(g,'rubber',3,1,[[-261,115],[-252,110],[-109,110],[-97,124],[-105,130],[-256,130]],31*s);
    box(g,'edge',32.6*s,-177,112,1,144,1.5);
    box(slide,'edge',34.5*s,-215.5,120,4,71,13,1.8);
    box(slide,'shadow',38*s,-201,120,7,29,15,2);
    for (let i=0;i<5;i++) box(slide,'plate',42*s,-211+5*i,120,2,2,11).rotation.x = -.2;
    // Recessed service cover, below the optic clamp.
    panel(g,'shadow',3,1,[[-101,123],[-92,112],[-66,112],[-59,125],[-68,138],[-94,138]],31*s);
    stud(g,s,32,-77,125);
    box(g,'orange',33*s,-91,126,2,2,8).rotation.x = -.36;

    rod(g,'rubber',[28*s,-16,102],[33*s,-16,102],11);
    panel(g,'edge',6,1,[[-20,100],[-17,107],[4,119],[10,114],[6,109],[-12,97]],34*s);
    rod(g,'shadow',[36*s,-16,102],[38*s,-16,102],4,6);
    box(g,'orange',37*s,3,113,2,5,3).rotation.x = .5;
  }
}

function grips(g) {
  for (const y of [0,-340]) {
    const rake = y===0 ? 10 : -5;
    const heel = y+rake;
    loft(g,'rubber',[
      [-76,19,23,0,heel,.58],[-63,21,25,0,heel,.62],[-49,20,23,0,heel,.63],
      [0,19,22,0,y,.68],[49,19,23,0,y-rake,.69],[67,21,25,0,y-rake,.65],
      [79,24,35,0,y-rake,.55],[87,25,40,0,y-rake,.52],
    ],16);
    for (let i=-3;i<=3;i++) {
      const z = i*16, c = y-z*rake/50;
      loft(g,'shadow',[[z-3,21,24,0,c,.65],[z+3,21,24,0,c,.65]],12);
    }
    // The curved front strap sweeps into the glove where the fingertips
    // curl around the narrow grip. Keep the heel free for the mag change.
    loft(g,'shadow',[
      [-58,8,4,0,heel-19],[-40,13,7,0,y+.8*rake-20],
      [0,13,8,0,y-20],[38,14,8,0,y-.76*rake-20],[59,13,6,0,y-rake-20],
    ],10);
    box(g,'plate',0,heel,-73,46,53,15,5);
    box(g,'rubber',0,heel,-81,36,43,4,1.8);
    for (const x of [-12,-6,0,6,12]) box(g,'shadow',x,heel,-83,3,32,1.2);
  }

  // Sweep the bow around the whole pressure glove, leaving the back
  // of the trigger hand clear for the second palm to pass behind it.
  panel(g,'plate',28,3,[
    [-173,90],[-149,57],[-114,-24],[-92,-55],[-77,-68],[-57,-75],[-5,-75],
    [-4,-66],[-51,-65],[-69,-60],[-86,-44],[-100,-19],[-128,58],[-129,84],
  ]);
  for (const s of [-1,1]) {
    panel(g,'orange',2,0,[
      [-158,80],[-141,53],[-111,-16],[-104,-20],[-130,53],[-134,80],
    ],14*s);
  }
  panel(g,'edge',15,1.5,[[-64,80],[-65,60],[-60,45],[-67,29],[-59,31],[-53,45],[-53,80]]);
}

function muzzle(g) {
  const [x,y,z] = muzzleTip;
  // Follow one continuous lip inwards to a deeply shaded recess. The
  // flash and the visible aperture share this centre even during recoil.
  const rim = new LatheGeometry([
    [10,16],[10,3],[12,0],[16,0],[18,2],[18,14],[16,16],
  ].map(([r,d]) => new Vector2(r,d)),24);
  g.add(new Mesh(rim.translate(x,y,z),material('edge')));
  rod(g,'rubber',[x,y+15,z],[x,y+64,z],15,24);
  rod(g,'plate',[x,y+16,z],[x,y+40,z],16,24);
  rod(g,'shadow',[x,y+36,z],[x,y+44,z],17,24);
  rod(g,'edge',[x,y+46,z],[x,y+68,z],15.5,24);
  rod(g,'orange',[x,y+55,z],[x,y+59,z],17,24);
  rod(g,'shadow',[x,y+59,z],[x,-391,z],23,12);
  for (let i=0;i<12;i++) {
    const angle = i*Math.PI/6;
    box(g,'rubber',x+16*Math.sin(angle),y+26,z+16*Math.cos(angle),4,15,1.4).rotation.y = angle;
  }
}

export function buildShell(g,slide) {
  stock(g);
  handguard(g,slide);
  grips(g);
  muzzle(g);
}
