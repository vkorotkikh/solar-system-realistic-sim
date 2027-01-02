// UNN boarding kit. Pattern dimensions are in mm, +X forward, +Y left.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, loft as shape, rod } from './kit.mjs';

// One atlas for the entire section. Each cutting pattern has a six-texel
// gutter. The second image packs relief, roughness and metalness into RGB.
const width = 1024, height = 768, pad = 6;
const CLOTH = [0,0,640,512], VEST = [0,512,512,256];
const WEB = [640,0,192,256], LEATHER = [832,0,192,256];
const STRAP = [640,256,192,256], SHELL = [832,256,192,256];
const BADGE = [512,512,384,160], NUMBERS = [512,672,384,96];
const RUBBER = [896,512,128,128], CLIP = [896,640,128,128];
function swatch(color,tile) {
  const m = new T.MeshBasicMaterial({color});
  m.userData.tile = tile;
  return m;
}
const cloth = swatch(0x6c818d,CLOTH), vest = swatch(0x415d76,VEST);
const web = swatch(0x40515d,WEB), leather = swatch(0x30373e,LEATHER);
const strap = swatch(0x475662,STRAP), shell = swatch(0x606e76,SHELL);
const rubber = swatch(0x181d22,RUBBER), clip = swatch(0x89969b,CLIP);
const tape = swatch(0xe0dbc6,STRAP), pull = swatch(0xdd8335,STRAP);
const insignia = swatch(0xffffff,BADGE), stencil = swatch(0xe0dbc6,NUMBERS);

// Five 3-bit stencil rows per numeral, from the top down.
const numerals = [0o75557,0o26227,0o71747,0o71717,0o55711,0o74717,0o74757,0o71111,0o75757,0o75717];
const pitch = 38;

function grain(x,y) {
  let h = Math.imul(x,73856093)^Math.imul(y,19349663);
  h = Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}

function textiles() {
  const dye = new Uint8ClampedArray(width*height*4);
  const finish = new Uint8ClampedArray(dye.length);
  for (const tile of [CLOTH,VEST,WEB,STRAP,LEATHER,SHELL,BADGE,NUMBERS,RUBBER,CLIP]) {
    const [left,bottom,w,h] = tile;
    const hard = tile===SHELL || tile===CLIP || tile===RUBBER;
    for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
      const x = T.MathUtils.clamp(i-pad,0,w-2*pad-1);
      const y = T.MathUtils.clamp(j-pad,0,h-2*pad-1);
      const dx = Math.min(x,w-2*pad-1-x), dy = Math.min(y,h-2*pad-1-y);
      const d = Math.min(dx,dy);
      const fuzz = grain(x,y)-.5, fleck = grain(x>>2,y>>2)-.5;
      const twill = (x+2*y)%5<2 ? 1 : -1;
      let light = 152+48*fuzz+21*fleck, relief = 122+61*fuzz;
      let rough = 209+25*fuzz, metal = 0;
      let r = 1, g = 1, b = 1;
      if (tile===CLOTH) {
        // Interlocking dye blocks at four scales over a ripstop weave.
        const dyeLevel = .4*grain(x>>6,y>>6)+.32*grain(x>>5,y>>5)+
          .19*grain(x>>4,y>>4)+.09*grain(x>>2,y>>2);
        light += dyeLevel<.32 ? -103 : dyeLevel<.46 ? -71 : dyeLevel<.60 ? -35 : 8;
        if (dyeLevel<.46) { r=.77; g=.87; }
        if (dyeLevel>.64) { r=1.17; g=1.04; b=.94; }
        const fold = Math.sin(y*.072+x*.017+1.8*Math.sin(x*.028+y*.014));
        const crease = Math.sin(y*.185-x*.038+2.1*fold);
        const weave = x%9===0 || y%9===0 ? 19 : twill*10;
        light += weave+15*fold+10*crease-34*Math.max(0,-crease)**8;
        relief += weave+22*fold+14*crease;
      } else if (tile===BADGE) {
        // Embroidered U and Ns. Keep the threads raised above the twill.
        const u = x-185.5, v = y-73.5;
        const letter = u-112*Math.round(u/112);
        const stroke = Math.abs(v)<48 && (Math.abs(Math.abs(letter)-32)<10 ||
          (u<-56 ? Math.abs(letter)<32 && v<-28 : Math.abs(letter+.72*v)<12));
        const thread = stroke || (d>=5 && d<=8);
        light += thread ? 21+20*twill : 14*twill;
        if (thread) { r=.78; g=.76; b=.62; relief+=66; }
        else { r=.019; g=.116; b=.314; }
      } else if (tile===NUMBERS) {
        const digit = Math.floor(i/pitch);
        const col = Math.floor((i%pitch-5)/9), row = Math.floor((j-15)/13);
        const mask = (4>>col)<<(row*3);
        if (col<0 || col>=3 || row<0 || row>=5 || !(numerals[digit]&mask)) {
          light *= .026;
        }
      } else if (hard) {
        const wear = Math.max(0,1-d/9);
        const scuff = (x+3*y+(y>>3))%73<2 && fleck>.09;
        light += (95+80*fuzz)*wear+(scuff ? 49 : 0);
        relief += (scuff ? -49 : 0)-42*wear;
        rough -= (tile===RUBBER ? 4 : tile===CLIP ? 115 : 61)+43*wear;
        metal = tile===CLIP ? 145 : 8;
      } else {
        const rib = tile===STRAP ? ((y%5<2 ? 21 : -17)+10*twill) : 14*twill;
        const wrinkle = 14*Math.sin(.13*x+1.8*Math.sin(.056*y));
        light += rib+wrinkle;
        relief += rib;
        if (tile===LEATHER) rough -= 47;
      }
      if (!hard && tile!==BADGE && tile!==NUMBERS) {
        // Bound edges, twin lockstitch rows and box-X reinforcement.
        const hem = tile===CLOTH ? Math.min(dx,Math.abs(x-314)) : d;
        const cross = tile===STRAP && dx>14 && dy>14 &&
          (Math.abs(dy-.69*dx-5)<2 || Math.abs(dy+.69*dx-129)<2);
        if (hem<5) { light*=.43; relief-=64; }
        else if (hem<8) { light+=35; relief+=32; }
        else if (hem===12 || hem===13 || hem===18 || cross) {
          const stitch = (dx<dy ? y : x)%7<5;
          light += stitch ? 77 : -43;
          relief += stitch ? 72 : -39;
        }
      }
      const p = 4*(left+i+(bottom+j)*width);
      dye[p]=r*light; dye[p+1]=g*light; dye[p+2]=b*light;
      finish[p]=relief; finish[p+1]=rough; finish[p+2]=metal;
      dye[p+3]=finish[p+3]=255;
    }
  }
  function image(bytes) {
    const texture = new T.DataTexture(new Uint8Array(bytes.buffer),width,height);
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }
  return {color:image(dye),finish:image(finish)};
}

// Unwrap the loft before posing it. Duplicate only the column on the side
// seam so the last strip closes at u=1 without stretching the entire print.
function loft(g,m,rows,n,side=1) {
  const part = shape(g,m,rows,n);
  const {geometry} = part;
  if (m===cloth) fold(geometry,side);
  const count = geometry.attributes.position.count, seam = n/4;
  for (const key of ['position','normal']) {
    const a = geometry.attributes[key];
    const data = new Float32Array((count+rows.length)*3);
    data.set(a.array);
    for (let j=0;j<rows.length;j++) {
      const start = (j*n+seam)*3;
      data.set(a.array.subarray(start,start+3),3*(count+j));
    }
    geometry.setAttribute(key,new T.BufferAttribute(data,3));
  }
  const uv = new T.BufferAttribute(new Float32Array((count+rows.length)*2),2);
  const indices = geometry.index.array;
  for (let j=0;j<rows.length;j++) {
    const v = (rows[j][0]-rows[0][0])/(rows.at(-1)[0]-rows[0][0]);
    for (let k=0;k<n;k++) uv.setXY(j*n+k,((k+n-seam)%n)/n,v);
    uv.setXY(count+j,1,v);
    if (j===rows.length-1) continue;
    const start = (j*n+seam-1)*6;
    indices[start+1]=count+j;
    indices[start+2]=indices[start+4]=count+j+1;
  }
  for (let k=0;k<2*n;k++) {
    const angle = 2*Math.PI*k/n;
    uv.setXY(n*rows.length+k,.5+.49*Math.cos(angle),.5+.49*Math.sin(angle));
  }
  geometry.setAttribute('uv',uv);
  return part;
}

// Diagonal folds across the sleeve and trouser, bunched toward the cuffs.
function fabric(g,rows,side=1) {
  loft(g,cloth,rows,16,side);
}

function fold(geometry,side) {
  const p = geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = side*p.getY(i), z = p.getZ(i);
    const f = Math.sin(.047*z+.019*x-.021*y);
    const r = 1+.043*f+.019*Math.sin(.08*y+.05*z);
    p.setXYZ(i,x*r,side*y*r,z+9*f+4*Math.cos(.053*x+.017*z));
  }
  geometry.computeVertexNormals();
}

// Align embroidered faces and their raised backing with the shoulder or plate.
function label(g,m,x,y,z,w,h) {
  const face = new T.Mesh(new T.PlaneGeometry(w,h),m);
  face.position.set(x,y,z);
  face.rotation.set(Math.PI/2,0,Math.PI/2,'ZXY');
  g.add(face);
}

function patch(g,x,y,z,angle,scale=1,slope=0) {
  const badge = new T.Group();
  badge.position.set(x,y,z);
  badge.rotation.set(0,slope,angle,'ZXY');
  badge.scale.setScalar(scale);
  g.add(badge);
  box(badge,leather,0,0,0,10,164,69,4);
  label(badge,insignia,6,0,0,155,61);
  box(badge,leather,-3,0,-53,12,85,34);
  for (const s of [-1,1]) {
    label(badge,stencil,4,s*9,-53,18,29);
    box(badge,tape,3,s*30,-53,2,11,5);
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
  patch(g,166,0,500,0,1,-.12);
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
      box(g,strap,0,s*213,248+i*52,126,8,22);
    }
  }
  // Three magazines with exposed floor plates and retention straps.
  for (const y of [-89,0,89]) {
    box(g,rubber,177,y,351,44,71,121,6);
    box(g,shell,177,y,415,49,74,14);
    box(g,web,176,y,298,72,83,154,13);
    box(g,leather,210,y,309,9,82,38);
    box(g,strap,214,y,343,7,23,111).rotation.y = -.05;
    box(g,web,204,y,398,26,23,9);
    box(g,clip,218,y,301,5,17,9);
    box(g,leather,211,y,249,7,76,19);
    box(g,strap,215,y,249,4,64,15);
  }
  // Hydration pack and compact radio.
  box(g,leather,-137,0,397,129,306,387,37);
  box(g,vest,-174,0,391,84,280,362,28);
  patch(g,-218,0,500,Math.PI,1.24);
  for (let i=0;i<4;i++) {
    for (const y of [-89,-30,30,89]) box(g,strap,-218,y,254+i*45,11,54,25);
  }
  box(g,web,-146,161,389,82,85,207,14);
  box(g,rubber,-146,161,477,74,72,101,7);
  for (const z of [349,366,383,400]) box(g,leather,-146,203,z,43,5,8);
  box(g,shell,-146,203,457,53,6,23);
  box(g,pull,-133,207,457,12,4,10);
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
    box(g,leather,-158,s*92,117,8,97,39);
    box(g,strap,-163,s*92,101,5,28,56);
    box(g,shell,-167,s*92,85,5,19,9);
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
  box(g,strap,13,s*127,-161,141,21,59,8);
  box(g,web,13,s*130,-241,14,5,79);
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
  for (const z of [-35,-15,5]) box(g,rubber,110+.07*z,0,z,5,60,8);
  for (const y of [-43,43]) {
    rod(g,rubber,[90,y,15],[101,y,15],8,8);
    rod(g,clip,[100,y,15],[102,y,15],4,6);
  }
  box(g,strap,1,s*82,-94,77,12,34);
  box(g,shell,-12,s*89,-94,15,8,32);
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
  // A ribbed compression cuff holds the elbow pad against the sleeve.
  loft(g,leather,[[-75,71,69],[-68,76,73],[-40,69,64],[-29,66,63]],12);
  ball(g,web,0,0,0,70,73,71,12);
  ball(g,leather,-47,0,-4,37,66,70,12);
  box(g,shell,-72,0,-8,31,92,94,15);
  for (const z of [-22,-6,10]) box(g,rubber,-87,0,z,5,55,6);
  box(g,strap,-6,s*64,-47,58,16,25).rotation.x = .15*s;
  box(g,shell,-7,s*72,-48,13,7,26);
  loft(g,leather,[[-310,34,34],[-287,47,45],[-249,60,57],[-220,59,58]],12);
  box(g,strap,0,s*51,-246,66,22,33,6);
}

// Pivot at the grip. Both hands follow the rifle until the actor falls.
function glove(g,s) {
  ball(g,leather,-9,s*2,0,53,43,55,12);
  box(g,strap,-2,s*35,1,67,22,69,10);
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
  const digits = [];
  let offset = 0;
  draw(pieces,side);
  pieces.updateMatrixWorld();
  pieces.traverse(part => {
    if (!part.isMesh) return;
    const geometry = part.geometry;
    const coords = geometry.attributes.uv;
    const tile = part.material.userData.tile;
    const [x,y,w,h] = tile;
    geometry.applyMatrix4(part.matrixWorld).scale(.001,.001,.001);
    const {position,normal} = geometry.attributes;
    const colors = new Float32Array(position.count*3);
    const color = new T.Color();
    const uv = new Float32Array(position.count*2);
    if (tile===NUMBERS) digits.push(offset);
    offset += position.count;
    for (let i=0;i<position.count;i++) {
      color.copy(part.material.color).multiplyScalar(1.64*(.93+.27*normal.getZ(i))).toArray(colors,3*i);
      const u = coords.getX(i), v = coords.getY(i);
      uv[2*i] = (x+(tile===NUMBERS ? 1+u*(pitch-2) : pad+u*(w-2*pad)))/width;
      uv[2*i+1] = (y+pad+(tile===CLOTH && side<0 ? 1-v : v)*(h-2*pad))/height;
    }
    if (!geometry.index) geometry.setIndex(Array.from({length:position.count},(_,i) => i));
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometries.push(geometry);
  });
  return {geometry:mergeGeometries(geometries),digits};
}

const patterns = new Map();
let print;
export function uniform(id=0) {
  // Texture wrappers are independently disposable. All actors reference
  // the same source pixels and share the two WebGL allocations.
  print ??= textiles();
  const detail = print.finish.clone();
  const material = new T.MeshStandardMaterial({
    map:print.color.clone(),vertexColors:true,roughness:1,metalness:1,
    roughnessMap:detail,metalnessMap:detail,bumpMap:detail,bumpScale:.75,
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
      const {geometry,digits} = patterns.get(key);
      const copy = geometry.clone();
      // Shift only the paired numerals on the private copy of each patch.
      const uv = copy.attributes.uv;
      digits.forEach((start,i) => {
        const digit = Math.floor((id+1)/(i%2 ? 1 : 10))%10;
        for (let j=start;j<start+4;j++) uv.setX(j,uv.getX(j)+digit*pitch/width);
      });
      const mesh = new T.Mesh(copy,material);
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
