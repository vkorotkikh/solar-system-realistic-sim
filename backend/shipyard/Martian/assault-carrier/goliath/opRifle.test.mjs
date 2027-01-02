import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { opRifle } from './opRifle.mjs';

test('carbine fits its dropped body, reaches both palms and has a recessed bore at the shot origin', () => {
  const marker = new Group();
  opRifle(marker,0);
  const body = marker.getObjectByName('UNN service carbine');
  const bounds = new Box3().setFromObject(body,true);
  assert.ok(bounds.min.x>=0 && bounds.max.x===.5);
  assert.ok(bounds.min.y>=-.045 && bounds.max.y<=.045);
  assert.ok(bounds.min.z>=-.226 && bounds.max.z<=.08);
  for (const side of [-1,1]) {
    const palm = new Vector3(side<0 ? .182 : .325,side*.055,-.115);
    const grip = new Raycaster(palm,new Vector3(0,-side,0)).intersectObject(body)[0];
    assert.ok(grip.distance>.025 && grip.distance<.045);
  }
  const cast = z => new Raycaster(new Vector3(.6,0,z),new Vector3(-1,0,0))
    .intersectObject(body)[0].distance;
  assert.ok(Math.abs(cast(.012)-.1)<1e-6);
  assert.ok(cast(0)>cast(.012)+.01);
});

test('muzzle flash follows the shot clock and clears on death, reset or an invalid timer', () => {
  const marker = new Group();
  const rifle = opRifle(marker,2);
  const flash = marker.getObjectByName('Carbine muzzle flash');
  assert.ok(flash.position.equals(new Vector3(.5,0,0)));
  assert.equal(flash.visible,false);
  rifle.update({health:100,flash:.09},.01);
  assert.equal(flash.visible,true);
  const peak = flash.material.opacity;
  rifle.update({health:100,flash:.07},.02);
  assert.ok(flash.material.opacity>0 && flash.material.opacity<peak);
  for (const timer of [0,.02,NaN,Infinity,undefined]) {
    rifle.update({health:100,flash:timer},0);
    assert.equal(flash.visible,false);
    assert.ok(flash.scale.toArray().every(Number.isFinite));
  }
  rifle.update({health:100,flash:.09},.1);
  assert.equal(flash.material.opacity,peak);
  rifle.update({health:0,flash:.09},.01);
  assert.equal(flash.visible,false);
});
