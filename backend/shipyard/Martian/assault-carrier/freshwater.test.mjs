import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Triangle, Vector3 } from 'three';
import { airDistribution, freshwaterFeed, potable } from './airDistribution.mjs';
import { carrierDecks } from './deckTour.mjs';
import { banks, bankLitres, freshwater } from './freshwater.mjs';
import { addHull } from './hull.mjs';
import { addInterior } from './interior.mjs';
import labels from './labelsWater.mjs';
import layout from './layout.json' with { type:'json' };
import { lifeSupport, supportPaint } from './lifeSupport.mjs';
import { hullScale } from './scale.mjs';
import { outerFrames } from './structure.mjs';

function solids(draw) {
  const group = new Group(), parts = [];
  draw(group);
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (mesh.isMesh) parts.push({mesh, box:new Box3().setFromObject(mesh,true)});
  });
  return parts;
}

const roof = 21.3325;
const reserves = solids(freshwater), feeds = solids(freshwaterFeed);
const cylinders = reserves.filter(p => p.mesh.geometry.type === 'CylinderGeometry');
const manifold = cylinders.filter(p => p.mesh.material.name.startsWith('Freshwater ')
  && p.mesh.geometry.parameters.radiusTop < .13);
const bays = banks.map(bank => {
  const {side,stationM} = bank, z = stationM-layout.deckOffsetM;
  const bounds = new Box3().setFromPoints([
    new Vector3(side*14.95,15.24,z-5.25), new Vector3(side*21.05,roof,z+5.25),
  ]).expandByScalar(1e-5);
  const bodies = cylinders.filter(({mesh,box}) => bounds.containsBox(box)
    && box.min.z < z && box.max.z > z && mesh.geometry.parameters.height === 9);
  return {...bank,z,bounds,bodies};
});

test('four shoulder banks alternate sides beside engineering, Marines, command and crew quarters', () => {
  assert.deepEqual(bays.map(b => [b.deck,b.side]), [['D20',1],['D13',-1],['D09',1],['D04',-1]]);
  for (const {box} of reserves) {
    assert.ok(bays.some(b => b.bounds.containsBox(box)), 'outside bank at '+box.min.toArray());
  }
  for (const {deck,z,bounds} of bays) {
    const floor = carrierDecks.find(d => d.id === deck);
    assert.ok(z >= floor.z && z < floor.z+floor.height,deck+' station');
    assert.ok(!bays.some(b => b.bounds !== bounds && bounds.intersectsBox(b.bounds)));
  }
});

test('sixteen full-size bores retain about 528,000 L excluding the dished ends', () => {
  assert.equal(Math.round(bays.length*bankLitres/1000),528);
  for (const {deck,x,y,z,bodies} of bays) {
    const shells = bodies.filter(p => p.mesh.geometry.parameters.radiusTop === 1.14);
    assert.equal(bodies.length,8,deck+' bores and jackets');
    assert.equal(shells.length,4,deck+' jackets');
    let litres = 0;
    for (const {box} of shells) {
      assert.ok(!shells.some(c => c.box !== box && box.intersectsBox(c.box)),deck+' overlap');
      const bores = bodies.filter(c => c.box !== box && box.containsBox(c.box));
      assert.equal(bores.length,1,deck+' bore');
      const {mesh,box:inside} = bores[0];
      const {radiusTop,radiusBottom,height} = mesh.geometry.parameters;
      assert.equal(radiusTop,1.08);
      assert.equal(radiusBottom,radiusTop);
      const center = inside.getCenter(new Vector3());
      assert.ok(center.distanceTo(box.getCenter(new Vector3())) < 1e-5,deck+' liner alignment');
      assert.ok(Math.abs(Math.abs(center.x-x)-1.5) < 1e-5 && Math.abs(Math.abs(center.y-y)-1.35) < 1e-5
        && Math.abs(center.z-z) < 1e-5,deck+' inspection cut');
      assert.ok(inside.getSize(new Vector3()).distanceTo(new Vector3(2.16,2.16,9)) < 1e-5,deck+' bore size');
      litres += 1000*Math.PI*radiusTop**2*height;
    }
    assert.equal(Math.round(litres),bankLitres);
  }
});

test('branches clear the cradles and manifold taps clear all 48 load bands', () => {
  const bands = cylinders.filter(p => p.mesh.geometry.parameters.radiusTop === 1.22);
  assert.equal(bands.length,48);
  for (const {box} of manifold) {
    const clearance = box.clone().expandByScalar(.02);
    assert.ok(!bands.some(b => b.box.intersectsBox(clearance)), 'band at '+box.min.toArray());
  }
  const contacts = reserves.filter(r => feeds.some(f => r.box.intersectsBox(f.box)));
  assert.equal(contacts.length,bays.length);
  for (const {x,z,deck} of bays) {
    const outlet = new Vector3(x,potable.y,z);
    assert.ok(contacts.some(p => p.box.distanceToPoint(outlet)<1e-5),deck+' outlet');
  }
});

// A cylinder axis is a straight, axis-aligned run. For the curved D08
// discharge hoses, join only their actual ends, never the space in a bend.
function connections({mesh}) {
  const {height,path} = mesh.geometry.parameters;
  if (path) return [0,1].map(t => {
    const point = path.getPoint(t).applyMatrix4(mesh.matrixWorld);
    return new Box3(point,point);
  });
  return [new Box3().setFromPoints([-1,1].map(s =>
    new Vector3(0,0,s*height/2).applyMatrix4(mesh.matrixWorld)))];
}

test('both D08 pump discharges reach exactly their own eight bores through the potable mains', () => {
  const water = p => p.mesh.material === supportPaint('water');
  const delivery = solids(lifeSupport).filter(({mesh}) => {
    const {type,parameters} = mesh.geometry;
    return (type==='TubeGeometry' && parameters.radius===potable.radius)
      || (type==='CylinderGeometry' && parameters.radiusTop===.112);
  });
  const pipes = [...delivery,...solids(airDistribution),...feeds].filter(water).concat(manifold);
  for (const side of [-1,1]) {
    const pump = new Vector3(side*15.49,-4.11,layout.lifeSupportDeck+.816);
    const pending = new Set(pipes.map(connections)), path = [new Box3(pump,pump)];
    for (const box of path) {
      const probe = box.clone().expandByScalar(1e-5);
      for (const next of pending) if (next.some(b => probe.intersectsBox(b))) {
        path.push(...next);
        pending.delete(next);
      }
    }
    assert.ok(path.every(b => side*b.min.x>0 && side*b.max.x>0),'crossed mains');
    for (const {deck,side:flank,x,z,bodies} of bays) {
      for (const u of [flank*potable.x,x]) {
        const joint = new Vector3(u,potable.y,z);
        assert.equal(path.some(b => b.distanceToPoint(joint)<1e-5),side===flank,deck+' branch');
      }
      for (const {mesh,box} of bodies) if (mesh.geometry.parameters.radiusTop === 1.08) {
        // A tap must reach inside the circular bore, away from the box corners.
        const axis = box.getCenter(new Vector3());
        const tapped = path.some(b => b.intersectsBox(box) && Math.hypot(
          Math.max(b.min.x-axis.x,axis.x-b.max.x,0), Math.max(b.min.y-axis.y,axis.y-b.max.y,0),
        ) < mesh.geometry.parameters.radiusTop);
        assert.equal(tapped,side===flank,deck+' vessel '+mesh.position.toArray());
      }
    }
  }
});

test('overview and inspection labels identify the deck, side and nominal volume of each bank', () => {
  const overview = labels['section/water'];
  assert.equal(overview.length,bays.length);
  const capacity = (Math.round(bankLitres/1000)*1000).toLocaleString('en-US')+' L';
  for (const [i,{deck,side,name,stationM}] of bays.entries()) {
    const route = 'section/water'+(i+1);
    const link = overview.find(row => row[5]===route);
    assert.ok(link?.[4].includes(stationM+' m'),deck+' station');
    for (const [title,,,,detail] of [link,labels[route][0]]) {
      assert.ok(title.includes(deck) && title.includes(name),title);
      assert.ok(detail.includes(capacity) && detail.includes(side<0?'port':'starboard'),title);
    }
  }
});

// Test actual faces so sloping armor, diagonals and air ducts are checked
// without filling in the voids between them.
function clearance(mesh, bounds, guards) {
  const near = guards.filter(box => box.intersectsBox(bounds));
  if (!near.length) return;
  const { index, attributes:{position} } = mesh.geometry;
  const vertex = i => index ? index.getX(i) : i;
  const face = new Triangle();
  for (let i=0; i<(index ?? position).count; i+=3) {
    face.setFromAttributeAndIndices(position,vertex(i),vertex(i+1),vertex(i+2));
    for (const v of [face.a,face.b,face.c]) v.applyMatrix4(mesh.matrixWorld);
    const hit = near.find(box => box.intersectsTriangle(face));
    if (hit) assert.fail(mesh.parent.name+' near '+hit.getCenter(new Vector3()).toArray());
  }
}

test('installed banks seat on the shoulder armor and clear the truss, ducts and adjacent machinery', () => {
  const deck = new Group(), hull = new Group();
  addInterior(deck);
  addHull(hull);
  outerFrames(hull);
  hull.scale.setScalar(hullScale);
  hull.position.z = -layout.deckOffsetM;
  hull.updateMatrixWorld(true);
  deck.updateMatrixWorld(true);
  const installed = deck.getObjectByName('Freshwater reserves');
  assert.equal(installed.children.length,reserves.length+feeds.length);

  // Preserve 30 cm to the spine and 10 cm to neighboring equipment.
  // Allow flush contact at the roof and the tee on each potable main.
  const dorsal = bays.map(b => b.bounds.clone().expandByScalar(.3));
  const racks = bays.map(b => b.bounds.clone().expandByScalar(.1));
  const guards = racks.concat(feeds.map(f => f.box.clone().expandByScalar(.1)));
  const armor = guards.map(box => {
    const clipped = box.clone();
    clipped.max.y = Math.min(clipped.max.y,roof-.0001);
    return clipped;
  });
  const region = new Box3().setFromObject(installed,true).expandByScalar(.4);
  const bounds = new Box3();
  for (const section of [...deck.children,...hull.children]) {
    if (section===installed) continue;
    const gaps = section.name==='Armored troop hull' ? armor : guards;
    section.traverse(mesh => {
      if (!mesh.isMesh || !region.intersectsBox(bounds.setFromObject(mesh))) return;
      if (section.name.startsWith('Dorsal')) clearance(mesh,bounds,dorsal);
      const main = section.name==='Ventilation risers' && mesh.material.name==='Interior · ECLSS water'
        && Math.abs(mesh.position.x)===potable.x && mesh.position.y===potable.y;
      clearance(mesh,bounds,main ? racks : gaps);
    });
  }

  for (const {x,z,deck:id} of bays) for (const offset of [-3.68,-.23,3.68]) for (const sign of [-1,1]) {
    const u = x+sign*2.58;
    for (const [group,dy] of [[hull,1],[installed,-1]]) {
      const ray = new Raycaster(new Vector3(u,roof-.1*dy,z+offset),new Vector3(0,dy,0),0,.2);
      const [hit] = ray.intersectObject(group);
      assert.ok(hit && Math.abs(hit.point.y-roof)<1e-5,id+' cradle contact at '+[u,z+offset]);
    }
  }
});
