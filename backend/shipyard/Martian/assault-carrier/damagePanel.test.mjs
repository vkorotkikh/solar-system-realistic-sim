import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { damageFocus } from './damagePanel.mjs';
import { makeScirocco } from './model.mjs';

// The viewer widens one axis to fit the canvas and rotates the assembly
// bow-up on a portrait screen. Check the smaller, square frame both ways.
function checkFrame({at,dir,w,h},check) {
  const camera = new OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,1600);
  camera.position.set(...dir).setLength(550).add(new Vector3(...at));
  for (const up of [[0,1,0],[0,0,1]]) {
    camera.up.set(...up);
    camera.lookAt(...at);
    camera.updateMatrixWorld();
    check(camera);
  }
  return camera;
}

test('internal close-ups frame the prescribed strike on each reactor, feed and service deck', () => {
  const damage = createDamage(makeScirocco());
  for (const id of ['reactor1','reactor2','reactor1-drive1','reactor2-railgunS','D23']) {
    const preset = damagePresets.find(p => p.compartmentId === id);
    assert.ok(preset,id);
    const frame = damageFocus(preset), {at,dir,w,h} = frame;
    assert.ok(w > 0 && h > 0 && Math.max(w,h) < 100,id);
    const focus = new Vector3(...preset.focus), axis = new Vector3(...preset.direction).normalize();
    assert.ok(focus.distanceTo(new Vector3(...at)) < 1e-5,id);
    assert.ok(focus.sub(new Vector3(...preset.origin)).cross(axis).length() < 1e-5,id);
    // An oblique camera keeps the penetration trace visible on the section.
    assert.ok(new Vector3(...dir).normalize().cross(axis).length() > .1,id);
    const hit = damage.impact({...preset,kind:'rail'});
    const contact = hit.affected.find(c => c.id === id);
    assert.ok(contact?.loss > 0,id);
    // A ring's first contact can be on the far side of its bore from the aim.
    checkFrame(frame,camera => {
      const p = new Vector3(...contact.point).project(camera);
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) < 1,id);
    });
    damage.reset();
  }
});

test('part close-ups fit both orientations and a centre tap reaches the visible target', () => {
  const damage = createDamage(makeScirocco());
  const point = new Vector3();
  for (const preset of damagePresets.filter(p => p.partId)) {
    const part = damage.parts.find(p => p.id === preset.partId);
    const frame = damageFocus(preset,part);
    const camera = checkFrame(frame,view => {
      let extent = 0;
      for (const {geometry,matrix,faces} of part.meshes) {
        const {index,attributes:{position}} = geometry;
        const count = faces?.length ?? (index ?? position).count/3;
        for (let i=0; i<count; ++i) {
          for (let j=0; j<3; ++j) {
            const offset = (faces?.[i] ?? i)*3+j;
            point.fromBufferAttribute(position,index ? index.getX(offset) : offset)
              .applyMatrix4(matrix).project(view);
            extent = Math.max(extent,Math.abs(point.x),Math.abs(point.y));
          }
        }
      }
      assert.ok(extent < 1 && extent > .5, part.name+' extent '+extent);
    });
    const hit = damage.impact({kind:'rail',origin:camera.position.toArray(),direction:frame.dir.map(v => -v)});
    assert.equal(hit?.entryPartId,part.id);
    damage.reset();
  }
});
