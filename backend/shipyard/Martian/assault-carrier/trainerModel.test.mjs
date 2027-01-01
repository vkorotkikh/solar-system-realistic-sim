import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Triangle, Vector3 } from 'three';
import { makeDecks, makeScirocco } from './model.mjs';
import { carrierDecks } from './deckTour.mjs';
import { trainerPlan } from './goliath/trainerPlan.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const name = 'Mosquito boarding trainer';
// Survey from the stern independently of the compartment's own transform.
const gangwayZ = 169, centerY = -20.09875;
const clearances = new Map([
  ['Hull framing and service lines',.075],
  ['Forward launch tubes and magazines',1.5],
  ['Pressure decks and lift',.075],
  ['Boarding locks',1.7],
  ['Chariot ready rooms',.1],
  ['Trainer access lock',-.001], // Flush to the gangway sill.
]);
const collisions = [];
const decks = makeDecks(root => {
  // Check every solid before batching. The bounds of a finished batch
  // span the space between tubes, even when the tubes clear the room.
  root.updateMatrixWorld(true);
  const trainer = root.getObjectByName(name);
  const bounds = new Box3().setFromObject(trainer,true);
  const box = new Box3();
  for (const section of root.children) {
    if (section===trainer) continue;
    const limit = bounds.clone().expandByScalar(clearances.get(section.name) ?? .02);
    section.traverse(part => {
      if (part.isMesh && box.setFromObject(part,true).intersectsBox(limit)) {
        collisions.push([section.name,part.position.toArray()]);
      }
    });
  }
});
decks.position.z = layout.deckOffsetM;
decks.updateMatrixWorld(true);
const trainer = decks.getObjectByName(name);

function near(value,target) {
  assert.ok(Math.abs(value-target)<1e-4, 'expected '+target+', got '+value);
}
function probe(x,y,z,direction) {
  const origin = new Vector3(y-3.5,centerY-x,gangwayZ+z);
  const [hit] = new Raycaster(origin,new Vector3(...direction)).intersectObject(trainer);
  assert.ok(hit,'no surface at '+[x,y,z]);
  return hit.point;
}

test('the four-storey bay clears the keel armor, pressure hull and D09 embarkation hall', () => {
  assert.deepEqual(collisions,[]);
  for (const key of clearances.keys()) assert.ok(decks.getObjectByName(key),key);
  const bounds = new Box3().setFromObject(trainer,true);
  bounds.min.toArray().forEach((v,i)=>near(v,[-21.63,-25.22875,164.87][i]));
  bounds.max.toArray().forEach((v,i)=>near(v,[21.63,-14.96875,181.13][i]));
  const hall = new Box3().setFromObject(decks.getObjectByName('Chariot ready rooms'),true);
  near(bounds.min.z-hall.max.z,.11);
  const hull = makeScirocco(), face = new Triangle();
  hull.updateMatrixWorld(true);
  bounds.expandByScalar(.075);
  hull.traverse(part => {
    if (!part.isMesh || !bounds.intersectsBox(new Box3().setFromObject(part))) return;
    const pos = part.geometry.attributes.position;
    assert.equal(part.geometry.index,null);
    for (let i=0;i<pos.count;i+=3) {
      face.setFromAttributeAndIndices(pos,i,i+1,i+2);
      for (const v of [face.a,face.b,face.c]) v.applyMatrix4(part.matrixWorld);
      assert.ok(!bounds.intersectsTriangle(face),part.name);
    }
  });
});

test('both keel braces bear outside the service pit and roof', () => {
  const framing = decks.getObjectByName('Hull framing and service lines');
  for (const side of [-1,1]) {
    const origin = new Vector3(side*12,centerY,gangwayZ);
    for (const [direction,station] of [[-1,118],[1,138]]) {
      const [hit] = new Raycaster(origin,new Vector3(0,0,direction)).intersectObject(framing);
      assert.ok(hit,'missing keel brace at '+station);
      near(hit.point.z,(station-direction*.44)*hullScale);
    }
  }
});

test('the carrier hatch, gangway and open Mosquito lead straight to the replaceable plate', () => {
  for (const x of [-1.18,-.62,0,.62,1.18]) {
    for (const z of [.01,.64,1.3,2.04,2.49]) near(probe(x,25.4,z,[-1,0,0]).x,3.3);
  }
  for (const y of [24.9,23.6,20.25,14.01,13.66,10.4,8.2,7]) near(probe(0,y,1,[0,0,-1]).z,gangwayZ);
  for (const side of [-1,1]) {
    near(probe(0,21,1.14,[0,-side,0]).y,centerY-side*(1.26-.077/2));
    near(probe(2.7*side,21,1,[0,0,-1]).z,carrierDecks.find(d=>d.id==='D08').stationM);
  }
  near(probe(0,10,1,[0,0,1]).z,gangwayZ+2.76);
  near(probe(0,21,1,[0,0,1]).z,gangwayZ+12);
});

test('the hollow Mosquito casing has eight flats between the two saddles', () => {
  // Alternate the middle of each flat with its clockwise corner. The
  // circumscribed radius must match the same octagon all the way round.
  const radius = angle => {
    const x = Math.cos(angle), z = Math.sin(angle);
    const hit = probe(3.7*x,10.4,1.375+3.7*z,[0,x,-z]);
    return Math.hypot(hit.y-centerY,hit.z-gangwayZ-1.375);
  };
  const flat = radius(0);
  assert.ok(flat>3.13 && flat<3.19);
  for (let i=0;i<8;i++) {
    near(radius(i*Math.PI/4),flat);
    near(radius((i+.5)*Math.PI/4),flat/Math.cos(Math.PI/8));
  }
});

test('all three playable floors align with D07 through D05 along one open lift shaft', () => {
  const {x,y} = trainerPlan(1).exit;
  for (const dx of [-1.6,0,1.6]) {
    near(probe(x+dx,y,1,[0,0,-1]).z,gangwayZ);
    near(probe(x+dx,y,1,[0,0,1]).z,gangwayZ+11.65);
  }
  for (const [index,id] of ['D07','D06','D05'].entries()) {
    const floor = index*4;
    const target = carrierDecks.find(d=>d.id===id).stationM;
    for (const x of [-3.5,3.5]) {
      near(probe(x,y,floor+1,[0,0,-1]).z,target);
      near(probe(x,y,floor+1,[0,0,1]).z,target+3.65);
    }
    for (const p of trainerPlan(index+1).panels) {
      if (p.kind==='wall') {
        // A horizontal ray from inside each wall locates the partition
        // even if it is hidden behind another room in the side view.
        near(probe(p.x,p.y,floor+2,[1,0,0]).x,p.y+p.hy-3.5);
      } else if (p.kind==='barrier' || p.kind==='console') {
        const top = probe(p.x,p.y,floor+2,[0,0,-1]).z;
        assert.ok(Math.abs(top-target-p.height)<.03);
      }
    }
  }
});

test('the inspector batches the full cutaway into at most ten paint finishes', () => {
  assert.ok(trainer.children.length<=10);
  const triangles = trainer.children.reduce((n,part)=>n+part.geometry.attributes.position.count/3,0);
  assert.ok(triangles<15000,triangles+' triangles');
});
