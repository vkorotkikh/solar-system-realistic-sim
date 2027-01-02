import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { rifleReload } from './reload.mjs';
import { createGoliath } from './rig.mjs';
import { rifleSlots } from './vestSlots.mjs';

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const left = root.getObjectByName('Left wrist'), right = root.getObjectByName('Right wrist');
const rifle = root.getObjectByName('Rifle muzzle').parent;
const magazine = rifle.getObjectByName('Rifle magazine');
const support = new Vector3(0,-.34,0);

function frame(options) {
  pose({weapon:'rifle',...options});
  root.updateMatrixWorld(true);
  for (const wrist of [left,right]) {
    const bend = wrist.position.angleTo(wrist.position.clone().applyQuaternion(wrist.quaternion));
    assert.ok(bend<.85,wrist.name+' folded at '+JSON.stringify(options));
  }
  const trigger = right.localToWorld(new Vector3(.042,-.032,-.093));
  assert.ok(rifle.worldToLocal(trigger).length()<1e-6,'trigger slipped');
  return rifle.worldToLocal(left.localToWorld(new Vector3(-.042,-.032,-.093)));
}

test('both gloves stay planted when leaning into a steep shot or absorbing recoil', () => {
  for (const headPitch of [-.92,-.8,-.6,-.3,0,.85]) for (const kick of [0,1]) {
    const direction = () => new Vector3(0,-1,0).transformDirection(rifle.matrixWorld);
    frame({headPitch,kick});
    const bore = direction();
    for (const peek of [-1,1]) for (const crouch of [0,1]) for (const stride of [0,1]) {
      const palm = frame({headPitch,kick,peek,crouch,stride});
      assert.ok(palm.distanceTo(support)<1e-6,'support grip slipped');
      assert.ok(direction().distanceTo(bore)<1e-6,'lean changed aim');
    }
  }
});

test('fingers lead the release and clear the trigger hand on both strokes', () => {
  const fingers = left.children.find(mesh => mesh.morphTargetInfluences);
  const open = () => Math.sqrt(fingers.morphTargetInfluences[2]);
  const first = frame({reload:.03});
  assert.ok(open()>.35 && first.distanceTo(support)<.04);
  frame({reload:(rifleReload.swap+rifleReload.insert)/2});
  assert.ok(open()>.65,'fingers stayed curled between magazines');
  const p = new Vector3(), toRifle = new Matrix4();
  for (const reload of [.15,.16,.17,.18,.19,.82,.83,.84,.85,.86]) {
    frame({reload});
    // Measure the moving finger pads as well as the rigid knuckle plates.
    let clearance = Infinity;
    for (const mesh of left.children) {
      toRifle.copy(rifle.matrixWorld).invert().multiply(mesh.matrixWorld);
      for (let i=0; i<mesh.geometry.attributes.position.count; ++i) {
        mesh.getVertexPosition(i,p).applyMatrix4(toRifle);
        clearance = Math.min(clearance,p.length());
      }
    }
    assert.ok(clearance>.05,'support fingers crossed the trigger palm at '+reload);
  }
});

test('the empty hand reaches every vest clip while crouch walking', () => {
  const {swap,insert} = rifleReload;
  const spent = rifle.getObjectByName('Spent magazine');
  for (const rifleSlot of rifleSlots.keys()) for (const peek of [-1,0,1]) {
    const spare = root.getObjectByName('Rifle spare '+(rifleSlot+1));
    for (let i=0; i<=8; i++) {
      const reload = swap+(insert-swap)*i/8;
      const rifleSpares = rifleSlots.length-rifleSlot-Number(reload>=insert);
      const palm = frame({reload,rifleSlot,rifleSpares,peek,crouch:1,stride:1});
      if (i===0) assert.ok(palm.distanceTo(spent.position)<1e-6);
      if (i===8) assert.ok(spare.worldToLocal(rifle.localToWorld(palm)).length()<1e-6);
    }
  }
});

test('the wrist rolls into the seated magazine, then releases without moving the palm', () => {
  const {seat,chamber} = rifleReload;
  function held(reload) {
    const palm = frame({reload});
    assert.ok(palm.distanceTo(magazine.position)<1e-6);
    return magazine.getWorldQuaternion(new Quaternion()).invert()
      .multiply(left.getWorldQuaternion(new Quaternion()));
  }
  const pressure = held(seat);
  assert.ok(pressure.angleTo(held(chamber))>.08);
  assert.ok(frame({reload:1}).distanceTo(support)<1e-6);
  assert.ok(pressure.angleTo(held(seat))<1e-6,'pose depended on the previous frame');
});
