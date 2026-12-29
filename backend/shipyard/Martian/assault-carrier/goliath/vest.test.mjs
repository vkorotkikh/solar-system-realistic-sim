import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { rifleReload } from './reload.mjs';
import { createGoliath } from './rig.mjs';

function magazines(root) {
  return [1,2,3,4,5,6].map(i => {
    const spare = root.getObjectByName('Rifle spare '+i);
    assert.ok(spare,'missing spare '+i);
    return spare;
  });
}

test('manual and automatic reloads transfer each visible spare once, even across weapon switches', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const spares = magazines(root);
  const fresh = root.getObjectByName('Rifle muzzle').parent.getObjectByName('Rifle magazine');
  const stowed = root.getObjectByName('Docked Rifle magazine');
  const drill = createDrill();
  root.position.set(1,4,0);
  root.rotation.z = .7;
  const eye = new Vector3(0,8,2), forward = new Vector3(0,-1,0);
  function advance(until,trigger=false) {
    for (let i=0; i<1200 && !until(); i++) drill.step(1/120,trigger,eye,forward,eye);
    assert.ok(until(),'timed out waiting for '+until);
  }
  function checkLoadout(used) {
    const {weapon,rifleReloadProgress:reload,rifleSpares,rifleSlot} = drill;
    pose({weapon,reload,rifleSpares,rifleSlot,headPitch:.35,stride:.6,gaitPhase:1});
    root.updateMatrixWorld(true);
    const visible = new Set();
    root.traverseVisible(part => visible.add(part));
    assert.equal(spares.filter(part => visible.has(part)).length,rifleSpares);
    for (const [i,spare] of spares.entries()) assert.equal(visible.has(spare),i>=used,spare.name);
    return visible;
  }

  drill.select('rifle');
  checkLoadout(0);
  for (const [i,spare] of spares.entries()) {
    if (i===1) advance(() => !drill.ammo,true);
    else {
      drill.step(1/120,true,eye,forward,eye);
      drill.reload();
    }
    advance(() => drill.reloadStage==='swap');
    assert.ok(!checkLoadout(i).has(fresh));
    drill.select('wrist');
    assert.ok(!checkLoadout(i).has(stowed),'stowed rifle refilled during the swap');
    drill.select('rifle');
    advance(() => drill.reloadProgress>=rifleReload.insert);
    assert.equal(drill.reloadProgress,rifleReload.insert);
    assert.ok(checkLoadout(i+1).has(fresh));
    // The two meshes exchange visibility in different parent frames.
    const held = fresh.matrixWorld.elements;
    assert.ok(spare.matrixWorld.elements.every((n,j) => Math.abs(n-held[j])<1e-6),spare.name+' jumped');
    drill.select('missile');
    assert.ok(!checkLoadout(i+1).has(stowed),'magazine already seated while in transit');
    drill.select('rifle');
    advance(() => !drill.reloading);
    checkLoadout(i+1);
  }

  advance(() => !drill.ammo,true);
  drill.reload();
  drill.step(3,true,eye,forward,eye);
  checkLoadout(spares.length);
  drill.reset();
  assert.ok(checkLoadout(0).has(stowed),'reset did not restore the stowed magazine');
});

test('the default load is exposed from the front and empty slots release their resources on disposal', () => {
  const {root,pose,dispose} = createGoliath({field:true});
  pose();
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverseVisible(part => { if (part.isMesh) parts.push(part); });
  const resources = new Set();
  for (const spare of magazines(root)) {
    const meshes = spare.getObjectsByProperty('isMesh',true);
    const bounds = new Box3().setFromObject(spare,true);
    const origin = bounds.getCenter(new Vector3());
    origin.y -= 1;
    const ray = new Raycaster(origin,new Vector3(0,1,0));
    // Holsters may cover part of the case. At least one strip must show.
    assert.ok([.1,.3,.5,.7,.9].some(f => {
      ray.ray.origin.z = bounds.min.z+f*(bounds.max.z-bounds.min.z);
      return meshes.includes(ray.intersectObjects(parts,false)[0]?.object);
    }),spare.name+' is covered');
    for (const mesh of meshes) resources.add(mesh.geometry).add(mesh.material);
  }
  const released = new Set();
  for (const item of resources) item.addEventListener('dispose',() => {
    assert.ok(!released.has(item),'shared spare resource released twice');
    released.add(item);
  });
  pose({rifleSpares:0});
  assert.equal(released.size,0);
  dispose();
  dispose();
  assert.equal(released.size,resources.size);
});
