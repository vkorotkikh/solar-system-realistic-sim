import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { engineeringPlant } from './engineeringPlant.mjs';
import { addHull } from './hull.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { machinery, tankage } from './tankPlant.mjs';

function build(draw) {
  const g = new Group();
  draw(g);
  g.updateMatrixWorld(true);
  return g;
}

const tanks = build(tankage);
const section = tanks.clone();
batch(section);
for (const mesh of section.children) {
  mesh.material = mesh.material.clone();
  mesh.material.side = DoubleSide;
}

function first(g, origin, direction) {
  const [hit] = new Raycaster(new Vector3(...origin),new Vector3(...direction)).intersectObject(g);
  assert.ok(hit,'missing surface from '+origin+' along '+direction);
  return hit;
}
function near(actual, expected) {
  assert.ok(Math.abs(actual-expected) < 1e-5, actual+' vs '+expected);
}

test('the transverse cut retains four lined tanks, standpipes and three annular baffles apiece', () => {
  assert.equal(layout.tankAxes.length,4);
  assert.ok(section.children.length <= 6);
  for (const [x,y] of layout.tankAxes) {
    const wall = first(section,[0,y,68],[Math.sign(x),0,0]);
    assert.equal(wall.object.material.name,'CO₂ liner');
    near(Math.abs(wall.point.x-x),6.25);
    const pickup = first(section,[x-2,y,68],[1,0,0]);
    assert.equal(pickup.object.material.name,'slate');
    near(pickup.point.x,x-.8);
    for (const z of [66,72,78]) {
      const ring = first(section,[x+5,y,z+1],[0,0,-1]);
      assert.equal(ring.object.material.name,'edge');
      near(ring.point.z,z);
      near(first(section,[x+3,y,z+1],[0,0,-1]).point.z,60);
    }
  }
});

test('each braced hoop reaches the inner armor and carries both outboard risers', () => {
  const hull = build(addHull);
  for (const [x,y] of layout.tankAxes) {
    const sy = Math.sign(y);
    for (const z of [60.3,66,72,78,83.7]) for (const side of [-1,1]) {
      const u = x+side*3.4;
      const skin = first(hull,[u,sy*15,z],[0,sy,0]);
      const foot = first(section,[u,sy*21,z],[0,-sy,0]);
      assert.equal(foot.object.material.name,'steel');
      near(foot.point.y,skin.point.y);
      const shoeX = x+side*6.44*Math.sin(Math.PI/8), shoeY = y+sy*6.44*Math.cos(Math.PI/8);
      const brace = first(section,[(u+shoeX)/2,(shoeY+skin.point.y-sy*.19)/2,z+1],[0,0,-1]);
      assert.equal(brace.object.material.name,'edge');
      near(brace.point.z,z+.215);
      const v = y+side*sy, sx = Math.sign(x);
      const clamp = first(section,[21*sx,v,z],[-sx,0,0]);
      assert.equal(clamp.object.material.name,'steel');
      near(Math.abs(clamp.point.x),18.83);
      const line = first(section,[21*sx,v,z-.5],[-sx,0,0]);
      assert.equal(line.object.material.name,side > 0 ? 'edge' : 'oxide');
      near(Math.abs(line.point.x),18.75);
    }
  }
});

test('the full cross and lift run stay clear of tankage with 30 mm to spare', () => {
  const { armX,armY,spanX,spanY,wall } = layout.aftRoom;
  const halfWidth = span => (span+wall+.03)/hullScale;
  const keepOut = [[armX,spanY],[spanX,armY],[24,2.4]].map(([x,y]) => new Box3(
    new Vector3(-halfWidth(x),-halfWidth(y),0),
    new Vector3(halfWidth(x),halfWidth(y),86),
  ));
  for (const part of tanks.children) {
    const box = new Box3().setFromObject(part,true);
    assert.ok(!keepOut.some(room => room.intersectsBox(box)),part.position.toArray().join(','));
  }
});

test('every pickup and return connects across the offset to its own fixed D20 header', () => {
  const plant = build(machinery), headers = build(engineeringPlant);
  const lid = (layout.tankAftM+layout.tankLengthM)*hullScale-layout.deckOffsetM;
  const fore = [0,0,1], aft = [0,0,-1];
  for (const [px,py] of layout.pumpAxes) {
    const sx = Math.sign(px), sy = Math.sign(py);
    const [x,y] = layout.tankAxes.find(([u,v]) => px*u > 0 && py*v > 0);
    // Drawing ports, D20 ports in metres and pipe finishes, independently of
    // array order. The two outboard lines project one station past the lid.
    for (const [tx,ty,u,v,paint] of [
      [x,y,px,py,'edge'], [x,sy*4.05,px,sy*3.77,'oxide'],
      [sx*18.1,sy*9.8,sx*16.35,sy*9,'edge'], [sx*18.1,sy*7.8,sx*16.35,sy*7,'oxide'],
    ]) {
      // Probe off axis to stay clear of the cap triangles' common vertex.
      const tankEnd = first(section,[tx+.02,ty+.03,86],aft).point.z*hullScale-layout.deckOffsetM;
      const start = first(plant,[tx*hullScale+.02,ty*hullScale+.03,82],fore);
      const end = first(plant,[u+.02,v+.03,82],fore);
      assert.ok(start.point.z >= lid-1e-5 && start.point.z <= tankEnd+1e-5);
      const header = first(headers,[u+.02,v+.03,82],fore);
      near(first(end.object,[u+.02,v+.03,86],aft).point.z,header.point.z);
      for (const t of [.2,.5,.8]) {
        const point = [(1-t)*tx*hullScale+t*u,(1-t)*ty*hullScale+t*v,82];
        const pipe = first(plant,point,fore);
        assert.equal(pipe.object.material.name,paint);
        assert.ok(pipe.point.z > lid && pipe.point.z < header.point.z);
      }
    }
  }
});
