import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { outboardJets, sternJet } from './manifold.mjs';
import { podTip } from './missilePod.mjs';
import { rifleReload } from './reload.mjs';
import { animateReload, makeRifle } from './rifle.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';

function palm(parent,side) {
  const wrist = parent.getObjectByName(side>0 ? 'Left wrist' : 'Right wrist');
  const bend = wrist.position.angleTo(wrist.position.clone().applyQuaternion(wrist.quaternion));
  assert.ok(bend < .85,'wrist folded through bracer');
  return wrist.localToWorld(new Vector3(-side*.042,-.032,-.093));
}

test('the charging handle follows recoil in both views and returns for the next shot', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  const camera = new PerspectiveCamera(62,1.6,.035,85);
  const sight = createSight(camera,root);
  t.after(sight.dispose);
  t.after(dispose);
  const slide = root.getObjectByName('Rifle slide');
  const visorSlide = camera.getObjectByName('Rifle slide');
  // Use the decay and automatic fire interval from the range. A frame
  // jump must not leave the action open for the next round.
  for (const elapsed of [0,.05,.1,0,.1]) {
    const kick = Math.exp(-15*elapsed);
    pose({weapon:'rifle',kick});
    sight.update('rifle',kick);
    assert.equal(visorSlide.position.y,slide.position.y);
    assert.equal(slide.position.y>0,elapsed<.1);
    if (!elapsed) assert.equal(slide.position.y,.065);
    else assert.ok(slide.position.y<.065);
    assert.ok(palm(camera,-1).distanceTo(visorSlide.parent.getWorldPosition(new Vector3()))<1e-6);
  }
  // The carriage pauses against the rear stop before the faster return.
  const travel = reload => {
    pose({weapon:'rifle',reload});
    sight.update('rifle',0,0,0,reload);
    assert.equal(visorSlide.position.y,slide.position.y);
    return slide.position.y;
  };
  assert.equal(travel(rifleReload.seat),0);
  assert.equal(travel(.766),.065);
  assert.equal(travel(.772),.065);
  assert.ok(travel(.74)<travel(.78));
  assert.equal(travel(rifleReload.chamber),0);
});

test('the rifle stays batched and its action resets after invalid samples', () => {
  const rifle = makeRifle();
  let batches = 0;
  rifle.traverseVisible(mesh => { if (mesh.isMesh) batches++; });
  assert.ok(batches<=16);
  const slide = rifle.getObjectByName('Rifle slide');
  const magazine = rifle.getObjectByName('Rifle magazine');
  for (const bad of [NaN,Infinity,-Infinity]) {
    animateReload(rifle,.48);
    animateReload(rifle,bad,0,bad);
    assert.equal(slide.position.y,0);
    assert.ok(!rifle.getObjectByName('Spent magazine').visible);
    assert.ok(magazine.visible);
    assert.deepEqual(magazine.position.toArray(),[0,.124,-.036]);
  }
});

test('visor and suit exchange magazines together, with the trigger hand planted', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  const camera = new PerspectiveCamera(62,1.6,.035,85);
  const sight = createSight(camera,root);
  t.after(sight.dispose);
  t.after(dispose);
  const {release,swap,insert,dropEnd,seat,chamber} = rifleReload;
  const cycle = [0,.12,release,.32,swap,.46,insert,.62,seat,(seat+chamber)/2,chamber,.92,1];
  for (const headPitch of [-.92,0,.85]) {
    // Jump backward and reset partway through as when changing views or
    // resuming a paused reload. Neither view may rely on the previous pose.
    for (const reload of [...cycle,.36,.68,0]) {
      pose({weapon:'rifle',headPitch,reload});
      sight.update('rifle',0,0,headPitch,reload);
      for (const parent of [root,camera]) {
        const rifle = parent.getObjectByName('Rifle muzzle').parent;
        const fresh = rifle.getObjectByName('Rifle magazine');
        const fingers = parent.getObjectByName('Left wrist').children.find(mesh => mesh.morphTargetInfluences);
        const open = reload>0 && reload<release || reload>swap && reload<insert || reload>chamber && reload<1;
        assert.equal(fingers.morphTargetInfluences.some(v => v>0),open);
        const spent = rifle.getObjectByName('Spent magazine');
        const slide = rifle.getObjectByName('Rifle slide');
        assert.equal(spent.visible,reload>=release && reload<dropEnd);
        assert.equal(fresh.visible,reload<release || reload>=insert);
        assert.equal(slide.position.y>0,reload>seat && reload<chamber);
        const magazine = reload>=release && reload<=swap ? spent : fresh;
        if (reload===.32 || reload===.62) assert.ok(magazine.position.z<-.2);
        if (reload===release || reload>=seat) {
          assert.equal(magazine.position.z,-.036);
          assert.ok(magazine.position.y>.09,'magazine must seat behind the trigger hand');
        }
        assert.ok(rifle.worldToLocal(palm(parent,-1)).length()<1e-6);
        const support = rifle.worldToLocal(palm(parent,1));
        if (reload>=release && reload<=chamber && magazine.visible) {
          assert.ok(support.distanceTo(magazine.position)<1e-6);
        } else if (reload===0 || reload===1) {
          assert.ok(support.distanceTo(new Vector3(0,-.34,0))<1e-6);
        }
      }
    }
  }
});

test('one recessed muzzle sits on the firing marker and the pack carries the same shell when stowed', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const dock = root.getObjectByName('Docked rifle');
  const muzzle = root.getObjectByName('Rifle muzzle');
  const gun = muzzle.parent;
  root.updateMatrixWorld(true);
  assert.equal(root.getObjectsByProperty('name','Rifle muzzle').length,1);
  const cast = x => new Raycaster(muzzle.localToWorld(new Vector3(x,-.05,0)),
    new Vector3(0,1,0)).intersectObject(gun)[0];
  assert.ok(Math.abs(cast(.014).distance-.05)<1e-6);
  assert.ok(cast(0).distance>cast(.014).distance+.01);

  const p = new Vector3();
  for (const mesh of gun.children) {
    if (!mesh.isMesh || mesh.material.transparent) continue;
    assert.ok(dock.children.some(copy => copy.geometry===mesh.geometry && copy.material===mesh.material));
    const points = mesh.geometry.attributes.position;
    for (let i=0; i<points.count; i++) {
      p.fromBufferAttribute(points,i).sub(muzzle.position);
      if (p.y<.04) assert.ok(Math.hypot(p.x,p.z)<.03,'second muzzle at the nose');
    }
  }
  // The cradle moves rigidly with the pack. Check its geometry against
  // the launch path and each jet in the authored rest frame.
  for (const tip of [sternJet,...outboardJets,{position:podTip,axis:[0,0,1],radius:.03}]) {
    const lip = new Vector3(...tip.position), axis = new Vector3(...tip.axis);
    dock.parent.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const points = mesh.geometry.attributes.position;
      for (let i=0; i<points.count; i++) {
        p.fromBufferAttribute(points,i).applyMatrix4(mesh.matrixWorld).sub(lip);
        p.addScaledVector(axis,-Math.max(0,p.dot(axis)));
        assert.ok(p.length()>2*tip.radius,'stowed rifle obstructs exhaust or launcher');
      }
    });
  }
  for (const options of [{weapon:'wrist',stride:1,gaitPhase:2},{weapon:'rifle',kick:1},
    {weapon:'missile',airborne:true,boost:true},{landing:1}]) {
    pose(options);
    assert.equal(gun.visible,options.weapon==='rifle');
    assert.equal(dock.visible,!gun.visible);
  }
});
