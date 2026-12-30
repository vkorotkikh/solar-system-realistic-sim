import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { callsign } from './browPlate.mjs';
import { createGoliath } from './rig.mjs';

test('the chin clears the collar when firing down while backpedaling', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const head = root.getObjectByName('Helmet');
  const torso = root.getObjectByName('Torso');
  // The turned chin passes over the left front of the ring. Probe the
  // two facing surfaces along a line fixed in the torso, 80 mm long.
  const low = new Vector3(.0994,-.0656,head.position.z-.06);
  pose({weapon:'rifle',kick:1,headPitch:-.92,travelAngle:Math.PI,
    stride:1,gaitPhase:13*Math.PI/8,time:3.2});
  root.updateMatrixWorld(true);
  torso.localToWorld(low);
  const up = new Vector3(0,0,1).transformDirection(torso.matrixWorld);
  const high = low.clone().addScaledVector(up,.08);
  const [chin] = new Raycaster(low,up,0,.08).intersectObject(head);
  const [ring] = new Raycaster(high,up.clone().negate(),0,.08)
    .intersectObjects(torso.children.filter(p => p.isMesh),false);
  assert.ok(chin && ring,'missing chin or collar');
  assert.ok(chin.distance+ring.distance > .08,'chin intersects collar under recoil');
});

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

  test(detail+' visor preserves the seal and only reveals an occupied suit', () => {
    const glass = front(0,2048).hits[0].object.material;
    const face = surfaces.find(part => part.material.name==='Goliath wearer');
    assert.equal(glass.transparent,hero);
    assert.equal(Boolean(face),hero);
    if (!hero) return;
    assert.ok(glass.opacity>0 && glass.opacity<1 && !glass.depthWrite);
    assert.ok(face.material.vertexColors);
    const {position,color} = face.geometry.attributes;
    assert.equal(color.count,position.count);
    function inside(x,z) {
      const {hits,finish} = front(x,z);
      assert.equal(finish,'Goliath visor');
      const skin = hits.find(hit=>hit.object.material!==glass);
      assert.equal(skin.object,face,'liner obstructs face at '+[x,z]);
      assert.ok(skin.distance-hits[0].distance>.03,'too close to glass at '+[x,z]);
      return skin;
    }
    const nose = inside(0,2011);
    for (const x of [-32,32]) {
      const pupil = inside(x,2048);
      const white = inside(x+Math.sign(x)*9,2048);
      assert.ok(pupil.distance-nose.distance>.02,'missing nose relief');
      const red = hit=>color.getX(hit.face.a);
      assert.ok(red(pupil)<red(white),'missing pupil at '+x);
    }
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
