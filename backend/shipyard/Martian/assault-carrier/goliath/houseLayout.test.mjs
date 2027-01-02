import assert from 'node:assert/strict';
import test from 'node:test';
import { panels, zones } from './houseLayout.mjs';

test('each doorway has two full-height faces for its sector number and arrow', () => {
  for (const {id,name,y} of zones) {
    const faces = panels.filter(p => p.zone===id && p.y===y && p.hx>p.hy);
    assert.equal(faces.length,2,name);
    for (const face of faces) {
      assert.ok(face.height>=2.7 && face.hx>=1,name);
    }
    const [a,b] = faces;
    assert.ok(Math.abs(a.x-b.x)-a.hx-b.hx>=2,name);
  }
});

test('panels stay inside the hall and either meet flush or leave a passage', () => {
  for (const [i,p] of panels.entries()) {
    assert.ok(p.hx>0 && p.hy>0 && p.height>0 && p.angle===0);
    assert.ok(Math.abs(p.x)+p.hx<=11 && p.y-p.hy>=-37 && p.y+p.hy<=11);
    for (let j=0;j<i;j++) {
      const q = panels[j];
      const dx = Math.abs(p.x-q.x)-p.hx-q.hx;
      const dy = Math.abs(p.y-q.y)-p.hy-q.hy;
      const gap = Math.hypot(Math.max(0,dx),Math.max(0,dy));
      assert.ok(Math.max(dx,dy)>=-1e-8,`overlap between panels ${j} and ${i}`);
      assert.ok(gap<1e-8 || gap>=2,`narrow gap between panels ${j} and ${i}`);
    }
  }
});
