import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { createDamageView } from './damageView.mjs';

function hasVertex(mesh, point, tolerance = 1e-4) {
  const vertices = mesh.geometry.attributes.position;
  const target = new Vector3(...point);
  for (let i=0; i<vertices.count; ++i) {
    if (new Vector3().fromBufferAttribute(vertices,i).distanceTo(target) < tolerance) return true;
  }
  return false;
}

test('the inspection layer locates both holes and every compartment along a rail path', () => {
  const damage = createDamage(), view = createDamageView();
  const hit = damage.impact({ ...damagePresets[2], kind:'rail' });
  assert.ok(hit.exit && hit.affected.length > 1);
  assert.equal(view.update(damage.history, 0), true);
  const scar = view.group.getObjectByName('Torn plating');
  const path = view.group.getObjectByName('Penetration trace');
  const spray = view.group.getObjectByName('Impact flash and ejecta');
  assert.ok(hasVertex(scar,hit.entry,1) && hasVertex(scar,hit.exit,1));
  assert.equal(path.visible, false);
  assert.equal(view.update(damage.history, .4, true), true);
  assert.ok(path.visible && !path.material.depthTest && spray.visible);
  for (const point of [hit.entry, hit.exit, ...hit.affected.map(part => part.point)]) {
    assert.ok(hasVertex(path,point));
  }
  assert.equal(view.update(damage.history, 3, true), false);
  assert.ok(scar.visible && path.visible && !spray.visible);
  // Switching modes cannot restart transient effects or allocate new meshes.
  assert.equal(view.update(damage.history, 0, false), false);
  assert.equal(view.group.children.length, 3);
  assert.ok(scar.visible && !path.visible && !spray.visible);
  view.dispose();
});

test('a blast or a stopped rail has only one surface tear and an internal endpoint', () => {
  for (const shot of [{kind:'blast'}, {kind:'rail', energy:.14}]) {
    const damage = createDamage(), view = createDamageView();
    const hit = damage.impact({ ...damagePresets[3], ...shot });
    assert.equal(hit.exit, null);
    assert.equal(view.update(damage.history, 5, true), false);
    const scar = view.group.getObjectByName('Torn plating');
    const trace = view.group.getObjectByName('Penetration trace');
    assert.ok(hasVertex(trace,hit.end));
    assert.ok(!hasVertex(scar,hit.end,1));
    assert.ok(hasVertex(scar,hit.entry,1));
    if (shot.kind === 'blast') assert.equal(trace.geometry.attributes.size.getX(0),hit.radius);
    view.dispose();
  }
});

test('eviction and repairs release every buffer and material, even if hit IDs are reused', () => {
  const damage = createDamage(), view = createDamageView();
  const mount = new Group();
  mount.add(view.group);
  const shot = { ...damagePresets[0], kind:'rail' };
  const first = damage.impact(shot);
  view.update(damage.history,0);
  let released = 0;
  for (const mesh of view.group.children) {
    for (const resource of [mesh.material,mesh.geometry]) resource.addEventListener('dispose', () => ++released);
  }
  for (let i=0; i<20; ++i) {
    damage.impact(shot);
    view.update(damage.history,1);
  }
  assert.equal(released,6);
  assert.equal(view.group.children.length, 3 * damage.history.length);
  damage.reset();
  const replacement = damage.impact({ ...damagePresets[1], kind:'blast' });
  assert.equal(replacement.id, first.id);
  assert.equal(view.update(damage.history,0),true);
  assert.ok(hasVertex(view.group.getObjectByName('Torn plating'),replacement.entry,1));
  damage.reset();
  assert.equal(view.update(damage.history,0),false);
  assert.equal(view.group.children.length,0);
  view.dispose();
  assert.equal(mount.children.length,0);
});

test('reduced motion leaves the scar and inspection marks without playing the flash', t => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'matchMedia', saved);
    else delete globalThis.matchMedia;
  });
  globalThis.matchMedia = query => ({matches:query.includes('prefers-reduced-motion')});
  const damage = createDamage(), view = createDamageView();
  damage.impact({ ...damagePresets[0], kind:'rail' });
  assert.equal(view.update(damage.history,0,true),false);
  assert.ok(view.group.getObjectByName('Torn plating').visible);
  assert.ok(view.group.getObjectByName('Penetration trace').visible);
  assert.ok(!view.group.getObjectByName('Impact flash and ejecta').visible);
  view.dispose();
});
