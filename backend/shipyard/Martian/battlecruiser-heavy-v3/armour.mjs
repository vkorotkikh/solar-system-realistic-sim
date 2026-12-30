// Surface relief in local metres. One repeat covers 32 m across the hull and
// 40 m along the keel. The offline viewer and the exported GLB use the same maps.
import * as T from 'three';

const size = 1024;
const spanU = 32, spanV = 40;
export const plated = name => ['iron', 'basalt', 'carbon', 'oxide', 'recovery', 'copper', 'titanium'].includes(name);

// `catches` draws the small quarter-turn fasteners. Ships whose plates hang on
// hidden rails leave them out.
export function plateMaps(hull = 'hyperion', { catches = true } = {}) {
  // The nacelle panels have actual bevelled edges, so the sheet finish
  // carries only the rolled grain and heat staining between those edges.
  const sheet = hull === 'nacelle';
  const acheron = hull === 'acheron';
  const hyperion = hull === 'hyperion';
  const courses = sheet ? [] : acheron ? [176, 224, 48, 192, 160, 224]
    : hyperion ? [112, 64, 112, 48, 160, 96, 64, 128, 144, 96]
    : [96, 112, 80, 48, 96, 96, 112, 96, 96, 96, 96];
  const trunkWidth = 48;
  const trunkStart = courses.slice(0, courses.indexOf(trunkWidth)).reduce((sum, w) => sum + w, 0);
  let seed = 31033;
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const area = size * size;
  const relief = new Float32Array(area);
  const paint = new Float32Array(area);
  const rough = new Float32Array(area);
  const wrap = i => i & (size - 1);
  const at = (x, y) => wrap(y) * size + wrap(x);

  function stamp(x, y, value, level, roughness) {
    const i = at(x, y);
    paint[i] = value;
    relief[i] = level;
    rough[i] = roughness;
  }

  // Flush quarter-turn catches. The dark ring is the socket, the bright
  // inner disc a worn cap. Keep them local to the seams they secure.
  function catchHead(cx, cy, level) {
    if (!catches) return;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const r2 = x * x + y * y;
      if (r2 > 10) continue;
      if (r2 > 6) stamp(cx + x, cy + y, 54, level - .6, 226);
      else if (x === 0 && Math.abs(y) < 2) stamp(cx + x, cy + y, 91, level - .3, 162);
      else stamp(cx + x, cy + y, 232, level - .05, 126);
    }
  }

  // Recessed lever with a finger pocket behind the free end. The hinge
  // and handle sit below the skin, leaving a bright abraded rim.
  function latch(cx, cy, level) {
    for (let y = -6; y <= 6; y++) for (let x = -14; x <= 14; x++) {
      const u = 14 - Math.abs(x), v = 6 - Math.abs(y);
      const d = Math.min(u, v, u + v - 4);
      if (d < 0) continue;
      if (d === 0) stamp(cx + x, cy + y, 238, level - .2, 127);
      else if (v >= 4 && x >= -9 && x <= 5) stamp(cx + x, cy + y, 201, level - .32, 152);
      else if (v >= 3 && x <= -8 && u >= 3) stamp(cx + x, cy + y, 155, level - .14, 165);
      else stamp(cx + x, cy + y, 49, level - 1.28, 240);
    }
  }

  // Access covers and screened vents share a gasket and corner fasteners.
  function cover(x0, y0, w, h, vent, level) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.min(x, w - 1 - x), v = Math.min(y, h - 1 - y);
      const d = Math.min(u, v, (u + v - 8) * .707);
      if (d < 0) continue;
      if (d < 3) stamp(x0 + x, y0 + y, 51, level - 1.02, 243);
      else if (d < 5) stamp(x0 + x, y0 + y, 228, level - .32, 149);
      else if (vent && u >= 14 && v >= 9) {
        const ridge = (y - 9) % 6;
        stamp(x0 + x, y0 + y, 45 + ridge * 27, level - 1.56 + ridge * .26, 231 - ridge * 14);
      } else stamp(x0 + x, y0 + y, 172, level - .12, 197);
    }
    for (const x of [9, w - 10]) for (const y of [9, h - 10]) catchHead(x0 + x, y0 + y, level - .12);
    if (!vent) latch(x0 + (w >> 1), y0 + 14, level - .12);
  }

  function trunkCover(x0, y0, h, level) {
    latch(x0 + trunkWidth / 2, y0 + 19, level);
    for (const x of [9, trunkWidth - 10]) catchHead(x0 + x, y0 + h - 10, level);
  }

  // Keep the precursor ships' original flush plates and service covers.
  function plate(x0, y0, w, h) {
    const service = w === trunkWidth;
    const replaced = !service && rand() < .06;
    const level = .52 + rand() * .22;
    const value = (replaced ? 159 : service ? 184 : 204) + rand() * 22;
    const roughness = (replaced ? 214 : 185) + rand() * 25;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.min(x, w - 1 - x), v = Math.min(y, h - 1 - y);
      const d = Math.min(u, v, u + v - 2);
      if (d <= 0) stamp(x0 + x, y0 + y, 50, -.35, 241);
      else if (d === 1) stamp(x0 + x, y0 + y, 208, level * .62, 151);
      else {
        const dirt = Math.max(0, 6 - d);
        stamp(x0 + x, y0 + y, value - dirt * 4, level, roughness + dirt * 2);
      }
    }
    if (service) {
      trunkCover(x0, y0, h, level);
    } else if (replaced) {
      for (const x of [9, w - 10]) for (const y of [9, h - 10]) catchHead(x0 + x, y0 + y, level);
    } else if (w >= 96 && h >= 144 && rand() < .2) {
      const x = rand() < .5 ? 14 : w - 66;
      cover(x0 + x, y0 + h - 56, 52, 42, rand() < .4, level);
    }
  }

  // The long edges interlock. Sample both sides of each joint at the same
  // station, even where a short tile faces two larger ones across the seam.
  // The removable cable trunk stays straight so its covers slide out.
  function key(edge, y) {
    if (edge === trunkStart || edge === trunkStart + trunkWidth) return 0;
    const station = wrap(y + 3 * edge);
    const tooth = Math.min(10, Math.max(0, 35 - Math.abs(station % 256 - 128)));
    return station < size / 2 ? tooth : -tooth;
  }

  // Recessed tie-down bars on the narrow shields. Polish the two bridges
  // and leave a dark well around the lifting rail between them.
  function tieDown(cx, cy, level) {
    for (let y = -36; y <= 36; y++) for (let x = -12; x <= 12; x++) {
      const u = 12 - Math.abs(x), v = 36 - Math.abs(y);
      const d = Math.min(u, v, u + v - 6);
      if (d < 0) continue;
      if (d <= 1) stamp(cx + x, cy + y, 228, level - .13, 148);
      else if (v >= 9 && v < 15) stamp(cx + x, cy + y, 202, level - .28, 139);
      else if (v >= 5 && u >= 10) stamp(cx + x, cy + y, 164, level - .61, 159);
      else stamp(cx + x, cy + y, 48, level - 1.8, 235);
    }
    for (const sign of [-1, 1]) catchHead(cx, cy + 44 * sign, level);
  }

  function shield(x0, y0, w, h) {
    const service = w === trunkWidth;
    const replaced = !service && rand() < .08;
    const level = .5 + rand() * .38;
    const value = (replaced ? 147 : service ? 172 : 194) + rand() * 46;
    const roughness = (replaced ? 211 : 175) + rand() * 40;
    for (let y = 0; y < h; y++) {
      const left = key(x0, y0 + y), right = w + key(x0 + w, y0 + y);
      const v = Math.min(y, h - 1 - y);
      for (let x = left; x < right; x++) {
        const u = Math.min(x - left, right - 1 - x);
        const d = Math.min(u, v, u + v - 4);
        // Dark gasket below a stepped bevel. A narrow polished lip catches
        // the light above the dust and heat staining around the fasteners.
        if (d <= 0) stamp(x0 + x, y0 + y, 49, -.6, 245);
        else if (d === 1) stamp(x0 + x, y0 + y, 152, level * .24, 191);
        else if (d === 2) stamp(x0 + x, y0 + y, 227, level * .82, 140);
        else {
          const stain = Math.max(0, 12 - u) + Math.max(0, 9 - v);
          stamp(x0 + x, y0 + y, value - stain * 3, level, roughness + stain);
        }
      }
    }
    if (service) {
      trunkCover(x0, y0, h, level);
    } else if (replaced) {
      for (const x of [17, w - 18]) for (const y of [9, h - 10]) catchHead(x0 + x, y0 + y, level);
    } else if (w === 64 && h >= 192) {
      tieDown(x0 + w / 2, y0 + h / 2, level);
    } else if (w >= 96 && h >= 112 && rand() < .28) {
      const width = w >= 128 ? 84 : 52;
      const height = h >= 160 ? 66 : 42;
      const x = rand() < .5 ? 18 : w - width - 18;
      cover(x0 + x, y0 + h - height - 13, width, height, rand() < .5, level);
    }
  }

  // Lay out staggered courses on a 0.625 m longitudinal grid.
  // Wrap partial tiles so their seals also line up across the map boundary.
  if (sheet) {
    paint.fill(213);
    rough.fill(191);
  }
  const draw = hyperion || acheron ? shield : plate;
  const minRows = acheron ? 12 : hyperion ? 4 : 6;
  const variants = acheron ? 14 : hyperion ? 10 : 6;
  let start = 0;
  for (const width of courses) {
    let y = 16 * Math.floor(rand() * 8);
    for (let remaining = size; remaining > 0;) {
      let height = 16 * (minRows + Math.floor(rand() * variants));
      if (remaining - height < 80) height = remaining;
      draw(start, y, width, height);
      y += height;
      remaining -= height;
    }
    start += width;
  }

  // Periodic value noise gives the metal both broad heat stains and fine
  // abrasion. Keep every octave continuous across both repeat boundaries.
  function noise(dx, dy, amount) {
    const n = size / dx, m = size / dy;
    const field = Float32Array.from({length:n * m}, () => (rand() - .5) * amount);
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / dy), next = (row + 1) % m;
      const v = y % dy / dy;
      for (let x = 0; x < size; x++) {
        const a = Math.floor(x / dx), b = (a + 1) % n, u = x % dx / dx;
        const top = (1-u) * field[row*n+a] + u * field[row*n+b];
        const low = (1-u) * field[next*n+a] + u * field[next*n+b];
        const grit = top * (1-v) + low * v;
        paint[y*size+x] += grit;
        rough[y*size+x] -= grit * .74;
      }
    }
  }
  noise(64, 64, 21);
  noise(16, 16, 15);
  noise(4, 8, 17);
  if (hyperion) noise(8, 128, 19);
  noise(1, 32, hyperion ? 9 : 13);
  if (acheron || sheet) {
    // Fine longitudinal brushing under broad streaks of heat discoloration.
    noise(16, 256, sheet ? 26 : 13);
    noise(2, 128, 11);
    noise(1, 4, 9);
  }

  const colour = new Uint8Array(area * 4);
  const normal = new Uint8Array(area * 4);
  const finish = new Uint8Array(area * 4);
  // A unit of relief is 45 mm. Each central difference spans two texels.
  const slope = .045 * size / 2;
  const grain = hyperion ? .72 : 1;
  const byte = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < area; i++) {
    const x = i % size, y = Math.floor(i / size);
    const du = relief[at(x-1,y)] - relief[at(x+1,y)];
    const dv = relief[at(x,y-1)] - relief[at(x,y+1)];
    const grit = (rand() - .5) * grain;
    // Polish exposed ridges, leaving the recessed gasket dark and matte.
    const wear = Math.max(0, relief[i]) * (Math.abs(du) + Math.abs(dv)) * rand();
    const c = byte(paint[i] + grit * 19 + wear * 62);
    const r = Math.max(102, byte(rough[i] - wear * 85 - grit * 12));
    const nx = du * slope / spanU + grit * (sheet ? .14 : .085);
    const ny = dv * slope / spanV + (rand() - .5) * .065 * grain;
    const k = 127.5 / Math.hypot(nx, ny, 1);
    const j = i * 4;
    colour[j] = colour[j+1] = colour[j+2] = c;
    if (sheet) {
      const tint = (rough[i] - 191) * .22;
      colour[j] = byte(c + tint);
      colour[j+2] = byte(c - tint);
    }
    normal[j] = byte(127.5 + nx*k);
    normal[j+1] = byte(127.5 + ny*k);
    normal[j+2] = byte(127.5 + k);
    finish[j] = 255;
    finish[j+1] = r;
    finish[j+2] = byte(255 - (r - 124) * .49);
    colour[j+3] = normal[j+3] = finish[j+3] = 255;
  }
  return {colour, normal, finish, size};
}

// Use the projection of each flat triangle, including its normal's sign.
// In particular, a UV chart never changes axes halfway across a chamfer.
export function plateUV(geometry, width = spanU, height = spanV) {
  const p = geometry.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    const n = b.fromBufferAttribute(p, i+1).sub(a).cross(c.fromBufferAttribute(p, i+2).sub(a));
    const end = Math.abs(n.z) > Math.max(Math.abs(n.x), Math.abs(n.y));
    // Keep rounded vertices on the 45° nacelle faces in a single UV chart.
    const side = Math.abs(n.x) > Math.abs(n.y) * (width === spanU ? 1.001 : 1);
    const flip = Math.sign(end ? n.z : side ? n.x : -n.y);
    for (let j = i; j < i + 3; j++) {
      const u = !end && side ? p.getY(j) : p.getX(j);
      uv.setXY(j, flip * u / width, (end ? p.getY(j) : p.getZ(j)) / height);
    }
  }
  geometry.setAttribute('uv', uv);
}

export function hyperionTextures() {
  return surfaceTextures(plateMaps());
}

// Resolve plating once per hull, both in the yard and after GLB loading.
// Pavonis wears Hyperion's pattern, without its catches.
export function precursorTextures(ship) {
  const acheron = ship === 'ascraeus';
  const hull = acheron ? surfaceTextures(plateMaps('acheron', { catches: false }))
    : ship === 'pavonis' ? surfaceTextures(plateMaps('hyperion', { catches: false })) : surfaceTextures();
  const sheet = acheron && surfaceTextures(plateMaps('nacelle'));
  return material => sheet && material.userData.casing ? sheet : hull;
}

// Precursor models use the original straight courses. Keep their default
// finish separate from the maps baked into Hyperion's GLB.
export function surfaceTextures({colour, normal, finish, size} = plateMaps('precursor')) {
  function texture(data) {
    const t = new T.DataTexture(data, size, size);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  const map = texture(colour), metalnessMap = texture(finish);
  map.colorSpace = T.SRGBColorSpace;
  return {map, normalMap:texture(normal), roughnessMap:metalnessMap, metalnessMap};
}
