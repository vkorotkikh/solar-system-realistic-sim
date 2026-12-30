import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { rifleReload } from './reload.mjs';
import { createGoliath } from './rig.mjs';
import { rifleSlots } from './vestSlots.mjs';

// A prism inside the solid magazine, inset from the rounded corners,
// witness lights and raised ribs. The glove can compress around the outside.
const core = new Box3(new Vector3(-.015,-.023,-.072),new Vector3(.015,.023,.108));

function checkClear(group,toMagazine,pose) {
  const transform = new Matrix4(), bounds = new Box3(), triangle = new Triangle();
  // Test only the baked shell at this joint. Child joints include the
  // support glove and the magazine itself. A long face can cross the
  // magazine even when all three of its vertices are outside.
  for (const mesh of group.children) {
    if (!mesh.isMesh || !mesh.visible || mesh.name==='Boost jet') continue;
    transform.multiplyMatrices(toMagazine,mesh.matrixWorld);
    const {geometry} = mesh;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!bounds.copy(geometry.boundingBox).applyMatrix4(transform).intersectsBox(core)) continue;
    const {index,attributes:{position}} = geometry;
    const vertex = (i,p) => mesh.getVertexPosition(index ? index.getX(i) : i,p).applyMatrix4(transform);
    for (let i=0; i<(index?.count ?? position.count); i+=3) {
      const {a,b,c} = triangle;
      vertex(i,a);
      vertex(i+1,b);
      vertex(i+2,c);
      if (Math.min(a.x,b.x,c.x)>core.max.x || Math.max(a.x,b.x,c.x)<core.min.x) continue;
      if (core.intersectsTriangle(triangle)) {
        assert.fail(group.name+' crosses magazine at '+JSON.stringify(pose));
      }
    }
  }
}

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const joint = name => root.getObjectByName(name);
const rifle = joint('Rifle muzzle').parent;

test('both gloves close around solid grips on the rifle shell', () => {
  pose({weapon:'rifle'});
  root.updateMatrixWorld(true);
  const shell = rifle.children.filter(part => part.isMesh && part.visible);
  const ray = new Raycaster();
  // Start at the outside of the curled palm and stop at its centre.
  // A grip anchor alone would still line up after losing a grip mesh.
  ray.far = .04;
  for (const side of [-1,1]) {
    const wrist = joint(side>0 ? 'Left wrist' : 'Right wrist');
    const palm = wrist.localToWorld(new Vector3(-side*.042,-.032,-.093));
    for (const sign of [-1,1]) {
      ray.ray.direction.set(sign,0,0).transformDirection(rifle.matrixWorld);
      ray.ray.origin.copy(palm).addScaledVector(ray.ray.direction,-ray.far);
      assert.ok(ray.intersectObjects(shell,false).length,wrist.name+' missed the grip');
    }
  }
});

test('a discarded box falls away from the palm and clears the knees down to the boot plane', () => {
  const {swap,insert,dropEnd} = rifleReload;
  const spent = rifle.getObjectByName('Spent magazine');
  const legs = ['Right hip','Left hip','Right knee','Left knee','Right ankle','Left ankle'].map(joint);
  const previous = new Vector3(), point = new Vector3();
  for (const crouch of [0,1]) for (const rifleSlot of rifleSlots.keys()) {
    let descent = 0, landed = false;
    for (let tick=0; tick<=Math.ceil((dropEnd-swap)*240); tick++) {
      const reload = swap+tick/240;
      const rifleSpares = rifleSlots.length-rifleSlot-Number(reload>=insert);
      pose({weapon:'rifle',crouch,rifleSlot,rifleSpares,reload});
      root.updateMatrixWorld(true);
      if (!spent.visible) {
        assert.ok(previous.z>0 && previous.z<.18,'discarded above the deck at '+previous.z);
        landed = true;
        break;
      }
      spent.getWorldPosition(point);
      if (tick) {
        assert.ok(previous.z-point.z>descent,'fall stalled');
        assert.ok(previous.distanceTo(point)<.05,'spent magazine jumped');
        descent = previous.z-point.z;
      }
      const toMagazine = spent.matrixWorld.clone().invert();
      for (const leg of legs) checkClear(leg,toMagazine,{crouch,rifleSlot,reload});
      if (point.z<.2) assert.ok(new Box3().setFromObject(spent,true).min.z>=0,'crossed deck');
      previous.copy(point);
    }
    assert.ok(landed);
  }
});

test('the rear magazine clears the suit, bracers and rifle through recoil and every vest draw', () => {
  const rig = joint('Chest rig'), wrist = joint('Left wrist');
  const groups = [rifle,rig,...rig.children.filter(part => part.isGroup),
    ...['Right elbow','Wrist rotor','Right wrist','Left elbow','Torso','Helmet'].map(joint)];
  const {release,swap,insert,seat,chamber} = rifleReload;
  function check(options) {
    pose({weapon:'rifle',...options});
    root.updateMatrixWorld(true);
    const spent = rifle.getObjectByName('Spent magazine');
    const fresh = rifle.getObjectByName('Rifle magazine');
    assert.ok(spent.visible || fresh.visible);
    if (options.reload>=release && options.reload<=swap || options.reload>=insert && options.reload<=seat) {
      // The magazine can follow its scripted path even if the arm runs out
      // of reach. Verify contact in the moving glove's frame for every slot.
      const palm = wrist.localToWorld(new Vector3(-.042,-.032,-.093));
      const magazine = options.reload<=swap ? spent : fresh;
      assert.ok(magazine.worldToLocal(palm).length()<1e-6,'lost grip at slot '+options.rifleSlot);
      const bend = wrist.position.angleTo(wrist.position.clone().applyQuaternion(wrist.quaternion));
      assert.ok(bend<.85,'wrist folded through bracer at slot '+options.rifleSlot);
    }
    for (const magazine of [spent,fresh]) {
      if (!magazine.visible) continue;
      const toMagazine = magazine.matrixWorld.clone().invert();
      for (const group of groups) if (group.visible) checkClear(group,toMagazine,options);
      if (magazine===fresh && spent.visible) checkClear(spent,toMagazine,options);
    }
  }

  for (const headPitch of [-.92,-.6,-.3,0,.4,.85]) {
    check({headPitch});
    check({headPitch,kick:1});
    check({headPitch,kick:1,stride:1,gaitPhase:Math.PI});
    check({headPitch,airborne:true,boost:true,verticalSpeed:3});
    check({headPitch,landing:1});
  }
  // Sample both sides of each handoff, with the unused spares still
  // present. Between swap and insert the empty hand reaches for the vest.
  for (const rifleSlot of rifleSlots.keys()) {
    for (const reload of [release/2,release,(release+swap)/2,swap-.01,swap,(swap+insert)/2,
      insert,insert+.025,insert+.05,insert+.08,(insert+seat)/2,seat,chamber,(1+chamber)/2]) {
      const rifleSpares = rifleSlots.length-rifleSlot-Number(reload>=insert);
      check({reload,rifleSlot,rifleSpares});
    }
  }
});
