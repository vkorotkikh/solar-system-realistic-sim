import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, FogExp2, Matrix4, Scene, Vector3 } from 'three';
import { atmosphere } from './atmosphere.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { soldier } from './soldier.mjs';

test('one fixed shadow projection covers each deck, the pad and the airborne Chariot',()=>{
  for (const plan of [earthPlan(),shipPlan(1),shipPlan(2),shipPlan(3)]) {
    const scene = new Scene();
    const lighting = atmosphere(scene,plan,[[2,-6]]);
    scene.updateMatrixWorld(true);
    const casters = scene.getObjectsByProperty('castShadow',true);
    assert.equal(casters.length,1);
    const [key] = casters;
    key.shadow.updateMatrices(key);
    const {matrix} = key.shadow;
    function covered(x,y,z) {
      const uv = new Vector3(x,y,z).applyMatrix4(matrix);
      assert.ok(uv.toArray().every(a=>a>0 && a<1),plan.title+' misses '+[x,y,z]);
    }
    const {minX,maxX,minY,maxY,ceiling} = plan.bounds;
    for (const x of [minX,maxX]) for (const y of [minY,maxY]) {
      covered(x,y,0);
      covered(x,y,ceiling);
    }
    if (plan.kind==='earth') {
      for (const x of [-9,9]) for (const y of [20,44]) covered(x,y,19.1);
    }
    lighting.dispose();
  }
});

test('strip lighting follows the actual fixtures on the deck and at head height',()=>{
  const scene = new Scene();
  const lighting = atmosphere(scene,shipPlan(2),[[10,-6],[NaN,3],[Infinity,2]]);
  scene.updateMatrixWorld(true);
  const [light] = scene.getObjectsByProperty('isSpotLight',true);
  light.shadow.updateMatrices(light);
  const {width,height,data} = light.map.image;
  function spill(x,y,z) {
    const uv = new Vector3(x,y,z).applyMatrix4(light.shadow.matrix);
    const k = 4*(Math.floor(width*uv.x)+width*Math.floor(height*uv.y));
    return data[k+1];
  }
  assert.ok(spill(10,-6,0)>180);
  assert.ok(spill(10,-6,2)>180);
  assert.equal(spill(10,-12,0),0);
  assert.equal(spill(-10,-6,2),0);
  lighting.dispose();
});

test('hull flash subsides and leaves a steady emergency light in the passage',()=>{
  const scene = new Scene();
  const lighting = atmosphere(scene,shipPlan(1));
  const lamps = scene.getObjectsByProperty('isPointLight',true);
  const collar = lamps.find(light=>light.position.y>7);
  const warning = lamps.find(light=>light.position.y<7);
  assert.equal(warning.intensity,0);
  const origin = collar.position.clone(), resting = collar.intensity;
  lighting.update(null,.016,1);
  assert.ok(collar.intensity>resting);
  assert.ok(collar.position.y<origin.y);
  const peak = collar.intensity;
  lighting.update(null,.016,4);
  assert.equal(collar.intensity,peak);
  for (const flash of [0,NaN,Infinity,-1,undefined]) {
    lighting.update(null,.016,flash);
    assert.equal(collar.intensity,resting);
    assert.deepEqual(collar.position,origin);
  }
  lighting.update(null,.016,0,{blast:2});
  assert.ok(warning.intensity>0);
  lighting.update(null,.016,0,{blast:-1});
  assert.equal(warning.intensity,0);
  assert.deepEqual(scene.getObjectsByProperty('isPointLight',true),lamps);
  lighting.dispose();
});

test('gate adaptation reverses and teardown restores the travelling scene',()=>{
  const scene = new Scene();
  const background = new Color(0x152334), fog = new FogExp2(0,0);
  Object.assign(scene,{background,fog,environmentIntensity:.8});
  const lighting = atmosphere(scene,earthPlan(),[[2,-4]]);
  const day = scene.environmentIntensity;
  const [strip] = scene.getObjectsByProperty('isSpotLight',true);
  const disposed = [];
  for (const map of [scene.environment,strip.map]) {
    map.addEventListener('dispose',()=>disposed.push(map));
  }
  lighting.update({y:-8},.1);
  const indoor = scene.environmentIntensity;
  assert.ok(indoor<day);
  for (const y of [NaN,Infinity,undefined]) {
    lighting.update({y},.1);
    assert.equal(scene.environmentIntensity,indoor);
  }
  lighting.update({y:20},.1);
  assert.equal(scene.environmentIntensity,day);
  lighting.dispose();
  lighting.update({y:-8},.1);
  assert.equal(disposed.length,2);
  assert.equal(scene.children.length,0);
  assert.equal(scene.background,background);
  assert.equal(scene.fog,fog);
  assert.equal(scene.environment,null);
  assert.equal(scene.environmentIntensity,.8);
});

test('one contact batch follows animated boots and the lowered torso, then clears',t=>{
  const scene = new Scene();
  const lighting = atmosphere(scene,shipPlan(2));
  const unit = soldier(0);
  t.after(unit.dispose);
  t.after(lighting.dispose);
  scene.add(unit.root);
  unit.update(0,{health:1,position:{x:-7,y:1},yaw:Math.PI/2},0);
  const marks = scene.getObjectByName('UNN contact shadows');
  const boots = unit.root.getObjectsByProperty('name','foot');
  const torso = unit.root.getObjectByName('trunk');
  lighting.contacts([unit]);
  assert.equal(marks.count,2);
  boots.forEach((boot,i)=>{
    const expected = boot.getWorldPosition(new Vector3());
    const m = new Matrix4();
    marks.getMatrixAt(i,m);
    assert.ok(Math.abs(m.elements[12]-expected.x)<1e-5);
    assert.ok(Math.abs(m.elements[13]-expected.y)<1e-5);
  });
  boots[0].position.z = .5;
  lighting.contacts([unit]);
  assert.equal(marks.count,1);
  torso.position.z = .2;
  lighting.contacts([unit]);
  assert.equal(marks.count,2);
  unit.root.visible = false;
  lighting.contacts([unit]);
  assert.equal(marks.count,0);
});
