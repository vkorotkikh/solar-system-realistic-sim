import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Matrix4, Scene, Vector3 } from 'three';
import { createEffects } from './effects.mjs';
import { breach } from './breach.mjs';
import { panels } from './houseLayout.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { createField } from './houseView.mjs';

function checkMark(mesh,i,end,normal) {
  const transform = new Matrix4();
  mesh.getMatrixAt(i,transform);
  const offset = new Vector3().setFromMatrixPosition(transform).sub(end);
  assert.ok(offset.length()<.01 && offset.dot(normal)>0);
  assert.ok(new Vector3(0,0,1).transformDirection(transform).dot(normal)>.999);
}

test('hostile streaks reach the clipped endpoint at the frame cap and leave craters only on cover', () => {
  const scene = new Scene(), fx = createEffects(scene,true);
  const particles = scene.getObjectByName('Range pyrotechnics');
  const marks = scene.getObjectByName('Bullet craters');
  const {x,y,hy} = panels[0];
  const position = new Vector3(x,y-4,1.7);
  for (const damage of [0,6]) {
    const end = new Vector3(x,damage ? y-1 : y-hy,1.3);
    fx.emit({type:'hostile',position,end,damage});
    fx.update(.1);
    const {fromPoint,toPoint} = particles.geometry.attributes;
    const point = new Vector3();
    assert.ok(particles.visible);
    assert.ok(Array.from({length:particles.geometry.instanceCount},(_,i) => i).some(i =>
      point.fromBufferAttribute(fromPoint,i).distanceTo(position)<1e-5 &&
      point.fromBufferAttribute(toPoint,i).distanceTo(end)<1e-5));
    assert.equal(marks.count,damage ? 0 : 1);
    fx.update(5);
    assert.equal(marks.count,0);
    assert.ok(!particles.visible && !marks.visible);
  }
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test('both teams chip the exposed face of each partition and recycle old damage', () => {
  const scene = new Scene(), fx = createEffects(scene,true);
  const marks = scene.getObjectByName('Bullet craters');
  const a = new Color(), b = new Color();
  for (const {x,y,hx,hy} of panels) {
    for (const side of [-1,1]) {
      const normal = hx>hy ? new Vector3(0,side,0) : new Vector3(side,0,0);
      const end = new Vector3(x,y,1.2).addScaledVector(normal,Math.min(hx,hy));
      const position = end.clone().add(normal);
      fx.emit({type:'hostile',position,end,damage:0});
      fx.emit({type:'shot',weapon:'rifle',position,end});
      fx.emit({type:'impact',weapon:'rifle',position:end,damage:0});
      assert.equal(marks.count,2);
      for (let i=0;i<2;i++) checkMark(marks,i,end,normal);
      marks.getColorAt(0,a);
      marks.getColorAt(1,b);
      assert.ok(a.equals(b));
      fx.update(5);
    }
  }
  const p = panels[0], position = new Vector3(p.x,p.y+p.hy,1.3);
  fx.emit({type:'impact',position,damage:10});
  fx.emit({type:'impact',position:new Vector3(0,12,1),damage:0});
  assert.equal(marks.count,0);
  for (let i=0;i<300;i++) fx.emit({type:'impact',position,damage:0});
  assert.equal(marks.count,marks.instanceMatrix.count);
  fx.dispose();
  const lanes = createEffects(scene);
  assert.equal(scene.getObjectByName('Bullet craters'),undefined);
  lanes.dispose();
});

for (const plan of [earthPlan(),shipPlan(1)]) {
  test(plan.kind+' gate retains hits until opening and never erases adjacent damage', () => {
    const scene = new Scene(), field = createField(plan), fx = createEffects(scene,true,field);
    const fixed = scene.getObjectByName('Bullet craters');
    const door = scene.getObjectByName('Gate craters');
    // The first round must use exactly the attributes prepared at startup.
    const fixedColors = fixed.instanceColor, doorColors = door.instanceColor;
    assert.equal(fixedColors.count,fixed.instanceMatrix.count);
    assert.equal(doorColors.count,door.instanceMatrix.count);
    const {x,y,hx} = plan.gate;
    for (const dx of [0,hx+.3]) {
      const side = plan.kind==='ship' ? -1 : 1; // Face the pod from the corridor.
      const position = new Vector3(x+dx,y+2*side,1.7), end = new Vector3(x+dx,y-2*side,1.7);
      assert.ok(field.traceCover(position,new Vector3(0,-side,0),end));
      fx.emit({type:'hostile',position,end,damage:0});
      checkMark(dx ? fixed : door,0,end,new Vector3(0,side,0));
    }
    assert.equal(door.count,1);
    plan.gate.open = true;
    fx.update(1/60);
    assert.equal(door.count,0);
    assert.equal(fixed.count,1);
    fx.update(5);
    assert.equal(fixed.count,0);
    assert.equal(fixed.instanceColor,fixedColors);
    assert.equal(door.instanceColor,doorColors);
    fx.dispose();
    assert.equal(scene.children.length,0);
  });
}

test('cabin hits sit on the pressure door until the breach', () => {
  const scene = new Scene(), plan = shipPlan(1), {gate} = plan;
  const model = breach(scene,plan);
  const fx = createEffects(scene,true,createField(plan));
  const marks = scene.getObjectByName('Gate craters');
  const position = new Vector3(gate.x+1.1,gate.y+gate.hy,1.94);
  fx.emit({type:'impact',position,damage:0});
  const matrix = new Matrix4();
  marks.getMatrixAt(0,matrix);
  const y = new Vector3().setFromMatrixPosition(matrix).y;
  assert.ok(y>gate.y+gate.hy && y<gate.y+gate.hy+.15);
  gate.opening = true;
  model.update(.1);
  fx.update(.1);
  assert.ok(!marks.visible);
  fx.dispose();
});

test('mission impacts match armor, floor and ceiling normals, skipping the open sky and moving bodies', () => {
  const plan = earthPlan(), scene = new Scene(), fx = createEffects(scene,true,createField(plan));
  const marks = scene.getObjectByName('Bullet craters'), particles = scene.getObjectByName('Range pyrotechnics');
  const {x,y,height} = plan.panels.find(p => p.kind==='armor');
  const up = new Vector3(0,0,1);
  for (const [position,normal] of [
    [new Vector3(x,y,height),up],
    [new Vector3(0,10,0),up],
    [new Vector3(0,-5,plan.gate.height),up.clone().negate()],
  ]) {
    fx.emit({type:'impact',position,damage:0});
    checkMark(marks,0,position,normal);
    fx.update(.05);
    assert.ok(particles.visible);
    fx.update(1);
    assert.ok(!particles.visible && marks.visible);
    fx.update(5);
  }
  fx.emit({type:'impact',position:new Vector3(0,8,plan.bounds.ceiling),damage:0});
  fx.emit({type:'kill',weapon:'rifle',position:new Vector3(0,0,1)});
  fx.update(.05);
  assert.ok(!particles.visible);
  fx.emit({type:'impact',position:new Vector3(x,y,height),damage:20});
  fx.update(.05);
  assert.ok(particles.visible && !marks.visible);
  fx.dispose();
});

test('invalid motion never poisons the particle buffer or the next reset', () => {
  const scene = new Scene(), fx = createEffects(scene,false,createField(shipPlan(2)));
  const particles = scene.getObjectByName('Range pyrotechnics');
  const position = new Vector3(0,0,1.6);
  fx.emit({type:'hostile',position});
  fx.emit({type:'trail',position,end:new Vector3(Infinity,0,1)});
  fx.emit({type:'impact',position:new Vector3(0,NaN,1)});
  fx.update(.1,[{position,previous:new Vector3(0,NaN,1)}]);
  assert.ok(!particles.visible);
  fx.emit({type:'hostile',position,end:position,damage:6});
  for (const dt of [-1,NaN,Infinity,.1]) fx.update(dt);
  assert.ok(particles.visible);
  for (const attr of Object.values(particles.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  fx.update(5);
  assert.ok(!particles.visible);
  fx.dispose();
});

test('the low boarding corridor ceiling showers sparks without a floating mark',()=>{
  const plan = shipPlan(1), scene = new Scene(), field = createField(plan);
  const fx = createEffects(scene,true,field);
  const eye = new Vector3(0,5,2), end = new Vector3(0,5,5);
  assert.ok(field.traceCover(eye,new Vector3(0,0,1),end));
  assert.ok(Math.abs(end.z-plan.corridor.ceiling)<.001);
  fx.emit({type:'impact',position:end,damage:0});
  fx.update(.05);
  assert.ok(scene.getObjectByName('Range pyrotechnics').visible);
  assert.equal(scene.getObjectByName('Bullet craters').count,0);
  fx.dispose();
});

test('shots against the jump seat clearance box leave no floating bullet holes',()=>{
  const scene = new Scene(), plan = shipPlan(), field = createField(plan);
  const fx = createEffects(scene,true,field);
  const position = new Vector3(0,10.34,1.34), end = new Vector3(3,10.34,1.34);
  assert.ok(field.traceCover(position,new Vector3(1,0,0),end));
  fx.emit({type:'hostile',position,end,damage:0});
  assert.equal(scene.getObjectByName('Bullet craters').count,0);
  fx.dispose();
});
