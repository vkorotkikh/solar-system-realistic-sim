import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, DataUtils, FogExp2, Matrix4, Scene, Vector3 } from 'three';
import { atmosphere } from './atmosphere.mjs';
import { breach } from './breach.mjs';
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

function projectedLight(scene) {
  scene.updateMatrixWorld(true);
  const lamps = scene.getObjectsByProperty('isSpotLight',true);
  assert.equal(lamps.length,1);
  const [light] = lamps;
  light.shadow.updateMatrices(light);
  const {width,height,data} = light.map.image;
  return (x,y,z)=>{
    const uv = new Vector3(x,y,z).applyMatrix4(light.shadow.matrix);
    const k = 4*(Math.floor(width*uv.x)+width*Math.floor(height*uv.y));
    return data[k+1];
  };
}

test('strip lighting follows the actual fixtures on the deck and at head height',()=>{
  const scene = new Scene();
  const lighting = atmosphere(scene,shipPlan(2),[[10,-6],[NaN,3],[Infinity,2]]);
  const spill = projectedLight(scene);
  assert.ok(spill(10,-6,0)>180);
  assert.ok(spill(10,-6,2)>180);
  assert.equal(spill(10,-12,0),0);
  assert.equal(spill(-10,-6,2),0);
  lighting.dispose();
});

test('both seat rows share the deck projector and reflect the canted lamps at visor height',t=>{
  const scene = new Scene();
  const lighting = atmosphere(scene,shipPlan(1),[[0,-6]]);
  t.after(lighting.dispose);
  const spill = projectedLight(scene);
  assert.ok(spill(0,-6,0)>140);
  const {width,height,data} = scene.environment.image;
  function reflect(x,y,z) {
    const u = .5+Math.atan2(z,x)/(2*Math.PI);
    const v = .5+Math.asin(y/Math.hypot(x,y,z))/Math.PI;
    const k = 4*(Math.floor(width*u)+width*Math.floor(height*v));
    return Array.from(data.subarray(k,k+3),DataUtils.fromHalfFloat);
  }
  for (const x of [-1.6,1.6]) for (const y of [9.14,10.34,11.54,12.74]) {
    assert.ok(spill(x,y,1.55)>spill(0,y,1.55));
    const [red,,blue] = reflect(x,y-10.94,2.635-1.55);
    assert.ok(blue>red && red>1);
  }
  const [red,,blue] = reflect(0,10.45-10.94,2.787-1.55);
  assert.ok(red>blue && blue>1);
  assert.ok(reflect(1.6,0,2.635-1.55).every(c=>c<1),'dark break at the frame');
});

test('the sealed lock shields the pod from the passage alarm until the doors part',t=>{
  const scene = new Scene(), plan = shipPlan(1);
  const lighting = atmosphere(scene,plan);
  t.after(lighting.dispose);
  const hatch = breach(scene,plan);
  const [collar,warning] = scene.getObjectsByProperty('isPointLight',true);
  const work = collar.color.clone(), origin = collar.position.clone(), resting = collar.intensity;
  const seal = plan.gate.y+plan.gate.hy;
  assert.ok(collar.position.z<2.76);
  function advance(dt) {
    hatch.update(dt,true);
    lighting.update(null,dt,hatch.flash,hatch.boarding);
  }
  plan.gate.opening = true;
  advance(1);
  assert.ok(collar.color.g<work.g);
  advance(1.4);
  assert.equal(collar.intensity,resting,'reduced motion suppresses the pulse');
  assert.ok(warning.intensity>0 && warning.position.y+warning.distance<seal);
  advance(1.2);
  assert.ok(warning.position.y+warning.distance>seal);
  assert.ok(collar.color.r>=collar.color.g);
  const opening = collar.position.y;
  assert.ok(opening<origin.y);
  advance(.5);
  assert.ok(collar.color.g>collar.color.r);
  assert.ok(collar.position.y>seal && collar.position.y<opening);
  plan.gate.opening = false;
  advance(0);
  assert.equal(warning.intensity,0);
  assert.deepEqual(collar.color,work);
  assert.deepEqual(collar.position,origin);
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
