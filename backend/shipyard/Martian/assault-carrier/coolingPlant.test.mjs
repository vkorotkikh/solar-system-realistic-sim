import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { coolingPlant } from './coolingPlant.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };
import { marineHall } from './marineHallLayout.mjs';
import { makeScirocco } from './model.mjs';
import { hullScale } from './scale.mjs';

const sides = [-1, 1];
const deckZ = station => station * hullScale - layout.deckOffsetM;
const saddle = deckZ(86 - .44), crown = (-16.8 + .73) * hullScale;
const banks = [70, 100, 112, 159].map(station => {
  const aft = station === 70, z = deckZ(station);
  // Inboard boundaries are the centerline, boarding halls and forward stores.
  const inner = aft ? 0 : station === 159 ? 16.99 * hullScale : marineHall.half + marineHall.wall;
  return { aft, z, inner, cover: aft ? 1.07 : 23.68,
    y: aft ? -22.26 : -17.6, pump: z - (aft ? 1.9 : 5.85) };
});

// A single box around the four pairs includes tanks, occupied rooms and
// frames. Test only nearby triangles against the individual clearance boxes.
function checkClearance(section, boxes, region) {
  const face = new Triangle(), bounds = new Box3();
  section.traverse(mesh => {
    if (!mesh.isMesh || !region.intersectsBox(bounds.setFromObject(mesh))) return;
    const nearby = boxes.filter(box => bounds.intersectsBox(box));
    if (!nearby.length) return;
    const { index, attributes: { position } } = mesh.geometry;
    const vertex = i => index ? index.getX(i) : i;
    for (let i = 0; i < (index ?? position).count; i += 3) {
      face.setFromAttributeAndIndices(position, vertex(i), vertex(i+1), vertex(i+2));
      for (const v of [face.a, face.b, face.c]) v.applyMatrix4(mesh.matrixWorld);
      bounds.setFromPoints([face.a, face.b, face.c]);
      const hit = nearby.find(box => bounds.intersectsBox(box) && box.intersectsTriangle(face));
      if (hit) assert.fail(section.name + ' at ' + hit.getCenter(new Vector3()).toArray());
    }
  });
}

test('four pairs clear the tanks, boarding halls, stores, framing and armor with space to service every pump', () => {
  const deck = new Group(), ship = makeScirocco();
  addInterior(deck);
  ship.position.z = -layout.deckOffsetM;
  ship.updateMatrixWorld(true);
  deck.updateMatrixWorld(true);
  const installed = deck.getObjectByName('Secondary cooling');
  const lines = deck.getObjectByName('Hull framing and service lines');
  const girders = deck.getObjectByName('Longitudinal girders');
  assert.ok(installed && lines && girders);
  const solids = installed.children.map(part => new Box3().setFromObject(part, true));
  // Keep the entire side bank outboard of the widened halls, including
  // the rims of the trays that extend past the inboard pump covers.
  const halls = new Box3().setFromObject(deck.getObjectByName('Chariot ready rooms'),true);
  halls.expandByScalar(4.8);
  assert.ok(!solids.some(box => halls.intersectsBox(box)));

  const bays = [new Box3(new Vector3(-27,-25,deckZ(56)-1e-5), new Vector3(27,-20,saddle+1e-5))];
  for (const { z } of banks.slice(1)) for (const side of sides) {
    bays.push(new Box3().setFromCenterAndSize(new Vector3(side*26.4,-18.54,z), new Vector3(7.2,5.6,14.1)));
  }
  for (const box of solids) assert.ok(bays.some(bay => bay.containsBox(box)), box.min.toArray().join());

  // Across the 2.14 m center aisle and from each side pump to its nearest
  // wall, reserve a 2 m high by 2 m long opening. Allow 1 mm at contacts.
  const access = [];
  for (const { inner, cover, y, pump } of banks) for (const side of sides) {
    const center = new Vector3(side*(inner+cover)/2, y, pump);
    access.push(new Box3().setFromCenterAndSize(center, new Vector3(cover-inner,2,2)).expandByScalar(-.001));
  }
  const clearance = solids.map(box => box.clone().expandByScalar(.3));
  // The diagonal girders pass behind the outboard trays. Only the aft
  // pipe ends and the feet on the keel mains intentionally touch framing.
  const braces = solids.map(box => box.clone().expandByScalar(box.min.z > 86 ? .17 : .3));
  const contacts = solids.map((box, i) => {
    const guard = clearance[i].clone();
    if (Math.abs(box.max.z-saddle) < 1e-5) guard.max.z = saddle-1e-5;
    if (Math.abs(box.min.y-crown) < 1e-5) guard.min.y = crown+1e-5;
    return guard;
  });
  const guards = new Map([[installed, []], [lines, contacts], [girders, braces]]);
  const region = new Box3().setFromObject(installed, true).expandByScalar(.3);
  for (const section of [...deck.children, ...ship.children]) {
    checkClearance(section, (guards.get(section) ?? clearance).concat(access), region);
  }

  // Look at both mating faces to catch floating fittings as well as clashes.
  for (const { aft, pump } of banks) for (const side of sides) for (const x of [18, 20]) {
    const at = new Vector3(side*x*hullScale, aft ? -22.26 : crown, aft ? saddle : pump);
    const axis = aft ? new Vector3(0,0,1) : new Vector3(0,-1,0);
    if (aft) {
      const origin = new Vector3(at.x,at.y,deckZ(55));
      const [cap] = new Raycaster(origin,axis).intersectObject(installed);
      assert.ok(cap && Math.abs(cap.point.z-deckZ(56)) < 1e-5);
    }
    for (const group of [lines, installed]) {
      const from = at.clone().addScaledVector(axis, -.1);
      const [hit] = new Raycaster(from, axis, 0, .2).intersectObject(group);
      assert.ok(hit && hit.point.distanceTo(at) < 1e-5, group.name + ' at ' + at.toArray());
      axis.negate();
    }
  }
});

test('inboard views expose eight pump covers and all thirteen fins on each of 24 stacks', () => {
  const plant = new Group();
  coolingPlant(plant);
  batch(plant);
  for (const side of sides) {
    function first(x,y,z) {
      return new Raycaster(new Vector3(side*x,y,z), new Vector3(side,0,0)).intersectObject(plant)[0];
    }
    for (const { aft, z, inner, cover, y, pump } of banks) {
      const hit = first(inner,y,pump);
      assert.equal(hit?.object.material.name, 'oxide');
      assert.ok(Math.abs(hit.distance - (cover-inner)) < 1e-5);
      for (const end of sides) {
        assert.equal(first(inner,y,z+end*(aft ? 3.12 : 6.96))?.object.material.name, 'slate');
      }
      for (const i of [-1,0,1]) {
        // Start inside the gap between adjacent stacks in the transverse bank.
        const x = aft ? 12.2+i*7.1 : 26.4;
        const mid = z + (aft ? .94 : 1+i*3.89);
        for (let fin=-6; fin<=6; fin++) {
          const plate = first(x-3.55, aft ? -22.71 : y, mid+fin*.26);
          assert.equal(plate?.object.material.name, 'edge');
          assert.ok(Math.abs(plate.distance-.07) < 1e-5);
        }
      }
    }
  }
  assert.ok(plant.children.length <= 8);
});
