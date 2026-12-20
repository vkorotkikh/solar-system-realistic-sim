import * as T from 'three';
import { fracture } from './fracture.mjs';

// Game values in model metres. Kinetic strikes concentrate the folds, blasts split a wider area.
const profiles = {
  kinetic: { radius: 6, depth: 3.2, lip: .38, hole: 2.8, wear: 2 },
  blast: { radius: 12, depth: 2.1, lip: .72, hole: 6.5, wear: 3 },
};
const lightPanels = new Set([
  'fore-covers', 'recovery-skins', 'neck-grilles', 'flank-grilles', 'pod-grilles', 'radiators', 'pod-radiators',
]);
const { smoothstep } = T.MathUtils;
const maxSplits = 32000; // Per original mesh copy over the whole session.

function dent(source, local, impact, budget) {
  const { site, profile, stage, tears } = impact;
  const center = site.point.clone().applyMatrix4(local);
  const axis = site.normal.clone().transformDirection(local);
  const u = site.tangent.clone().transformDirection(local);
  const v = axis.clone().cross(u);
  const cut = stage === 'breached';
  const { radius, depth, lip } = profile;
  const { position, normal, uv, color } = source.attributes;
  const points = [], faces = [];
  const tri = new T.Triangle(), closest = new T.Vector3();
  const reachSq = radius ** 2;
  const refineSq = cut ? Math.max(reachSq, profile.hole ** 2 + 36) : reachSq;
  if (!source.boundingBox) source.computeBoundingBox();
  if (source.boundingBox.distanceToPoint(center) ** 2 > refineSq) return;
  // An already tessellated dent needs fewer splits on subsequent passes.
  const spacingSq = ((site.hits ? .23 : .135) * radius) ** 2;
  for (let i = 0; i < position.count; ++i) {
    points.push({
      p: new T.Vector3().fromBufferAttribute(position, i),
      n: normal && new T.Vector3().fromBufferAttribute(normal, i),
      uv: uv && new T.Vector2().fromBufferAttribute(uv, i),
      tint: color ? new T.Color().fromBufferAttribute(color, i) : new T.Color(),
    });
  }

  // A long plate may have no vertices near the strike. Bisect the longest
  // edge in the affected region, using the same spacing on both sides of seams.
  function refine(i, j, k) {
    const a = points[i].p, b = points[j].p, c = points[k].p;
    const ab = a.distanceToSquared(b), bc = b.distanceToSquared(c), ca = c.distanceToSquared(a);
    const longest = Math.max(ab, bc, ca);
    if (budget <= 0 || longest <= spacingSq ||
        tri.set(a, b, c).closestPointToPoint(center, closest).distanceToSquared(center) > refineSq) {
      faces.push(i, j, k);
      return;
    }
    if (longest === bc) [i, j, k] = [j, k, i];
    else if (longest === ca) [i, j, k] = [k, i, j];
    const u = points[i], v = points[j];
    const m = points.length;
    points.push({
      p: u.p.clone().lerp(v.p, .5),
      n: u.n?.clone().lerp(v.n, .5).normalize(),
      uv: u.uv?.clone().lerp(v.uv, .5),
      tint: u.tint.clone().lerp(v.tint, .5),
    });
    budget--;
    refine(i, m, k);
    refine(m, j, k);
  }
  const indices = source.index?.array;
  for (let i = 0; i < (indices?.length ?? position.count); i += 3) {
    if (indices) refine(indices[i], indices[i+1], indices[i+2]);
    else refine(i, i+1, i+2);
  }

  let peak = 0;
  const offset = new T.Vector3(), glow = [];
  const colors = new T.Float32BufferAttribute(points.length * 3, 3);
  const tex = uv && new T.Float32BufferAttribute(points.length * 2, 2);
  points.forEach((vertex, i) => {
    const { p, tint, uv } = vertex;
    if (tex) tex.setXY(i, uv.x, uv.y);
    offset.subVectors(p, center);
    const axial = axis.dot(offset);
    const r = offset.addScaledVector(axis, -axial).length() / radius;
    const distance = p.distanceToSquared(center) / reachSq;
    if (r < 1 && Math.abs(axial) < 6) {
      const theta = Math.atan2(offset.dot(v), offset.dot(u));
      const fold = Math.sin(4 * theta + .56 * Math.sin(theta * 3 + 19 * r) + .36 * Math.sin(38 * r));
      const buckle = smoothstep(r, .13, .32) * (1 - smoothstep(r, .44, .7));
      const rim = 1 - smoothstep(Math.abs(r - lip), 0, .14);
      const bowl = 1 - smoothstep(r, .08, lip + .06);
      // The second blow adds little depth. The skin tears along the folds
      // instead of repeatedly sinking through the rest of the ship.
      const weight = (1 - smoothstep(Math.abs(axial), 1, 6)) * (1 - smoothstep(distance, .8, 1));
      const crush = site.hits ? .26 : 1;
      const tooth = 1 + .13 * Math.sin(theta * 5) + .09 * Math.cos(theta * 9);
      const edge = r * radius - profile.hole * tooth;
      const bend = cut ? (1 - smoothstep(Math.abs(edge), 0, radius * .21)) * (1.15 + 1.6 * fold) :
        .45 * rim + .55 * buckle * fold * (1 - bowl);
      const shift = weight * ((cut ? 0 : depth * bowl * crush) - bend);
      peak = Math.max(peak, shift);
      p.addScaledVector(axis, -shift);
      const soot = weight * (1 - smoothstep(r, lip * .6, 1));
      tint.r *= 1 - .97 * soot;
      tint.g *= 1 - .98 * soot;
      tint.b *= 1 - .985 * soot;
      const heat = cut ? 1 - smoothstep(Math.abs(edge), 0, radius * .18) : rim;
      if (heat > 0) glow.push({ i, heat: heat * weight, r: tint.r, g: tint.g });
      vertex.r = r;
      vertex.fold = fold;
      if (cut) {
        vertex.distance = edge;
        vertex.key = [p.x, p.y, p.z].map(x => Math.round(x * 1000)).join(',');
      }
    } else if (cut) vertex.distance = Infinity;
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  });
  if (!cut && !peak) return;
  const removed = tears ? tears.split(points, faces, local.clone().invert(), axis) : 0;
  if (cut && !removed) return;
  const geometry = new T.BufferGeometry().setFromPoints(points.map(v => v.p));
  geometry.setIndex(faces);
  geometry.setAttribute('color', colors);
  if (tex) geometry.setAttribute('uv', tex);
  geometry.computeVertexNormals();
  // Preserve the original smooth/creased shading away from the dent.
  if (normal) points.forEach(({ p, n }, i) => {
    if (p.distanceToSquared(center) > reachSq) geometry.attributes.normal.setXYZ(i, n.x, n.y, n.z);
  });
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry, peak, glow, budget, removed };
}

function cool({ geometry, glow }, heat) {
  const color = geometry.attributes.color;
  for (const v of glow) {
    const t = v.heat * heat;
    color.setXY(v.i, v.r + 22 * t, v.g + 4 * t);
  }
  color.needsUpdate = true;
}

function clearLining(site) {
  if (!site.lining) return;
  site.lining.removeFromParent();
  site.lining.geometry.dispose();
  site.lining.material.dispose();
}

function findSite(sites, point, normal) {
  let best, nearest = Infinity;
  for (const site of sites) {
    const delta = point.clone().sub(site.point);
    const axial = delta.dot(site.normal);
    if (Math.abs(axial) > 6.1 || normal.dot(site.normal) < 0) continue;
    const r = delta.addScaledVector(site.normal, -axial).length();
    if (r < site.hole && r < nearest) {
      best = site;
      nearest = r;
    }
  }
  return best;
}

export function damageModel(hull) {
  const affected = new Map(), sites = [];
  function strike(point, normal, kind, key) {
    const profile = profiles[kind];
    const site = findSite(sites, point, normal) ?? {
      point: point.clone(), normal: normal.clone(), hits: 0, wear: 0,
      tangent: (Math.abs(normal.x) < .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1)).cross(normal).normalize(),
    };
    const hits = site.hits + 1;
    const origin = { point: site.point.clone(), normal: site.normal.clone() };
    if (site.diameter) {
      site.hits++;
      return { ...origin, parts: 0, depth: 0, stage: 'open', hits, diameter: site.diameter, removed: 0 };
    }
    const wear = lightPanels.has(key) ? 5 : site.wear + profile.wear;
    const stage = wear >= 5 ? 'breached' : wear >= 3 ? 'cracked' : 'buckled';
    const tears = stage === 'buckled' ? null : fracture(site, profile, stage);
    const impact = { site, profile, stage, tears };
    let parts = 0, depth = 0, removed = 0, color;
    hull.updateWorldMatrix(true, true);
    const body = hull.matrixWorld;

    hull.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.userData.fracture || mesh.isInstancedMesh ||
          Array.isArray(mesh.material) || onBattery(mesh)) return;
      const source = mesh.geometry;
      const local = mesh.matrixWorld.clone().invert().multiply(body);
      const prior = affected.get(mesh);
      // A second strike can arrive while the previous rim is still glowing.
      // Keep that temporary light out of the permanent vertex colours.
      if (prior?.age < 1) cool(prior, 0);
      const patch = dent(source, local, impact, prior?.budget ?? maxSplits);
      if (!patch) {
        if (prior?.age < 1) cool(prior, (1 - prior.age) ** 2);
        return;
      }
      const original = prior?.original ?? { geometry: source, material: mesh.material };
      if (prior) source.dispose();
      else {
        mesh.material = original.material.clone();
        mesh.material.vertexColors = true;
      }
      mesh.geometry = patch.geometry;
      affected.set(mesh, { ...patch, original, age: 0 });
      cool(patch, 1);
      removed += patch.removed;
      if (!color || patch.peak > depth) color = mesh.material.color.clone();
      parts++;
      depth = Math.max(depth, patch.peak);
    });
    if (!parts) return { parts, depth };
    if (!site.hits) sites.push(site);
    clearLining(site);
    const diameter = removed ? profile.hole * 2 : 0;
    Object.assign(site, { hits, wear, hole: profile.hole, diameter, lining: tears?.mesh() });
    if (site.lining) hull.add(site.lining);
    return { ...origin, parts, depth, stage, hits, diameter, removed, color };
  }

  function step(dt) {
    for (const patch of affected.values()) {
      if (patch.age >= 1) continue;
      patch.age = Math.min(1, patch.age + dt / 1.8);
      cool(patch, (1 - patch.age) ** 2);
    }
  }

  function reset() {
    for (const [mesh, patch] of affected) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      Object.assign(mesh, patch.original);
    }
    affected.clear();
    sites.forEach(clearLining);
    sites.length = 0;
  }
  return { strike, step, reset };
}

// Convert the first visible surface contact to the same body frame as strike().
// A rotating mount can occlude the plating behind it but cannot itself be dented.
export function hullContact(hull, ray) {
  hull.updateWorldMatrix(true, true);
  const surfaces = [];
  hull.traverseVisible(mesh => { if (mesh.isMesh) surfaces.push(mesh); });
  const hit = ray.intersectObjects(surfaces, false)[0];
  if (!hit || onBattery(hit.object)) return null;

  const inverse = hull.matrixWorld.clone().invert();
  return {
    key: hit.object.userData.key,
    label: hit.object.userData.label || hit.object.name,
    point: hit.point.applyMatrix4(inverse),
    normal: hit.object.userData.breachNormal?.clone() ??
      hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inverse),
    eye: ray.ray.direction.clone().negate().transformDirection(inverse),
  };
}

function onBattery(node) {
  for (let n = node; n; n = n.parent) {
    if (n.userData.key === 'battery') return true;
  }
  return false;
}
