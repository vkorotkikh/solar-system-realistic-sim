import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';
import { rifleSpareCount } from './vestSlots.mjs';

// The centre can be below the visor while the feed lips are still visible.
function topEdge(camera,magazine) {
  const clip = new Matrix4(), p = new Vector3();
  let top = -Infinity;
  for (const mesh of magazine.children) {
    if (!mesh.visible) continue;
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    const points = mesh.geometry.attributes.position;
    for (let i=0;i<points.count;i++) {
      top = Math.max(top,p.fromBufferAttribute(points,i).applyMatrix4(clip).y);
    }
  }
  return top;
}

test('each spare enters the visor from below and passes to the glove without a jump', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  const camera = new PerspectiveCamera(68,390/844,.035,185);
  const sight = createSight(camera,root);
  t.after(sight.dispose);
  t.after(dispose);
  const drill = createDrill();
  const eye = new Vector3(0,8,2), forward = new Vector3(0,-1,0);
  const preview = camera.getObjectByName('Visor spare');
  const spent = camera.getObjectByName('Spent magazine');
  const fresh = camera.getObjectByName('Rifle magazine');
  function frame() {
    const {weapon,rifleReloadProgress:reload,rifleSlot,rifleSpares} = drill;
    pose({weapon,headPitch:-.8,reload,rifleSlot,rifleSpares});
    sight.update(weapon,0,0,-.8,reload,0);
    camera.updateMatrixWorld(true);
  }

  drill.select('rifle');
  for (let slot=0;slot<rifleSpareCount;slot++) {
    drill.step(1/120,true,eye,forward,eye);
    drill.reload();
    let arriving,lastSpentTop,received = false;
    const ticks = drill.reloading*120;
    for (let tick=0;tick<ticks;tick++) {
      drill.step(1/120,false,eye,forward,eye);
      frame();
      if (preview.visible) {
        assert.ok(!fresh.visible);
        if (!arriving) {
          assert.ok(topEdge(camera,preview)<-1,'spare appeared in frame');
          drill.select('wrist');
          frame();
          assert.ok(!preview.parent.visible);
          drill.select('rifle');
          frame();
          assert.ok(preview.visible);
          arriving = new Matrix4();
        }
        arriving.copy(preview.matrix);
      } else if (arriving && !received) {
        assert.equal(drill.reloadStage,'insert');
        assert.equal(drill.rifleSpares,rifleSpareCount-slot-1);
        assert.ok(fresh.visible && topEdge(camera,fresh)>-1);
        assert.ok(fresh.matrix.elements.every((v,i) => Math.abs(v-arriving.elements[i])<1e-6));
        received = true;
      }
      if (spent.visible) lastSpentTop = topEdge(camera,spent);
    }
    assert.ok(lastSpentTop<-1 && !spent.visible,'spent magazine disappeared in frame');
    assert.ok(received && !preview.visible);
  }
});
