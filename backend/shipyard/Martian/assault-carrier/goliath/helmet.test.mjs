import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { callsign } from './browPlate.mjs';
import { createGoliath } from './rig.mjs';

for (const detail of ['hero','rack']) {
  const {root,pose,dispose} = createGoliath({detail});
  after(dispose);
  root.updateMatrixWorld(true);
  const head = root.getObjectByName('Helmet');
  const hero = detail === 'hero';
  const brow = 2181;
  const surfaces = [];
  head.traverseVisible(part => {
    if (part.isMesh && part.material.visible) surfaces.push(part);
  });

  // Probe the visible surface of the assembled helmet in rest-pose millimetres.
  function front(x,z) {
    const ray = new Raycaster(new Vector3(x/1000,-1,z/1000),new Vector3(0,1,0),0,1);
    const hits = ray.intersectObjects(surfaces,false);
    const [hit] = hits;
    assert.ok(hit,'gap at '+[x,z]);
    return {finish:hit.object.material.name,depth:hit.point.y*1000,hits};
  }

  test(detail+' visor spans the eye line and tapers under the brow and into the chin', () => {
    // Height, clear half-width and first sample on the surrounding shell.
    for (const [z,clear,shell] of [[2124,36,84],[2070,84,104],[1999,68,90],[1937,24,56]]) {
      for (const x of [-clear,-clear/2,0,clear/2,clear]) {
        assert.equal(front(x,z).finish,'Goliath visor','blocked at '+[x,z]);
      }
      for (const x of [-shell,shell]) assert.notEqual(front(x,z).finish,'Goliath visor');
    }
    const center = front(0,2070).depth;
    for (const x of [-80,80]) assert.ok(front(x,2070).depth-center > 30,'flat visor at '+x);
  });

  test(detail+' helmet has two exposed cheek lights below the eye line', () => {
    const lens = hero ? 'Goliath light' : 'Goliath gold';
    for (const x of [-103,103]) {
      const line = Array.from({length:17},(_,i) => front(x,1999+i-8).finish);
      assert.ok(line.includes('Goliath gold'),'missing lamp core at '+x);
      assert.ok(line.lastIndexOf(lens)-line.indexOf(lens) >= 9,'obscured lens at '+x);
    }
  });

  test(detail+' helmet has a raised, rimmed brow plate', () => {
    const face = hero ? 'Goliath steel' : 'Goliath edge';
    const rim = hero ? 'Goliath oxide' : 'Goliath copper';
    for (const s of [-1,1]) {
      const side = front(s*37,brow);
      const shell = side.hits.find(hit => hit.object.material.name === 'Goliath plate');
      assert.equal(side.finish,face);
      assert.ok(shell && shell.point.y*1000-side.depth > .5,'flush nameplate');
      assert.equal(front(0,brow+s*9).finish,face);
      assert.ok([40,42,44,46].some(x => front(s*x,brow).finish === rim),'missing side rim');
      assert.ok([13,15,17].some(h => front(0,brow+s*h).finish === rim),'missing horizontal rim');
    }
  });

  if (!hero) continue;

  test('NOMAD engraving matches the backpack callsign', () => {
    assert.equal(callsign,'NOMAD');
    // Probe the left stem of each letter and the open centres of O and D.
    for (const x of [-31.6,-19.5,-6.2,10.7,22.5]) {
      assert.equal(front(x,brow).finish,'Goliath rubber','missing stroke at '+x);
    }
    for (const x of [-14.7,26.6]) assert.equal(front(x,brow).finish,'Goliath steel');
  });

  test('raised crown catches clear the deckhead when standing and looking up', () => {
    pose({headPitch:.4});
    root.updateMatrixWorld(true);
    const height = new Box3().setFromObject(head,true).max.z;
    pose();
    root.updateMatrixWorld(true);
    assert.ok(height <= 2.240001,'crown height '+height);
  });
}
