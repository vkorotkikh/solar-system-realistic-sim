import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, Shape } from 'three';
import { box, loft, material, rod } from './kit.mjs';

// Local dimensions in millimetres, with the ankle pin at [0,0,157].
// Sweep corresponding outlines, keeping the end faces sharp at the lip.
function shell(g, finish, rings, strip = false) {
  const points = rings.flat(2), indices = [], n = rings[0].length;
  const top = (rings.length - 1) * n;
  for (let i=0; i<top; i++) {
    const j = (i+1)%n ? i+1 : i+1-n;
    if (strip && (i+1)%(n/2)===0) {
      // Keep the cut sides of each shingle out of the crown's normal field.
      const k = points.length/3;
      for (const p of [i,j,j+n,i+n]) points.push(...points.slice(3*p,3*p+3));
      indices.push(k,k+1,k+2, k,k+2,k+3);
    } else indices.push(i,j,j+n, i,j+n,i+n);
  }
  for (const start of [0,top]) {
    const edge = points.length/3;
    points.push(...points.slice(start*3,(start+n)*3));
    const cap = [];
    if (strip) {
      for (let i=0; i<n/2-1; i++) {
        const j = edge+i, k = edge+n-i-1;
        cap.push(j,j+1,k-1, j,k-1,k);
      }
    } else {
      for (let i=1; i<n-1; i++) cap.push(edge,edge+i,edge+i+1);
    }
    indices.push(...(start ? cap : cap.reverse()));
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  g.add(new Mesh(geometry,material(finish)));
}

function sole(g, hero) {
  // The waist narrows before the heel. Wide forefoot and heel pads, with a
  // small gap below the arch and a segmented contact surface on the deck.
  const outline = hero
    ? [[0,-275],[41,-273],[58,-267],[70,-253],[76,-223],[77,-172],
       [75,-136],[64,-66],[64,-41],[69,17],[66,54],[59,76],[42,87],[0,90]]
    : [[0,-275],[57,-267],[75,-235],[77,-156],[63,-48],[67,48],[50,84],[0,90]];
  const profile = [...outline,...outline.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  function band(finish, rows) {
    shell(g,finish,rows.map(([z,k])=>profile.map(([x,y])=>[x*k,(y+90)*k-90,z])));
  }
  band('rubber',hero ? [[8,.976],[10,1],[17,1],[19,.985],[27,.974]] : [[0,.98],[16,1],[26,.97]]);
  if (!hero) return;
  band('shadow',[[17,.988],[19,1.003],[22,1.003],[24,.992]]);
  for (const [y,width] of [[-249,54],[-216,70],[-181,72],[-146,70],[-111,65],[-76,58],[-14,62],[19,64],[52,57]]) {
    for (const s of [-1,1]) {
      const x = s*(width-11);
      loft(g,'rubber',[[0,10,11,x,y,.5],[3,12,13,x,y,.5],[10,13,14,x,y,.5]],8);
    }
  }
  for (const [y,length] of [[-202,57],[-108,32],[22,49]]) {
    loft(g,'shadow',[[1,39,length,0,y,.37],[10,41,length+2,0,y,.37]],12);
    for (const x of [-19,19]) {
      loft(g,'edge',[[0,15,length-5,x,y,.38],[3,16,length-4,x,y,.38]],8);
    }
  }
}

// The liner sweeps from the toe to the heel as a single, continuous instep.
// Each station gives Y, half width, crown height and shoulder height.
function liner(g, cuff, hero) {
  const rows = [[-259,49,58,48],[-181,72,85,67],[-143,68,100,72],
    [-96,62,125,86],[-55,60,161,108],[-9,62,185,142],[37,61,169,121],
    [68,52,129,105],[82,34,78,69]];
  shell(g,'rubber',rows.map(([y,w,h,a])=>[
    [-w*.92,y,21],[-w,y,31],[-w,y,a],[-w*.74,y,a+.68*(h-a)],
    [0,y,h],[w*.74,y,a+.68*(h-a)],[w,y,a],[w,y,31],[w*.92,y,21],
  ]));
  const n = hero ? 20 : 8;
  loft(g,'weave',[[98,59,70],[152,59,72,0,-4,1],[178,52,65,0,-4,1]],n);
  loft(cuff,'weave',[[117,53,71],[175,58,71,0,0,1],[214,56,68,0,0,1]],n);
  if (hero) {
    for (let i=0; i<5; i++) {
      const z = 141+i*14, y = 79-i*1.2;
      loft(cuff,'rubber',[[z,58,y-5],[z+4,62,y+2,0,0,.96],[z+10,61,y+1,0,0,.96],[z+13,58,y-4]],n);
    }
  }
}

function toe(g, hero) {
  // The bumper rolls over a small lip into a shallow crown. Its sides
  // broaden toward the ball of the foot as the back cut sweeps upward.
  // Rows: crown base height, width, nose, back and rise along the instep.
  const rows = hero ? [
    [22,71,-270,-184,0], [26,75,-274,-181,0], [33,76,-275,-178,.04],
    [60,78,-277,-160,.11], [65,78,-278,-158,.115], [67,79,-279,-157,.12],
    [69,78,-278,-156,.13], [70,75,-274,-156,.138], [72,66,-265,-157,.145],
    [74,55,-255,-164,.145], [76,40,-242,-174,.145], [77,25,-228,-188,.145],
    [77.5,9,-214,-199,.145],
  ] : [[23,74,-274,-181,0],[67,79,-278,-157,.12],[76,59,-256,-170,.145]];
  const n = hero ? 36 : 12;
  const rings = rows.map(([z,w,nose,back,slope])=>
    Array.from({length:n},(_,i)=>{
      const a = i*2*Math.PI/n, c = Math.cos(a), s = Math.sin(a);
      const v = .5 - .5*Math.sign(c)*Math.abs(c)**.63;
      const y = nose+(back-nose)*v;
      const x = w*Math.sign(s)*Math.abs(s)**.69 * (.94+.11*v);
      return [x,y,z+(y+277)*slope];
    })
  );
  if (!hero) return shell(g,'shadow',rings);
  shell(g,'shadow',rings.slice(0,8));
  shell(g,'rubber',[rings[7].map(([x,y,z])=>[x*.96,y+.1,z-2]),...rings.slice(8)]);
}

// The leading edge of each shingle arches over the one beneath. Its
// sides turn down over the instep and sweep back to clear the ankle.
function shingle(g, hero, rows) {
  const n = hero ? 16 : 6;
  const face = ([y,z,w,dy,dz]) => Array.from({length:n+1},(_,i)=>{
    const a = (i/n-.5)*2.5, u = Math.sin(a)/Math.sin(1.25);
    const v = (1-Math.cos(a))/(1-Math.cos(1.25));
    return [w*u, y+dy*v, z-dz*v];
  });
  const rings = rows.map(row=>{
    const arc = face(row);
    return [...arc,...arc.reverse().map(([x,y,z])=>[x*.94,y+6,z-8])];
  });
  shell(g,'plate',rings,true);
  if (hero) {
    const rim = face(rows[0]);
    shell(g,'copper',[[1,-1],[3,-4]].map(([dy,dz])=>[
      ...rim.map(([x,y,z])=>[x*.99,y+dy,z+dz]),
      ...rim.slice().reverse().map(([x,y,z])=>[x*.95,y+dy+2,z+dz-3]),
    ]),true);
  }
}

function cheeks(g, finish, offset, thickness, outline, bevel) {
  const path = new Shape();
  for (const [i,[y,z]] of outline.entries()) {
    if (!i) path.moveTo(y,z);
    else path.lineTo(y,z);
  }
  path.closePath();
  const shape = new ExtrudeGeometry(path,{
    depth:thickness, bevelEnabled:!!bevel, bevelSegments:1, bevelSize:bevel, bevelThickness:bevel,
  });
  shape.rotateX(Math.PI/2).rotateZ(Math.PI/2);
  for (const x of [offset,-offset-thickness]) {
    const panel = new Mesh(shape,material(finish));
    panel.position.x = x;
    g.add(panel);
  }
}

function footArmor(g, hero) {
  toe(g,hero);
  shingle(g,hero,[
    [-165,111,63,35,20],[-161,114,64,33,21],
    [-122,127,65,26,25],[-70,159,60,24,28],
  ]);
  // Sidewall and heel cut back along the same rising diagonal.
  cheeks(g,'plate',55,16,[
    [-179,36],[-153,68],[-106,75],[-72,86],[-47,107],[-31,80],
    [-52,62],[-69,47],[-157,37],
  ],hero ? 1.8 : 0);
  cheeks(g,'plate',51,15,[
    [5,89],[38,136],[69,137],[85,37],[60,29],
  ],hero ? 2 : 0);
  loft(g,'shadow',[[22,58,55,0,37,.65],[32,64,65,0,40,.54],
    [125,62,56,0,36,.55],[140,58,51,0,29,.58]],hero ? 28 : 8);
  if (!hero) return;
  // Recessed service cover slopes with the back of the heel.
  box(g,'rubber',0,101,54,32,5,39,2).rotation.x = .14;
  box(g,'plate',0,104,54,23,4,34,1.5).rotation.x = .14;
  box(g,'copper',0,105,64,12,3,2,.6).rotation.x = .14;
  cheeks(g,'shadow',60,11,[[-59,88],[-38,119],[7,109],[18,72],[-25,46],[-39,51]],1.8);
  for (const s of [-1,1]) {
    const stud = (finish,y,z,from,to,r,n=12)=>rod(g,finish,[s*from,y,z],[s*to,y,z],r,n);
    stud('rubber',41,80,66,69,16);
    stud('edge',41,80,68,73,12.5);
    stud('shadow',41,80,72,75,9);
    stud('steel',41,80,74,76,5.5,6);
    stud('rubber',-38,91,69,74,7);
    stud('edge',-38,91,73,75,5,6);
    stud('rubber',-38,91,74,76,2.5,6);
    for (let i=0; i<3; i++) {
      box(g,'shadow',s*73,-133+i*23,60+i*4,2,6,12,.8).rotation.x = -.44;
    }
  }
}

// The sloping back of the cuff wraps around the Achilles bellows. Keep its
// two edges independent so the long sides of the plate meet at the ankle.
function cuffPlate(g, hero) {
  const contour = [
    // lower xyz       upper xyz
    [0,84,211,         0,82,329],
    [24,82,211,        26,79,326],
    [39,75,205,        41,71,310],
    [50,61,180,        54,55,287],
    [63,37,141,        64,31,249],
    [70,11,111,        67,5,208],
    [71,-12,118,       69,-21,164],
    [69,-19,133,       68,-23,153],
  ];
  const points = hero ? contour : [contour[0],contour[2],contour[5],contour[6]];
  const arc = [...points.slice(1).reverse(),...points.map(([a,b,c,d,e,f])=>[-a,b,c,-d,e,f])];
  const rows = hero ? [0,.025,.4,.96,1] : [0,1];
  shell(g,'plate',rows.map(t=>{
    const inset = hero && (t===0 || t===1) ? .976 : 1;
    const edge = arc.map(([x,y,z,X,Y,Z])=>[
      (x+(X-x)*t)*inset, (y+(Y-y)*t)*inset, z+(Z-z)*t,
    ]);
    return [...edge,...edge.slice().reverse().map(([x,y,z])=>[x*.81,y*.81,z+2])];
  }),true);
}

function damper(g, hero) {
  // A fork and a telescoping cartridge span the gap behind the heel.
  // Both anchors travel with the greave as the sole rolls beneath it.
  const top = [0,98,273], base = [0,139,114];
  if (!hero) {
    rod(g,'edge',top,base,7,6);
    box(g,'shadow',0,104,116,30,88,26);
    box(g,'shadow',0,89,272,31,29,20);
    return;
  }
  cheeks(g,'shadow',6,10,[
    [43,108],[77,93],[151,100],[149,124],[119,128],[89,143],[38,137],
  ],1.5);
  cheeks(g,'plate',5,9,[[73,258],[102,262],[109,279],[76,282]],1);
  const along = u => [0,98+41*u,273-159*u];
  rod(g,'steel',top,base,4.6,16);
  for (const [a,b,r,finish] of [
    [.02,.13,8,'shadow'], [.1,.16,7,'edge'], [.17,.19,5.5,'copper'],
    [.48,.515,7.5,'edge'], [.51,.88,9,'shadow'], [.52,.535,9.5,'copper'],
    [.86,.99,10,'plate'], [.84,.875,10,'edge'],
  ]) rod(g,finish,along(a),along(b),r,14);
  for (const [,y,z] of [top,base]) {
    rod(g,'shadow',[-21,y,z],[21,y,z],8,16);
    rod(g,'edge',[-23,y,z],[23,y,z],6,16);
    rod(g,'rubber',[-24,y,z],[24,y,z],3,6);
  }
  for (const s of [-1,1]) {
    rod(g,'rubber',[s*66,-5,139],[s*72,-5,139],8,16);
    rod(g,'edge',[s*71,-5,139],[s*74,-5,139],5,12);
    rod(g,'shadow',[s*73,-5,139],[s*75,-5,139],3,6);
  }
}

export function magBoot(boot,side,hero,shin=boot) {
  const foot = new Group(), cuff = new Group();
  foot.position.set(side*.201,.054,0);
  foot.rotation.z = side*.14;
  cuff.position.set(side*.198,.049,0);
  cuff.rotation.z = side*.096;
  for (const g of [foot,cuff]) g.scale.setScalar(.001);
  boot.add(foot);
  shin.add(cuff);
  sole(foot,hero);
  liner(foot,cuff,hero);
  footArmor(foot,hero);
  cuffPlate(cuff,hero);
  damper(cuff,hero);
  // Lift the foremost lip so it can sweep over the instep as the shin
  // pitches forward on impact. Lower the corners around the ankle seal.
  shingle(cuff,hero,[
    [-104,197,64,50,39],[-102,201,65,49,40],[-91,222,62,42,25],
    [-80,270,55,28,7],[-78,277,51,28,8],
  ]);
}
