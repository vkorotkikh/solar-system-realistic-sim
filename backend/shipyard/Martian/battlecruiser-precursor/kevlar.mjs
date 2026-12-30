import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { block, material } from './forms.mjs';
import { pipe, seat } from './machinery.mjs';
import { plateauHalf, raisedZ } from './stations.mjs';

// A soft crown with steep shoulders. Each pocket has its own edge normals
// so the crease survives smoothing. Run the corner diagonals into the fill.
function pocket() {
  const profile = [[-.5,0], [-.34,.75], [0,1], [.34,.75], [.5,0]];
  const vertices = [], indices = [];
  for (const [z, h] of profile) {
    for (const [x, k] of profile) vertices.push(x, h*k, z);
  }
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const a = j*5+i, b = a+1, c = a+5, d = c+1;
      if ((i < 2) === (j < 2)) indices.push(a,c,d, a,d,b);
      else indices.push(a,c,b, b,c,d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const cushion = pocket();

function quilt(root, citadel, lo, hi, aft, fore, rows, columns) {
  const z = raisedZ + (aft+fore)/2;
  const width = citadel.span(1, z)*(hi-lo), length = fore-aft;
  const w = width/rows, l = length/columns;
  for (const side of [-1, 1]) {
    const bed = seat(citadel, root, 1, (lo+hi)/2, z, side);
    // Bury the hems in a continuous backing that clears the transverse ribs.
    block(bed, 'aramid', 0, 1, 0, width, .08, length);
    for (let i = 0; i < rows; i++) {
      const x = (i+.5)*w - width/2;
      for (let j = 0; j < columns; j++) {
        const at = (j+.5)*l - length/2;
        const pad = new Mesh(cushion, material('aramid'));
        pad.position.set(x, 1.03, at);
        pad.scale.set(w, Math.min(.39, w*.25), l);
        bed.add(pad);
        if (i%2 && !(j%2)) {
          const hem = x-w/2;
          pipe(bed, 'stitch', [hem,1.06,at-.56], [hem,1.06,at+.56], .058);
        }
      }
    }
  }
}

export function addKevlar(root, citadel) {
  quilt(root, citadel, .018, .966, -11.55, 11.55, 6, 9);
  // Split the end blankets above and below the two point-defense seats.
  const end = plateauHalf-.47;
  for (const [a, b] of [[-end,-12.48], [12.48,end]]) {
    quilt(root, citadel, .018, .085, a, b, 1, 4);
    quilt(root, citadel, .605, .966, a, b, 2, 4);
  }
}
