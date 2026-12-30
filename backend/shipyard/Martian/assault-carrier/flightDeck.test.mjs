import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { dropshipInterior } from './dropshipInterior.mjs';
import { flightDisplays } from './flightDeck.mjs';
import { seatPilots } from './landingCrew.mjs';

test('both pilots and the ladder landing have sight lines to the flight instruments', () => {
  const cabin = new Group();
  dropshipInterior(cabin,true,false);
  flightDisplays(cabin);
  assert.equal(cabin.getObjectByName('Flight displays'),undefined,'no browser texture needed in Node');
  cabin.updateMatrixWorld(true);
  const landing = new Vector3(0,2.3,5.43);
  function visible(eye,panel) {
    const aim = panel.getWorldPosition(new Vector3()).sub(eye).normalize();
    const [hit] = new Raycaster(eye,aim).intersectObject(cabin);
    assert.equal(hit?.object.parent.name,panel.name,'clear view of '+panel.name+' from '+eye.toArray());
  }
  visible(landing,cabin.getObjectByName('Reference chart'));
  for (const pilot of cabin.getObjectsByProperty('name','Flight station')) {
    const eye = pilot.localToWorld(new Vector3(0,1.447,.004));
    const controls = pilot.getObjectByName('Flight instruments');
    const upper = cabin.getObjectsByProperty('name','Flight repeater')
      .find(panel=>Math.sign(panel.position.x)===Math.sign(eye.x));
    for (const panel of [controls,upper]) {
      visible(landing,panel);
      visible(eye,panel);
    }
    assert.equal(pilot.getObjectsByProperty('name','Rudder pedal').length,2);
    assert.ok(pilot.getObjectByName('Flight yoke'));
  }
});

test('the live crew hold both yokes without masking the instrument centers or seat numbers', () => {
  const cabin = new Group();
  dropshipInterior(cabin,true,false);
  assert.equal(cabin.getObjectByName('Chariot pilot'),undefined);
  seatPilots(cabin);
  cabin.updateMatrixWorld(true);
  assert.equal(cabin.getObjectsByProperty('name','Chariot pilot').length,2);
  const landing = new Vector3(0,2.29,5.43);
  function sight(target,offset=new Vector3()) {
    const aim = target.localToWorld(offset).sub(landing).normalize();
    return new Raycaster(landing,aim).intersectObject(cabin)[0]?.object;
  }
  for (const name of ['Flight instruments','Flight repeater','Reference chart']) {
    for (const display of cabin.getObjectsByProperty('name',name)) {
      assert.ok(sight(display)?.parent===display,name);
    }
  }
  for (const station of cabin.getObjectsByProperty('name','Flight station')) {
    const pilot = station.getObjectByName('Chariot pilot');
    const helmet = pilot.getObjectByName('Flight helmet');
    assert.ok(sight(helmet,new Vector3(0,.258,0))?.parent===helmet);
    station.getObjectByName('Pilot identifier').traverse(part=>{
      if (part.isMesh) assert.equal(sight(part)?.material.name,'cream');
    });
    const yoke = station.getObjectByName('Flight yoke');
    const gloves = pilot.getObjectsByProperty('name','Flight glove');
    assert.equal(gloves.length,2);
    for (const glove of gloves) {
      const palm = yoke.worldToLocal(glove.getWorldPosition(new Vector3()));
      const handle = new Vector3(Math.sign(palm.x)*.199,.042,0);
      assert.ok(palm.distanceTo(handle)<.01,'glove centered on the grip');
    }
  }
});
