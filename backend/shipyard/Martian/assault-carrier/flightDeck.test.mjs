import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { lander } from './dropshipHull.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';
import { flightDisplays } from './flightDeck.mjs';
import { seatPilots } from './landingCrew.mjs';

test('the wider deck fits within the original shell and clears the suited ladder landing', () => {
  const craft = lander(true);
  dropshipInterior(craft,true,false);
  seatPilots(craft);
  craft.updateMatrixWorld(true);
  const shell = craft.getObjectByName('Chariot pressure hull');
  for (const side of [-1,1]) {
    const inside = new Raycaster(new Vector3(0,1.67,6.05),new Vector3(side,0,0));
    const outside = new Raycaster(new Vector3(side*4,1.67,6.05),new Vector3(-side,0,0));
    assert.ok(Math.abs(outside.intersectObject(shell)[0].point.x-side*2.93)<1e-5);
    assert.ok(Math.abs(inside.intersectObject(shell)[0].distance-2.36)<1e-5);
    const [panel] = inside.intersectObject(craft);
    assert.equal(panel.object.parent.name,'Flight deck liner');
    assert.ok(Math.abs(panel.distance-2.208)<1e-5);
    // Follow the new strip outside the old 2.15 m wall through every
    // change of slab, including both sides of the moving hatch pocket.
    for (const z of [3.2,3.65,4.24,4.68,5.4,7.375,8.61]) {
      const down = new Raycaster(new Vector3(side*2.225,.29,z),new Vector3(0,-1,0),0,.1);
      assert.ok(Math.abs(down.intersectObject(craft)[0]?.point.y-.25)<1e-5,'deck at '+[side,z]);
    }
  }
  // The full sweep between the mission stops has room for a 2.24 m suit
  // standing on a tread, even beneath the light grilles and their clamps.
  const landing = new Box3(new Vector3(-1.94,.267,4.8),new Vector3(1.94,2.507,6.9));
  craft.traverse(part=>{
    if (part.isMesh) assert.ok(!landing.intersectsBox(new Box3().setFromObject(part,true)),part.parent.name);
  });
});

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
