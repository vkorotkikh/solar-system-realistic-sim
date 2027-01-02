import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { compartments } from './compartments.mjs';
import { earthPlan } from './earthPlan.mjs';
import { earthRooms } from './earthRooms.mjs';
import { shipPlan } from './shipPlan.mjs';
import { supportRoute } from './vessel.mjs';

test('room furniture stays on fixed cover and clear of the routes and gates', () => {
  for (const plan of [earthPlan(),shipPlan(1),shipPlan(2),shipPlan(3)]) {
    const group=new Group();
    const before=structuredClone(plan);
    if (plan.kind==='earth') earthRooms(group,plan);
    else compartments(group,plan);
    assert.deepEqual(plan,before);

    // Bed pillows, handsets and tools can stand proud of their mounts.
    // No freestanding scenery in the aisles.
    const mounts=plan.panels.filter(p=>!['gate','skiff','pod'].includes(p.kind)).map(p=>
      new Box3(new Vector3(p.x-p.hx,p.y-p.hy,0),new Vector3(p.x+p.hx,p.y+p.hy,p.height))
        .expandByScalar(plan.corridor ? .23 : .25));
    const {minX,maxX,minY,maxY}=plan.bounds;
    const bareDesks=new Set(plan.panels.filter(p=>p.kind==='console'));
    const pose=new Matrix4();
    for (const mesh of group.children) {
      if (mesh.isMesh && !mesh.isInstancedMesh && mesh.material.isMeshBasicMaterial) {
        const uv=mesh.geometry.attributes.uv;
        assert.ok(uv.array.every(t=>t>=0 && t<=1),plan.title+' atlas coordinates');
      }
      if (!mesh.isInstancedMesh) {
        if (plan.corridor) {
          // Include the merged chart glass and patch cables in the
          // clearance check, even on the faces of low cover.
          const points=mesh.geometry.attributes.position;
          const v=new Vector3();
          for (let i=0;i<points.count;i++) {
            v.fromBufferAttribute(points,i);
            assert.ok(mounts.some(w=>w.containsPoint(v)),plan.title+' '+v.toArray());
          }
        }
        continue;
      }
      mesh.geometry.computeBoundingBox();
      for (let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,pose);
        const box=mesh.geometry.boundingBox.clone().applyMatrix4(pose);
        if (!plan.corridor && (box.min.z>4.8 || box.max.x<=minX+.31 || box.min.x>=maxX-.31 ||
          box.max.y<=minY+.31 || box.min.y>=maxY-.31)) continue;
        assert.ok(mounts.some(w=>w.containsBox(box)),plan.title+' '+JSON.stringify(box));
        for (const p of bareDesks) {
          if (box.min.z>=p.height-1e-5 && box.min.x>=p.x-p.hx && box.max.x<=p.x+p.hx &&
            box.min.y>=p.y-p.hy && box.max.y<=p.y+p.hy) bareDesks.delete(p);
        }
      }
    }
    assert.equal(bareDesks.size,0,plan.title+' has a console with no equipment');
  }
});

test('ship signs and workstation charts show deck functions and both painted lift routes', t => {
  const labels=[], lines=[];
  const ctx={
    save(){}, restore(){}, translate(){}, scale(){}, fillRect(){}, strokeRect(){}, setLineDash(){},
    createLinearGradient(){ return {addColorStop(){}}; },
    beginPath(){}, arc(){}, fill(){}, stroke(){},
    fillText(text){ labels.push(text); },
    lineTo(x,y){ lines.push([x,y]); },
  };
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{ delete globalThis.document; });
  for (const deck of [1,2,3]) {
    const group=new Group();
    labels.length=lines.length=0;
    compartments(group,shipPlan(deck));
    assert.doesNotMatch(labels.join(' '),/AIR SUPPLY|TELEMETRY|CABIN AIR|MPa|FREIGHT|RECEIVING/);
    assert.ok(labels.some(s=>s.endsWith(deck===3?'ORBITAL PLOT':'DECK PLAN')));
    if (deck!==1) continue;
    for (const label of ['COMMAND SUPPORT','MAINTENANCE','PLANNING','SYSTEMS','SIGNALS','LIFT']) {
      assert.ok(labels.includes(label),label);
    }
    // Undo the scale and quarter turn from world space to the atlas.
    const points=lines.map(([u,v])=>[(286-v)/10,(196-u)/10]);
    const route=[...supportRoute(-1),...supportRoute(1)];
    assert.equal(points.length,route.length);
    for (const [i,[x,y]] of route.entries()) {
      assert.ok(Math.hypot(x-points[i][0],y-points[i][1])<1e-6);
    }
    assert.ok(group.children.length<=5,'room and corridor hardware must stay batched');
  }
});

test('Directorate light positions match the physical ceiling fixtures', () => {
  const group=new Group();
  const overhead=earthRooms(group,earthPlan());
  const fixtures=group.getObjectByName('Directorate • fixtures');
  const pose=new Matrix4();
  assert.ok(overhead.length>0);
  for (const [i,[x,y]] of overhead.entries()) {
    fixtures.getMatrixAt(i,pose);
    const p=new Vector3().setFromMatrixPosition(pose);
    assert.ok(Math.hypot(p.x-x,p.y-y)<1e-5 && p.z>5);
  }
});
