import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { finishArmor } from './finish.mjs';
import { makeRifle } from './rifle.mjs';

const rifle = makeRifle();
rifle.updateMatrixWorld();
const shell = rifle.children.filter(p => p.isMesh && !p.material.transparent);

// Measure the finished fixed shell in its drawing units, without the
// moving shutter, slide or magazine masking missing parts of the shell.
function depth(x,y,z,dx,dy,dz) {
  const ray = new Raycaster(new Vector3(x,y,z).multiplyScalar(.001),new Vector3(dx,dy,dz));
  const hit = ray.intersectObjects(shell,false)[0];
  assert.ok(hit,'opening through the shell at '+[x,y,z]);
  return 1000*hit.distance;
}

test('all three rows of receiver recesses have a lip and an inner wall on both sides', () => {
  for (const s of [-1,1]) {
    for (const [start,z,pitch,count] of [[-345,139.5,80,4],[-216,113,41,5],[12,92,31,5]]) {
      for (let i=0;i<count;i++) {
        const y = start+pitch*i;
        const lip = depth(60*s,y+.45*pitch,z,-s,0,0);
        const recess = depth(60*s,y,z,-s,0,0)-lip;
        assert.ok(recess>1.5 && recess<5,'recess at '+[y,z]+' is '+recess+' mm deep');
      }
    }
  }
});

test('the open rear well guides the full magazine stem up to the feed lips', () => {
  for (const x of [-22,0,22]) for (const y of [94,124,154]) {
    const ceiling = depth(x,y,0,0,0,1);
    assert.ok(ceiling>=78 && ceiling<82,'blocked magazine at '+[x,y,ceiling]);
  }
  for (const s of [-1,1]) {
    const side = depth(0,124,52,s,0,0), end = depth(0,124,52,0,s,0);
    assert.ok(side>22 && side<28);
    assert.ok(end>30 && end<38);
  }
});

test('the finished rifle stays within its mesh budget and the paint stays on the shell', () => {
  let triangles = 0;
  rifle.traverseVisible(part => {
    if (part.isMesh) triangles += (part.geometry.index ?? part.geometry.attributes.position).count/3;
  });
  assert.ok(triangles<=13700,triangles+' triangles');
  const steel = shell.find(p => p.material.name==='Goliath steel');
  const limits = new Box3(new Vector3(-.038,-.419,.025),new Vector3(.038,.201,.252));
  steel.geometry.computeBoundingBox();
  assert.ok(limits.containsBox(steel.geometry.boundingBox),'markings escaped the raised panels');
});

test('the raised proof and its two fasteners sit above the curved comb', () => {
  const top = (x,y) => 200-depth(x,y,200,0,0,-1);
  const relief = top(7,50)-top(7,96);
  assert.ok(relief>1 && relief<3);
  for (const y of [34,76]) {
    const head = top(0,y)-top(5,y);
    assert.ok(head>.2 && head<.6);
  }
});

test('the sight and comb carry broad scratches using the same maps as the action', t => {
  t.after(finishArmor(rifle));
  const part = name => shell.find(p => p.material.name==='Goliath '+name);
  const comb = part('steel'), hood = part('orange');
  const slide = rifle.getObjectByName('Rifle slide').children[0].material;
  for (const {material} of [comb,hood]) {
    for (const key of ['map','normalMap','metalnessMap','roughnessMap']) {
      assert.ok(material[key]?.isDataTexture);
      assert.equal(material[key],slide[key]);
    }
    assert.ok(material.normalScale.x>part('rubber').material.normalScale.x);
  }
  // The whole visible length of the stock should fit on a single tile.
  const sample = y => new Raycaster(new Vector3(.018,y,.2),new Vector3(0,0,-1))
    .intersectObject(comb)[0].uv;
  const length = sample(.03).distanceTo(sample(.13));
  assert.ok(length>.2 && length<.4);
});
