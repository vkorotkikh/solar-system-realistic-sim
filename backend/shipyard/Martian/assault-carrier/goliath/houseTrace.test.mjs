import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { panels } from './houseLayout.mjs';
import { blocked, traceCover } from './houseTrace.mjs';

const screen = panels.find(p => p.height===1.66 && p.hx>p.hy);
const { x, y, hy, height } = screen;
const forward = new Vector3(0,-1,0);

test('a panel impact can reach its exposed side but cannot pass back through the panel', () => {
  const source = new Vector3(x,y+1,1.3), far = new Vector3(x,y-1,1.3);
  const impact = far.clone();
  assert.equal(traceCover(source,forward,impact),true);
  assert.ok(Math.abs(impact.y-y-hy)<1e-9);
  assert.equal(blocked(impact,source),false);
  assert.equal(blocked(impact,far),true);
  assert.equal(traceCover(source,forward,Object.freeze(impact)),false);
  const inside = new Vector3(x,y,1.3);
  assert.equal(traceCover(inside,forward,far),true);
  assert.deepEqual(far,inside);
  assert.equal(blocked(inside,inside),false);
});

test('parallel rays graze the top edge and padding extends the face and top', () => {
  const source = new Vector3(x,y+1,height), far = new Vector3(x,y-1,height);
  assert.equal(blocked(source,far),true);
  source.z = far.z = height+.01;
  assert.equal(traceCover(source,forward,far),false);
  assert.deepEqual(far,new Vector3(x,y-1,height+.01));
  assert.equal(blocked(source,far,.02),true);
  assert.equal(traceCover(source,forward,far,.02),true);
  assert.ok(Math.abs(far.y-y-hy-.02)<1e-9);
  const deck = new Vector3(x,y,0);
  assert.equal(traceCover(new Vector3(x,y,4),new Vector3(0,0,-1),deck),true);
  assert.ok(Math.abs(deck.z-height)<1e-9);
});
