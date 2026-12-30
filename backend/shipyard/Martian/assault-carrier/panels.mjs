import { BoxGeometry, Group, Mesh } from 'three';
import { block, material } from '../battlecruiser-precursor/forms.mjs';

export function station(g,name,x,y,z,yaw=0) {
  const frame = new Group();
  frame.name = name;
  frame.position.set(x,y,z);
  frame.rotation.y = yaw;
  g.add(frame);
  return frame;
}

// Connect two rings of the pressure shell, counterclockwise as seen from the bow.
// Armor strips have real returns at the seams, including on the raked front face.
export function strip(parent, paint, a, b, c, d, depth) {
  const box = new BoxGeometry();
  const p = box.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const start = p.getY(i) < 0;
    const corner = p.getX(i) < 0 ? (start ? a : d) : (start ? b : c);
    const offset = p.getZ(i) > 0 ? 0 : 1;
    p.setXYZ(i, ...corner.map((v, j) => v - offset * depth[j]));
  }
  box.computeVertexNormals();
  parent.add(new Mesh(box, material(paint)));
}

// Skip open faces. For a mirrored ring reverse the winding about the
// same diagonal, so the facets of a twisted taper also mirror exactly.
export function shell(parent, rings, paint, thickness, mirrored = false) {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    for (let j = 0; j < a.length; j++) {
      if (paint[j] == null) continue;
      const k = (j + 1) % a.length;
      const dx = a[k][0] - a[j][0], dy = a[k][1] - a[j][1];
      const t = thickness / Math.hypot(dx, dy);
      if (mirrored) strip(parent, paint[j], a[j], b[j], b[k], a[k], [-dy*t, dx*t, 0]);
      else strip(parent, paint[j], a[j], a[k], b[k], b[j], [dy*t, -dx*t, 0]);
    }
  }
}

// Outboard lettering is made of narrow strips that survive the mesh export.
// The left and right stencils read in the same direction from outside the hull.
const glyphs = {
  S: '81 70 10 01 04 15 75 86 89 7a 1a 09',
  C: '82 80 10 01 09 1a 8a 88', I:'10 70,40 4a,1a 7a',
  R: '0a 00 70 81 84 75 05,45 8a', O: '10 70 81 89 7a 1a 09 01 10',
  M: '0a 00 45 80 8a', N: '0a 00 8a 80',
  1: '03 40 4a,0a 8a',
  3: '00 70 81 84 75 25,75 86 89 7a 0a',
  2: '01 10 70 81 84 06 0a 8a',
};
export function stencil(parent, text, size, x, y, z, side = -1) {
  const face = new Group();
  parent.add(face);
  face.position.set(x,y,z);
  face.rotation.y = side * Math.PI / 2;
  for (let i = 0; i < text.length; i++) {
    for (const stroke of glyphs[text[i]].split(',')) {
      let previous;
      for (const point of stroke.split(' ')) {
        const u = (parseInt(point[0]) - 4 + 12*(i - (text.length-1)/2)) * size / 10;
        const v = (5 - parseInt(point[1],16)) * size / 10;
        if (previous) {
          const [a,b] = previous;
          block(face,'cream',(a+u)/2,(b+v)/2,0,Math.hypot(u-a,v-b) + .06*size,.125*size,.06,Math.atan2(v-b,u-a));
        }
        previous = [u,v];
      }
    }
  }
}
