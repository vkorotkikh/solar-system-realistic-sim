import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { rifleReload } from './reload.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';

function palm(parent,side) {
  const wrist = parent.getObjectByName(side>0 ? 'Left wrist' : 'Right wrist');
  const bend = wrist.position.angleTo(wrist.position.clone().applyQuaternion(wrist.quaternion));
  assert.ok(bend < .85,'wrist folded through bracer');
  return wrist.localToWorld(new Vector3(-side*.042,-.032,-.093));
}

test('visor and suit exchange magazines together, with the trigger hand planted', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  const camera = new PerspectiveCamera(62,1.6,.035,85);
  const sight = createSight(camera,root);
  t.after(sight.dispose);
  t.after(dispose);
  const {release,swap,insert,seat,chamber} = rifleReload;
  const cycle = [0,.12,release,.32,swap,insert,.62,seat,(seat+chamber)/2,chamber,.92,1];
  for (const headPitch of [-.92,0,.85]) {
    // Jump backward and reset partway through as when changing views or
    // resuming a paused reload. Neither view may rely on the previous pose.
    for (const reload of [...cycle,.36,.68,0]) {
      pose({weapon:'rifle',headPitch,reload});
      sight.update('rifle',0,0,headPitch,reload);
      for (const parent of [root,camera]) {
        const rifle = parent.getObjectByName('Rifle muzzle').parent;
        const fresh = rifle.getObjectByName('Rifle magazine');
        const spent = rifle.getObjectByName('Spent magazine');
        const slide = rifle.getObjectByName('Rifle slide');
        assert.equal(spent.visible,reload>=release && reload<swap);
        assert.equal(fresh.visible,reload<release || reload>=insert);
        assert.equal(slide.position.y>0,reload>seat && reload<chamber);
        const magazine = spent.visible ? spent : fresh;
        if (reload===.32 || reload===.62) assert.ok(magazine.position.z<-.2);
        if (reload===release || reload>=seat) assert.equal(magazine.position.z,-.036);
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
