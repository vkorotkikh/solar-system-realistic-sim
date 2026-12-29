// The rig batches each moving part in metres in the suit's rest pose. Add
// UVs after batching, on the private hero buffers only.
import { BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { plateUV, surfaceTextures } from '../../battlecruiser-heavy-v3/armour.mjs';
import { addMarkings } from './markings.mjs';

// Occasional glancing contact leaves groups of short, broken hairlines in
// the ceramic coating. Wrap the strokes across the edges of the texture.
function abrasions(size, random) {
  const cuts = new Float32Array(size*size);
  for (let i=0; i<25; i++) {
    const x = random()*size, y = random()*size, sweep = Math.PI*random();
    const strokes = 1+3*random();
    for (let j=0; j<strokes; j++) {
      const a = sweep+.13*random(), dx = Math.cos(a), dy = Math.sin(a);
      const offset = 11*random(), length = 6+42*random()**2;
      for (let k=0; k<length; k+=.5) {
        const u = Math.floor(x+dx*k-dy*offset) & (size-1);
        const v = Math.floor(y+dy*k+dx*offset) & (size-1);
        cuts[u+size*v] = Math.sin(Math.PI*k/length)*random();
      }
    }
  }
  return cuts;
}

const glassBase = 50;
function microFinish(woven) {
  const size = woven ? 128 : 512;
  let seed = 0x07e;
  function random() {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    return seed / 4294967296;
  }
  const count = size*size;
  const colour = new Uint8ClampedArray(count*4);
  const normal = new Uint8ClampedArray(count*4);
  const finish = new Uint8ClampedArray(count*4);
  const height = new Float32Array(count);
  const cuts = woven ? null : abrasions(size,random);
  const glass = woven ? null : new Uint8ClampedArray(count*4);
  const grain = new Float32Array(count);
  for (let i=0; i<count; i++) grain[i] = random()-.5;
  const at = (x,y) => (x & (size-1)) + size*(y & (size-1));

  // Bilinear interpolation of a periodic noise lattice. Keep the low
  // frequencies in gloss, where they appear only in raking light.
  function noise(x,y,w,h) {
    const u = x-x%w, v = y-y%h, s = (x-u)/w, t = (y-v)/h;
    return (1-t)*((1-s)*grain[at(u,v)] + s*grain[at(u+w,v)])
      + t*((1-s)*grain[at(u,v+h)] + s*grain[at(u+w,v+h)]);
  }

  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = x+size*y, j = i*4, grit = grain[i];
    let tone, roughness, metal;
    if (woven) {
      // Warp and weft trade places at each crossing. Rounded bundles with
      // fine ridges along the individual fibres catch the rim light.
      const u = (x+.5)/8, v = (y+.5)/8;
      const warp = (Math.floor(u)+Math.floor(v))%2;
      const along = warp ? u : v, across = warp ? v : u;
      const rib = Math.abs(Math.sin(Math.PI*across));
      const crown = rib**.45 * (.64+.36*Math.abs(Math.sin(Math.PI*along)));
      const fibre = Math.cos(6*Math.PI*across);
      height[i] = crown + .035*fibre + .06*grit;
      tone = 82+154*crown+13*fibre+28*grit;
      roughness = 255-52*crown+22*grit;
      metal = 232;
    } else {
      const mottling = noise(x,y,32,32)+.65*noise(x,y,8,8);
      const brush = noise(x,y,16,1);
      const cut = cuts[i];
      height[i] = .05*grit + .024*brush + .02*mottling - .22*cut;
      tone = 190+11*grit+5*brush+6*mottling+77*cut;
      roughness = 196+31*grit+11*brush+25*mottling-65*cut;
      metal = 232-12*grit-7*mottling+32*cut;

      // Dust caught in fine wipe marks scatters light. One linear mask
      // raises diffuse response and roughness together on the visor.
      const dust = Math.max(0,grit-.495)/.005;
      const streak = Math.max(0,noise(x,y,1,128)-.38);
      glass[j] = glass[j+1] = glass[j+2] = glassBase + 3*grit + 4*mottling + 54*cut + 155*streak + 105*dust;
      glass[j+3] = 255;
    }
    colour[j] = colour[j+1] = colour[j+2] = tone;
    finish[j] = 255;
    finish[j+1] = roughness;
    finish[j+2] = metal;
    colour[j+3] = normal[j+3] = finish[j+3] = 255;
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const j = at(x,y)*4;
    const dx = height[at(x-1,y)]-height[at(x+1,y)];
    const dy = height[at(x,y-1)]-height[at(x,y+1)];
    const k = 127.5/Math.sqrt(1+dx*dx+dy*dy);
    normal[j] = 127.5 + dx*k;
    normal[j+1] = 127.5 + dy*k;
    normal[j+2] = 127.5 + k;
  }
  const maps = surfaceTextures({colour,normal,finish,size});
  if (woven) return maps;
  const wear = new DataTexture(glass,size,size);
  // Keep the visor's scuffs registered with their relief and metallic response.
  for (const map of [wear,...Object.values(maps)]) map.rotation = -.19;
  wear.wrapS = wear.wrapT = RepeatWrapping;
  wear.magFilter = LinearFilter;
  wear.minFilter = LinearMipmapLinearFilter;
  wear.generateMipmaps = true;
  wear.anisotropy = 4;
  wear.needsUpdate = true;
  return {wear,...maps};
}

// Unwrap the flexible liners by their horizontal loft sections. Each
// follows its own curved centre line, including the bend at the elbow.
// An integer number of repeats in both directions closes the weave even
// on the bias. Keep the planar projection on the end caps.
function linerUV({attributes:{position,uv}}, span) {
  const rings = new Map();
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (!rings.has(z)) rings.set(z,{left:x,right:x,front:y,back:y});
    const ring = rings.get(z);
    ring.left = Math.min(ring.left,x);
    ring.right = Math.max(ring.right,x);
    ring.front = Math.min(ring.front,y);
    ring.back = Math.max(ring.back,y);
  }
  const tau = Math.PI*2;
  let perimeter = 0;
  for (const {left,right,front,back} of rings.values()) {
    // The separate fingers of a glove do not form horizontal sections.
    if (left===right || front===back) return;
    perimeter += tau*(right-left+back-front)/4;
  }
  const repeats = perimeter/(rings.size*span);
  const u = Math.round(repeats), v = Math.round(repeats*.25);
  if (!u) return;
  const pitch = span*Math.hypot(u,v);
  for (let i=0; i<position.count; i+=3) {
    const z = position.getZ(i);
    if (z===position.getZ(i+1) && z===position.getZ(i+2)) continue;
    let start;
    for (let j=i; j<i+3; j++) {
      const h = position.getZ(j);
      const {left,right,front,back} = rings.get(h);
      const angle = Math.atan2(2*position.getX(j)-left-right,front+back-2*position.getY(j))/tau;
      start ??= angle;
      const wrap = angle-Math.round(angle-start);
      uv.setXY(j,u*wrap-v*h/pitch,v*wrap+u*h/pitch);
    }
  }
}

// Use a single cylindrical chart over the visor. A planar projection
// would break the hairline scratches where the glass turns at the temples.
function visorUV(geometry,span) {
  const p = geometry.attributes.position;
  const uv = new BufferAttribute(new Float32Array(p.count*2),2);
  for (let i=0; i<p.count; i++) {
    const angle = Math.atan2(p.getX(i),-p.getY(i)-.11);
    uv.setXY(i,.11*angle/span,p.getZ(i)/span);
  }
  geometry.setAttribute('uv',uv);
}

// Texture footprint in metres, normal strength. The smaller machined
// fittings have finer tool marks. Raised lips see the most abrasion.
const finishes = {
  'Goliath plate':  [.423, .61],
  'Goliath shadow': [.371, .58],
  'Goliath edge':   [.263, .81],
  'Goliath steel':  [.14, .34],
  'Goliath copper': [.18, .43],
  'Goliath oxide':  [.18, .43],
  'Goliath orange': [.18, .43],
  'Goliath rubber': [.12, .38],
  'Goliath weave':  [.0672, 1.3],
  'Goliath visor':  [.194, .055],
};

// Apply once to a newly created hero. The rig owns the materials and
// geometries. Release their shared textures and any added paint here.
export function finishArmor(root) {
  const {wear,...coating} = microFinish(false), cloth = microFinish(true);
  const materials = new Set();
  root.traverse(part => {
    const {material} = part;
    if (!part.isMesh || !Object.hasOwn(finishes,material.name)) return;
    const woven = material.name === 'Goliath weave';
    const visor = material.name === 'Goliath visor';
    const [span,strength] = finishes[material.name];
    if (visor) visorUV(part.geometry,span);
    else {
      // Gloves and liner end caps use a finer, 2.1 mm weave.
      const planarSpan = woven ? span/2 : span;
      plateUV(part.geometry,planarSpan,planarSpan);
      if (woven) linerUV(part.geometry,span);
    }
    if (materials.has(material)) return;
    materials.add(material);
    Object.assign(material,woven ? cloth : coating);
    // Recentre the multiplicative maps on the values authored in kit.
    if (visor) {
      material.map = material.roughnessMap = wear;
      material.color.multiplyScalar(255/glassBase);
      material.roughness *= 255/glassBase;
    } else {
      material.color.multiplyScalar(woven ? 1.91 : 1.94);
      material.roughness *= 255/(woven ? 219 : 196);
    }
    material.metalness *= 255/232;
    material.normalScale.setScalar(strength);
    material.needsUpdate = true;
  });
  const resources = new Set([wear,...Object.values(coating), ...Object.values(cloth)]);
  const paint = addMarkings(root);
  if (paint) resources.add(paint.geometry).add(paint.material).add(paint.material.map);
  return () => {
    paint?.removeFromParent();
    for (const resource of resources) resource.dispose();
    resources.clear();
  };
}
