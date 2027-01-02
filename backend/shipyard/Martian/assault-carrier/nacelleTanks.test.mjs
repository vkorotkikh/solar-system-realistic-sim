import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Raycaster, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addDrives } from './drives.mjs';
import layout from './layout.json' with { type: 'json' };
import { nacelleTanks } from './nacelleTanks.mjs';
import { hullScale } from './scale.mjs';

const tanks = new Group();
nacelleTanks(tanks);
tanks.updateMatrixWorld(true);

function exposeBothSides(group) {
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.material = mesh.material.clone();
    mesh.material.side = DoubleSide;
  });
}

test('the pump and winding supports seat on both drive bulkheads and clear the thrust frame', () => {
  const shell = new Group();
  addDrives(shell);
  exposeBothSides(shell);
  shell.updateMatrixWorld(true);
  const face = new Triangle();
  assert.equal(tanks.children.length, 4);
  for (const [i,unit] of tanks.children.entries()) {
    const [x,y] = layout.nozzles[i];
    const drive = shell.getObjectByName('Drive '+(i+1));
    const axis = new Vector3(x,y,24);
    const bounds = new Box3().setFromObject(unit,true);
    for (const sign of [-1,1]) {
      const direction = new Vector3(0,0,sign);
      const outer = new Raycaster(axis,direction);
      const inner = new Raycaster(axis.clone().addScaledVector(direction,12),direction.clone().negate());
      const end = sign<0 ? bounds.min.z : bounds.max.z;
      assert.ok(Math.abs(inner.intersectObject(unit)[0].point.z-end)<1e-5);
      assert.ok(Math.abs(outer.intersectObject(drive)[0].point.z-end)<1e-5);
    }

    // Ignore the two intentional mating faces. Check individual parts
    // so that the square corners of an overall box don't hit the skirt.
    const parts = [];
    unit.traverse(mesh => {
      if (!mesh.isMesh) return;
      const box = new Box3().setFromObject(mesh,true);
      box.expandByVector(new Vector3(.1,.1,0));
      box.min.z = Math.max(box.min.z,bounds.min.z+1e-5);
      box.max.z = Math.min(box.max.z,bounds.max.z-1e-5);
      parts.push(box);
    });
    bounds.expandByVector(new Vector3(.1,.1,0));
    shell.traverse(mesh => {
      if (!mesh.isMesh || !new Box3().setFromObject(mesh).intersectsBox(bounds)) return;
      const { index, attributes:{position} } = mesh.geometry;
      const vertex = j => index ? index.getX(j) : j;
      for (let j=0; j<(index?.count ?? position.count); j+=3) {
        face.setFromAttributeAndIndices(position,vertex(j),vertex(j+1),vertex(j+2));
        for (const v of [face.a,face.b,face.c]) v.applyMatrix4(mesh.matrixWorld);
        assert.ok(!parts.some(box => box.intersectsTriangle(face)), drive.name);
      }
    });
  }
});

const section = tanks.clone();
batch(section);
exposeBothSides(section);

test('the 32 m section exposes each blue liner, baffles and drive windings', () => {
  for (const [x,y] of layout.nozzles) {
    const probe = (r,a) => {
      const origin = new Vector3(x + r*Math.cos(a),y + r*Math.sin(a),32/hullScale);
      const [hit] = new Raycaster(origin,new Vector3(0,0,-1)).intersectObject(section);
      return hit?.object.material.name;
    };
    for (let i=0; i<8; i++) {
      const angle = (i+.5)*Math.PI/4;
      assert.equal(probe(1.5,angle), 'CO₂ liner');
      assert.equal(probe(2.75,angle), 'edge');
      assert.equal(probe(4.55,angle), 'steel');
      assert.equal(probe(5.9,angle), undefined);
    }
  }
  assert.ok(section.children.length<=8);
});

test('a longitudinal cut exposes each standpipe and the return outside its jacket', () => {
  for (const [x,y] of layout.nozzles) {
    const direction = new Vector3(-y,x,0).normalize();
    const probe = (r,z) => {
      const origin = new Vector3(x + r*Math.sign(x),y + r*Math.sign(y),z);
      const [hit] = new Raycaster(origin,direction).intersectObject(section);
      return hit?.object.material.name;
    };
    for (const z of [18,22,26,30]) {
      assert.equal(probe(0,z), 'CO₂ insulation');
      assert.equal(probe(1.5,z), 'CO₂ liner');
      assert.equal(probe(3.4,z), 'slate');
      assert.equal(probe(4.6,z), 'CO₂ insulation');
    }
  }
});
