// One metre per unit. Y points up. All primitives can also be measured without WebGL.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const finishes = {
  white: [0xf1eee5, .19, .49], silver: [0xd1d6d5, .73, .36], steel: [0x697783, .69, .45],
  titanium: [0x958f87, .65, .51], foil: [0xf5ad43, .71, .4], gold: [0xd39236, .66, .34],
  graphite: [0x373e45, .42, .59], black: [0x151b21, .26, .5], rubber: [0x282529, .05, .89],
  orange: [0xef511c, .2, .42], teal: [0x1e918c, .23, .4], blue: [0x204170, .3, .54],
  glass: [0x143851, .62, .12], solar: [0xffffff, .34, .39], tile: [0xffffff, .13, .85],
  fabric: [0xede3cb, .04, .9], red: [0xd82d21, .23, .44], light: [0xf9ffff, .12, .25, 2],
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
    } else if (name === 'tile') {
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
    } else {
      let seed = 87;
      for (let y=0; y<h; y+=2) for (let x=0; x<w; x+=2) {
        seed = Math.imul(seed, 16807) >>> 0;
        const value = 158 + (seed % 80);
        ctx.fillStyle = 'rgb('+value+','+value+','+value+')';
        ctx.fillRect(x,y,2,name === 'fabric' ? 1 : 2);
      }
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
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
    }
    if (typeof document !== 'undefined') {
      if (name === 'solar' || name === 'tile') m.map = pattern(name);
      if (name === 'foil' || name === 'fabric') {
        m.bumpMap = pattern(name);
        m.bumpMap.colorSpace = T.NoColorSpace;
        m.bumpScale = name === 'foil' ? .025 : .003;
      }
    }
    palette.set(name, m);
  }
  return palette.get(name);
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
  return mesh(parent, new T.CylinderGeometry(topRadius, radius, height, segments), finish, pos, rot);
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
