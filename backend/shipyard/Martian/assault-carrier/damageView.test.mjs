import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { createDamageView } from './damageView.mjs';
import { makeScirocco } from './model.mjs';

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

// Exercise view lifetime separately from the damage solver. Two hulls use
// the same source buffers, as do the three docked Chariots in the GLB.
function fixture() {
  const geometry = new BoxGeometry(4,2,6), material = new MeshStandardMaterial();
  const mesh = new Mesh(geometry,material);
  const matrix = new Matrix4().makeTranslation(22,9,130);
  const part = {
    id:'boat', name:'Chariot', kind:'dropship', health:1, center:[22,9,130],
    meshes:[{mesh, matrix, geometry, source:geometry}],
  };
  const state = { parts:[part], history:[] }, view = createDamageView(state);
  const pieces = () => view.group.children.filter(child => child.material === material);
  function fire(health) {
    const loss = part.health-health;
    part.health = health;
    const point = [22,9,133], exit = [22,9,127];
    const hit = {
      id:state.history.length+1, kind:'rail', energy:1, remainingEnergy:.6, direction:[0,0,-1],
      entry:point, entryNormal:[0,0,1], exit, exitNormal:[0,0,-1], end:exit,
      entryPartId:part.id, exitPartId:part.id, radius:1, breachRadius:1,
      parts:[{id:part.id, loss, health, point}], affected:[],
    };
    state.history.push(hit);
    return hit;
  }
  return { state, view, part, fire, pieces, mesh, geometry, material };
}

test('real panels tumble in hull metres, pause, and resume after leaving the yard drill', () => {
  const {state,view,fire,pieces,mesh,geometry,material} = fixture();
  const sister = mesh.clone();
  const hit = fire(.61);
  assert.ok(view.update(state.history,0));
  assert.equal(sister.geometry,geometry);
  const cut = mesh.geometry;
  assert.ok(cut.index.count > 0 && cut.index.count < geometry.index.count);
  const piece = pieces()[0];
  assert.ok(piece.position.distanceTo(new Vector3(...hit.entry)) < 8);
  const start = piece.position.clone(), rotation = piece.quaternion.clone();
  // Real-time flash fades even when the flight simulation is paused.
  assert.equal(view.update(state.history,3,false,true),false);
  assert.ok(piece.position.equals(start) && piece.quaternion.equals(rotation));
  assert.equal(view.group.getObjectByName('Impact flash and ejecta').visible,false);
  view.setActive(false);
  assert.equal(mesh.geometry,geometry);
  assert.equal(view.update(state.history,8),false);
  view.setActive(true);
  assert.equal(mesh.geometry,cut);
  assert.equal(pieces()[0],piece);
  assert.ok(view.update(state.history,.5));
  assert.ok(piece.position.distanceTo(start) > .05 && piece.quaternion.angleTo(rotation) > .01);
  let buffers = 0, borrowed = 0;
  for (const p of pieces()) p.geometry.addEventListener('dispose', () => ++buffers);
  for (const resource of [material,geometry]) resource.addEventListener('dispose', () => ++borrowed);
  const count = pieces().length;
  assert.equal(view.update(state.history,8),false);
  assert.equal(pieces().length,0);
  assert.equal(buffers,count);
  view.dispose();
  assert.equal(mesh.geometry,geometry);
  assert.equal(borrowed,0);
});

test('lost faces and their scars stay gone across history eviction, repair and hull replacement', () => {
  const {state,view,fire,part,mesh,geometry} = fixture();
  const hit = fire(.6);
  // Leave the far breach on the main hull when the boat breaks away.
  delete hit.exitPartId;
  view.update(state.history,0);
  const scar = view.group.getObjectByName('Torn plating');
  const rim = view.group.getObjectByName('Exposed plating · Chariot');
  assert.ok(rim.visible && rim.geometry.index.count > 0);
  assert.equal(scar.geometry.drawRange.count,scar.geometry.index.count/2);
  part.launched = true;
  view.update(state.history,0);
  assert.equal(scar.geometry.drawRange.start,scar.geometry.index.count/2);
  assert.equal(rim.visible,false);
  part.launched = false;
  fire(0);
  view.update(state.history,0);
  assert.equal(mesh.geometry.index.count,0);
  assert.equal(rim.parent,null);
  assert.ok(!view.group.getObjectsByProperty('name','Torn plating')[1].visible);
  const next = mesh.clone();
  next.geometry = geometry;
  state.history.splice(0,2,{...hit,id:19,parts:[]});
  state.parts = [{...part, meshes:[{...part.meshes[0],mesh:next}]}];
  view.update(state.history,0);
  assert.equal(mesh.geometry,geometry);
  assert.equal(next.geometry.index.count,0);
  state.history.length = 0;
  view.update(state.history,0);
  assert.equal(next.geometry,geometry);
  assert.equal(view.group.children.length,0);
  view.dispose();
});

test('reduced motion cuts geometry, skips debris and repairs even before the next frame', t => {
  const saved = Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
  t.after(() => {
    if (saved) Object.defineProperty(globalThis,'matchMedia',saved);
    else delete globalThis.matchMedia;
  });
  globalThis.matchMedia = () => ({matches:true});
  const {state,view,fire,part,mesh,geometry,pieces} = fixture();
  fire(0);
  assert.equal(view.update(state.history,0),false);
  assert.equal(pieces().length,0);
  assert.equal(mesh.geometry.index.count,0);
  state.history.length = 0;
  part.health = 1;
  fire(.9);
  assert.equal(view.update(state.history,0),false);
  assert.ok(mesh.geometry.index.count > 0);
  view.dispose();
  assert.equal(mesh.geometry,geometry);
});

test('repair and rebind restore the real model before the next render or raycast', () => {
  const ship = makeScirocco(), damage = createDamage(ship), view = createDamageView(damage);
  const original = new Map();
  ship.traverse(mesh => { if (mesh.isMesh) original.set(mesh,mesh.geometry); });
  const preset = damagePresets.find(p => p.partId === 'railgunS');
  const shot = () => damage.impact({...preset,kind:'rail'});
  const intact = () => [...original].every(([mesh,geometry]) => mesh.geometry === geometry);
  const fire = () => {
    const hit = shot();
    assert.equal(hit?.entryPartId,preset.partId);
    view.update(damage.history,0);
    assert.ok(!intact());
    return hit;
  };
  const first = fire();
  fire();
  fire();
  assert.equal(damage.parts.find(part => part.id === preset.partId).health,0);
  damage.reset();
  assert.ok(intact());
  assert.deepEqual(fire().entry,first.entry);
  damage.setHull(null);
  assert.ok(intact());
  damage.setHull(ship);
  view.update(damage.history,0);
  assert.ok(!intact());
  assert.ok(!view.group.children.some(mesh => mesh.name.startsWith('Torn fragment')));
  view.dispose();
  assert.ok(intact());
  damage.reset();
  assert.equal(view.group.children.length,0);
});

test('a rapid volley releases excess debris while every affected mesh stays cut', () => {
  const {state,part,mesh,view,fire,pieces,geometry} = fixture();
  const hit = fire(0);
  for (let i=1; i<8; ++i) {
    state.parts.push({...part,id:'boat'+i,meshes:[{...part.meshes[0],mesh:mesh.clone()}]});
  }
  view.update(state.history,0);
  let released = 0;
  const first = pieces();
  for (const p of first) p.geometry.addEventListener('dispose', () => ++released);
  for (const {id} of state.parts.slice(1)) {
    state.history.push({...hit,id:state.history.length+1,entryPartId:id,exitPartId:id,
      parts:[{...hit.parts[0],id}]});
    view.update(state.history,0);
    assert.ok(pieces().length <= 48);
  }
  assert.ok(first.length > 0);
  assert.equal(released,first.length);
  assert.ok(state.parts.every(p => p.meshes[0].mesh.geometry.index.count === 0));
  view.dispose();
  assert.ok(state.parts.every(p => p.meshes[0].mesh.geometry === geometry));
});
