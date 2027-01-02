import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, Vector3 } from 'three';
import { createTrace } from './damageTrace.mjs';

function triangles(points) {
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points,3));
}

test('two-sided hits use hull metres and surface normals under nonuniform scale', () => {
  const ship = new Group(), world = new Group();
  world.scale.setScalar(1/149597870700);
  world.position.set(7,-3,10);
  world.add(ship);
  ship.visible = false;
  ship.rotation.x = Math.PI/2;
  const geometry = triangles([-1,-1,-1, 1,-1,1, 0,1,0]);
  const mesh = new Mesh(geometry);
  ship.add(mesh);
  world.updateMatrixWorld(true);
  const matrix = new Matrix4().makeRotationY(Math.PI/2)
    .scale(new Vector3(2,3,.5)).setPosition(3,-2,9);
  const trace = createTrace(ship,[{mesh,geometry,matrix}],[]);
  // Local normal (-1,0,1) transforms to (2,0,.5). Cast from its back.
  const axis = new Vector3(4,0,1).normalize();
  const origin = new Vector3(3,-2,9).addScaledVector(axis,-10);
  const hits = trace(origin,axis);
  assert.equal(hits.length,1);
  assert.ok(Math.abs(hits[0].distance-10) < 1e-9);
  assert.ok(hits[0].normal.distanceTo(axis) < 1e-9);
  assert.equal(hits[0].part,null);
  assert.equal(hits[0].face,0);
});

test('shared boat geometry respects each instance’s launch, attachment, visibility and health', () => {
  const ship = new Group(), boat = new Group();
  const geometry = triangles([-1,-1,0, 1,-1,0, 0,1,0]);
  const near = new Mesh(geometry), far = new Mesh(geometry);
  boat.add(near);
  ship.add(boat,far);
  const records = [far,near].map((mesh,i) =>
    ({mesh,geometry,matrix:new Matrix4().makeTranslation(0,0,6-4*i)}));
  const parts = records.map(record => ({health:1,launched:false,meshes:[record]}));
  const trace = createTrace(ship,records,parts);
  const cast = () => trace(new Vector3(),new Vector3(0,0,1));
  assert.deepEqual(cast().map(hit => hit.distance),[2,6]);
  assert.equal(cast()[0].part,parts[1]);
  for (const node of [near,boat]) {
    node.visible = false;
    assert.equal(trace.active(near),false);
    assert.deepEqual(cast().map(hit => hit.distance),[6]);
    node.visible = true;
  }
  new Group().add(boat);
  assert.equal(trace.active(near),false);
  assert.deepEqual(cast().map(hit => hit.distance),[6]);
  ship.add(boat);
  parts[1].launched = true;
  assert.deepEqual(cast().map(hit => hit.distance),[6]);
  parts[1].launched = false;
  parts[1].health = 0;
  assert.deepEqual(cast().map(hit => hit.distance),[6]);
  parts[1].health = .2;
  assert.deepEqual(cast().map(hit => hit.distance),[2,6]);
});

test('subdivided armor retains face ownership through fracture, exhaustion and repair', () => {
  const ship = new Group();
  const source = triangles([-2,-1,4, 2,-1,4, 0,1,4]);
  const geometry = triangles([...source.attributes.position.array, 0,-1,4]);
  geometry.setIndex([0,3,2, 3,1,2]);
  const mesh = new Mesh(source);
  ship.add(mesh);
  const record = {mesh,source,geometry,matrix:new Matrix4()};
  const [left,right] = [0,1].map(face =>
    ({health:1,meshes:[{...record,faces:Uint32Array.of(face)}]}));
  const trace = createTrace(ship,[record],[left,right]);
  const cast = x => trace(new Vector3(x,0,0),new Vector3(0,0,1));
  assert.equal(cast(-.5)[0].part,left);
  assert.equal(cast(.5)[0].part,right);
  left.health = 0;
  assert.deepEqual(cast(-.5),[]);
  assert.equal(trace.owner(mesh,0),left);
  assert.equal(cast(.5)[0].part,right);
  left.health = 1;
  mesh.geometry = geometry.clone().setIndex([3,1,2]);
  mesh.geometry.userData.originalFaces = Uint32Array.of(1);
  assert.deepEqual(cast(-.5),[]);
  assert.equal(cast(.5)[0].face,1);
  assert.equal(cast(.5)[0].part,right);
  mesh.geometry.setIndex([]);
  assert.equal(trace.active(mesh),false);
  assert.deepEqual(cast(.5),[]);
  mesh.geometry = source;
  assert.equal(cast(-.5)[0].part,left);
  assert.equal(cast(.5)[0].part,right);
});
