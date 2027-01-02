import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { bay } from '../boardingBay.mjs';
import { pod } from './pod.mjs';
import { trainerGantry } from './trainerGantry.mjs';
import { trainerPlan } from './trainerPlan.mjs';

const forward=new Vector3(0,-1,0),aft=new Vector3(0,1,0);
function build() {
  const root=new Group(),plan=trainerPlan(1);
  const update=trainerGantry(root,plan);
  root.updateMatrixWorld();
  return {root,plan,update};
}

test('the open gangway leads directly to the flight cabin, including its occupied seats',()=>{
  const {root,plan}=build();
  const passengers=pod(root,{...plan,exit:null});
  passengers({},false,0);
  root.updateMatrixWorld();
  assert.ok(root.getObjectByName('Boarding clamps'));
  assert.ok(root.getObjectByName('Goliath Mk II reserves'));
  assert.equal(root.getObjectByName('Lift to deck 2'),undefined);
  const start=plan.insertion.y;
  for (const x of [-1.189,0,1.189]) for (const z of [.01,.061,1.139,1.368,2.048,2.499]) {
    const toward=new Raycaster(new Vector3(x,start,z),forward,0,start-8.54);
    const back=new Raycaster(new Vector3(x,8.54,z),aft,0,start-8.54);
    assert.equal(toward.intersectObject(root).length,0,'forward '+[x,z]);
    assert.equal(back.intersectObject(root).length,0,'aft '+[x,z]);
  }
  const up=new Vector3(0,0,1),down=new Vector3(0,0,-1);
  for (const y of [13.34,13.45,13.62,13.66]) for (const x of [-1.189,0,1.189]) {
    const [liner]=new Raycaster(new Vector3(x,y,2.048),up).intersectObject(root);
    assert.ok(liner?.point.z>=2.76 && liner.point.z<2.8,'aft overhead at '+[x,y]);
  }
  // The pit is visible between adjacent bearing bars on both sides.
  for (const x of [-.557,.557]) {
    const deckAt=y=>new Raycaster(new Vector3(x,y,.4),down).intersectObject(root)[0]?.point.z;
    assert.ok(Math.abs(deckAt(16.5+1/21))<.006);
    assert.ok(Math.abs(deckAt(16.5+1.5/21)+bay.pitch)<.001);
  }
  for (const y of [23.6,18.74,14.01,14,13.99,13.66,10]) {
    const [deck]=new Raycaster(new Vector3(0,y,.22),down).intersectObject(root);
    assert.ok(deck && Math.abs(deck.point.z)<.006,'deck seam at '+y);
  }
});

test('the two aft leaves meet inside the airlock collider and stow clear of the walkway',()=>{
  const {root,plan,update}=build();
  const {y,hy,hx}=plan.airlock;
  const signal=root.getObjectByName('Aft lock signal').material;
  const ready=signal.color.clone();
  const hits=x=>new Raycaster(new Vector3(x,y-.5,1.369),aft,0,1).intersectObject(root);
  update(.5);
  root.updateMatrixWorld();
  assert.equal(hits(0).length,0);
  for (const s of [-1,1]) assert.ok(hits(s*.81).length);
  update(1);
  root.updateMatrixWorld();
  assert.ok(!signal.color.equals(ready));
  for (const x of [-hx+.01,-.57,0,.57,hx-.01]) {
    const [hit]=hits(x);
    assert.equal(hit?.object.name,'Aft transfer door');
    assert.ok(Math.abs(hit.point.y-y)<=hy);
  }
  update(0);
  root.updateMatrixWorld();
  assert.ok(signal.color.equals(ready));
  for (const x of [-hx+.01,0,hx-.01]) assert.equal(hits(x).length,0);
});

test('the fixed shell fits all four storeys and leaves the breach insert completely clear',()=>{
  const {root,plan}=build();
  const {halfWidth:w,front,maxY,pitch}=bay;
  const bounds=new Box3().setFromObject(root);
  assert.ok(bounds.min.x>=-w-.161 && bounds.max.x<=w+.161);
  assert.ok(bounds.min.y>=front-.001 && bounds.max.y<=maxY+.161);
  assert.ok(bounds.min.z>=-pitch-.161 && bounds.min.z<=-pitch);
  assert.ok(bounds.max.z>=3*pitch && bounds.max.z<=3*pitch+.161);
  for (const x of [-plan.gate.hx+.002,0,plan.gate.hx-.002]) {
    for (const z of [.01,1.368,2.49,3.359]) {
      const ray=new Raycaster(new Vector3(x,front-.1,z),aft,0,.66);
      assert.equal(ray.intersectObject(root).length,0,'fixed wall in insert '+[x,z]);
    }
  }
  for (const z of [3.51,5,9]) {
    const ray=new Raycaster(new Vector3(0,front-.1,z),aft,0,.66);
    assert.ok(ray.intersectObject(root).length,'missing deck plating at '+z);
  }
  // Keep repeated grate bars, ribs, liners and fittings instanced.
  let meshes=0,triangles=0;
  root.traverse(node=>{
    if (!node.isMesh) return;
    const g=node.geometry;
    triangles+=(node.count ?? 1)*(g.index?.count ?? g.attributes.position.count)/3;
    meshes++;
  });
  assert.ok(meshes<=28 && triangles<72000,JSON.stringify({meshes,triangles}));
});
