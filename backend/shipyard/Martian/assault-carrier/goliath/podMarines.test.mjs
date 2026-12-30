import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Matrix4, Raycaster, Vector3 } from 'three';
import { createDeployment, deployments } from './deployment.mjs';
import { createGoliath } from './rig.mjs';
import { podMarines } from './podMarines.mjs';

const occupied = [-1,1].flatMap(s=>[9.14,10.34,11.54].map(y=>({s,y})));
const root = new Group(), update = podMarines(root,occupied);
const stations = [{s:-1,y:9.14},{s:-1,y:11.54},{s:1,y:9.14},{s:1,y:10.34}];
const pieces = root.getObjectByName('Goliath Mk II reserves').children;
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
  assert.ok(forward(0).distanceTo(forward(1))>.02);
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

test('two four-point belts release in sequence, retract to their guides and rewind on reset',()=>{
  const web = root.getObjectByName('Releasing restraints');
  const clips = root.getObjectByName('Restraint clasps');
  const position = web.geometry.attributes.position, original = position.array.slice();
  const initial = clips.instanceMatrix.array.slice(), half = initial.length/2;
  update({},false,1.33);
  assert.notDeepEqual(initial.slice(0,half),clips.instanceMatrix.array.slice(0,half));
  assert.deepEqual(initial.slice(half),clips.instanceMatrix.array.slice(half));
  update({},false,1.75);
  for (let i=0;i<position.count;i++) assert.ok(Math.abs(position.getX(i))>2.18);
  for (let i=0;i<clips.count;i++) assert.ok(Math.abs(transform(clips,i).elements[12])>2.13);
  update();
  assert.deepEqual(position.array,original);
  assert.deepEqual(clips.instanceMatrix.array,initial);
});

test('each Marine releases the clasp, steps down and shoulders the same rifle before the gate opens',t=>{
  const rig = createGoliath({field:true}), position = new Vector3();
  t.after(rig.dispose);
  const part = name=>rig.root.getObjectByName(name);
  const rifle = part('MCRN rifle'), helmet = part('Helmet');
  const feet = [part('Left ankle'),part('Right ankle')], hands = [part('Left wrist'),part('Right wrist')];
  const knees = [part('Left knee'),part('Right knee')];
  const xyz = joint=>joint.getWorldPosition(new Vector3());
  for (const seat of deployments) {
    const deploy = createDeployment(rig.root,seat);
    const history = new Map(), planted = new Set();
    let pressed = false;
    for (let i=0;i<=405;i++) {
      const time = i/100;
      rig.pose({time,weapon:'rifle',ready:1,headPitch:-.12});
      deploy(time,position);
      rig.root.updateMatrixWorld();
      const ankles = feet.map(xyz);
      assert.ok(ankles[0].distanceTo(ankles[1])>.35);
      assert.ok(xyz(knees[0]).distanceTo(xyz(knees[1]))>.30);
      assert.ok(ankles.some(p=>Math.min(Math.abs(p.z-.287),Math.abs(p.z-.157))<1e-5),
        'one planted boot throughout the step at '+time);
      for (const [j,ankle] of ankles.entries()) {
        assert.ok(ankle.z>=.157-1e-5);
        if (time<2) assert.ok(Math.abs(ankle.z-.287)<1e-5);
        if (ankle.z<.158) planted.add(j);
      }
      for (const joint of [helmet,...feet,...hands,rifle]) {
        const current = xyz(joint);
        if (history.has(joint)) assert.ok(current.distanceTo(history.get(joint))<.052,joint.name+' jumped');
        history.set(joint,current);
      }
      for (const [j,hand] of hands.entries()) {
        assert.ok(2*Math.acos(Math.abs(hand.quaternion.w))<.85);
        const palm = hand.localToWorld(new Vector3(j ? .042 : -.042,-.032,-.093));
        if (!j && Math.abs(time-seat.release)<.001) {
          pressed = palm.distanceTo(new Vector3(1.66*seat.s,seat.y+.061*seat.s,1.137))<.05;
        }
        if (j || time<seat.release-.27 || time>seat.release+.34) {
          assert.ok(palm.distanceTo(rifle.localToWorld(new Vector3(0,j ? 0 : -.34,0)))<.002);
        }
      }
    }
    assert.ok(pressed);
    assert.equal(planted.size,2);
    assert.deepEqual(position.toArray(),[seat.x,seat.y,2.048]);
    assert.deepEqual(rig.root.position.toArray(),[seat.x,seat.y,0]);
    assert.ok(Math.abs(rig.root.rotation.z)<1e-8 && rifle.visible);
  }
});
