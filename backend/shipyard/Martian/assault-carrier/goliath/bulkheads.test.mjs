import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { bulkheads } from './bulkheads.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { vessel } from './vessel.mjs';

test('fixed cover matches its collision volumes and leaves moving geometry clear', () => {
  for (const plan of [earthPlan(),shipPlan(1),shipPlan(2),shipPlan(3)]) {
    const group = new Group();
    const before = structuredClone(plan);
    bulkheads(group,plan);
    assert.deepEqual(plan,before);
    const doors = group.getObjectByName('Pressed freight doors');
    if (plan.panels.some(p=>p.kind==='crate')) {
      assert.ok(doors.isInstancedMesh);
      const trim = group.getObjectByName('Fixtures and trim');
      for (const key of ['map','normalMap','metalnessMap','roughnessMap']) {
        assert.equal(doors.material[key],trim.material[key]);
      }
    }
    const panels = plan.panels.filter(p => !['gate','skiff','pod'].includes(p.kind));
    const bounds = panels.map(p => new Box3(
      new Vector3(p.x-p.hx,p.y-p.hy,0),
      new Vector3(p.x+p.hx,p.y+p.hy,p.height),
    ).expandByScalar(1e-5));
    const rendered = panels.map(() => new Box3());
    function check(box) {
      const index = bounds.findIndex(b => b.containsBox(box));
      assert.notEqual(index,-1,plan.title+' has unsupported geometry at '+JSON.stringify(box));
      rendered[index].union(box);
    }

    const transform = new Matrix4();
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geo = mesh.geometry;
      if (mesh.isInstancedMesh) {
        geo.computeBoundingBox();
        for (let i=0;i<mesh.count;i++) {
          mesh.getMatrixAt(i,transform);
          check(geo.boundingBox.clone().applyMatrix4(transform));
        }
      } else {
        // A single baked mesh can contain faces from many walls.
        const points = [new Vector3(),new Vector3(),new Vector3()];
        const positions = geo.attributes.position;
        for (let i=0;i<(geo.index?.count ?? positions.count);i+=3) {
          points.forEach((p,j) => p.fromBufferAttribute(positions,geo.index?.getX(i+j) ?? i+j));
          check(new Box3().setFromPoints(points));
        }
      }
    });
    for (const [i,b] of bounds.entries()) {
      const id = plan.title+' '+JSON.stringify(panels[i]);
      assert.ok(rendered[i].min.distanceTo(b.min)<.002,id);
      assert.ok(rendered[i].max.distanceTo(b.max)<.002,id);
    }
  }
});

test('pod, Chariot and gate colliders alone never produce fixed cover', () => {
  const group = new Group();
  const panels = ['pod','skiff','gate'].map(kind=>({kind}));
  bulkheads(group,{kind:'ship',deck:1,panels});
  assert.equal(group.children.length,0);
});

test('ship padding stays inside the hull ribs and projected lights match the ceiling', () => {
  const matrix = new Matrix4();
  for (const deck of [1,2,3]) {
    const plan = shipPlan(deck), group = new Group();
    const lights = vessel(group,plan);
    const bays = group.getObjectByName('Stitched pressure liners');
    assert.ok(bays.isInstancedMesh);
    bays.geometry.computeBoundingBox();
    const {min,max} = bays.geometry.boundingBox;
    assert.ok(min.y>=0 && max.y>0 && max.y<.055);
    for (let i=0;i<bays.count;i++) {
      bays.getMatrixAt(i,matrix);
      const box = bays.geometry.boundingBox.clone().applyMatrix4(matrix);
      const {minX,maxX,minY,maxY} = plan.bounds;
      assert.ok(box.max.x<minX+.055 || box.min.x>maxX-.055 ||
        box.max.y<minY+.055 || box.min.y>maxY-.055);
    }
    const halos = group.getObjectByName('Light scatter');
    assert.ok(lights.length>0);
    assert.equal(lights.length,halos.count);
    for (const [i,[x,y]] of lights.entries()) {
      halos.getMatrixAt(i,matrix);
      const center = new Vector3().setFromMatrixPosition(matrix);
      assert.ok(Math.hypot(center.x-x,center.y-y)<1e-5);
      assert.ok(!plan.panels.some(p=>p.height>=center.z &&
        Math.abs(p.x-x)<p.hx && Math.abs(p.y-y)<p.hy));
    }
  }
});
