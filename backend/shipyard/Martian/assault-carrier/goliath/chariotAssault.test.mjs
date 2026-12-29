import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { landingRamp, touchdownY } from '../dropshipHull.mjs';
import { chariotAssault } from './chariotAssault.mjs';
import { hingeY, skiffFloor } from './earthPlan.mjs';

const deck = landingRamp.y-touchdownY;

test('Chariot seals the bow in flight and lowers its walking surface to the skid plane', () => {
  const {root,open} = chariotAssault();
  const ramp = root.getObjectByName('Boarding ramp');
  const leaf = ramp.getObjectByName('Ramp extension');
  const light = root.getObjectByProperty('isPointLight',true);
  const look = (x,h) => new Raycaster(
    new Vector3(x,13.6,deck+h),new Vector3(0,-1,0),0,20,
  ).intersectObject(root)[0];
  const deploy = progress => {
    open(progress);
    root.updateMatrixWorld();
  };
  deploy(0);
  const closed = ramp.rotation.x;
  assert.equal(look(0,1.9).object.parent,ramp);
  assert.equal(leaf.visible,false);
  assert.ok(light.color.r>light.color.g);
  deploy(.5);
  const partial = leaf.position.z;
  assert.ok(closed<ramp.rotation.x && ramp.rotation.x<0);
  assert.ok(leaf.visible);
  assert.ok(new Box3().setFromObject(leaf,true).min.z>0);
  deploy(1);
  assert.ok(leaf.position.z>partial);
  assert.ok(Math.abs(new Box3().setFromObject(leaf,true).min.z)<1e-5);
  assert.ok(light.color.g>light.color.r);

  // Probe both suits' approach from the aft seats through both door jambs.
  for (const x of [-1.44,0,1.44]) for (const h of [.06,1.9,2.24]) {
    assert.equal(look(x,h),undefined,`obstruction at x=${x}, h=${h}`);
  }
  assert.ok(look(1.49,1.9),'pressure door frame still in place');
  for (const x of [-.65,.65]) for (const y of [13.7,8,3.8,2,.3,.02,-.02,-1.5,-2.7,-3.3,-4.22]) {
    const floor = skiffFloor(x,hingeY+y);
    const [hit] = new Raycaster(
      new Vector3(x,y,floor+.2),new Vector3(0,0,-1),0,.3,
    ).intersectObject(root);
    assert.ok(hit && Math.abs(hit.point.z-floor)<.03,`deck or tread missing at ${x}, ${y}`);
  }
  for (const t of [0,-1,undefined,NaN]) {
    deploy(.72);
    deploy(t);
    assert.equal(ramp.rotation.x,closed);
    assert.equal(leaf.visible,false);
    assert.equal(look(0,1.9).object.parent,ramp);
    assert.ok(light.color.r>light.color.g);
  }
});
