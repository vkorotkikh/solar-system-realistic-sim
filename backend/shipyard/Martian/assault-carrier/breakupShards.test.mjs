import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute,
  Matrix3, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Triangle, Vector3,
} from 'three';
import { tornPieces } from './breakupShards.mjs';

function binding(geometry, material, faces, matrix = new Matrix4()) {
  // The live hull has already been cut and can have a different index.
  return { mesh:new Mesh(new BufferGeometry(),material), geometry, matrix, faces:Uint32Array.from(faces) };
}

function near(actual, expected) {
  assert.ok(actual.distanceTo(expected) < 1e-5, `${actual.toArray()} vs ${expected.toArray()}`);
}

test('an indexed fragment retains the original material group and mirrored hull-space surface', () => {
  const source = new BoxGeometry(3,4,1);
  source.computeTangents();
  const paint = source.groups.map(() => new MeshStandardMaterial({ vertexColors:true }));
  const rgb = Uint8Array.from({length:source.attributes.position.count*3}, (_,i) => i*3);
  source.setAttribute('color',new BufferAttribute(rgb,3,true));
  const transform = new Matrix4().makeRotationX(.47).scale(new Vector3(-2,1.5,.7)).setPosition(9,-2,4);
  const removed = binding(source,paint,[7],transform);
  const [part] = tornPieces([removed],5,()=>.5);
  assert.equal(part.material,paint[3]);
  assert.equal(part.quaternion.w,1);
  const {position,normal,tangent,color,uv} = part.geometry.attributes;
  assert.equal(position.count,6);
  assert.notEqual(position.array.buffer,source.attributes.position.array.buffer);
  const vector = (attr,i) => new Vector3().fromBufferAttribute(attr,i);
  const normals = new Matrix3().getNormalMatrix(transform);
  // Reflection swaps winding. The reverse face stays lit as the piece spins.
  for (const [i,corner] of [0,2,1,0,1,2].entries()) {
    const original = source.index.getX(21+corner);
    const point = vector(source.attributes.position,original).applyMatrix4(transform);
    near(vector(position,i).add(part.position),point);
    near(vector(normal,i),vector(source.attributes.normal,original).applyNormalMatrix(normals)
      .multiplyScalar(i < 3 ? 1 : -1));
    near(vector(tangent,i),vector(source.attributes.tangent,original).transformDirection(transform));
    assert.equal(tangent.getW(i),source.attributes.tangent.getW(original) * (i < 3 ? -1 : 1));
    near(vector(color,i),vector(source.attributes.color,original));
    assert.equal(uv.getX(i),source.attributes.uv.getX(original));
    assert.equal(uv.getY(i),source.attributes.uv.getY(original));
  }
  for (const i of [0,3]) {
    const side = new Triangle().setFromAttributeAndIndices(position,i,i+1,i+2);
    near(side.getMidpoint(new Vector3()),new Vector3());
    near(side.getNormal(new Vector3()),vector(normal,i));
  }
  let disposed = 0;
  for (const resource of [source,...paint]) resource.addEventListener('dispose',()=>++disposed);
  part.geometry.dispose();
  assert.equal(disposed,0);
});

test('a sparse unindexed patch joins only cut neighbours, with a surface-area centroid', () => {
  const geometry = new BufferGeometry().setAttribute('position',new Float32BufferAttribute([
    0,0,0, 6,0,0, 0,2,0,
    0,0,0, 0,2,0, -90,0,0, // still attached
    50,0,0, 51,0,0, 50,1,0, // same paint on a distant fitting
    6,0,0, 3,2,0, 0,2,0,
  ],3));
  const paint = new MeshStandardMaterial({side:DoubleSide});
  const cut = binding(geometry,paint,[3,2,0],new Matrix4().makeTranslation(1,2,3));
  const [part] = tornPieces([cut],1,()=>.5);
  assert.equal(part.geometry.attributes.position.count,6);
  assert.equal(part.geometry.attributes.normal.count,6);
  near(part.position,new Vector3(1+7/3,2+8/9,3));
  near(part.geometry.boundingBox.getSize(new Vector3()),new Vector3(6,2,0));
  assert.deepEqual([...cut.faces],[3,2,0]);
});

test('material boundaries separate adjacent faces even when the piece budget is small', () => {
  const geometry = new PlaneGeometry(4,2);
  geometry.addGroup(0,3,0);
  geometry.addGroup(3,3,1);
  const paint = [0,1].map(() => new MeshStandardMaterial({side:DoubleSide}));
  const cut = binding(geometry,paint,[0,1]);
  const [part] = tornPieces([cut],1,()=>.8);
  assert.equal(part.geometry.attributes.position.count,3);
  paint[0].visible = false;
  assert.equal(tornPieces([cut],5,()=>.8)[0].material,paint[1]);
  assert.deepEqual(tornPieces([cut],0,()=>.8),[]);
  assert.deepEqual(tornPieces([],2,()=>.8),[]);
});

test('a cut face can belong to only one tumbling piece', () => {
  const geometry = new BoxGeometry().toNonIndexed();
  const ids = Uint8Array.from({length:36}, (_,i)=>Math.floor(i/3));
  geometry.setAttribute('faceId',new BufferAttribute(ids,1));
  const cut = binding(geometry,new MeshStandardMaterial({side:DoubleSide}),new Set(ids));
  const pieces = tornPieces([cut],5,()=>.8);
  assert.equal(pieces.length,5);
  const faces = pieces.flatMap(({geometry}) => {
    const attr = geometry.attributes.faceId;
    return Array.from({length:attr.count/3}, (_,i)=>attr.getX(i*3));
  });
  assert.equal(new Set(faces).size,faces.length);
  assert.ok(faces.length > pieces.length);
});

test('large cuts bound both source reads and output vertices and replay deterministically', () => {
  const geometry = new PlaneGeometry(12,18,240,200);
  const ids = Uint32Array.from({length:geometry.index.count/3}, (_,i)=>i);
  const cut = binding(geometry,new MeshStandardMaterial(),ids);
  const position = geometry.attributes.position;
  const getX = position.getX.bind(position);
  let reads = 0;
  position.getX = i => { ++reads; return getX(i); };
  function run() {
    let seed = 37;
    const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
    return tornPieces([cut],14,random).map(part => {
      assert.ok(part.geometry.attributes.position.count <= 60);
      return [part.position.toArray(),part.geometry.attributes.position.array];
    });
  }
  const first = run();
  assert.equal(first.length,14);
  assert.ok(reads <= 10000, `Read ${reads} vertices for ${ids.length} faces`);
  assert.deepEqual(run(),first);
});
