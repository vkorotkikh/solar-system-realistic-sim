import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { armorBay, poweredSuit } from '../armor.mjs';
import { material } from './kit.mjs';
import { sternJet } from './manifold.mjs';
import { createGoliath, strideLength } from './rig.mjs';

function near(a,b) {
  assert.ok(Math.abs(a-b) < 1e-6, a+' ≠ '+b);
}

function visor(root,x,y,z,side=1) {
  const ray = new Raycaster(new Vector3(x,y,z),new Vector3(0,side,0));
  const [hit] = ray.intersectObject(root);
  assert.equal(hit?.object.material.name,'Goliath visor');
  return hit.object;
}

test('hero and rack suits fit the frame with feet on deck and visor at eye level', () => {
  for (const detail of ['hero','rack']) {
    const {root,dispose} = createGoliath({detail});
    root.updateMatrixWorld(true);
    const {min,max} = new Box3().setFromObject(root,true);
    near(min.z,0);
    near(max.z,2.24);
    assert.ok(min.x >= -.475 && max.x <= .475 && min.y >= -.35 && max.y <= .37);
    for (const z of [2.048,2.08]) visor(root,0,-1,z);
    root.traverse(part => {
      if (!part.isMesh) return;
      for (const attr of Object.values(part.geometry.attributes)) {
        assert.ok(attr.array.every(Number.isFinite),part.name);
      }
    });
    dispose();
  }
});

test('the stance boot stays fixed on deck as the other swings forward', () => {
  const {root,pose,dispose} = createGoliath();
  const left = root.getObjectByName('Left ankle'), right = root.getObjectByName('Right ankle');
  const sole = new Box3(), ankle = new Vector3();
  for (const stride of [.33,1]) {
    for (let i = 0; i < 48; i++) {
      const cycle = i/48;
      root.position.y = -cycle*stride*strideLength;
      pose({stride,gaitPhase:cycle*2*Math.PI,time:cycle});
      root.updateMatrixWorld(true);
      const stance = i < 24 ? left : right;
      const swing = i < 24 ? right : left;
      stance.getWorldPosition(ankle);
      near(ankle.y,-strideLength*stride*(i < 24 ? .25 : .75));
      near(ankle.z,.157);
      near(sole.setFromObject(stance,true).min.z,0);
      assert.ok(sole.setFromObject(swing,true).min.z >= -1e-6);
      if (i%24 === 12) assert.ok(sole.min.z > .1*stride);
    }
  }
  dispose();
});

test('the unlatched service stance spreads both boots without lifting or sinking them', () => {
  const {root,pose,dispose} = createGoliath();
  for (const ready of [0,.25,.5,.75,1]) {
    pose({ready});
    root.updateMatrixWorld(true);
    for (const side of ['Right','Left']) {
      const boot = root.getObjectByName(side+' ankle');
      near(new Box3().setFromObject(boot,true).min.z,0);
      if (ready===1) assert.ok(Math.abs(boot.getWorldPosition(new Vector3()).x)>.22);
    }
  }
  dispose();
});

test('the cinematic walk keeps the support foot pinned through acceleration and braking', () => {
  const {root,pose,dispose} = createGoliath();
  const ankle = new Vector3(), planted = new Vector3(), sole = new Box3();
  for (let step=0; step<12; step++) {
    const boot = root.getObjectByName(step%2 ? 'Right ankle' : 'Left ankle');
    for (let frame=0; frame<=12; frame++) {
      // The film starts and stops over a half cycle at 24 frames per second.
      const u = step/2+frame/24;
      const stride = .8*Math.min(1,2*u,2*(6-u));
      const elapsed = u<.5 ? u*u : u<=5.5 ? u-.25 : 5.5-(6-u)**2;
      root.position.y = strideLength*.8*(2.75-elapsed);
      pose({time:10.5+u,display:true,stride,ready:1-stride/.8,gaitPhase:u*2*Math.PI,
        stepOffset:strideLength*stride*(1-stride/.8)/4});
      root.updateMatrixWorld(true);
      boot.getWorldPosition(ankle);
      if (frame===0) planted.copy(ankle);
      near(ankle.distanceTo(planted),0);
      near(sole.setFromObject(boot,true).min.z,0);
    }
  }
  dispose();
});

test('the worn suit clears a close bulkhead and the deckhead when jogging or boosting', () => {
  const {root,pose,dispose} = createGoliath();
  const armor = root.getObjectsByProperty('isMesh',true).filter(mesh => mesh.name!=='Boost jet');
  const point = new Vector3();
  function check(options) {
    pose({...options,clearance:.475});
    root.updateMatrixWorld(true);
    let radiusSq = 0, low = Infinity, high = -Infinity;
    for (const part of armor) {
      const vertices = part.geometry.attributes.position;
      for (let i=0; i<vertices.count; i++) {
        point.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
        radiusSq = Math.max(radiusSq,point.x*point.x+point.y*point.y);
        low = Math.min(low,point.z);
        high = Math.max(high,point.z);
      }
    }
    assert.ok(radiusSq <= .475**2 && low >= -1e-6 && high <= 2.240001,
      JSON.stringify({options,radius:Math.sqrt(radiusSq),low,high}));
  }
  check({ready:1,headPitch:-.4,headYaw:1});
  for (const boost of [false,true]) check({airborne:true,boost,headPitch:.4});
  for (const stride of [.4,1]) {
    for (let i=0; i<16; i++) check({stride,ready:1-stride,gaitPhase:i*Math.PI/8,time:i/16});
  }
  dispose();
});

test('posing and firing jets reuse the same resources and reset to rest', () => {
  const {root,pose,dispose} = createGoliath();
  root.updateMatrixWorld(true);
  const head = root.getObjectByName('Helmet'), elbow = root.getObjectByName('Left elbow');
  const rest = elbow.matrixWorld.clone();
  const jets = root.getObjectsByProperty('name','Boost jet');
  assert.equal(jets.length,5);
  const stern = jets.find(mesh => mesh.position.x === 0);
  assert.equal(stern.parent.name,'Torso');
  near(stern.getWorldPosition(new Vector3()).distanceTo(new Vector3(...sternJet.position)),0);
  near(new Vector3(0,0,-1).applyQuaternion(stern.quaternion).dot(new Vector3(...sternJet.axis)),1);
  near(stern.scale.x,sternJet.radius);
  assert.ok(jets.every(mesh => mesh.geometry === stern.geometry && mesh.material === stern.material));
  const parts = root.getObjectsByProperty('isMesh',true);
  const resources = new Set(parts.flatMap(part => [part.geometry,part.material]));
  assert.ok(!resources.has(material('plate')));
  let disposals = 0;
  for (const resource of resources) resource.addEventListener('dispose',() => disposals++);
  for (const boost of [false,true]) {
    pose({time:1,airborne:true,boost,headYaw:.42,headPitch:.21});
    root.updateMatrixWorld(true);
    for (const name of ['Left ankle','Right ankle']) {
      assert.ok(new Box3().setFromObject(root.getObjectByName(name),true).min.z > 0);
    }
    assert.ok(jets.every(mesh => mesh.visible === boost));
  }
  const forward = new Vector3(0,-1,0).transformDirection(head.matrixWorld);
  assert.ok(forward.x > 0 && forward.z > 0);
  assert.ok(!rest.equals(elbow.matrixWorld));
  assert.ok(jets.every(mesh => mesh.visible && mesh.scale.z > 0));
  pose();
  root.updateMatrixWorld(true);
  assert.ok(rest.equals(elbow.matrixWorld));
  assert.ok(jets.every(mesh => !mesh.visible && mesh.scale.z === 0));
  const posed = root.getObjectsByProperty('isMesh',true);
  assert.equal(posed.length,parts.length);
  assert.ok(posed.every(part => resources.has(part.geometry) && resources.has(part.material)));
  assert.equal(disposals,0);
  dispose();
  dispose();
  assert.equal(disposals,resources.size);
});

test('D13 rack numbers select individual suits sharing one buffer per finish', () => {
  const bay = new Group(), transport = new Group();
  armorBay(bay);
  bay.updateMatrixWorld(true);
  poweredSuit(transport,0,0,0);
  transport.updateMatrixWorld(true);
  const face = visor(transport,0,-1,2.08);
  const meshes = bay.children.filter(mesh => mesh.userData.goliath);
  const buffers = new Set(meshes.map(mesh => mesh.geometry));
  assert.equal(buffers.size,transport.children.length);
  assert.equal(meshes.length,12*buffers.size);
  assert.ok(!buffers.has(face.geometry),'cabins project UVs onto a private set of buffers');
  assert.ok([...buffers].reduce((n,g) => n+g.attributes.position.count/3,0) < 20000);
  for (let i=0; i<12; i++) {
    const hit = visor(bay,5.55+1.77*(i%6),5.95,116.25,i<6 ? 1 : -1);
    assert.equal(hit.userData.goliath,i+1);
  }
});

test('a corner peek bends both shoulders with the helmet and keeps both boots planted', () => {
  const {root,pose,dispose} = createGoliath({field:true});
  try {
    const at = name => root.getObjectByName(name).getWorldPosition(new Vector3());
    for (const crouch of [0,1]) {
      pose({crouch,weapon:'rifle'});
      const helmet = at('Helmet');
      const boots = ['Left ankle','Right ankle'].map(at);
      const muzzle = at('Rifle muzzle');
      for (const peek of [-1,1]) {
        pose({crouch,weapon:'rifle',peek});
        assert.ok(peek*(helmet.x-at('Helmet').x)>.29);
        assert.ok(peek*(muzzle.x-at('Rifle muzzle').x)>.2);
        near(boots[0].distanceTo(at('Left ankle')),0);
        near(boots[1].distanceTo(at('Right ankle')),0);
      }
    }
  } finally {
    dispose();
  }
});
