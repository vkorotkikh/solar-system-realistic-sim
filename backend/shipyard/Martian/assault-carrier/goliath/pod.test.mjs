import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { breach } from './breach.mjs';
import { createDeployment, deployments } from './deployment.mjs';
import { createField } from './houseView.mjs';
import { createLean } from './lean.mjs';
import { pod } from './pod.mjs';
import { createGoliath } from './rig.mjs';
import { createRoutes } from './route.mjs';
import { shipPlan } from './shipPlan.mjs';

function cabin() {
  const root=new Group(), plan=shipPlan();
  const passengers=pod(root,plan);
  root.updateMatrixWorld();
  return {root,plan,shell:root.getObjectByName('Boarding pod'),passengers};
}

test('both suits fit behind the collar and the entire inner hatch stays clear',()=>{
  const {root,plan,shell}=cabin();
  const {walkable,refresh}=createRoutes(plan);
  const {gate,wing}=plan;
  assert.ok(walkable(plan.spawn,wing));
  const model=breach(root,plan);
  const clamps=shell.getObjectByName('Boarding clamps');
  const signal=shell.getObjectByName('Collar signal').material;
  const initial=signal.emissive.clone(), resting=clamps.position.y;
  const forward=new Vector3(0,-1,0);
  function checkAperture() {
    shell.updateMatrixWorld();
    // Between the boot rails and then across the full width of the throat.
    for (const [width,y] of [[1.18,plan.spawn.y],[gate.hx-.002,8.54]]) {
      for (const x of [-width,0,width]) for (const z of [.01,1.368,2.048,2.49]) {
        const ray=new Raycaster(new Vector3(x,y,z),forward,0,y-gate.collar.y);
        assert.equal(ray.intersectObject(shell).length,0,`inner hatch at ${x}, ${z}`);
      }
    }
  }
  checkAperture();
  const landing={x:0,y:5};
  assert.equal(walkable(plan.spawn,landing),false);
  gate.opening=true;
  assert.ok(model.update(4.2));
  assert.ok(clamps.position.y<resting && !initial.equals(signal.emissive));
  checkAperture();
  gate.opening=false;
  gate.open=true;
  refresh();
  for (const origin of [plan.spawn,wing]) assert.ok(walkable(origin,landing));
  gate.open=false;
  model.update(0);
  assert.ok(initial.equals(signal.emissive));
  assert.equal(clamps.position.y,resting);
});

test('a leaned visor clears the occupied seats, slack harnesses and aft lock',()=>{
  const {plan,shell}=cabin();
  const field=createField(plan), lean=createLean(field);
  for (const [x,y] of [[.7,9.14],[-.7,10.34],[.7,11.54],[-.7,12.74],[0,13.18]]) {
    const right=new Vector3(Math.sign(x),x ? 0 : 1,0);
    for (const z of [1.368,2.048]) {
      const eye=new Vector3();
      lean.reset();
      for (let i=0;i<10;i++) lean.update(eye.set(x,y,z),right,1,.1);
      assert.ok(lean.amount>0);
      const [hit]=new Raycaster(eye,right).intersectObject(shell);
      assert.ok(hit && hit.distance>.11 && hit.distance<(x ? 1.65 : .48),JSON.stringify({x,y,z}));
    }
  }
});

test('a lift replaces the boarding pod on subsequent decks',()=>{
  for (const deck of [2,3]) {
    const root=new Group();
    pod(root,shipPlan(deck));
    assert.ok(root.getObjectByName('Lift arrival'));
    assert.equal(root.getObjectByName('Boarding pod'),undefined);
  }
});

test('the compact lining and canted lights stay above the 2.76 m aisle clearance',()=>{
  const {shell}=cabin();
  for (const x of [-1.19,0,1.19]) for (const y of [8.605,8.99,9.74,10.085,10.45,12.95,13.34]) {
    const ray=new Raycaster(new Vector3(x,y,2.048),new Vector3(0,0,1));
    const [top]=ray.intersectObject(shell);
    assert.ok(top?.point.z>=2.759 && top.point.z<=2.951,`roof over ${x}, ${y} at ${top?.point.z}`);
  }
});

test('both overhead rails are within gauntlet reach and clear the deploying suits',()=>{
  const {shell}=cabin();
  const {root,pose,dispose}=createGoliath({field:true});
  const up=new Vector3(0,0,1), down=new Vector3(0,0,-1);
  let underside=Infinity;
  for (const side of [-1,1]) {
    const joint=name=>root.getObjectByName((side<0 ? 'Right ' : 'Left ')+name);
    // Wrist to curled palm along the glove in aim.mjs.
    const reach=joint('elbow').position.length()+joint('wrist').position.length()+.093;
    const x=side*1.26;
    function railAt(y) {
      const [bottom]=new Raycaster(new Vector3(x,y,2.30),up).intersectObject(shell);
      assert.ok(bottom && bottom.point.z<2.43,`missing rail at ${x}, ${y}`);
      underside=Math.min(underside,bottom.point.z);
      return bottom.point;
    }
    for (const saddle of [8.605,9.74,10.94,12.14,13.275]) railAt(saddle);
    for (const station of [9.14,10.34,11.54,12.74]) {
      railAt(station);
      for (const offset of [-.24,.24]) {
        const y=station+offset, bottom=railAt(y);
        const [top]=new Raycaster(new Vector3(x,y,2.61),down).intersectObject(shell);
        const diameter=top.point.z-bottom.z;
        assert.ok(diameter>.05 && diameter<.065);
        root.position.set(side*.71,y,0);
        const shoulder=joint('shoulder').getWorldPosition(new Vector3());
        const grip=bottom.lerp(top.point,.5);
        assert.ok(shoulder.distanceTo(grip)<reach);
      }
    }
  }
  const suit=new Box3(), eye=new Vector3();
  for (const seat of deployments) {
    const deploy=createDeployment(root,seat);
    for (let i=0;i<=100;i++) {
      const time=i*.04;
      pose({time,weapon:'rifle'});
      deploy(time,eye);
      root.updateMatrixWorld();
      assert.ok(suit.setFromObject(root).max.z+.08<underside,`headroom at ${time}`);
    }
  }
  dispose();
});

test('only the four parked reserves retain fixed belts, with the aft pair of seats free',()=>{
  const {shell,passengers}=cabin();
  const web=shell.getObjectByName('Four-point restraints');
  const releasing=shell.getObjectByName('Releasing restraints');
  const riders=shell.getObjectByName('Goliath Mk II reserves');
  assert.ok(riders.children.every(mesh=>mesh.count===4));
  for (const side of [-1,1]) for (const y of [9.14,10.34,11.54,12.74]) {
    const ray=new Raycaster(new Vector3(0,y+.115,1.33),new Vector3(side,0,0));
    const [strap]=ray.intersectObject(web);
    const [occupant]=ray.intersectObject(riders);
    const departing=deployments.some(seat=>seat.s===side && seat.y===y);
    assert.equal(ray.intersectObject(releasing).length>0,departing);
    if (y===12.74 || departing) assert.ok(!occupant && !strap);
    else assert.ok(strap && occupant && strap.distance<occupant.distance);
  }
  passengers({},false,4);
  for (const {s,y} of deployments) {
    const ray=new Raycaster(new Vector3(0,y,1.149),new Vector3(s,0,0),0,2);
    assert.equal(ray.intersectObject(shell).length,0,'latch or belt left in the air');
  }
});
