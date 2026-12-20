import * as T from 'three';

// Build one set of torn edges per site, in ship coordinates. An edge that
// occurs twice lies inside the cut, even if the faces had separate UVs.
export function fracture(site, profile, stage) {
  const { point, normal } = site;
  const { radius } = profile;
  const positions = [], colors = [];
  const root = point.clone().addScaledVector(normal, -6);
  const black = new T.Color(0x020203), charcoal = new T.Color(0x302c26);
  const scratch = new T.Color(0x9b7e6b);
  const steel = new T.Color(0x93969e), oxide = new T.Color(0x563931);
  const cut = stage === 'breached';
  function triangle(a, b, c, ca, cb = ca, cc = ca) {
    positions.push(...a, ...b, ...c);
    colors.push(...ca, ...cb, ...cc);
  }
  function band(a, b, c, d, top, base) {
    triangle(a, b, c, top, top, base);
    triangle(b, d, c, top, base, base);
  }

  // Interpolate the zero crossings of the fold on each triangle. This keeps
  // the split on the buckled surface even over ridges and bevels.
  function fissure(a, b, c, toBody) {
    function edge(u, v) {
      const t = u.fold / (u.fold - v.fold);
      const p = u.p.clone().lerp(v.p, t).applyMatrix4(toBody).addScaledVector(normal, .025);
      const w = radius * .026 * (1 - T.MathUtils.smoothstep(T.MathUtils.lerp(u.r, v.r, t), .24, .96));
      const side = p.clone().sub(point).cross(normal).setLength(w);
      return [p.clone().sub(side), p.clone().add(side), p.addScaledVector(side, 1.58).addScaledVector(normal, .085)];
    }
    const [u, v, lip] = edge(a, b), [s, t, rim] = edge(a, c);
    band(u, s, v, t, black, black);
    band(v, t, lip, rim, oxide, scratch);
  }

  function wall(a, b) {
    // A bright, sheared cross-section gives way to charred metal and then
    // shadow. The recessed lining can be picked through the missing faces.
    function bevel(p) {
      const edge = p.clone().lerp(point, .055).addScaledVector(normal, -.24);
      const back = p.clone().lerp(point, .12).addScaledVector(normal, -1.1);
      const end = p.clone().lerp(point, .18);
      end.addScaledVector(normal, root.dot(normal) - end.dot(normal));
      return [edge, back, end];
    }
    const [u, v, w] = bevel(a), [s, t, x] = bevel(b);
    band(a, b, u, s, steel, oxide);
    band(u, s, v, t, charcoal, black);
    band(v, t, w, x, black, black);
    triangle(w, x, root, black);
  }

  function split(points, faces, toBody, axis) {
    const ab = new T.Vector3(), ac = new T.Vector3();
    const edges = new Map();
    function toggle(a, b) {
      const key = a.key < b.key ? a.key + '/' + b.key : b.key + '/' + a.key;
      if (!edges.delete(key)) edges.set(key, [a, b]);
    }
    let end = 0;
    for (let i = 0; i < faces.length; i += 3) {
      const a = points[faces[i]], b = points[faces[i+1]], c = points[faces[i+2]];
      if (cut && a.distance + b.distance + c.distance < 0) {
        toggle(a, b);
        toggle(b, c);
        toggle(c, a);
        continue;
      }
      faces[end++] = faces[i];
      faces[end++] = faces[i+1];
      faces[end++] = faces[i+2];
      if (!(a.r < .96 && b.r < .96 && c.r < .96) || a.r + b.r + c.r < .6) continue;
      const x = a.fold > 0, y = b.fold > 0, z = c.fold > 0;
      if (x === y && y === z) continue;
      // Skip the hidden reverse side of the plates when tracing cracks.
      if (ab.subVectors(b.p, a.p).cross(ac.subVectors(c.p, a.p)).dot(axis) <= 0) continue;
      if (y === z) fissure(a, b, c, toBody);
      else if (z === x) fissure(b, c, a, toBody);
      else fissure(c, a, b, toBody);
    }
    const removed = (faces.length - end) / 3;
    faces.length = end;
    for (const [a, b] of edges.values()) {
      wall(a.p.clone().applyMatrix4(toBody), b.p.clone().applyMatrix4(toBody));
    }
    return removed;
  }

  function mesh() {
    if (!positions.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const lining = new T.Mesh(geometry, new T.MeshStandardMaterial({
      vertexColors: true, side: T.DoubleSide, roughness: .79, metalness: 1,
    }));
    lining.name = cut ? 'Open breach' : 'Split plating';
    lining.userData.fracture = true;
    if (cut) lining.userData.breachNormal = normal;
    else lining.raycast = () => {};
    return lining;
  }
  return { split, mesh };
}
