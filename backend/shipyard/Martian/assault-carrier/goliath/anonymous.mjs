// Head local +X faces forward. Dimensions below are millimetres.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { serviceMaterial, serviceUV } from './serviceFinish.mjs';
import { ball, box, loft, rod } from './kit.mjs';

// Fit the 155 mm outer radius including goggles to the 15 cm hit sphere.
const scale = .15/155;

// Only broad facial tones survive in the source. Repeat each sample over a
// small patch so bilinear filtering softens its edges, then let mipmaps
// blend the mosaic at distance. No screen-space overlay or unblurred face.
const tones = [
  '234555432',
  '588bbc975',
  '443595234',
  '7579c7586',
  '7ac9eac94',
  '688679a84',
  '575434675',
  '356a98653',
  '123454321',
];
function privacyMap(id) {
  const size = tones.length*3;
  const data = new Uint8Array(size*size*4);
  const [r,g,b] = [[232,173,137],[185,124,88],[240,186,152],[155,95,69]][id%4];
  for (let y=0; y<size; y++) {
    const row = tones[tones.length-1-Math.floor(y/3)];
    for (let x=0; x<size; x++) {
      const value = parseInt(row[Math.floor(x/3)],16)/15;
      const light = .29+.76*value;
      const index = (x+y*size)*4;
      data[index] = r*light+(y>=7 && y<15 ? 8 : 0);
      data[index+1] = g*light;
      data[index+2] = b*light;
      data[index+3] = 255;
    }
  }
  const map = new T.DataTexture(data,size,size);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function face(head,id) {
  const skin = new T.MeshStandardMaterial({map:privacyMap(id),roughness:.89,vertexColors:true});
  const mesh = loft(head,skin,[
    [-113,25,32,56],[-105,45,49,47],[-76,67,71,33],
    [-49,81,79,22],[-22,85,84,18],[16,88,82,13],[55,87,81,10],
  ],20);
  const p = mesh.geometry.attributes.position;
  const uv = new Float32Array(p.count*2);
  const shade = new Float32Array(p.count*3);
  for (let i=0; i<p.count; i++) {
    // Soft occlusion under the brow, around the hood and inside the chin cup.
    // It surrounds the same 9 by 9 privacy mosaic at every viewing distance.
    const brow = T.MathUtils.smoothstep(p.getZ(i),-8,43);
    const hood = 1-T.MathUtils.smoothstep(p.getX(i),8,77);
    const chin = 1-T.MathUtils.smoothstep(p.getZ(i),-113,-78);
    shade.fill(1-.66*Math.max(brow,hood,chin),3*i,3*i+3);
    uv[2*i] = .5+p.getY(i)/168;
    uv[2*i+1] = (p.getZ(i)+114)/162;
  }
  mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  mesh.geometry.setAttribute('color',new T.BufferAttribute(shade,3));
  mesh.name = 'Anonymized face';
  mesh.geometry.scale(scale,scale,scale);
  mesh.castShadow = mesh.receiveShadow = true;
}

function helmet() {
  const pieces = new T.Group();
  const paint = color => new T.MeshStandardMaterial({color});
  const shell = paint(0x496681), blue = paint(0x27578d), tape = paint(0xdfd5b9);
  const web = paint(0x343f45), seal = paint(0x151b20), steel = paint(0x68737a);
  const amber = paint(0xd49342);
  // Hood and low nape. The bands rise towards the forehead.
  const hood = loft(pieces,web,[[-118,69,66,-7],[-76,91,82,-10],[-11,102,91,-10],[49,100,91,-4]],16);
  // Mirror the weave along the nape so the side projection never stretches
  // across the rear-facing cloth.
  const liner = hood.geometry.attributes.position, weave = new Float32Array(liner.count*2);
  for (let i=0;i<liner.count;i++) {
    weave[2*i] = Math.abs((i%16)-8)/8;
    weave[2*i+1] = (liner.getZ(i)+118)/167;
  }
  hood.geometry.setAttribute('uv',new T.BufferAttribute(weave,2));
  function band(color,profile,slope,strap=false) {
    const piece = loft(pieces,color,profile,24);
    const {geometry} = piece;
    const p = geometry.attributes.position;
    for (let i=0; i<p.count; i++) {
      const lift = slope*p.getX(i);
      p.setZ(i,p.getZ(i)+lift*Math.min(1,(144-p.getZ(i))/90));
      // Tuck the strap ends under the temples, behind the goggles.
      if (strap && p.getX(i)>0) p.setX(i,p.getX(i)*.74);
    }
    geometry.computeVertexNormals();
    if (color===shell) {
      // Open the crown chart at the nape. The duplicate rear vertices carry
      // the same smooth normal but land on the opposite edges of the print.
      const g = geometry.toNonIndexed(), uv = new Float32Array(g.attributes.position.count*2);
      for (let i=0;i<geometry.index.count;i++) {
        const index = geometry.index.getX(i), row = Math.floor(index/24);
        const segment = (index+12)%24;
        const rear = segment===0 && (Math.floor(i/6)%24===11);
        uv[2*i] = rear ? 1 : segment/24;
        uv[2*i+1] = row<profile.length ? (profile[row][0]-12)/132 : 1;
      }
      g.setAttribute('uv',new T.BufferAttribute(uv,2));
      piece.geometry = mergeVertices(g);
    }
    return piece;
  }
  band(seal,[[3,123,102,-4],[8,132,109,-4],[17,131,108,-4]],.26);
  const crown = band(shell,[
    [12,130,107,-4],[25,130,108,-4],[61,117,103,-5],[89,102,93,-7],
    [116,87,74,-9],[134,57,48,-10],[142,29,25,-10],[144,11,9,-10],
  ],.26);
  band(seal,[[28,133,111,-5],[56,130,108,-5]],.16,true);
  band(web,[[31,135,113,-5],[53,132,110,-5]],.16,true);
  band(tape,[[36,135,114,-5],[40,135,114,-5]],.16,true);

  // Crown beacon recessed into a rubber pad.
  loft(pieces,seal,[[129,42,29,-7],[143,39,27,-7],[146,34,23,-7]],12);
  box(pieces,steel,-7,0,146,49,27,4);
  box(pieces,tape,-7,0,148,30,14,3);
  // Raised ballistic goggles. Nested rims follow the dome, with a notch
  // over the bridge. A gradient across the lens suggests the reflected sky.
  const rim = [
    [0,52],[15,39],[67,39],[85,44],[96,60],[96,81],
    [86,92],[52,99],[0,101],[-52,99],[-86,92],[-96,81],
    [-96,60],[-85,44],[-67,39],[-15,39],
  ];
  function lens(k,depth) {
    return rim.map(([y,z]) => {
      y *= k;
      z = 71+(z-71)*k;
      return [141-.0059*y*y-.48*(z-40)+depth,y,z];
    });
  }
  const coords = [], indices = [], colors = [];
  const low = new T.Color(0x0b1724), high = new T.Color(0x74a4ba);
  function ring(points,color) {
    const start = coords.length/3;
    for (const [i,point] of points.entries()) {
      coords.push(...point);
      const tint = color?.color ?? low.clone().lerp(high,Math.max(0,(point[2]-70)/28));
      colors.push(...tint.toArray());
      if (start) {
        const a = start+i, b = start+(i+1)%rim.length;
        indices.push(a-rim.length,b-rim.length,b, a-rim.length,b,a);
      }
    }
  }
  ring(lens(1,-22),seal);
  ring(lens(1,1),web);
  ring(lens(.95,5),steel);
  ring(lens(.83,5),seal);
  ring(lens(.81,2));
  ring(lens(.53,2));
  const center = coords.length/3;
  coords.push(128,0,71);
  colors.push(...low.toArray());
  for (let i=0; i<rim.length; i++) {
    const start = center-rim.length;
    indices.push(center,start+i,start+(i+1)%rim.length);
  }
  const goggles = new T.BufferGeometry();
  goggles.setIndex(indices);
  goggles.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  goggles.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  goggles.computeVertexNormals();
  const glass = new Float32Array(2*(center+1));
  for (let i=0;i<=center;i++) {
    glass[2*i] = .5+coords[3*i+1]/196;
    glass[2*i+1] = (coords[3*i+2]-37)/66;
  }
  goggles.setAttribute('uv',new T.BufferAttribute(glass,2));
  serviceUV(goggles,'glass',true);

  // Twin ear defenders, pivot arms and the two branches of the chin strap.
  for (const s of [-1,1]) {
    function strap(a,b) {
      const delta = new T.Vector3(...b).sub(new T.Vector3(...a));
      const mid = new T.Vector3(...a).lerp(new T.Vector3(...b),.5);
      const strip = box(pieces,web,...mid.toArray(),delta.length()+5,7,17);
      strip.rotation.set(0,-Math.atan2(delta.z,Math.hypot(delta.x,delta.y)),
        Math.atan2(delta.y,delta.x),'ZYX');
    }
    strap([-72,s*84,-20],[24,s*86,-70]);
    strap([49,s*88,32],[24,s*86,-70]);
    strap([24,s*86,-70],[71,s*54,-107]);
    strap([71,s*54,-107],[85,0,-114]);
    box(pieces,seal,26,s*89,-68,29,10,23).rotation.y = .5;
    box(pieces,steel,26,s*95,-68,18,3,11).rotation.y = .5;
    box(pieces,seal,26,s*97,-68,12,2,5).rotation.y = .5;
    // Slotted adjuster and two jaw pads just inside the strap.
    box(pieces,web,26,s*98,-68,3,2,10).rotation.y = .5;
    ball(pieces,seal,71,s*52,-103,18,10,10,10);
    box(pieces,seal,45,s*91,3,23,7,19).rotation.y = .24;
    box(pieces,steel,45,s*95,3,17,3,12).rotation.y = .24;
    box(pieces,web,45,s*97,3,12,3,9).rotation.y = .24;

    const cup = loft(pieces,seal,[[73,37,48],[90,43,51],[115,41,46],[124,29,35]],14);
    cup.rotation.x = -s*Math.PI/2;
    cup.position.set(-5,0,-17);
    const cap = loft(pieces,shell,[[109,42,46],[124,36,40],[131,24,30]],14);
    cap.rotation.x = cup.rotation.x;
    cap.position.copy(cup.position);
    box(pieces,seal,-5,s*130,-16,39,5,40);
    box(pieces,blue,-5,s*131,-16,36,4,35);
    for (const dx of [-10,-5,0,5,10]) box(pieces,seal,-5+dx,s*134,-25,2,3,7).rotation.y = .3;
    for (const z of [7,-39]) {
      rod(pieces,steel,[-5,s*128,z],[-5,s*132,z],3,8);
      box(pieces,seal,-5,s*132,z,4,2,1).rotation.y = .5;
    }
    for (const x of [-14,-5,4]) box(pieces,tape,x,s*134,-12,5,3,13).rotation.y = .3;
    for (const x of [-38,28]) {
      rod(pieces,steel,[x,s*123,-20],[x*.64,s*120,22],3,7);
      rod(pieces,seal,[x,s*114,-20],[x,s*129,-20],8,10);
      rod(pieces,steel,[x,s*129,-20],[x,s*131,-20],4,6);
    }
    box(pieces,web,-4,s*111,23,79,16,17).rotation.y = -.1;
    box(pieces,seal,-4,s*121,23,62,4,7).rotation.y = -.1;
    box(pieces,seal,58,s*99,57,26,17,37).rotation.z = -.45*s;
    box(pieces,steel,60,s*108,57,7,7,26).rotation.z = -.45*s;
  }
  // Nape battery and cat eyes. Boom is on the side opposite the stock.
  box(pieces,seal,-134,0,15,18,75,39);
  box(pieces,web,-143,0,15,9,64,31);
  for (const side of [-1,1]) box(pieces,tape,-148,side*16,15,2,12,8);
  for (const z of [5,25]) box(pieces,seal,-147,0,z,3,57,3);
  rod(pieces,seal,[-129,32,15],[-112,82,-1],3,7);
  rod(pieces,seal,[-112,82,-1],[-74,99,-23],3,7);
  rod(pieces,seal,[-74,99,-23],[-37,104,-18],3,7);
  box(pieces,amber,-5,136,-25,12,4,5);
  rod(pieces,seal,[25,126,-20],[85,105,-49],4,8);
  rod(pieces,seal,[85,105,-49],[120,48,-61],4,8);
  ball(pieces,seal,120,43,-62,11,19,12,12);
  rod(pieces,steel,[114,59,-59],[115,56,-59],9,10);
  for (const dy of [-6,-3,0,3,6]) box(pieces,web,130,42+dy,-61,2,1,7);

  // One indexed hardware draw. Retain a CPU template, giving each actor
  // its own disposable geometry so a deck transition can free all buffers.
  const parts = pieces.children.map(part => {
    part.updateMatrix();
    const g = part.geometry.applyMatrix4(part.matrix);
    const surface = part===crown ? 'crown' : part.material===web ? 'web'
      : part.material===steel ? 'steel' : part.material===seal ? 'rubber' : 'polymer';
    serviceUV(g,surface,part===crown || part===hood);
    const data = new Float32Array(g.attributes.position.count*3);
    const tint = part===crown ? new T.Color(.5,.5,.5) : part.material.color;
    const light = new T.Color();
    for (let i=0; i<data.length; i+=3) {
      light.copy(tint).multiplyScalar(.95+.16*g.attributes.normal.getZ(i/3)).toArray(data,i);
    }
    g.setAttribute('color',new T.BufferAttribute(data,3));
    return g;
  });
  return mergeGeometries([...parts,goggles]).scale(scale,scale,scale);
}

let template;
export function anonymous(head,id) {
  face(head,id >>> 0);
  template ??= helmet();
  const gear = new T.Mesh(template.clone(),serviceMaterial());
  gear.name = 'UNN helmet and comms';
  gear.castShadow = gear.receiveShadow = true;
  head.add(gear);
}
