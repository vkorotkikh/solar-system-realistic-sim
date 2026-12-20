import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { particles } from './effects.mjs';

const ceramic = 0xdad8cf, graphite = 0x2a313d, steel = 0x778597;
const stripe = 0xcf4625, glass = 0x223d56;
const white = new T.Color(0xfff7cb), amber = new T.Color(0xff7324), blue = new T.Color(0x53bdff);
const nose = new T.Vector3(0, 0, -1);

// The camera at the bow sees the -Z end of each target. Give the two
// silhouettes different markings even with their drive plumes hidden.
function hull(kind) {
  const parts = [];
  function add(geometry, paint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const color = new T.Color(paint);
    const values = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) color.toArray(values, i);
    g.setAttribute('color', new T.BufferAttribute(values, 3));
    parts.push(g);
  }
  function section(x, y, start, end, front, aft, paint, height = 1) {
    const shell = new T.CylinderGeometry(front, aft, end-start, 12)
      .rotateX(-Math.PI/2).scale(1, height, 1).translate(x, y, (start+end)/2);
    add(shell, paint);
  }

  if (kind === 'missile') {
    section(0, 0, -5, -4.4, .32, .7, graphite);
    section(0, 0, -4.4, -2, .7, 1.06, ceramic);
    section(0, 0, -2, -1.4, 1.06, 1.06, stripe);
    section(0, 0, -1.4, 2.8, 1.06, 1.06, ceramic);
    section(0, 0, 2.8, 4.4, 1.09, .86, graphite);
    section(0, 0, 4.4, 5, .59, .89, steel);
    for (let i = 0; i < 4; i++) {
      const a = (i + .5) * Math.PI/2;
      add(new T.BoxGeometry(.21, .31, 4.3).translate(1.06, 0, .72).rotateZ(a), graphite);
      add(new T.BoxGeometry(1, .22, 2.3).rotateY(-.24).translate(1.22, 0, 2.93).rotateZ(a), steel);
      add(new T.BoxGeometry(.23, .26, 1.1).rotateY(-.24).translate(1.74, 0, 3.41).rotateZ(a), stripe);
    }
  } else {
    // Shallow central wedge, stepped canopy, swept wing and two drive pods.
    section(0, 0, -11, -9, .95, 1.95, graphite, .68);
    section(0, 0, -9, 1, 1.95, 3.45, ceramic, .68);
    section(0, 0, -8.12, -7.81, 2.11, 2.16, stripe, .68);
    section(0, 0, -7.54, -7.4, 2.2, 2.22, graphite, .68);
    section(0, 0, 1, 8, 3.45, 2.65, graphite, .68);
    section(0, 1.31, -7, -3, .51, 1.89, glass, .88);
    section(0, 1.31, -3, .5, 1.94, 1.45, steel, .89);
    for (const s of [-1, 1]) {
      const x = s * 5.7;
      const wing = new T.Shape([[1,-7],[7,1],[8,6],[2,4]].map(([u,v]) => new T.Vector2(s*u, -v)));
      add(new T.ExtrudeGeometry(wing, {depth:.82, bevelThickness:.15, bevelSize:.12, bevelSegments:1})
        .rotateX(-Math.PI/2).translate(0, -.41, 0), steel);
      section(x, 0, -3.7, -.8, .64, 1.64, stripe);
      section(x, 0, -3.93, -3.7, .35, .61, graphite);
      section(x, 0, -4, -3.93, .24, .27, steel);
      add(new T.BoxGeometry(.4, .45, 5).translate(x+s*1.65, 0, 2.35), graphite);
      for (let i = 0; i < 6; i++) {
        add(new T.BoxGeometry(.09, .36, .25).translate(x+s*1.86, 0, 1.42 + i * .55), steel);
      }
      section(x, 0, -.8, 6.1, 1.64, 1.87, ceramic);
      section(x, 0, 6.1, 8.9, 1.87, 1.42, graphite);
      section(x, 0, 8.9, 11, .95, 1.65, steel);
      for (const z of [1, 1.51, 5.5]) section(x, 0, z, z+.25, 1.72+z*.03, 1.72+z*.03, graphite);
      add(new T.BoxGeometry(.47, 4, 3.7).rotateX(.45).rotateZ(-s*.33)
        .translate(s*3.25, 1.64, 4.6), stripe);
      for (let i = 0; i < 8; i++) {
        add(new T.BoxGeometry(.85, .19, .3).translate(s*1.44, 2.13-i*.05, 1.3+i*.58), steel);
      }
    }
  }
  return mergeGeometries(parts);
}

// Each pool adds another batch only when the drill exceeds its high-water
// mark. An ordinary pass needs two hull draws, one line draw and one glow.
function batch(scene, size) {
  const paint = new T.MeshStandardMaterial({vertexColors:true, flatShading:true, metalness:.37, roughness:.58});
  function target(kind) {
    const mesh = new T.InstancedMesh(hull(kind), paint, size);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = 'Practice ' + kind;
    return mesh;
  }
  const missile = target('missile'), skiff = target('skiff');
  const positions = new T.BufferAttribute(new Float32Array(size * 6), 3).setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(new Float32Array(size * 8), 4);
  for (let i = 0; i < size; i++) {
    colors.setXYZW(2*i, 1, .44, .04, .08);
    colors.setXYZW(2*i+1, 1, .98, .73, 1);
  }
  const trails = new T.LineSegments(new T.BufferGeometry().setAttribute('position', positions).setAttribute('color', colors),
    new T.LineBasicMaterial({
      vertexColors:true, transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending,
    }));
  trails.name = 'PDC tracers';
  const samples = 45;
  // Twin plumes and a nose beacon per skiff, plus up to four sprites per round.
  const glow = particles(size * (2 * (samples + 2) + 1 + 4));
  glow.mesh.name = 'Practice drives and point defence flashes';
  for (const obj of [missile, skiff, trails, glow.mesh]) {
    obj.frustumCulled = false;
    obj.raycast = () => {};
    scene.add(obj);
  }

  const pose = new T.Object3D(), p = new T.Vector3(), direction = new T.Vector3();
  function plume(x, z, tint, length) {
    const pulse = 1 + .07 * Math.sin(pose.position.z * .81);
    p.set(x,0,z).applyMatrix4(pose.matrix);
    glow.add(p, 6 * pulse, tint, 1.2);
    glow.add(p, 2.7, white, 1.6);
    for (let i = 0; i < samples; i++) {
      const f = i / samples;
      p.set(x,0,z + f * length * pulse).applyMatrix4(pose.matrix);
      glow.add(p, 3.5 - f, tint, .4 * (1-f)**2);
    }
  }
  function sync({threats, rounds}, offset) {
    missile.count = skiff.count = 0;
    glow.clear();
    for (let i = offset; i < Math.min(threats.length, offset + size); i++) {
      const t = threats[i];
      if (t.health <= 0) continue;
      const single = t.kind === 'missile';
      const mesh = single ? missile : skiff;
      pose.position.copy(t.position);
      pose.quaternion.setFromUnitVectors(nose, direction.copy(t.velocity).normalize());
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++, pose.matrix);
      p.set(0, 0, single ? -5 : -11).applyMatrix4(pose.matrix);
      glow.add(p, single ? 2.4 : 4, single ? amber : blue, 1.5);
      if (single) plume(0, 5, amber, 29);
      else for (const x of [-5.7, 5.7]) plume(x, 11, blue, 22);
    }
    for (const mesh of [missile, skiff]) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
    let n = 0;
    for (let i = offset; i < Math.min(rounds.length, offset + size); i++) {
      const {position, velocity, age, origin} = rounds[i];
      direction.copy(velocity).normalize();
      p.copy(position).addScaledVector(direction, -Math.min(8, position.distanceTo(origin)));
      positions.setXYZ(n++, p.x, p.y, p.z);
      positions.setXYZ(n++, position.x, position.y, position.z);
      glow.add(position, 1.5, white, 1.2);
      glow.add(position, 3.5, amber, .44);
      if (age < .07) {
        const heat = 1 - age / .07;
        glow.add(origin, 5, amber, 1.8 * heat);
        p.copy(origin).addScaledVector(direction, .54);
        glow.add(p, 2, white, 2 * heat);
      }
    }
    trails.geometry.setDrawRange(0, n);
    trails.visible = n > 0;
    if (n) positions.needsUpdate = true;
    glow.flush();
  }
  return sync;
}

export function defenceDisplay(scene) {
  const batches = [], size = 64;
  function sync(drill) {
    const count = Math.max(drill.threats.length, drill.rounds.length);
    while (batches.length * size < count) batches.push(batch(scene, size));
    batches.forEach((draw, i) => draw(drill, i * size));
  }
  return {sync};
}
