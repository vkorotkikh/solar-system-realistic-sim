import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, Group, Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { pressureZones, sectorPlans } from './compartments.mjs';
import { createDamage } from './damage.mjs';
import { carrierDecks, deckSection, flankLifts } from './deckTour.mjs';
import { addInterior, pressureRoom } from './interior.mjs';
import { lifeSupport } from './lifeSupport.mjs';
import { infirmary } from './medical.mjs';
import { createSealOverlay, pressureSeals } from './seals.mjs';

function fixture() {
  const decks = new Group(), hull = new Group();
  hull.name = 'Pressure decks and lift';
  decks.add(hull);
  pressureSeals(hull,pressureRoom);
  decks.updateMatrixWorld(true);
  return {decks,hull};
}

test('only the port and freight shafts have collars at each pressure zone break', () => {
  const {hull} = fixture();
  const bounds = hull.children.map(mesh => new Box3().setFromObject(mesh));
  const contains = point => bounds.some(box => box.containsPoint(point));
  assert.deepEqual(flankLifts.map(lift => lift.name),['Port','Freight']);
  const breaks = pressureZones.slice(0,-1).map(zone => zone.decks.at(-1));
  for (const {id,z} of carrierDecks) {
    // The D07 stretcher doors cross the former shaft above the slab.
    const slab = new Box3(new Vector3(-2,-2,z-.239),new Vector3(2,2,z-.001));
    assert.ok(!bounds.some(box => box.intersectsBox(slab)),id+' no central collar');
    const end = breaks.includes(id);
    for (const {name,side,width} of flankLifts) {
      for (const sign of [-1,1]) {
        const rail = new Vector3(side*21.84,sign*(width/2+.56),z-.12);
        assert.equal(contains(rail),end,id+' '+name+' collar');
      }
      assert.equal(contains(new Vector3(side*23.53,0,z-.12)),end,id+' '+name+' back seal');
      assert.equal(contains(new Vector3(side*21.84,0,z-.12)),false,id+' '+name+' clear car');
    }
  }
});

function openingsAt(id,cut) {
  if (id === 'D07') return [[-14.82,-13.18],[-7.42,-5.78],[-1.02,1.02],[5.78,7.42],[13.18,14.82]];
  const [a,b] = cut > 0 ? [6.75,8.95] : [9.8,12];
  return [[-17.72,-15.96],[-b,-a],[-1.17,1.17],[a,b],[15.96,17.72]];
}

test('open sector shutters clear the full cross passage and stretcher lanes', () => {
  const {hull} = fixture();
  for (const {id,z} of carrierDecks) {
    const {axis,cuts} = sectorPlans[id];
    const half = id === 'D19' ? 1.6 : axis === 'x' ? 1.25 : 1.2;
    function path(cut) {
      if (id === 'D07' || id === 'D08') return openingsAt(id,cut).flatMap(([a,b]) => [a+.01,(a+b)/2,b-.01]);
      // The protected bridge passage runs between the CIC and Marine hall.
      return id === 'D09' ? [-4.55,-3.43,-2.22] : [-half,0,half];
    }
    for (const cut of cuts) for (const along of path(cut)) {
      const origin = new Vector3(axis === 'x' ? cut : along, axis === 'y' ? cut : along,z+1.5);
      const probe = sign => new Raycaster(origin,new Vector3(0,0,sign)).intersectObject(hull)[0];
      assert.ok(Math.abs(probe(-1).point.z-z-.01) < 1e-5,id+' flush sill');
      const clear = probe(1).point.z-z;
      assert.ok(clear > 2.24 && clear < 7,id+' overhead shutter');
    }
  }
});

for (const [id,fit,cut] of [['D07',infirmary,1.08],['D08',lifeSupport,1.25]]) {
  test(id+' has five physical openings in each glazed pressure wall and a solid header above each', () => {
    const {hull} = fixture();
    fit(hull);
    const {z} = carrierDecks.find(deck => deck.id === id);
    // Use the same solids as Walk, including the safety glass at eye level.
    const solids = hull.children.filter(mesh => !mesh.userData.walkSurface);
    if (id === 'D07') assert.equal(solids.filter(mesh => mesh.material.name === 'Infirmary safety glass').length,16);
    const walls = solids.map(mesh => new Box3().setFromObject(mesh,true)).sort((a,b) => a.min.x-b.min.x);
    for (const y of [-cut,cut]) for (const h of [.35,1.12,1.65,2.3,2.55,3.62]) {
      const openings = [];
      let edge = -19.38;
      for (const {min,max} of walls) {
        if (min.y > y || max.y < y || min.z > z+h || max.z < z+h) continue;
        if (min.x > edge+.0001) openings.push([edge,min.x].map(x => +x.toFixed(3)));
        edge = Math.max(edge,max.x);
      }
      assert.ok(edge >= 19.38);
      assert.deepEqual(openings,h < 2.424 ? openingsAt(id,y) : [],'wall at '+[y,h]);
    }
  });
}

test('D08 isolation closes all five shutters on each affected wall', () => {
  const {decks} = fixture(), seals = createSealOverlay(decks), model = createDamage();
  const view = decks.getObjectByName('Pressure zones');
  const {z} = carrierDecks.find(deck => deck.id === 'D08');
  for (const [room,cuts] of [[1,[-1.25]],[2,[-1.25,1.25]],[3,[1.25]]]) {
    model.isolation.setSealed('D08-'+room,true);
    seals.show('D08',model);
    const doors = view.children.filter(m => m.visible && m.isMesh && !m.isInstancedMesh && m.rotation.x);
    assert.equal(doors.length,cuts.length*5);
    for (const cut of cuts) {
      const spans = doors.filter(d => d.position.y === cut).map(({position,scale}) => {
        assert.equal(scale.y,2.65);
        assert.equal(position.z,z+2.65/2);
        return [position.x-scale.x/2,position.x+scale.x/2].map(x => +x.toFixed(3));
      });
      assert.deepEqual(spans,openingsAt('D08',cut));
    }
    model.reset();
  }
});

test('deck fittings leave every pressure shutter free to close', () => {
  const decks = new Group(), model = createDamage();
  addInterior(decks);
  for (const {id} of model.isolation.sectors) model.isolation.setSealed(id,true);
  createSealOverlay(decks).show('section',model);
  decks.updateMatrixWorld(true);
  const view = decks.getObjectByName('Pressure zones');
  const doors = view.children.filter(m => m.visible && m.isMesh && !m.isInstancedMesh && m.rotation.x);
  assert.equal(doors.length,125);
  // Fit the narrowest 40 mm sill channel. Allow the jambs to touch, and
  // check the sweep between the raised floor markings and the cassette.
  const leaf = new Box3(new Vector3(-.5,-.5,-.02),new Vector3(.5,.5,.02));
  const sweeps = doors.map(door => {
    const box = leaf.clone().applyMatrix4(door.matrixWorld).expandByScalar(-.0001);
    box.min.z += .08;
    box.max.z -= .226;
    return box;
  });
  const bounds = new Box3();
  for (const group of decks.children.filter(g => g.userData.fittings)) {
    for (const part of group.children) {
      bounds.setFromObject(part,true);
      if (sweeps.some(box => box.intersectsBox(bounds))) {
        assert.fail(group.name+' blocks a shutter at '+part.position.toArray());
      }
    }
  }
});

function area(geometry) {
  const triangle = new Triangle();
  const {index,attributes:{position}} = geometry;
  let area = 0;
  for (let i=0; i<index.count; i+=3) {
    triangle.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
    area += triangle.getArea();
  }
  return area;
}

test('each plan shows just the selected deck and covers the same 82 rooms as the damage model', () => {
  const {decks} = fixture(), seals = createSealOverlay(decks);
  const tour = deckSection(decks,new Group());
  const {isolation} = createDamage();
  const visible = [];
  tour.show(false);
  for (const deck of carrierDecks) {
    tour.highlight(deck);
    seals.show(deck.id);
    const sectors = isolation.sectors.filter(s => s.deck === deck.id);
    const faces = [];
    decks.traverseVisible(part => { if (part.geometry?.type === 'ShapeGeometry') faces.push(part); });
    assert.deepEqual(faces.map(f => f.name),sectors.map(s => s.id));
    for (const face of faces) {
      const sector = sectors.find(s => s.id === face.name);
      // The hall includes two short gates and the lower D09 apron.
      const footprint = sector.name === 'Marine hall'
        ? 35.6*10.11 + 15.6*3.95 + 4.5*.2 + 3.6*.32 : sector.volume/deck.height;
      assert.ok(Math.abs(area(face.geometry)-footprint)*deck.height<.001,face.name);
      visible.push(face.name);
    }
  }
  assert.equal(new Set(visible).size,82);
  const ray = new Raycaster(new Vector3(0,5,170),new Vector3(0,0,-1));
  assert.equal(ray.intersectObject(decks.getObjectByName('Pressure zones')).length,0);
  tour.dispose();
});

test('a breach and a closed hatch remain distinct in plan and section until reopening or repair', () => {
  const {decks} = fixture(), seals = createSealOverlay(decks);
  const tour = deckSection(decks,new Group()), model = createDamage(new Group());
  const view = decks.getObjectByName('Pressure zones');
  const gates = () => view.children.filter(m => m.visible && m.isMesh && !m.isInstancedMesh);
  seals.show('D09',model);
  const flight = view.getObjectByName('D09-1');
  const normal = flight.material.color.getHex();
  model.impact({kind:'rail',origin:[-18.5,-80,161.5],direction:[0,1,0]});
  seals.show('D09',model);
  assert.equal(flight.material.color.getHex(),0xff4239);
  assert.equal(flight.children[0].material.color.getHex(),0xffb348);
  assert.ok(gates().some(g => g.position.x === -5.14));
  tour.show(true);
  seals.show('section',model);
  assert.ok(view.parent.visible && view.visible);
  assert.equal(flight.parent.visible,false);
  const [bands] = view.children.filter(m => m.isInstancedMesh);
  const matrix = new Matrix4(), color = new Color();
  function rows() {
    return Array.from({length:bands.count},(_,i) => {
      bands.getMatrixAt(i,matrix);
      bands.getColorAt(i,color);
      const {x,y,z} = new Vector3().setFromMatrixPosition(matrix);
      return {x,y,z,hex:color.getHex()};
    });
  }
  assert.ok(rows().some(row => row.z>130 && row.z<137 && row.hex===0xff4239));
  assert.ok(rows().some(row => row.y>14.57),'dorsal stores');
  assert.ok(rows().some(row => row.y < -29),'berth hatch');
  assert.ok(rows().some(row => row.y < -19 && row.z > 133 && row.z < 134),'high D09 hall');
  seals.show('section',model,7);
  const shifted = rows();
  assert.ok(shifted.length && shifted.every(row => row.x>=7 && row.y<=14.57));
  assert.ok(shifted.every(row => row.y > -29),'clear of berth hatch');
  assert.equal(shifted.filter(row => row.z<82.76).length,5,'only aft cross passages');
  model.isolation.setSealed('D09-1',false);
  seals.show('D09',model);
  assert.equal(gates().length,0);
  assert.equal(flight.material.color.getHex(),0xff4239);
  model.reset();
  seals.show('D09',model);
  assert.equal(flight.material.color.getHex(),normal);
  model.impact({kind:'rail',origin:[80,-20,163],direction:[-1,0,0]});
  seals.show('D09',model);
  assert.equal(view.getObjectByName('D09-4').material.color.getHex(),0xff4239);
  assert.equal(flight.material.color.getHex(),normal);
  const shut = gates().filter(g => g.position.z > 131).map(g => g.position.y);
  assert.deepEqual(shut,[-14.73,-29.15]);
  model.isolation.setSealed('D19-4',true);
  seals.show('D19',model);
  assert.ok(gates().length && gates().every(g => g.position.y>14.57));
  seals.show(null,model);
  assert.equal(view.visible,false);
  tour.dispose();
});
