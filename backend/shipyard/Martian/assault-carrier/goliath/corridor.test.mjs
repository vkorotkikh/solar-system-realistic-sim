import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { compartments } from './compartments.mjs';
import { shipPlan } from './shipPlan.mjs';
import { vessel } from './vessel.mjs';

function solids(group) {
  const result = [], pose = new Matrix4();
  for (const mesh of group.children) {
    if (!mesh.isInstancedMesh || mesh.geometry.type==='PlaneGeometry') continue;
    mesh.geometry.computeBoundingBox();
    for (let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,pose);
      result.push(mesh.geometry.boundingBox.clone().applyMatrix4(pose));
    }
  }
  return result;
}

test('the corridor fittings leave the hull cut and both full-width doors clear', () => {
  const plan = shipPlan(1), group = new Group();
  vessel(group,plan);
  compartments(group,plan);
  const boxes = solids(group);
  const {halfWidth,minY,maxY,ceiling} = plan.corridor;
  const {hx,clearance} = plan.gate.collar;
  function clear(x0,x1,y0,y1,h) {
    const space = new Box3(new Vector3(x0,y0,0),new Vector3(x1,y1,h)).expandByScalar(-1e-5);
    for (const box of boxes) assert.ok(!space.intersectsBox(box),JSON.stringify(box));
  }
  clear(-hx,hx,maxY-.4,maxY+.4,clearance);
  clear(-halfWidth+.25,halfWidth-.25,minY+.25,maxY-.25,ceiling);
  for (const s of [-1,1]) {
    const x = s*10.4;
    clear(x-2.4,x+2.4,0,minY+.25,ceiling);
    // The back of each lintel closes the gap to the higher room ceiling.
    for (const dx of [-2.39,0,2.39]) for (const z of [ceiling+.1,plan.bounds.ceiling-.1]) {
      const point = new Vector3(x+dx,minY/2,z);
      assert.ok(boxes.some(b=>b.containsPoint(point)));
    }
  }
});

test('the lower roof and lit lanes extend outboard of both doors', () => {
  const plan = shipPlan(1), group = new Group();
  const {halfWidth,minY,maxY,ceiling} = plan.corridor;
  const lights = vessel(group,plan).filter(([,y])=>y>minY && y<maxY);
  const boxes = solids(group);
  for (const s of [-1,1]) {
    const side = lights.filter(([x])=>s*x>12.8);
    assert.ok(side.some(([,y])=>y<minY+2));
    assert.ok(side.some(([,y])=>y>maxY-2));
    // Either side of the pod the hull must be sealed to the end wall.
    for (let x=3;x<halfWidth;x+=.15) {
      const wall = new Vector3(s*x,maxY+.04,1.75);
      const lid = new Vector3(s*x,(maxY+minY)/2,ceiling+.4);
      assert.ok(boxes.some(b=>b.containsPoint(wall)),JSON.stringify(wall));
      assert.ok(boxes.some(b=>b.containsPoint(lid)),JSON.stringify(lid));
    }
  }
});
