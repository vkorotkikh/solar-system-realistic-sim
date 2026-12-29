import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Vector3 } from 'three';
import { podMarines } from './podMarines.mjs';

const stations = [{s:-1,y:9.8},{s:1,y:11},{s:-1,y:11}];

function transform(mesh,i) {
  const matrix = new Matrix4();
  mesh.getMatrixAt(i,matrix);
  return matrix;
}

test('the seated suits share their batches, fit their stations and plant both soles on the rail',()=>{
  const root = new Group();
  podMarines(root,stations);
  const pieces = root.getObjectsByProperty('isMesh',true);
  assert.ok(pieces.length>0);
  for (const mesh of pieces) assert.ok(mesh.isInstancedMesh && mesh.count===stations.length);
  stations.forEach(({s,y},i)=>{
    const bounds = new Box3(), point = new Vector3(), soles = new Set();
    for (const mesh of pieces) {
      const matrix = transform(mesh,i), vertices = mesh.geometry.attributes.position;
      for (let j=0;j<vertices.count;j++) {
        point.fromBufferAttribute(vertices,j).applyMatrix4(matrix);
        point.x *= s;
        point.y -= y;
        bounds.expandByPoint(point);
        if (point.z<.131 && Math.abs(point.y)>.15) soles.add(Math.sign(point.y));
      }
    }
    assert.ok(bounds.min.x>=1.11 && bounds.max.x<=2.42);
    assert.ok(bounds.min.y>=-.53 && bounds.max.y<=.53);
    assert.ok(bounds.max.z>1.9 && bounds.max.z<2.01);
    assert.ok(Math.abs(bounds.min.z-.13)<.001);
    assert.equal(soles.size,2);
  });
});

test('the reserves brace, then track the opening with independent helmets and fixed harnesses',()=>{
  const root = new Group(), update = podMarines(root,stations);
  const body = root.getObjectByName('Goliath Mk II · Goliath plate');
  const visor = root.getObjectByName('Helmet · Goliath visor');
  const fixed = body.instanceMatrix.array.slice();
  const forward = i=>new Vector3(0,-1,0).transformDirection(transform(visor,i));
  const rest = forward(0);
  update({arrival:1.48,blast:0,travel:0});
  assert.ok(forward(0).z<rest.z-.05);
  const open = {arrival:3.23,blast:1.75,travel:1};
  update(open);
  stations.forEach(({s},i)=>{
    assert.ok(s*forward(i).x<-.8);
    assert.ok(forward(i).y<-.15);
  });
  assert.ok(forward(0).distanceTo(forward(2))>.02);
  const first = visor.instanceMatrix.array.slice();
  update(open,false,4);
  assert.notDeepEqual(visor.instanceMatrix.array,first);
  update(open,true,4);
  assert.deepEqual(visor.instanceMatrix.array,first);
  assert.deepEqual(body.instanceMatrix.array,fixed);
});
