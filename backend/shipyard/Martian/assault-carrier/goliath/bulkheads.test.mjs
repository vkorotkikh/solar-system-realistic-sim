import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { bulkheads } from './bulkheads.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';

test('fixed cover matches its collision volumes and leaves the gate clear', () => {
  for (const plan of [earthPlan(),shipPlan(1),shipPlan(2),shipPlan(3)]) {
    const group = new Group();
    bulkheads(group,plan);
    const panels = plan.panels.filter(p => p.kind!=='gate');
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
