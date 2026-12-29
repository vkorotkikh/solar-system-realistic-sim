// UNN boarding kit. Pattern dimensions are in mm, +X forward, +Y left.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, loft, rod } from './kit.mjs';

const swatch = color => new T.MeshBasicMaterial({color});
const cloth = swatch(0x61737f), vest = swatch(0x40576b), web = swatch(0x354046);
const leather = swatch(0x242b32), rubber = swatch(0x14191d), shell = swatch(0x53616a);
const clip = swatch(0x89969b), tape = swatch(0xe0dbbe), blue = swatch(0x24609d);
const pull = swatch(0xd68238);

// A repeating woven print with broad slate patches and smaller overprints.
// Plain surfaces sample the white registration mark in the corner.
function camouflage() {
  const size = 128, data = new Uint8Array(size*size*4);
  const noise = (x,y) => {
    const value = Math.sin(x*43.1+y*71.73)*256;
    return value-Math.floor(value);
  };
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const dye = .5*noise(x>>4,y>>4)+.35*noise(x>>3,y>>3)+.15*noise(x>>2,y>>2);
    const shade = dye<.28 ? 78 : dye<.47 ? 124 : dye<.73 ? 172 : 228;
    const value = x<2 && y<2 ? 255 : shade+20*noise(x,y)-14*((x+y)%2);
    const i = 4*(x+y*size);
    data[i] = data[i+1] = data[i+2] = value;
    data[i+3] = 255;
  }
  const map = new T.DataTexture(data,size,size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Diagonal folds across the sleeve and trouser, bunched toward the cuffs.
function fabric(g,rows,side=1) {
  const {geometry} = loft(g,cloth,rows,16);
  const p = geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = side*p.getY(i), z = p.getZ(i);
    const f = Math.sin(.047*z+.019*x-.021*y);
    const r = 1+.043*f+.019*Math.sin(.08*y+.05*z);
    p.setXYZ(i,x*r,side*y*r,z+9*f+4*Math.cos(.053*x+.017*z));
  }
  geometry.computeVertexNormals();
}

// Stencil follows its backing patch when the shoulder or plate rotates.
function patch(g,x,y,z,angle,scale=1) {
  const badge = new T.Group();
  badge.position.set(x,y,z);
  badge.rotation.z = angle;
  badge.scale.setScalar(scale);
  g.add(badge);
  box(badge,leather,0,0,0,10,164,69,4);
  box(badge,blue,6,0,0,4,156,61);
  for (const center of [-47,0,47]) {
    for (const s of [-1,1]) box(badge,tape,9,center+s*14,0,3,9,42);
    if (center<0) box(badge,tape,9,center,-17,3,20,8);
    else box(badge,tape,9,center,0,3,8,45).rotation.x = .60;
  }
}

function carrier(g) {
  // Seat, blouse, neck gaiter and raised collar.
  fabric(g,[
    [-86,43,91],[-50,90,154,-5],[13,132,188,-8],[124,119,166],
    [150,124,180],[170,116,164],[225,119,178],[510,128,225],
    [581,119,213],[634,99,194],[673,87,108],
  ]);
  loft(g,leather,[[654,91,89],[721,82,81],[769,82,80]],16);
  loft(g,web,[[612,128,139],[683,112,124],[704,116,124],[710,109,119]],16);
  loft(g,leather,[[690,115,125],[701,117,126]],16);
  box(g,leather,112,0,668,32,52,90,9).rotation.y = -.14;
  box(g,clip,129,0,691,6,11,23);

  // Soft armor wraps the ribs under a clipped-corner ceramic insert.
  loft(g,web,[
    [201,120,175],[218,141,198,0,0,.56],[397,150,213,0,0,.56],
    [543,142,200],[603,117,157],[626,104,134],
  ],16);
  loft(g,vest,[
    [221,32,140,123,0,.32],[238,42,170,123,0,.32],[440,48,167,124,0,.32],
    [536,33,123,127,0,.34],[579,27,94,120,0,.36],
  ],12);
  patch(g,171,0,481,0);
  for (const s of [-1,1]) {
    // Woven shoulder risers and quick releases.
    loft(g,leather,[
      [406,12,28,156,s*137,.4],[510,16,30,140,s*128,.4],
      [598,18,32,110,s*136,.4],[648,25,32,76,s*145,.4],
      [674,63,32,-6,s*144,.4],
    ],12);
    box(g,web,-86,s*144,601,69,63,142,20).rotation.y = .44;
    box(g,shell,154,s*128,513,27,69,63,8).rotation.y = -.19;
    box(g,rubber,167,s*128,513,9,52,36).rotation.y = -.19;
    box(g,web,172,s*128,513,7,39,19);
    box(g,pull,172,s*128,535,8,14,26);
    for (let i=0;i<3;i++) {
      box(g,leather,0,s*204,248+i*52,172,20,30,6);
      box(g,web,0,s*213,248+i*52,126,8,22);
    }
  }
  // Three magazines with exposed floor plates and retention straps.
  for (const y of [-89,0,89]) {
    box(g,rubber,177,y,351,44,71,121,6);
    box(g,shell,177,y,415,49,74,14);
    box(g,web,176,y,298,72,83,154,13);
    box(g,leather,210,y,309,9,82,38);
    box(g,vest,214,y,343,7,23,111).rotation.y = -.05;
    box(g,web,204,y,398,26,23,9);
    box(g,clip,218,y,301,5,17,9);
  }
  // Hydration pack and compact radio.
  box(g,leather,-137,0,397,129,306,387,37);
  box(g,vest,-174,0,391,84,280,362,28);
  patch(g,-218,0,500,Math.PI,1.24);
  for (let i=0;i<4;i++) {
    for (const y of [-89,-30,30,89]) box(g,web,-218,y,254+i*45,11,54,25);
  }
  box(g,web,-146,161,389,82,85,207,14);
  box(g,rubber,-146,161,477,74,72,101,7);
  rod(g,rubber,[-151,162,495],[-186,170,727],6,8);

  // Duty belt, buckle and two utility pouches.
  loft(g,leather,[[51,142,193,0,0,.65],[120,134,187,0,0,.65]],16);
  box(g,shell,139,0,85,23,91,61,8);
  box(g,rubber,151,0,85,6,64,34);
  box(g,clip,155,0,85,5,36,29);
  for (const s of [-1,1]) {
    box(g,web,91,s*159,65,104,93,124,15).rotation.z = .68*s;
    box(g,leather,113,s*180,94,52,99,53,6).rotation.z = .68*s;
    box(g,shell,136,s*197,83,6,23,35).rotation.z = .68*s;
    box(g,web,-119,s*92,95,79,111,96,12);
  }
}

function thigh(g,s) {
  fabric(g,[
    [-456,66,62],[-387,73,70],[-360,94,80],[-343,81,78],[-312,94,88],
    [-278,101,89],[-257,93,89],[-171,111,96],[-124,119,99],[-99,104,97],[-69,117,101],
    [4,112,108],[57,81,86],
  ],s);
  // Cargo pockets sit forward of the side seam.
  box(g,web,11,s*93,-213,142,50,172,15);
  box(g,cloth,13,s*115,-210,116,32,149,11);
  box(g,web,13,s*127,-161,141,21,59,8);
  for (const x of [-22,46]) box(g,leather,x,s*138,-180,21,7,35);
  loft(g,leather,[[-415,82,78],[-384,89,83]],12);
}

function shin(g,s) {
  fabric(g,[
    [-393,59,57],[-327,62,60],[-290,74,66],[-278,65,62],[-252,81,72],
    [-235,71,69],[-203,76,75,-7],[-148,88,79,-12],[-119,77,73,-8],
    [-88,76,70,-7],[-53,74,69],[0,81,76],[43,65,62],
  ],s);
  // Floating knee shell and compression band.
  loft(g,leather,[[-112,90,85,-6],[-76,88,83,-4]],16);
  box(g,web,57,0,-15,71,154,192,30);
  loft(g,shell,[
    [-98,11,36,80],[-56,25,65,80],[12,32,70,79],
    [52,23,59,76],[69,11,34,70],
  ],12);
  for (const z of [-35,-15,5]) box(g,web,110+.07*z,0,z,5,60,8);
  loft(g,leather,[[-438,65,60],[-357,69,65],[-324,73,69],[-314,68,65]],12);
  for (const z of [-395,-367,-339]) box(g,web,68,0,z,13,73,13);
}

function boot(g) {
  loft(g,rubber,[
    [-97,137,71,54,0,.52],[-81,146,78,55,0,.5],[-62,145,76,55,0,.52],
  ],16);
  for (const x of [-61,-27,50,85,120,155]) {
    box(g,rubber,x,0,-94,23,x===155 ? 100 : 128,12);
  }
  loft(g,leather,[
    [-66,141,74,54,0,.54],[-37,137,73,56,0,.56],[-15,117,71,45],
    [17,81,66,5],[62,69,64],
  ],16);
  loft(g,web,[[-64,51,72,141],[-41,48,71,141],[-24,43,61,137]],12);
  for (const z of [-9,9,27,45]) {
    const x = 93-.51*z;
    box(g,web,x,0,z,17,73,11).rotation.x = z===9 || z===45 ? .18 : -.18;
  }
}

function upper(g,s) {
  fabric(g,[
    [-337,48,45],[-295,68,63],[-276,78,69],[-256,69,63],[-224,80,74],
    [-169,82,78],[-114,84,69],[-53,89,79],[7,79,74],[52,60,59],[73,39,40],
  ],s);
  loft(g,vest,[
    [-143,96,87,0,s*7],[-69,104,98],[5,99,94],[55,78,77],[82,55,54],[93,28,26],
  ],16);
  loft(g,tape,[[-152,97,92,0,s*5],[-133,100,95,0,s*5]],16);
  box(g,leather,0,s*86,-67,137,25,59,8);
  patch(g,0,s*100,-67,s*Math.PI/2,.83);
}

function forearm(g,s) {
  fabric(g,[
    [-262,46,43],[-236,49,48],[-220,50,48],[-204,63,60],[-183,58,57],
    [-147,66,61],[-84,71,68],[-36,61,58],[7,58,56],[37,34,35],
  ],s);
  ball(g,web,0,0,0,71,72,70,12);
  ball(g,leather,-47,0,-4,37,66,70,12);
  box(g,shell,-72,0,-8,31,92,94,15);
  loft(g,leather,[[-310,34,34],[-287,47,45],[-249,60,57],[-220,59,58]],12);
  box(g,web,0,s*51,-246,66,22,33,6);
}

// Pivot at the grip. Both hands follow the rifle until the actor falls.
function glove(g,s) {
  ball(g,leather,-9,s*2,0,53,43,55,12);
  box(g,web,-2,s*35,1,67,22,69,10);
  for (let i=0;i<4;i++) {
    const z = 34-i*22;
    const x = s<0 && i===0 ? 44 : 32-i*1.5;
    const finger = loft(g,leather,[
      [-29,10,9,17],[-17,18,12,x-6],[12,14,12,x+1],[44,13,11,x+7],
      [68,14,10,x+4],[82,21,10,x-10],[92,15,9,x-16],[96,8,6,x-18],
    ],8);
    finger.rotation.x = s*Math.PI/2;
    finger.position.z = z;
    box(g,web,x-8,s*22,z,22,22,17);
  }
  ball(g,web,-39,-s*36,24,19,53,19,10).rotation.x = -s*.34;
}

// Each rigid part is drawn once, with its vertex colours and folded fabric
// baked in. The unrendered patterns are reused for new actors and resets.
function pattern(draw,side) {
  const pieces = new T.Group(), geometries = [];
  draw(pieces,side);
  pieces.updateMatrixWorld();
  pieces.traverse(part => {
    if (!part.isMesh) return;
    const geometry = part.geometry.applyMatrix4(part.matrixWorld).scale(.001,.001,.001);
    const {position,normal} = geometry.attributes;
    const colors = new Float32Array(position.count*3);
    const color = new T.Color();
    const uv = new Float32Array(position.count*2);
    for (let i=0;i<position.count;i++) {
      color.copy(part.material.color).multiplyScalar(.94+.19*normal.getZ(i)).toArray(colors,3*i);
      if (part.material===cloth) {
        // Print in local coordinates so folds carry the pattern as they move.
        uv[2*i] = 2.5*(position.getY(i)+.7*position.getX(i));
        uv[2*i+1] = 2.5*(position.getZ(i)+.3*position.getX(i));
      } else uv[2*i] = uv[2*i+1] = 1/128;
    }
    if (!geometry.index) geometry.setIndex(Array.from({length:position.count},(_,i) => i));
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometries.push(geometry);
  });
  return mergeGeometries(geometries);
}

const patterns = new Map();
let print;
export function uniform(id=0) {
  print ??= camouflage();
  const material = new T.MeshStandardMaterial({
    map:print.clone(),vertexColors:true,roughness:.76,metalness:.07,
  });
  const root = new T.Group();
  root.name = 'UNN infantry '+(id+1);
  function joint(name,draw,side=0,parent=root) {
    const group = new T.Group();
    group.name = name;
    parent.add(group);
    if (draw) {
      const key = name+side;
      if (!patterns.has(key)) patterns.set(key,pattern(draw,side));
      const mesh = new T.Mesh(patterns.get(key).clone(),material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  const trunk = joint('trunk',carrier);
  trunk.position.z = .962;
  const head = joint('head',null,0,trunk);
  head.position.z = .856;
  const marker = joint('marker');
  const limbs = [-1,1].map(side => {
    const limb = {
      side, thigh:joint('thigh',thigh,side), shin:joint('shin',shin,side), foot:joint('foot',boot),
      upper:joint('upper',upper,side), forearm:joint('forearm',forearm,side),
    };
    limb.glove = joint('glove',glove,side,limb.forearm);
    limb.glove.position.z = -.325;
    return limb;
  });
  return {root,trunk,head,marker,limbs};
}
