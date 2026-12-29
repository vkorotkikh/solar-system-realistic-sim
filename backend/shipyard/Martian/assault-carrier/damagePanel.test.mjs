import assert from 'node:assert/strict';
import test from 'node:test';
import { OrthographicCamera, Vector3 } from 'three';
import { createDamage, damagePresets } from './damage.mjs';
import { damageFocus } from './damagePanel.mjs';
import { makeScirocco } from './model.mjs';

test('part close-ups fit both orientations and a centre tap reaches the visible target', () => {
  const damage = createDamage(makeScirocco());
  const point = new Vector3();
  for (const preset of damagePresets.filter(p => p.partId)) {
    const part = damage.parts.find(p => p.id === preset.partId);
    const {at,dir,w,h} = damageFocus(preset,part);
    // The minimum view is square. The viewer widens one axis to fit the
    // canvas and rotates the assembly bow-up on a portrait screen.
    const camera = new OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,1600);
    camera.position.set(...dir).setLength(550).add(new Vector3(...at));
    for (const up of [[0,1,0],[0,0,1]]) {
      camera.up.set(...up);
      camera.lookAt(...at);
      camera.updateMatrixWorld();
      let extent = 0;
      for (const {geometry,matrix,faces} of part.meshes) {
        const {index,attributes:{position}} = geometry;
        const count = faces?.length ?? (index ?? position).count/3;
        for (let i=0; i<count; ++i) {
          for (let j=0; j<3; ++j) {
            const offset = (faces?.[i] ?? i)*3+j;
            point.fromBufferAttribute(position,index ? index.getX(offset) : offset)
              .applyMatrix4(matrix).project(camera);
            extent = Math.max(extent,Math.abs(point.x),Math.abs(point.y));
          }
        }
      }
      assert.ok(extent < 1 && extent > .5, part.name+' extent '+extent);
    }
    const hit = damage.impact({kind:'rail',origin:camera.position.toArray(),direction:dir.map(v => -v)});
    assert.equal(hit?.entryPartId,part.id);
    damage.reset();
  }
});
