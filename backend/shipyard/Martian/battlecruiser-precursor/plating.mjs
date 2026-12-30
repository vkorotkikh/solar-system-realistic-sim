import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, Shape } from 'three';
import { material } from './forms.mjs';

// Shared armor language for both hulls: faceted forms, fitted plates and
// painted markings.

const add = (a, b, k = 1) => a.map((n, i) => n + k*b[i]);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const unit = a => a.map(n => n / Math.hypot(...a));

function solid(parent, finish, triangles) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(triangles.flat(2), 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material(finish));
  parent.add(mesh);
  return mesh;
}

function skirt(from, to, open = false) {
  return from.flatMap((a, i) => {
    if (open && i === from.length-1) return [];
    const j = (i+1) % from.length;
    return [[a, from[j], to[j]], [a, to[j], to[i]]];
  });
}

const fan = ring => ring.slice(2).map((point, i) => [ring[0], ring[i+1], point]);

// Straight member of rectangular section, `w` across and `h` deep.
export function beam(parent, finish, a, b, w, h = w, up = [0, 1, 0]) {
  const d = unit(add(b, a, -1));
  const u = unit(cross(up, d)), v = cross(d, u);
  const ring = p => [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) => add(add(p, u, i*w/2), v, j*h/2));
  prism(parent, finish, [ring(a), ring(b)]);
}

// Convex rings with matching corners, CCW from the bow and ordered aft to fore.
export function prism(parent, finish, rings, openBase = false) {
  const triangles = [...fan([...rings[0]].reverse()), ...fan(rings.at(-1))];
  for (let i = 1; i < rings.length; i++) triangles.push(...skirt(rings[i-1], rings[i], openBase));
  return solid(parent, finish, triangles);
}

// A frame follows the outside of the hull without capping the decks inside.
export function collar(parent, finish, section, z, length, rise) {
  const ring = (at, r) => section.map(([x,y]) => [x + Math.sign(x)*r, y + Math.sign(y)*r, at]);
  const aft = z-length/2, fore = z+length/2;
  const a = ring(aft, rise), b = ring(fore, rise);
  return solid(parent, finish, [
    ...skirt(ring(aft, 0), a), ...skirt(a, b), ...skirt(b, ring(fore, 0)),
  ]);
}

// A bevelled plate standing `depth` proud of a convex outline.
export function slab(parent, finish, outline, out, depth, bevel = .28, sink = .4) {
  let normal = [0, 0, 0];
  outline.forEach((a, i) => { normal = add(normal, cross(a, outline[(i+1) % outline.length])); });
  let ring = outline;
  if (dot(normal, out) < 0) {
    ring = [...outline].reverse();
    normal = normal.map(n => -n);
  }
  normal = unit(normal);
  const inner = ring.map((point, i) => {
    const before = unit(add(point, ring.at(i-1), -1));
    const after = unit(add(ring[(i+1) % ring.length], point, -1));
    const inward = cross(normal, before), next = cross(normal, after);
    const miter = unit(add(inward, next));
    return add(add(point, miter, bevel / Math.max(.35, dot(miter, inward))), normal, depth);
  });
  const foot = ring.map(point => add(point, normal, -sink));
  const lip = ring.map(point => add(point, normal, Math.max(.05, depth-bevel)));
  return solid(parent, finish, [...fan([...foot].reverse()), ...skirt(foot, lip), ...skirt(lip, inner), ...fan(inner)]);
}

// A hull symmetric about x = 0. Each station lists the starboard outline from
// keel to crown. Faces are numbered in that order; the last one is the crown.
export function form(stations) {
  const sample = z => {
    let i = 1;
    while (i < stations.length-1 && stations[i][0] < z) i++;
    const [z0, a] = stations[i-1], [z1, b] = stations[i];
    const t = (z-z0) / (z1-z0);
    return a.map(([x, y], k) => [x + (b[k][0]-x)*t, y + (b[k][1]-y)*t]);
  };
  const edge = (face, z) => {
    const half = sample(z);
    const a = half[face], b = half[face+1] ?? [-a[0], a[1]];
    const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
    return { a, b, length, normal: [(b[1]-a[1])/length, (a[0]-b[0])/length, 0] };
  };
  const at = (face, u, z, rise = 0) => {
    const { a, b, normal } = edge(face, z);
    return [a[0] + (b[0]-a[0])*u + normal[0]*rise, a[1] + (b[1]-a[1])*u + normal[1]*rise, z];
  };
  return {
    at, sample, normal: (face, z) => edge(face, z).normal, span: (face, z) => edge(face, z).length,
    // Tapering faces twist, so split long runs to keep plates seated on them.
    draw(parent, finish, { saddle = false } = {}) {
      const cuts = stations.flatMap(([z], i) => {
        const back = i ? stations[i-1][0] : z, steps = Math.max(1, Math.round((z-back)/12));
        return Array.from({ length: steps }, (_, k) => back + (k+1)*(z-back)/steps);
      });
      const rings = cuts.map(z => {
        const half = sample(z);
        // Acheron's casemates sit on the pressure hull. End the walls just
        // inside its chamfer and let the hull itself close the bottom.
        if (saddle && z >= 210) half[0][1] = Math.min(24.3, 44 - half[0][0]);
        const right = half.map(([x, y]) => [x, y, z]);
        return [...right, ...right.slice().reverse().map(([x, y]) => [-x, y, z])];
      });
      return prism(parent, finish, rings, saddle);
    },
    // Fit a plate to a face, with its twin on the opposite side.
    plate(parent, finish, face, outline, depth, bevel, sides = [-1, 1], sink) {
      const z = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
      const normal = edge(face, z).normal;
      for (const s of sides) {
        slab(parent, finish, outline.map(p => {
          const [x, y, d] = at(face, ...p);
          return [s*x, y, d];
        }), [s*normal[0], normal[1], 0], depth, bevel, sink);
      }
    },
  };
}

// Stencil outlines on a 7 by 10 grid. Narrow bridges support the counters.
export const glyphs = {
  0: '0,1.4 0,8.6 1.4,10 3.3,10 3.3,8.5 2,8.5 1.5,8 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|7,1.4 7,8.6 5.6,10 3.7,10 3.7,8.5 5,8.5 5.5,8 5.5,2 5,1.5 3.7,1.5 3.7,0 5.6,0',
  1: '2.6,0 4.2,0 4.2,10 3,10 1.2,8.2 1.2,7 2.6,7.6',
  2: '0,8.4 1.4,10 5.6,10 7,8.6 7,5.8 5.5,4.6 5.5,8 5,8.5 2,8.5 1.5,8 1.5,7 0,7|0,0 7,0 7,1.5 2.2,1.5 6.4,4.7 5,5.4 0,1.6',
  A: '0,0 2.6,10 3.3,10 3.3,7.3 1.5,0|3.7,10 4.4,10 7,0 5.5,0 3.7,7.3|2.5,2.7 4.5,2.7 4.2,4 2.8,4',
  C: '0,1.4 0,8.6 1.4,10 3.3,10 3.3,8.5 2,8.5 1.5,8 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|3.7,10 5.6,10 7,8.6 7,7 5.5,7 5.5,8 5,8.5 3.7,8.5|3.7,0 5.6,0 7,1.4 7,3 5.5,3 5.5,2 5,1.5 3.7,1.5',
  E: '0,0 1.5,0 1.5,10 0,10|1.9,10 6,10 7,9 7,8.5 1.9,8.5|1.9,5.75 6,5.75 6,4.25 1.9,4.25|1.9,1.5 7,1.5 7,1 6,0 1.9,0',
  H: '0,0 1.5,0 1.5,10 0,10|1.9,4.25 5.1,4.25 5.1,5.75 1.9,5.75|5.5,0 7,0 7,10 5.5,10',
  I: '2,0 5,0 5,1.4 4.25,1.4 4.25,8.6 5,8.6 5,10 2,10 2,8.6 2.75,8.6 2.75,1.4 2,1.4',
  N: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.1,3.7 5.1,0 1.9,6.3|5.5,0 7,0 7,10 5.5,10',
  O: '0,1.4 0,8.6 1.4,10 3.3,10 3.3,8.5 2,8.5 1.5,8 1.5,2 2,1.5 3.3,1.5 3.3,0 1.4,0|7,1.4 7,8.6 5.6,10 3.7,10 3.7,8.5 5,8.5 5.5,8 5.5,2 5,1.5 3.7,1.5 3.7,0 5.6,0',
  P: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.6,10 7,8.6 7,5.5 5.6,4.1 1.9,4.1 1.9,5.6 5,5.6 5.5,6.1 5.5,8 5,8.5 1.9,8.5',
  R: '0,0 1.5,0 1.5,10 0,10|1.9,10 5.6,10 7,8.6 7,5.5 5.6,4.1 1.9,4.1 1.9,5.6 5,5.6 5.5,6.1 5.5,8 5,8.5 1.9,8.5|3,3.7 4.8,3.7 7,0 5.2,0',
  S: '0,9 1,10 6,10 7,9 7,8.5 0,8.5|0,8.1 1.5,8.1 1.5,5.75 5.6,5.75 7,4.35 7,1.9 5.5,1.9 5.5,4.25 1.4,4.25 0,5.65|0,1.5 7,1.5 7,1 6,0 1,0 0,1',
  V: '0,10 1.7,10 3.5,2.3 5.3,10 7,10 4.4,0 2.6,0',
};

// Cut lettering, centered on the group's origin and facing its local +Z.
export function lettering(parent, word, height, pitch = height*.94) {
  const scale = height/10;
  const shapes = [...word].flatMap((letter, i) => glyphs[letter].split('|').map(outline => {
    const left = (i - (word.length-1)/2)*pitch - 3.5*scale;
    const shape = new Shape();
    outline.split(' ').forEach((point, j) => {
      const [x, y] = point.split(',').map(n => Number(n)*scale);
      if (j) shape.lineTo(left+x, y-height/2);
      else shape.moveTo(left+x, y-height/2);
    });
    shape.closePath();
    return shape;
  }));
  const mesh = new Mesh(new ExtrudeGeometry(shapes, { depth: .065, bevelEnabled: false }), material('cream'));
  parent.add(mesh);
  return mesh;
}

// The fleet insignia, 12 units tall and facing local +Z. On a flank it
// sits inside an orbit with the two moons.
export function insignia(parent, depth = .25, orbit = false) {
  const badge = new Group();
  const arc = (from, to) => {
    const points = (r, a, b) => Array.from({ length: 13 }, (_, i) => {
      const angle = (a + (b-a)*i/12) * Math.PI/180;
      return [r*Math.cos(angle), r*Math.sin(angle) - .4];
    });
    return [...points(9.1, from, to), ...points(8.2, to, from)];
  };
  const moon = angle => Array.from({ length: 8 }, (_, i) => {
    const a = angle*Math.PI/180, b = i*Math.PI/4;
    return [8.65*Math.cos(a) + 1.05*Math.cos(b), 8.65*Math.sin(a) - .4 + 1.05*Math.sin(b)];
  });
  const rings = orbit ? [arc(47, 204), arc(228, 383), moon(35), moon(216)] : [];
  for (const [finish, outline] of [
    ...rings.map(outline => ['cream', outline]),
    ['oxide', [[0, 6], [5.8, -3.9], [0, -.4], [-5.8, -3.9]]],
    ['cream', [[0, -1.8], [5.2, -5], [0, -3.6], [-5.2, -5]]],
    ['edge', [[0, -4.7], [2.9, -5.9], [-2.9, -5.9]]],
  ]) {
    const shape = new Shape();
    outline.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
    shape.closePath();
    badge.add(new Mesh(new ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material(finish)));
  }
  parent.add(badge);
  return badge;
}

// Lay a badge or number on a sloping flank of both sides, upright from the
// beam. `tilt` follows the raised trailing edge of the plate underneath.
export function mark(parent, hull, face, u, z, rise, tilt, draw) {
  const along = add(hull.at(face, u, z+1), hull.at(face, u, z-1), -1);
  const across = add(hull.at(face, u+.1, z), hull.at(face, u-.1, z), -1);
  const [nx, ny, nz] = unit(cross(across, along));
  const [px, py, pz] = add(hull.at(face, u, z), [nx, ny, nz], rise);
  for (const s of [-1, 1]) {
    const flat = new Group();
    flat.position.set(s*px, py, pz);
    flat.rotation.set(-Math.asin(ny), s*(Math.atan2(nx, nz) + tilt), 0, 'YXZ');
    parent.add(flat);
    draw(flat);
  }
}
