import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Raycaster, Triangle, Vector3 } from 'three';
import { airDistribution, freshwaterFeed } from './airDistribution.mjs';
import { dorsalPlant } from './dorsalPlant.mjs';
import { dorsalLevels, dorsalOpenings, dorsalRoom } from './dorsalLayout.mjs';
import { dorsalFittings, dorsalRooms, dorsalWall } from './dorsalRooms.mjs';
import { freshwater } from './freshwater.mjs';
import { addHull } from './hull.mjs';
import layout from './layout.json' with {type:'json'};
import { hullScale } from './scale.mjs';

const { hatch, wallY, shoulder, half, end, wall } = dorsalRoom;
const bounds = (x,y0,y1,z0,z1) => new Box3(new Vector3(-x,y0,z0),new Vector3(x,y1,z1));
const shell = new Group(), load = new Group();
dorsalWall(shell,86,172,16.2);
dorsalRooms(shell);
dorsalFittings(load);
shell.updateMatrixWorld(true);
load.updateMatrixWorld(true);

function drawing(build) {
  const group = new Group();
  build(group);
  group.scale.setScalar(hullScale);
  group.position.z = -layout.deckOffsetM;
  group.updateMatrixWorld(true);
  return group;
}

// Check triangles even when the bounds of a pierced panel span the hole.
function clears(part,boxes) {
  const triangle = new Triangle(), box = new Box3();
  part.traverse(mesh => {
    if (!mesh.isMesh) return;
    box.setFromObject(mesh,true);
    const nearby = boxes.filter(b => b.intersectsBox(box));
    if (!nearby.length) return;
    const {index,attributes:{position}} = mesh.geometry;
    const vertex = i => index ? index.getX(i) : i;
    for (let i=0; i<(index?.count ?? position.count); i+=3) {
      triangle.setFromAttributeAndIndices(position,vertex(i),vertex(i+1),vertex(i+2));
      for (const v of [triangle.a,triangle.b,triangle.c]) v.applyMatrix4(mesh.matrixWorld);
      assert.ok(!nearby.some(b => b.intersectsTriangle(triangle)),
        mesh.parent.name+' '+mesh.material.name+' at '+triangle.a.toArray());
    }
  });
}

test('both paired sleeves penetrate the armor and air tiles without cutting the adjacent ducts, trays or banks', () => {
  const volumes = dorsalOpenings.flatMap(({aft,fore}) => [
    bounds(hatch+wall,wallY,shoulder-wall,aft,fore),
    bounds(half+wall,shoulder-wall,end+wall,aft,fore),
  ]).map(b => b.expandByScalar(-.0001));
  const plant = new Group();
  airDistribution(plant);
  freshwaterFeed(plant);
  freshwater(plant);
  plant.updateMatrixWorld(true);
  clears(plant,volumes);
  clears(drawing(dorsalPlant),volumes);
  const hull = drawing(addHull);
  clears(hull,volumes);

  // A centimetre beside the collar all three plate layers must remain.
  hull.traverse(mesh => {
    if (mesh.isMesh) {
      mesh.material = mesh.material.clone();
      mesh.material.side = DoubleSide;
    }
  });
  for (const z of dorsalLevels) for (const side of [-1,1]) {
    const ray = new Raycaster(new Vector3(side*(hatch+wall+.01),20,z+1.85),new Vector3(0,1,0),0,5);
    const layers = ray.intersectObject(hull).map(hit => (hit.point.y/hullScale).toFixed(2));
    assert.deepEqual(layers,['16.10','16.90','17.00','17.72','17.80','18.50']);
  }
});

test('four pressure rooms have continuous floors, independent ceilings and clear open hatches', () => {
  assert.deepEqual(dorsalLevels,[90,94,106,110]);
  const path = dorsalLevels.map(z => bounds(1.199,14.1,31.11,z+.025,z+2.779));
  clears(shell,path);
  clears(load,path);
  for (const z of dorsalLevels) {
    for (const [x,y] of [[0,14.6],[0,20],[1.49,26.2],[-3.35,26.27],[0,30],[3.35,32.29]]) {
      for (const direction of [-1,1]) {
        const ray = new Raycaster(new Vector3(x,y,z+1),new Vector3(0,0,direction));
        const [hit] = ray.intersectObject(shell);
        const level = direction<0 ? z : y<wallY+.32 ? z+2.78 : z+4-wall;
        assert.ok(Math.abs(hit.point.z-level)<1e-5,'unsealed deck at '+[x,y,z]);
      }
    }
    const ray = new Raycaster(new Vector3(0,14,z+1.6),new Vector3(0,1,0));
    assert.ok(Math.abs(ray.intersectObject(shell)[0].point.y-end)<1e-5);
  }
  for (const z of [86,98,102,114]) {
    const ray = new Raycaster(new Vector3(0,14,z+1.6),new Vector3(0,1,0));
    assert.ok(Math.abs(ray.intersectObject(shell)[0].point.y-wallY)<1e-5);
  }
});

test('three tiers on each side secure 18 cases per level with space to withdraw each one', () => {
  const cases = load.getObjectsByProperty('name','Dorsal stores case');
  assert.equal(cases.length,dorsalLevels.length*18);
  for (const z of dorsalLevels) for (const side of [-1,1]) {
    const bank = cases.filter(c => c.position.z>z && c.position.z<z+4 && c.position.x*side>0);
    assert.equal(bank.length,9);
    assert.equal(new Set(bank.map(c => c.position.z)).size,3);
    assert.equal(new Set(bank.map(c => c.position.y)).size,3);
    for (const item of bank) {
      const sweep = new Box3().setFromObject(item,true);
      if (side>0) sweep.min.x = -.61;
      else sweep.max.x = .61;
      assert.ok(!cases.some(c => c!==item && sweep.intersectsBox(new Box3().setFromObject(c,true))));
    }
  }
});
