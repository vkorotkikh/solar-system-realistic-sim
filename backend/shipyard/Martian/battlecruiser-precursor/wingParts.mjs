import { prism, slab } from './plating.mjs';

// Structural members and armor plates shared by the parts of Pavonis's wings.

export const sides = [-1, 1];
export const height = { frame: 12, front: 13.2 };
export const armor = .3;
export const add = (a, b, k = 1) => a.map((n, i) => n + k*b[i]);
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = a => a.map(n => n / Math.hypot(...a));

// Straight member of rectangular section, `w` across and `h` deep.
export function beam(parent, finish, a, b, w, h = w, up = [0, 1, 0]) {
  const d = unit(add(b, a, -1));
  const u = unit(cross(up, d)), v = cross(d, u);
  const ring = p => [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) => add(add(p, u, i*w/2), v, j*h/2));
  prism(parent, finish, [ring(a), ring(b)]);
}

// An I-beam: two flanges on a web, with stiffeners along it.
export function girder(parent, a, b, w, h, up = [0, 1, 0]) {
  const d = unit(add(b, a, -1)), v = cross(d, unit(cross(up, d)));
  for (const s of sides) beam(parent, 'steel', add(a, v, s*(h/2-.17)), add(b, v, s*(h/2-.17)), w, .34, up);
  beam(parent, 'slate', a, b, w*.3, h-.5, up);
  const length = Math.hypot(...add(b, a, -1)), count = Math.floor(length/3.2);
  for (let i = 1; i < count; i++) {
    const p = add(a, d, length*i/count);
    beam(parent, 'steel', add(p, d, -.11), add(p, d, .11), w*.86, h-.5, up);
  }
}

// A solid between two outlines of [x, z] with matching corners, mirrored by `s`.
export function tier(parent, finish, s, y0, low, y1, high = low) {
  const area = low.reduce((sum, [x, z], i) => {
    const [x1, z1] = low[(i+1) % low.length];
    return sum + z*x1 - x*z1;
  }, 0);
  const ring = (outline, y) => {
    const points = outline.map(([x, z]) => [x, s*y, z]);
    return area*s > 0 ? points : points.reverse();
  };
  prism(parent, finish, [ring(low, y0), ring(high, y1)]);
}

export const box = (x0, x1, z0, z1) => [[x0,z0], [x1,z0], [x1,z1], [x0,z1]];

// Armor plate on a four-cornered face, `corners` going round it.
export function plate(parent, finish, corners, out) {
  slab(parent, finish, corners, out, armor, .1, .1);
}
