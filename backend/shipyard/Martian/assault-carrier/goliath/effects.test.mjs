import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Matrix4, Scene, Vector3 } from 'three';
import { createEffects } from './effects.mjs';
import { panels } from './houseLayout.mjs';

test('a drone tracer ends at the player or cover even at the frame cap', () => {
  const scene = new Scene(), fx = createEffects(scene,true);
  const particles = scene.getObjectByName('Range pyrotechnics');
  const paint = scene.getObjectByName('Practice paint');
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
    assert.equal(paint.count,damage ? 0 : 1);
    fx.update(5);
    assert.equal(paint.count,0);
    assert.ok(!particles.visible && !paint.visible);
  }
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test('both teams leave distinct bounded paint on the outside of the plywood only', () => {
  const scene = new Scene(), fx = createEffects(scene,true);
  const paint = scene.getObjectByName('Practice paint');
  const transform = new Matrix4(), color = new Color();
  for (const {x,y,hx,hy} of panels) {
    for (const side of [-1,1]) {
      const normal = hx>hy ? new Vector3(0,side,0) : new Vector3(side,0,0);
      const end = new Vector3(x,y,1.2).addScaledVector(normal,Math.min(hx,hy));
      const position = end.clone().add(normal);
      fx.emit({type:'hostile',position,end,damage:0});
      fx.emit({type:'shot',weapon:'rifle',position,end});
      fx.emit({type:'impact',weapon:'rifle',position:end,damage:0});
      assert.equal(paint.count,2);
      for (let i=0;i<2;i++) {
        paint.getMatrixAt(i,transform);
        assert.ok(new Vector3().setFromMatrixPosition(transform).distanceTo(end)<1e-5);
        assert.ok(new Vector3(0,0,1).transformDirection(transform).dot(normal)>.999);
        paint.getColorAt(i,color);
        assert.ok(i ? color.g>color.r : color.r>color.g);
      }
      fx.update(5);
    }
  }
  const p = panels[0], position = new Vector3(p.x,p.y+p.hy,1.3);
  fx.emit({type:'impact',position,damage:10});
  fx.emit({type:'impact',position:new Vector3(0,12,1),damage:0});
  assert.equal(paint.count,0);
  for (let i=0;i<300;i++) fx.emit({type:'impact',position,damage:0});
  assert.equal(paint.count,paint.instanceMatrix.count);
  fx.dispose();
  const lanes = createEffects(scene);
  assert.equal(scene.getObjectByName('Practice paint'),undefined);
  lanes.dispose();
});
