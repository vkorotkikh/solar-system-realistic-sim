import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, PerspectiveCamera, PointLight, Scene, Vector4 } from 'three';
import { breach } from './breach.mjs';
import { createEffects } from './effects.mjs';
import { createField } from './houseView.mjs';
import { opRifle } from './opRifle.mjs';
import { addHologram } from './rifleOptic.mjs';
import { shipPlan } from './shipPlan.mjs';
import { warmup } from './warmup.mjs';

function snapshot(scene) {
  const state = [];
  scene.traverse(node=>state.push([node.id,node.visible,node.layers.mask,node.frustumCulled,
    node.count,node.geometry?.instanceCount]));
  return state;
}

test('the setup draw covers hidden combat effects with live lighting and leaves the deck untouched',()=>{
  const scene = new Scene(), camera = new PerspectiveCamera(), plan = shipPlan(1);
  const hatch = breach(scene,plan), fx = createEffects(scene,true,createField(plan));
  const marker = new Group(), sight = new Group(), lamp = new PointLight();
  scene.add(camera,marker,sight,lamp);
  sight.visible = false;
  opRifle(marker,0);
  addHologram(sight);
  fx.update(5);
  const initial = snapshot(scene), boarding = {...hatch.boarding};
  const viewport = new Vector4(2,4,1300,780);
  const renderer = {
    getViewport(target) { return target.copy(viewport); },
    setViewport(x,y,w,h) { x.isVector4 ? viewport.copy(x) : viewport.set(x,y,w,h); },
    render(root,view) {
      assert.equal(root,scene);
      assert.equal(view,camera);
      assert.ok(viewport.z<=4 && viewport.w<=4);
      const drawn = new Set();
      root.traverseVisible(node=>{
        if (node.material && node.layers.test(view.layers)) drawn.add(node);
      });
      assert.ok(lamp.layers.test(view.layers));
      assert.ok(!drawn.has(marker.getObjectByName('UNN service carbine')));
      for (const name of ['Torn hull','Breach damage','Breach discharge','Carbine muzzle flash',
        'Rifle reticle','Range pyrotechnics','Bullet craters','Gate craters','Missile rounds']) {
        scene.getObjectByName(name).traverse(node=>{
          if (!node.material) return;
          assert.ok(drawn.has(node),name);
          assert.ok(!node.frustumCulled);
          if (node.isInstancedMesh) assert.equal(node.count,1);
          if (node.geometry.isInstancedBufferGeometry) assert.equal(node.geometry.instanceCount,1);
        });
      }
    },
  };
  warmup(renderer,scene,camera);
  assert.deepEqual(snapshot(scene),initial);
  assert.deepEqual(viewport.toArray(),[2,4,1300,780]);
  assert.deepEqual(hatch.boarding,boarding);
  renderer.render = ()=>{ throw new Error('draw failed'); };
  assert.throws(()=>warmup(renderer,scene,camera),/draw failed/);
  assert.deepEqual(snapshot(scene),initial);
  assert.deepEqual(viewport.toArray(),[2,4,1300,780]);
  fx.dispose();
  assert.equal(scene.getObjectByName('Range pyrotechnics'),undefined);
});
