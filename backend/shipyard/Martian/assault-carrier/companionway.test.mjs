import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { companionway, setHatch } from './companionway.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';

function probe(group,origin,direction,length) {
  return new Raycaster(new Vector3(...origin),new Vector3(...direction),0,length)
    .intersectObject(group)[0];
}

test('the static hatch and reset live leaves seal both sides of the deck', () => {
  const fixed = new Group(), live = new Group(), leaves = [new Group(),new Group()];
  companionway(fixed);
  companionway(live,leaves);
  live.add(...leaves);
  setHatch(leaves,.73);
  setHatch(leaves,0);
  fixed.updateMatrixWorld(true);
  live.updateMatrixWorld(true);
  for (const x of [-.575,-.3,0,.3,.575]) for (const z of [3.81,4.24,4.67]) {
    for (const dir of [-1,1]) {
      const from = [x,.14-.2*dir,z], axis = [0,dir,0];
      const closed = probe(fixed,from,axis,.4);
      assert.ok(closed,'sealed at '+[x,z]);
      assert.equal(probe(live,from,axis,.4)?.distance,closed.distance);
    }
  }
});

test('the pressure plugs drop off the gasket before sliding into empty pockets', () => {
  const frame = new Group(), leaves = [new Group(),new Group()];
  companionway(frame,leaves);
  const fixed = frame.children.map(m => new Box3().setFromObject(m,true));
  for (const t of [0,.1,.23,.5,.9,1,.44,.15,NaN]) {
    setHatch(leaves,t);
    for (const leaf of leaves) {
      const {x,y} = leaf.position;
      if (t<=.23) assert.equal(Math.abs(x),0);
      if (t>=.23) assert.equal(y,-.036);
      if (!Number.isFinite(t)) assert.equal(leaf.position.length(),0);
      leaf.updateMatrixWorld(true);
      for (const piece of leaf.children) {
        // Allow flush mating surfaces and floating point roundoff.
        const bounds = new Box3().setFromObject(piece,true).expandByScalar(-1e-5);
        assert.ok(!fixed.some(b => b.intersectsBox(bounds)),'frame collision at '+t);
      }
    }
  }
});

test('the open cabin clears a continuous ladder path and provides all nine grips', () => {
  const cabin = new Group(), leaves = [new Group(),new Group()];
  dropshipInterior(cabin,true,false,leaves);
  cabin.add(...leaves);
  setHatch(leaves,1);
  cabin.updateMatrixWorld(true);
  for (const x of [-.46,0,.46]) for (const z of [4.04,4.4,4.64]) {
    assert.equal(probe(cabin,[x,-2.45,z],[0,1,0],4.6),undefined,'open at '+[x,z]);
  }
  for (const s of [-1,1]) {
    for (let i=0;i<9;i++) {
      const grip = probe(cabin,[s*.21,-2.299+i*.268+.017,4.4],[0,0,-1],.5);
      assert.ok(Math.abs(grip.point.z-4.018)<.001);
    }
    for (const y of [.72,1.149]) {
      const rail = probe(cabin,[0,y,4],[s,0,0],.69);
      assert.ok(Math.abs(rail.distance-.647)<.003);
    }
  }
});
