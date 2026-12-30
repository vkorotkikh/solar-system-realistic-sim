import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { arm } from './arms.mjs';

for (const detail of ['hero','rack']) test(detail+' upper arms fill the brassards and taper into the original joints', () => {
  for (const side of [-1,1]) {
    const shoulder = new Group();
    arm(shoulder,new Group(),new Group(),side,detail);
    shoulder.updateMatrixWorld(true);
    // Take four cuts through the shell at a fixed height along the humerus.
    function section(z) {
      const x = side*(.318-(z-1.454)*.077/.316);
      function radius(dx,dy) {
        const ray = new Raycaster(new Vector3(x+.2*dx,.2*dy,z),new Vector3(-dx,-dy,0));
        const [hit] = ray.intersectObject(shoulder);
        assert.ok(hit,'open sleeve at '+z);
        return .2-hit.distance;
      }
      const front = radius(0,-1), rear = radius(0,1);
      return {front,rear,width:radius(side,0)+radius(-side,0),depth:front+rear};
    }
    const lower = section(1.58), middle = section(1.6), upper = section(1.61);
    assert.ok(lower.front>upper.front && lower.rear<upper.rear,'triceps should peak above biceps');
    assert.ok(middle.width>.141 && middle.width<.15);
    assert.ok(middle.depth>.185 && middle.depth<.196);
    const elbow = section(1.46), cap = section(1.77);
    assert.ok(elbow.width<.145 && elbow.depth<.173);
    assert.ok(cap.width>.195 && cap.width<.2 && cap.depth<.176);
  }
});
