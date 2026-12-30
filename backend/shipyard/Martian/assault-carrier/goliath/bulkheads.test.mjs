import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { bulkheads } from './bulkheads.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { supportRoute, vessel } from './vessel.mjs';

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
    } else assert.equal(doors,undefined);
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

test('both painted support routes clear the walls and pass beneath lit thresholds', () => {
  const plan = shipPlan(1), group = new Group();
  const lights = vessel(group,plan);
  const fixtures = [], matrix = new Matrix4();
  for (const name of ['Hull frames and trusses','Recessed deck lighting']) {
    const mesh = group.getObjectByName(name);
    mesh.geometry.computeBoundingBox();
    for (let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix);
      fixtures.push(mesh.geometry.boundingBox.clone().applyMatrix4(matrix));
    }
  }
  for (const s of [-1,1]) {
    const path = supportRoute(s);
    assert.deepEqual(path[0],[s*10.4,0]);
    const [x,y] = path.at(-1);
    assert.ok(Math.abs(x-plan.exit.x)<.25 && Math.abs(y-plan.exit.y-3)<.1);
    const crossed = [];
    for (let i=1;i<path.length;i++) {
      const [ax,ay] = path[i-1], [bx,by] = path[i];
      assert.ok(ax===bx || ay===by);
      const strip = new Box3().setFromPoints([new Vector3(ax,ay,0),new Vector3(bx,by,0)]);
      for (const {x,y,hx,hy} of plan.panels) {
        // Retain a full metre on either side of each centreline.
        assert.ok(strip.max.x<=x-hx-1 || strip.min.x>=x+hx+1 ||
          strip.max.y<=y-hy-1 || strip.min.y>=y+hy+1);
      }
      for (const [u,v] of lights) {
        if (Math.abs(ax-u)<.75 && ax===bx && by<v && v<ay) crossed.push(v);
      }
      // Sweep the suit radius at maximum boost, including the lower
      // clearance beneath the first pair of shutters.
      strip.expandByVector(new Vector3(.475,.475,0));
      strip.max.z = (i===1 ? plan.corridor.ceiling : 4.65)-1e-5;
      assert.ok(!fixtures.some(box=>box.intersectsBox(strip)));
    }
    for (const y of [-15,-30]) assert.ok(crossed.includes(y));
  }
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
