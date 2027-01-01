import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Color, Group, Matrix4, Raycaster, Triangle, Vector3 } from 'three';
import { pressureZones, sectorPlans } from './compartments.mjs';
import { createDamage } from './damage.mjs';
import { carrierDecks, deckSection, flankLifts } from './deckTour.mjs';
import { pressureRoom } from './interior.mjs';
import { createSealOverlay, pressureSeals } from './seals.mjs';

function fixture() {
  const decks = new Group(), hull = new Group();
  hull.name = 'Pressure decks and lift';
  decks.add(hull);
  pressureSeals(hull,pressureRoom);
  decks.updateMatrixWorld(true);
  return {decks,hull};
}

test('each zone break collars all three shafts and every sector crossing clears a suit', () => {
  const {hull} = fixture();
  const bounds = hull.children.map(mesh => new Box3().setFromObject(mesh));
  const contains = (x,y,z) => bounds.some(box => box.containsPoint(new Vector3(x,y,z)));
  const breaks = pressureZones.slice(0,-1).map(zone => zone.decks.at(-1));
  for (const {id,z} of carrierDecks) {
    const end = breaks.includes(id);
    for (const {side,width} of flankLifts) {
      assert.equal(contains(side*1.98,0,z-.12),end,id+' central');
      assert.equal(contains(side*21.84,width/2+.56,z-.12),end,id+' flank');
      assert.equal(contains(side*21.84,0,z-.12),false,id+' clear car');
    }
    const {axis,cuts} = sectorPlans[id];
    for (const cut of cuts) {
      const along = id === 'D09' ? -3.43 : 0;
      const origin = new Vector3(axis === 'x' ? cut : along, axis === 'y' ? cut : along,z+1.5);
      const probe = sign => new Raycaster(origin,new Vector3(0,0,sign)).intersectObject(hull)[0];
      assert.ok(Math.abs(probe(-1).point.z-z-.01) < 1e-5,id+' flush sill');
      const clear = probe(1).point.z-z;
      assert.ok(clear > 2.24 && clear < 7,id+' overhead shutter');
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
