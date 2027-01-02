import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addDrives } from './drives.mjs';
import { engineeringPlant } from './engineeringPlant.mjs';
import { addHull } from './hull.mjs';
import layout from './layout.json' with { type: 'json' };
import { createReactor } from './reactors.mjs';
import { hullScale } from './scale.mjs';
import { support } from './support.mjs';
import { machinery, tankage } from './tankPlant.mjs';

function build(draw) {
  const g = new Group();
  draw(g);
  g.updateMatrixWorld(true);
  return g;
}

const tanks = build(tankage);
const plant = build(machinery);
const hull = build(addHull);
const { tankAftM: aft, tankLengthM: length } = layout;
const baffles = [1,2,3].map(i => aft+i*length/4);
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

test('the four mains sit immediately ahead of the drive couplings and clear the reactor housing', () => {
  const bounds = group => new Box3().setFromObject(group,true);
  const tips = bounds(tanks).min.z;
  assert.ok((tips-bounds(build(addDrives)).max.z)*hullScale > .55);
  assert.ok((tips-bounds(createReactor()).max.z)*hullScale > 7.9);
  for (const [x,y] of layout.tankAxes) {
    // Read the liner either side of the standpipe, clear of the hoops.
    const base = first(section,[x+2,y,0],[0,0,1]);
    const lid = first(section,[x+2,y,90],[0,0,-1]);
    assert.equal(base.object.material.name,'CO₂ liner');
    assert.equal(lid.object.material.name,'CO₂ liner');
    near(base.point.z*hullScale,72.875);
    near((lid.point.z-base.point.z)*hullScale,31.8);
  }
});

test('all eight riser tips clear the tapered armor by at least 90 mm', () => {
  // The two cheeks have different facet diagonals. Check every vertex of
  // each aft rim against the local armor plane, including the port corner.
  const armor = hull.getObjectByName('Armored troop hull');
  for (const [x,y] of layout.tankAxes) for (const side of [-1,1]) {
    const sx = Math.sign(x);
    const tip = first(tanks,[18.1*sx+.02,y+side+.03,40],[0,0,1]);
    near(tip.point.z*hullScale,71.6825);
    const { position } = tip.object.geometry.attributes;
    for (let i=0; i<position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position,i).applyMatrix4(tip.object.matrixWorld);
      if (p.z > tip.point.z+1e-5) continue;
      const skin = first(armor,[0,p.y,p.z],[sx,0,0]);
      const gap = (skin.distance-Math.abs(p.x))*Math.abs(skin.face.normal.x)*hullScale;
      assert.ok(gap > .09,'riser at '+p.toArray()+' has '+gap+' m clearance');
    }
  }
});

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
    for (const z of baffles) {
      const ring = first(section,[x+5,y,z+1],[0,0,-1]);
      assert.equal(ring.object.material.name,'edge');
      near(ring.point.z,z);
      near(first(section,[x+3,y,z+1],[0,0,-1]).point.z,aft);
    }
  }
});

test('each braced hoop reaches the inner armor and carries both outboard risers', () => {
  for (const [x,y] of layout.tankAxes) {
    const sy = Math.sign(y);
    for (const z of [aft+.3,...baffles,aft+length-.3]) for (const side of [-1,1]) {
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

test('tanks and D20 pipework clear all five aft decks and both lift shafts by 30 mm', () => {
  const { armX,armY,spanX,spanY,wall,roof } = layout.aftRoom;
  const halfWidth = span => span+wall+.03;
  const keepOut = [[armX,spanY],[spanX,armY],[24,2.4]].map(([x,y]) => new Box3(
    new Vector3(-halfWidth(x),-halfWidth(y),0),
    new Vector3(halfWidth(x),halfWidth(y),roof+.03),
  ));
  // The longer risers pass alongside D22 and D21 before crossing above
  // the pressure roof. Convert tank fittings from drawing to deck metres.
  for (const part of [...tanks.children,...plant.children]) {
    const box = new Box3().setFromObject(part,true);
    if (part.parent === tanks) for (const p of [box.min,box.max]) {
      p.multiplyScalar(hullScale);
      p.z -= layout.deckOffsetM;
    }
    assert.ok(!keepOut.some(room => room.intersectsBox(box)),part.position.toArray().join(','));
  }
});

// Test both ends of the actual cylinder so separate caps cannot bridge a gap.
function checkPipe(mesh, paint, bore, from, to) {
  const { radiusTop, radiusBottom, height } = mesh.geometry.parameters;
  assert.equal(mesh.material.name,paint);
  near(radiusTop,bore);
  near(radiusBottom,bore);
  for (const [i,point] of [from,to].entries()) {
    const end = new Vector3(0,0,(i-.5)*height).applyMatrix4(mesh.matrixWorld);
    near(end.distanceTo(new Vector3(...point)),0);
  }
}

test('every pickup and return connects across the offset to its own fixed D20 header', () => {
  const headers = build(engineeringPlant), skids = build(support);
  const fore = [0,0,1], back = [0,0,-1];
  const lid = (aft+length)*hullScale-layout.deckOffsetM;
  assert.equal(layout.pumpAxes.length,4);
  for (const [px,py] of layout.pumpAxes) {
    const sx = Math.sign(px), sy = Math.sign(py);
    const [x,y] = layout.tankAxes.find(([u,v]) => px*u > 0 && py*v > 0);
    // Read both ends independently of the routes used by the model and plot.
    // The two outboard risers project one drawing unit past the tank lid.
    for (const [tx,ty,u,v,paint,bore,bend] of [
      [x,y,px,py,'edge',.29,83.35], [x,sy*4.05,px,sy*3.77,'oxide',.198,83.35],
      [sx*18.1,sy*9.8,sx*16.35,sy*9,'edge',.37,84.58],
      [sx*18.1,sy*7.8,sx*16.35,sy*7,'oxide',.37,84.58],
    ]) {
      const a = tx*hullScale, b = ty*hullScale, outboard = tx !== x;
      // Probe off axis to stay clear of the cap triangles' common vertex.
      const tip = first(section,[tx+.02,ty+.03,86],back).point.z*hullScale-layout.deckOffsetM;
      near(tip,lid+(outboard ? hullScale : 0));
      near(first(plant,[a+.02,b+.03,lid-1],fore).point.z,tip);

      const spool = first(plant,[a-1,b,81.85],[1,0,0]).object;
      checkPipe(spool,paint,bore,[a,b,tip],[a,b,bend]);
      const cross = first(plant,[(a+u)/2,(b+v)/2,82],fore).object;
      checkPipe(cross,paint,bore,[a,b,bend],[u,v,bend]);

      const end = first(plant,[u+.02,v+.03,82],fore);
      const header = first(headers,[u+.02,v+.03,82],fore);
      assert.equal(end.object.material.name,'steel');
      near(end.object.position.x,u);
      near(end.object.position.y,v);
      near(end.object.position.z,bend);
      near(first(end.object,[u+.02,v+.03,86],back).point.z,header.point.z);
      // Suction and discharge continue through the slab to the pump.
      // The vapor loop remains below D20.
      if (paint === 'edge') {
        const top = first(headers,[u+.02,v+.03,87],back);
        const pump = first(skids,[u+.02,v+.03,85],fore);
        for (const hit of [top,pump]) {
          assert.equal(hit.object.material.name,'CO₂ insulation');
          near(hit.point.z,86);
          near(hit.object.geometry.parameters.radiusTop,outboard ? .238 : .29);
        }
      }
    }
  }
});
