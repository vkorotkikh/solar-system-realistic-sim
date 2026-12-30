// One metre per unit. Y points up. All primitives can also be measured without WebGL.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const finishes = {
  white: [0xf7f6f0, .05, .7], silver: [0xe3e3dc, .78, .44], steel: [0x889099, .76, .54],
  titanium: [0xb2a99c, .73, .59], gold: [0xe4af58, .77, .42],
  foil: [0xffc060, .79, .39], mli: [0xeeeae1, .84, .4],
  graphite: [0x44474a, .47, .71], black: [0x1d2023, .23, .62], rubber: [0x302e2b, .02, 1],
  orange: [0xe26930, .1, .65], teal: [0x328581, .13, .63], blue: [0x355276, .12, .69],
  glass: [0x143851, .62, .12], solar: [0xffffff, .34, .39], tile: [0xffffff, .13, .85],
  fabric: [0xf2e8d4, .02, 1], red: [0xc44936, .12, .65], light: [0xf9ffff, .12, .25, 2],
  indicator: [0x83e5ff, .06, .29, 1.7], amber: [0xff9020, .09, .3, 1.5],
};
const palette = new Map();
const decals = new Map();

export function canvasMap(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function pattern(name) {
  const map = canvasMap(1024, 1024, (ctx, w, h) => {
    ctx.scale(2,2);
    w /= 2;
    h /= 2;
    if (name === 'solar') {
      ctx.fillStyle = '#8296b2';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 64) for (let y = 0; y < h; y += 64) {
        const fill = ctx.createLinearGradient(x, y, x+58, y+60);
        fill.addColorStop(0, '#143460');
        fill.addColorStop(.72, '#1c3569');
        fill.addColorStop(1, '#28467b');
        ctx.fillStyle = fill;
        ctx.fillRect(x+1, y+1, 62, 62);
        ctx.fillStyle = '#778ab3';
        ctx.fillRect(x+31, y+1, 1, 62);
        ctx.fillStyle = '#91b9d128';
        for (let i=4; i<64; i+=4) ctx.fillRect(x+1, y+i, 62, 1);
      }
    } else {
      ctx.fillStyle = '#111418';
      ctx.fillRect(0, 0, w, h);
      for (let x=-1; x<=12; x++) for (let y=-1; y<=10; y++) {
        ctx.beginPath();
        for (let i=0; i<6; i++) {
          const a = i * Math.PI/3;
          ctx.lineTo(x*w/12 + Math.cos(a)*27.7, (y+(x&1)/2)*h/10 + Math.sin(a)*28.9);
        }
        ctx.fillStyle = ['#2d3339','#262c33','#32373c'][(x*23+y*13+50)%3];
        ctx.fill();
      }
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Bake a small, repeatable set of maps once. Use core glTF channels throughout,
// including the same packed texture for metallic (B) and roughness (G).
const surfaces = new Map();
function surface(kind) {
  if (surfaces.has(kind)) return surfaces.get(kind);
  const size = 256, count = size * size;
  const height = new Float32Array(count);
  const albedo = new Uint8ClampedArray(count * 4);
  const response = new Uint8ClampedArray(count * 4);
  const normal = new Uint8ClampedArray(count * 4);
  const noise = new Float32Array(count);
  let seed = 1987;
  for (let i=0; i<count; i++) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    noise[i] = seed / 2147483648 - 1;
  }
  const at = (x,y) => (y & (size-1)) * size + (x & (size-1));
  function field(x,y,width,height=width) {
    const a = x - x % width, b = y - y % height;
    const u = (x-a)/width, v = (y-b)/height;
    const top = noise[at(a,b)] * (1-u) + noise[at(a+width,b)] * u;
    const bottom = noise[at(a,b+height)] * (1-u) + noise[at(a+width,b+height)] * u;
    return top * (1-v) + bottom * v;
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = at(x,y), k = 4*i;
    const grain = noise[i], cloud = field(x,y,32), patch = field(x,y,8);
    const edge = Math.min(x,y,size-1-x,size-1-y);
    // Ochre dust catches in the margins. It also scatters the specular highlight.
    let dust = Math.max(0,1-edge/24) ** 2 * (.65 + .32*cloud + .22*patch);
    let shade = 246 + 6*grain + 7*cloud + 4*patch;
    let rough = 203 + 20*grain + 19*cloud;
    if (kind === 'blanket') {
      // Intersecting crinkles on several scales, a woven scrim and a stitched hem.
      const fold = Math.abs(cloud + .23*patch);
      const ridge = Math.abs(field(x,y,16) - .38*field(x,y,4));
      const weave = ((x & 2) === (y & 2)) ? 1 : -1;
      const hem = edge === 4 && (x+y)%6 < 4;
      height[i] = 9*fold + 3.8*ridge + .84*patch + .12*grain + .055*weave - (hem ? .85 : 0);
      dust += Math.max(0,.16-fold) + (hem ? .6 : 0);
      shade += 21*fold + 12*ridge + 6*weave - 20;
      rough += 32*ridge - 26;
    } else if (kind === 'alloy') {
      // Fine tool marks with occasional longer scores across the grain.
      const brush = field(x,y,32,1);
      const score = brush > .86 ? 1 : 0;
      height[i] = .047*grain + .085*brush - .15*score;
      shade += 8*brush - 26*score;
      rough -= 28*brush;
    } else {
      height[i] = .039*grain + .12*patch;
      rough += 11;
    }
    albedo[k] = shade - 33*dust;
    albedo[k+1] = shade - 57*dust;
    albedo[k+2] = shade - 78*dust;
    response[k] = 255;
    response[k+1] = rough + 58*dust;
    response[k+2] = 255 - 110*dust;
    albedo[k+3] = response[k+3] = 255;
  }
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const k = 4*at(x,y);
    const dx = height[at(x-1,y)] - height[at(x+1,y)];
    const dy = height[at(x,y-1)] - height[at(x,y+1)];
    const scale = 127.5 / Math.sqrt(dx*dx + dy*dy + 4);
    normal[k] = 127.5 + dx*scale;
    normal[k+1] = 127.5 + dy*scale;
    normal[k+2] = 127.5 + 2*scale;
    normal[k+3] = 255;
  }
  function texture(bytes) {
    const t = new T.DataTexture(new Uint8Array(bytes.buffer),size,size);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = t.needsUpdate = true;
    return t;
  }
  const map = texture(albedo), packed = texture(response);
  map.colorSpace = T.SRGBColorSpace;
  const maps = {map, normalMap:texture(normal), metalnessMap:packed, roughnessMap:packed};
  surfaces.set(kind,maps);
  return maps;
}

export function mat(name) {
  if (name?.isMaterial) return name;
  if (!palette.has(name)) {
    if (!Object.hasOwn(finishes, name)) throw new Error('Unknown finish: '+name);
    const [color, metalness, roughness, intensity] = finishes[name];
    const m = new T.MeshStandardMaterial({ name, color, metalness, roughness });
    if (intensity) {
      m.emissive.setHex(color);
      m.emissiveIntensity = intensity;
    } else if (name === 'solar' || name === 'tile') {
      if (typeof document !== 'undefined') m.map = pattern(name);
    } else if (name !== 'glass') {
      const blanket = ['foil','mli','fabric'].includes(name);
      const alloy = ['silver','titanium','steel','gold','graphite'].includes(name);
      Object.assign(m,surface(blanket ? 'blanket' : alloy ? 'alloy' : 'coating'));
      if (name === 'fabric') m.normalScale.setScalar(.24);
    }
    palette.set(name, m);
  }
  return palette.get(name);
}

// The live renderer derives tangent frames in the shader. Embed explicit frames
// only on the export copy so other glTF viewers shade the normal maps consistently.
export function prepareForGLB(root) {
  const n = new T.Vector3(), t = new T.Vector3();
  root.traverse(part => {
    if (!part.isMesh || !part.material.normalMap) return;
    const geo = part.geometry;
    if (geo.hasAttribute('tangent')) return;
    const {position, normal} = geo.attributes;
    const indexed = !!geo.index;
    if (!indexed) geo.setIndex(Array.from({length:position.count}, (_,i) => i));
    geo.computeTangents();
    if (!indexed) geo.setIndex(null);
    const tangent = geo.attributes.tangent;
    // Poles and collapsed UV triangles lack a unique tangent. Choose a unit
    // vector perpendicular to the normal there instead of exporting zeroes.
    for (let i=0; i<tangent.count; i++) {
      n.fromBufferAttribute(normal,i);
      t.fromBufferAttribute(tangent,i);
      if (t.lengthSq() > .99 && Math.abs(t.dot(n)) < .0001) continue;
      if (Math.abs(n.z) < .9) t.set(-n.y,n.x,0);
      else t.set(0,-n.z,n.y);
      t.normalize();
      tangent.setXYZW(i,t.x,t.y,t.z,1);
    }
  });
  return root;
}

function put(parent, object, pos, rot) {
  if (pos) object.position.fromArray(pos);
  if (rot) object.rotation.set(...rot);
  parent?.add(object);
  return object;
}
export function group(parent, name, pos, rot) {
  const g = new T.Group();
  g.name = name;
  return put(parent, g, pos, rot);
}
export function mesh(parent, geometry, finish, pos, rot) {
  // Lathe end rings can inherit a non-unit profile normal. Keep GLB normals unit length.
  if (geometry.type === 'LatheGeometry') geometry.normalizeNormals();
  return put(parent, new T.Mesh(geometry, mat(finish)), pos, rot);
}
export function box(parent, finish, size, pos, radius=0, rot) {
  const geo = radius > 0 ? new RoundedBoxGeometry(...size, 1, radius) : new T.BoxGeometry(...size);
  return mesh(parent, geo, finish, pos, rot);
}
export function cyl(parent, finish, radius, height, pos, rot, segments=32, topRadius=radius) {
  const geo = new T.CylinderGeometry(topRadius, radius, height, segments);
  if (finish === 'foil' || finish === 'mli' || finish === 'fabric') {
    // Repeat whole blankets around wide tanks. Keep the circular cap UVs intact.
    const repeats = Math.max(1, Math.round(Math.PI*(radius+topRadius)/Math.max(.7,height)));
    const uv = geo.attributes.uv;
    for (let i=0; i<2*(segments+1); i++) uv.setX(i,uv.getX(i)*repeats);
  }
  return mesh(parent, geo, finish, pos, rot);
}
const up = new T.Vector3(0, 1, 0);
export function tube(parent, finish, start, end, radius, segments=12) {
  const a = new T.Vector3(...start);
  const b = new T.Vector3(...end);
  const rod = cyl(parent, finish, radius, a.distanceTo(b), null, null, segments);
  rod.position.lerpVectors(a, b, .5);
  rod.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
  return rod;
}
export function cable(parent, finish, points, radius) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  return mesh(parent, new T.TubeGeometry(curve, points.length*4, radius, 7), finish);
}
export function ring(parent, finish, radius, tubeRadius, pos, rot, segments=32) {
  return mesh(parent, new T.TorusGeometry(radius, tubeRadius, 7, segments), finish, pos, rot);
}
export function sphere(parent, finish, radii, pos, rot) {
  const m = mesh(parent, new T.SphereGeometry(1, 32, 18), finish, pos, rot);
  if (typeof radii === 'number') m.scale.setScalar(radii);
  else m.scale.fromArray(radii);
  return m;
}
export function label(parent, text, width, height, pos, rot, foreground='#1b232b', background=null) {
  const key = JSON.stringify([text, width / height, foreground, background]);
  if (!decals.has(key)) {
    const map = typeof document === 'undefined' ? null : canvasMap(
      T.MathUtils.clamp(Math.round(160*width/height), 128, 1024), 160, (ctx, w, h) => {
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0,0,w,h);
        }
        ctx.font = 'bold 154px Arial, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillStyle = foreground;
        ctx.fillText(text, w/2, h*.54, w*.94);
      });
    decals.set(key, new T.MeshStandardMaterial({name: String(text), map, alphaTest:.4, roughness:.68,
      polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2}));
  }
  return mesh(parent, new T.PlaneGeometry(width,height), decals.get(key), pos, rot);
}
