import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Raycaster, Vector3 } from 'three';
import { podMarines } from './podMarines.mjs';

const stations = [-1,1].flatMap(s=>[9.14,10.34,11.54].map(y=>({s,y})));
const root = new Group(), update = podMarines(root,stations);
const pieces = root.getObjectsByProperty('isMesh',true);
const body = root.getObjectByName('Goliath Mk II · Goliath plate');
const visor = root.getObjectByName('Helmet · Goliath visor');
const wearer = root.getObjectByName('Helmet · Goliath wearer');

function transform(mesh,i) {
  const matrix = new Matrix4();
  mesh.getMatrixAt(i,matrix);
  return matrix;
}

test('the seated suits share their batches, fit their stations and plant both soles on the rail',()=>{
  let triangles=0, bytes=0;
  for (const mesh of pieces) {
    assert.ok(mesh.isInstancedMesh && mesh.count===stations.length);
    const {attributes,index,morphAttributes} = mesh.geometry;
    assert.deepEqual(morphAttributes,{});
    assert.ok(!mesh.material.isShaderMaterial,'parked suits have no boost plume');
    triangles += index.count/3;
    for (const attribute of [index,...Object.values(attributes)]) bytes+=attribute.array.byteLength;
  }
  assert.ok(pieces.length<=30 && triangles<=130000 && bytes<5*1024*1024,
    JSON.stringify({batches:pieces.length,triangles,bytes}));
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

test('the seated Mk II retains its marked brow, occupied visor, worn shell and magazine rig',()=>{
  const helmet = pieces.filter(piece=>piece.name.startsWith('Helmet'));
  const neck = transform(visor,0);
  const front = (x,z)=>new Raycaster(
    new Vector3(x,-.4,z).applyMatrix4(neck),
    new Vector3(0,1,0).transformDirection(neck),0,.4,
  ).intersectObjects(helmet);
  for (const side of [-1,1]) {
    const [glass,face] = front(side*.031,.108);
    assert.equal(glass.object,visor);
    assert.ok(visor.material.transparent && visor.material.opacity<1);
    assert.equal(face.object,wearer);
    assert.equal(front(side*.029,.241)[0].object.material.name,'Goliath oxide');
  }
  assert.equal(front(-.010,.241)[0].object.material.name,'Goliath steel');
  assert.ok(wearer.material.vertexColors && wearer.geometry.attributes.color);
  assert.notEqual(wearer.instanceColor.getX(0),wearer.instanceColor.getX(1));
  assert.ok(body.material.vertexColors && body.geometry.attributes.color.array.some(x=>x>1));
  const fabrics = pieces.filter(m=>m.material.name==='Goliath weave');
  assert.ok(new Set(fabrics.map(m=>m.material.color.getHex())).size>=2);
  assert.ok(root.getObjectByName('Goliath Mk II · Goliath orange'));
});

test('the reserves brace, then track the opening with independent helmets and fixed harnesses',()=>{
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
  assert.deepEqual(wearer.instanceMatrix.array,visor.instanceMatrix.array);
  assert.deepEqual(body.instanceMatrix.array,fixed);
  update();
  assert.deepEqual(forward(0),rest);
});
