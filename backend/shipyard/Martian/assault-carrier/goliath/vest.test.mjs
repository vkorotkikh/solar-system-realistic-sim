import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { finishArmor } from './finish.mjs';
import { rifleReload } from './reload.mjs';
import { createGoliath } from './rig.mjs';

function magazines(root) {
  return [1,2,3,4,5,6].map(i => {
    const spare = root.getObjectByName('Rifle spare '+i);
    assert.ok(spare,'missing spare '+i);
    return spare;
  });
}

test('the carrier crosses both shoulders and closes around the waist below the pack', t => {
  const {root,dispose} = createGoliath({field:true});
  t.after(dispose);
  root.updateMatrixWorld(true);
  const cloth = root.getObjectByName('Chest rig').children.filter(part =>
    part.material?.name==='Goliath weave');
  for (const s of [-1,1]) {
    const front = new Raycaster(new Vector3(s*.145,-.3,1.82),new Vector3(0,1,0));
    const top = new Raycaster(new Vector3(s*.148,.022,2.1),new Vector3(0,0,-1));
    const [riser] = front.intersectObjects(cloth,false);
    const [strap] = top.intersectObjects(cloth,false);
    assert.ok(riser?.point.y<-.16 && riser.face.normal.y<-.8);
    assert.ok(strap?.point.z>1.94 && strap.face.normal.z>.9);
  }
  const centre = new Vector3(0,-.025,1.368);
  for (let i=0;i<24;i++) {
    const a = i*Math.PI/12;
    const radial = new Vector3(Math.sin(a),-Math.cos(a),0).applyAxisAngle(new Vector3(1,0,0),.415);
    const ray = new Raycaster(centre.clone().addScaledVector(radial,.35),radial.negate());
    const [hit] = ray.intersectObjects(cloth,false);
    assert.ok(hit?.distance>.105 && hit.distance<.16,'open belt at '+a);
  }
});

test('each retaining panel covers the lower case and folds clear before its own draw', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(finishArmor(root));
  t.after(dispose);
  const rig = root.getObjectByName('Chest rig');
  const spares = magazines(root);
  const ray = new Raycaster();
  function surface(spare,z,x=0) {
    ray.ray.origin.set(x,-.10,z).applyMatrix4(spare.matrixWorld);
    ray.ray.direction.set(0,1,0).transformDirection(spare.matrixWorld);
    return ray.intersectObject(rig)[0];
  }
  function covered(spare,z) {
    const hit = surface(spare,z);
    return hit?.object.material.name==='Goliath weave' && hit.distance<.07;
  }
  const {swap,insert} = rifleReload;
  for (const [i,spare] of spares.entries()) {
    function draw(reload) {
      pose({weapon:'rifle',reload,rifleSlot:i,rifleSpares:spares.length-i-Number(reload>=insert)});
      root.updateMatrixWorld(true);
    }
    draw(swap);
    assert.ok(covered(spare,-.07) && covered(spare,-.012) && !covered(spare,.01));
    // A centimetre of fabric spans about 0.3 repeats on each separate face.
    const span = surface(spare,-.04,-.005).uv.distanceTo(surface(spare,-.04,.005).uv);
    assert.ok(span>.25 && span<.35,'stretched weave on '+spare.name);
    draw((swap+insert)/2);
    assert.ok(covered(spare,-.065) && !covered(spare,-.022));
    draw(insert);
    assert.ok(!covered(spare,-.07));
    if (i+1<spares.length) assert.ok(covered(spares[i+1],-.022));
  }
  pose();
  root.updateMatrixWorld(true);
  for (const spare of spares) assert.ok(covered(spare,-.022));
});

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
