import {
  BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, Triangle, Vector3,
} from 'three';

// A skiff alone has 28k triangles. Probe across the entire cut, then fetch
// neighbouring faces at full resolution only around the winning seeds.
const maxProbes = 2048, neighbours = 32, maxFaces = 10;

function materialAt({ mesh, geometry }, face) {
  if (!Array.isArray(mesh.material)) return mesh.material;
  const group = geometry.groups.find(g => face*3 >= g.start && face*3 < g.start + g.count);
  return mesh.material[group?.materialIndex];
}

function corners({ index }, face) {
  const i = face*3;
  return index ? [index.getX(i),index.getX(i+1),index.getX(i+2)] : [i,i+1,i+2];
}

function triangleAt({ geometry, matrix }, face, triangle = new Triangle()) {
  triangle.setFromAttributeAndIndices(geometry.attributes.position, ...corners(geometry, face));
  triangle.a.applyMatrix4(matrix);
  triangle.b.applyMatrix4(matrix);
  triangle.c.applyMatrix4(matrix);
  return triangle;
}

// The GLB batches unrelated fittings by paint and splits vertices at hard
// edges. Compare positions so a panel can wrap around a crease or UV seam.
function shareEdge(a, b) {
  const has = p => p.equals(b.a) || p.equals(b.b) || p.equals(b.c);
  return has(a.a) ? has(a.b) || has(a.c) : has(a.b) && has(a.c);
}

function patch({ binding, offset, material, used }, count) {
  const { faces } = binding;
  const seed = triangleAt(binding, faces[offset]);
  const selected = [{ face:faces[offset], triangle:seed }];
  used.add(faces[offset]);
  if (count === 1) return selected;

  // Cuts preserve source order, so the same fitting's triangles usually
  // fall within a short window. Only shared edges may extend the patch.
  const origin = seed.getMidpoint(new Vector3()), midpoint = new Vector3();
  const nearby = [];
  for (let i = Math.max(0, offset-neighbours); i <= offset+neighbours && i < faces.length; ++i) {
    const face = faces[i];
    if (used.has(face) || materialAt(binding,face) !== material) continue;
    const triangle = triangleAt(binding,face);
    if (triangle.getArea() > 0) {
      nearby.push({ face, triangle, distance:triangle.getMidpoint(midpoint).distanceToSquared(origin) });
    }
  }
  nearby.sort((a,b) => a.distance-b.distance);
  while (selected.length < count) {
    const next = nearby.findIndex(n => selected.some(s => shareEdge(s.triangle,n.triangle)));
    if (next < 0) break;
    used.add(nearby[next].face);
    selected.push(nearby.splice(next,1)[0]);
  }
  return selected;
}

function piece({ binding, material }, selected) {
  const { geometry:source, matrix } = binding;
  const center = new Vector3(), midpoint = new Vector3(), vertices = [];
  const mirrored = matrix.determinant() < 0;
  let area = 0;
  for (const {face,triangle} of selected) {
    const weight = triangle.getArea();
    center.addScaledVector(triangle.getMidpoint(midpoint), weight);
    area += weight;
    const [a,b,c] = corners(source,face);
    vertices.push(a, mirrored ? c : b, mirrored ? b : c);
  }
  center.divideScalar(area);

  // Open sheets should stay visible while tumbling. Give one-sided paint
  // its own reverse faces without changing any shared material or buffer.
  const front = vertices.length;
  if (material.side !== DoubleSide) {
    for (let i=0; i<front; i+=3) vertices.push(vertices[i],vertices[i+2],vertices[i+1]);
  }
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const size = attribute.itemSize;
    const data = new Float32Array(vertices.length * size);
    for (let i=0; i<vertices.length; ++i) {
      const back = i >= front;
      const flipNormal = name === 'normal' && back;
      const flipHandedness = name === 'tangent' && back !== mirrored;
      for (let k=0; k<size; ++k) {
        const flip = flipNormal || (flipHandedness && k === 3);
        data[i*size+k] = attribute.getComponent(vertices[i],k) * (flip ? -1 : 1);
      }
    }
    geometry.setAttribute(name,new BufferAttribute(data,size));
  }
  geometry.applyMatrix4(new Matrix4().makeTranslation(-center.x,-center.y,-center.z).multiply(matrix));
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const mesh = new Mesh(geometry,material);
  mesh.position.copy(center);
  return mesh;
}

export function tornPieces(removed, limit, random) {
  const total = removed.reduce((sum,b) => sum+b.faces.length, 0);
  limit = Math.floor(limit);
  if (!total || !(limit > 0)) return [];
  const stride = Math.ceil(total/maxProbes);
  const candidates = [], probe = new Triangle();
  let offset = Math.floor(random()*stride);
  for (const binding of removed) {
    const used = new Set();
    for (; offset < binding.faces.length; offset += stride) {
      const face = binding.faces[offset];
      const material = materialAt(binding,face);
      if (!material?.visible || material.opacity === 0) continue;
      const area = triangleAt(binding,face,probe).getArea();
      if (area > 0) candidates.push({ binding, offset, material, used, score:area*(.5+random()) });
    }
    offset -= binding.faces.length;
  }
  candidates.sort((a,b) => b.score-a.score);
  const pieces = [];
  const size = Math.min(maxFaces, Math.ceil(total/limit));
  for (const seed of candidates) {
    if (seed.used.has(seed.binding.faces[seed.offset])) continue;
    const count = Math.ceil(size*(.4+.6*random()));
    pieces.push(piece(seed,patch(seed,count)));
    if (pieces.length === limit) break;
  }
  return pieces;
}
