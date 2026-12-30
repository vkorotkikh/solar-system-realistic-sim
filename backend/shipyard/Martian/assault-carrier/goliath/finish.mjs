// The rig batches each moving part in metres in the suit's rest pose. Add
// UVs after batching, on the private hero buffers only.
import { BufferAttribute } from 'three';
import { plateUV } from '../../battlecruiser-heavy-v3/armour.mjs';
import { addMarkings } from './markings.mjs';
import { addPatina } from './patina.mjs';
import { glassBase, microFinish } from './wear.mjs';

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

// The knee caps sit almost one texture width apart. Break that symmetry
// on the right limbs while keeping the grain pitch and all maps registered.
function stagger({attributes:{uv}}) {
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)+.37,uv.getY(i)+.23);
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
  const materials = new Set(), batches = new Set();
  root.traverse(part => {
    const {geometry,material} = part;
    if (!part.isMesh || !Object.hasOwn(finishes,material.name)) return;
    const woven = material.name === 'Goliath weave';
    const visor = material.name === 'Goliath visor';
    const [span,strength] = material.userData.armorFinish ?? finishes[material.name];
    // The stowed and drawn weapon, and the spare magazines, reuse buffers.
    // Project once per batch, then bind the shared maps once per material.
    if (!batches.has(geometry)) {
      batches.add(geometry);
      if (visor) visorUV(geometry,span);
      else {
        // Gloves and liner end caps use a finer, 2.1 mm weave.
        const planarSpan = woven ? span/2 : span;
        plateUV(geometry,planarSpan,planarSpan);
        if (woven) {
          // The vest batches separate pockets at the same height.
          if (part.parent?.name!=='Chest rig') linerUV(geometry,span);
        } else if (material.name!=='Goliath rubber') {
          if (part.parent?.name.startsWith('Right ')) stagger(geometry);
          addPatina(geometry,material.name);
        }
      }
    }
    if (materials.has(material)) return;
    materials.add(material);
    material.vertexColors = geometry.hasAttribute('color');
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
