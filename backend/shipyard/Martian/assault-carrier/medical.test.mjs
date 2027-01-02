import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import layout from './layout.json' with { type: 'json' };
import { localSupport } from './localSupport.mjs';
import { infirmary } from './medical.mjs';
import { support } from './support.mjs';

// Measure the actual fittings before batching, including the surrounding
// service cabinets and stores. Keep even the trim ignored by Walk collision.
const room = new Group();
const primary = layout.infirmaryDeck, aft = 90;
infirmary(room);
localSupport(room, [primary]);
support(room);
const parts = room.children.map(mesh => {
  const box = new Box3().setFromObject(mesh, true);
  return { box, center: box.getCenter(new Vector3()), size: box.getSize(new Vector3()) };
});
function profile(w, d, h) {
  const size = new Vector3(w, d, h);
  return part => part.size.distanceTo(size) < .0001;
}
const lengthwise = profile(1.04, 2.19, .16), transverse = profile(2.19, 1.04, .16);
const beds = parts.filter(p => lengthwise(p) || transverse(p));

function clear(label, volume) {
  const hit = parts.find(p => volume.intersectsBox(p.box));
  if (hit) assert.fail(label + ' obstructed at ' + hit.center.toArray());
}

function solid(label, x, y, z) {
  const point = new Vector3(x, y, z);
  assert.ok(parts.some(p => p.box.containsPoint(point)), label + ' missing at ' + point.toArray());
}

function checkMonitors(ward, glass, head) {
  const monitors = parts.filter(glass);
  assert.equal(monitors.length, ward.length);
  for (const { center } of ward) {
    const target = head(center);
    assert.ok(monitors.some(p => p.center.distanceTo(target) < .05), 'monitor for ' + center.toArray());
  }
}

// Sweep the full width of a transfer lane, ignoring only floor markings
// and thresholds under 20 cm. Include turning space at both ends.
function lane(z, x1, y1, x2, y2, width = 1) {
  const ends = [new Vector3(x1, y1, z+.2), new Vector3(x2, y2, z+2.3)];
  const path = new Box3().setFromPoints(ends).expandByVector(new Vector3(width/2, width/2, 0));
  clear('lane ' + [x1,y1,x2,y2,z], path);
}

test('all 42 patient beds have separate footprints and room above the restraints', () => {
  assert.equal(beds.length, 42);
  const footprints = [];
  for (const bed of beds) {
    const { x, y, z } = bed.center;
    assert.ok([primary, aft].some(floor => Math.abs(z-floor-.93) < .001), 'bed height at ' + [x,y,z]);
    solid('mattress platform', x, y, z-.13);
    // Reserve a quarter metre around every mattress for rails and access.
    const footprint = bed.box.clone().expandByVector(new Vector3(.25, .25, 0));
    assert.ok(!footprints.some(other => footprint.intersectsBox(other)), 'crowded bed at ' + [x,y,z]);
    footprints.push(footprint);
    const size = lengthwise(bed) ? new Vector3(.72, 2, .6) : new Vector3(2, .72, .6);
    clear('patient space', new Box3().setFromCenterAndSize(new Vector3(x,y,z+.58), size));
    // A medic in boots can stand beside either rail. In long-term care
    // the curtains park at the head, so check alongside the patient's torso.
    for (const offset of [-.85, .85]) {
      if (lengthwise(bed)) lane(z-.93, x+offset, y-.65, x+offset, y+.65, .5);
      else lane(z-.93, x-.3, y+offset, x+.3, y+offset, .5);
    }
  }
});

test('D07 has fifteen ICU beds per side including two filtered rooms per side', () => {
  const icu = beds.filter(p => p.center.z > primary && p.center.y > 0);
  assert.equal(icu.length, 30);
  checkMonitors(icu, profile(.606, .015, .366),
    ({ x, y }) => new Vector3(x, y + Math.sign(y-8.12)*1.2, primary+1.79));
  // Match a physical filtered return and two side walls to an ICU mattress.
  // Each room must contain a different bed from the existing bank.
  const grilles = parts.filter(profile(2.03, .045, .587));
  assert.equal(grilles.length, 4);
  for (const side of [-1, 1]) {
    const bank = icu.filter(p => side*p.center.x > 0);
    assert.equal(bank.length, 15);
    const isolated = new Set();
    for (const grille of grilles.filter(p => side*p.center.x > 0)) {
      const { x, y } = grille.center;
      const roomBeds = bank.filter(p => Math.abs(p.center.x-x) < 1.15 && p.center.y < y);
      assert.equal(roomBeds.length, 1, 'isolation at ' + x);
      isolated.add(roomBeds[0]);
      for (const dx of [-1.15, 1.15]) solid('partition', x+dx, roomBeds[0].center.y, primary+1.6);
      lane(primary, x, y, x, 8.12, 1.3);
    }
    assert.equal(isolated.size, 2);
    lane(primary, side*2.6, 8.12, side*18.2, 8.12, 1.35);
  }
});

test('D07 keeps six recovery beds separate from the scanner and both operating tables', () => {
  const recovery = beds.filter(p => p.center.z > primary && p.center.y < 0);
  assert.equal(recovery.length, 6);
  assert.ok(recovery.every(p => transverse(p) && p.center.x < 0));
  checkMonitors(recovery, profile(.01, .634, .361),
    ({ x, y }) => new Vector3(x + Math.sign(x+6.35)*1.08, y, primary+1.71));
  const couches = parts.filter(profile(.79, 4.11, .145));
  assert.equal(couches.length, 1);
  assert.ok(couches[0].center.x > 0, 'starboard scanner');
  const scanners = parts.filter(profile(3.22, 1.33, 3.22));
  assert.equal(scanners.length, 1);
  const bore = scanners[0].center.clone().setZ(couches[0].center.z);
  assert.ok(couches[0].box.containsPoint(bore), 'couch enters the scanner bore');
  const tables = parts.filter(profile(1.04, 2.38, .17));
  assert.equal(tables.length, 2);
  lane(primary, -12.54, -5.4, 12.54, -5.4);
  lane(primary, -6.35, -5.4, -6.35, -12.1);
  lane(primary, 6.35, -5.4, 6.35, -6.7);
  for (const side of [-1, 1]) {
    const table = tables.find(p => side*p.center.x > 10 && p.center.y < -6.72);
    assert.ok(table, 'operating table on side ' + side);
    for (const x of [10, 16.99]) solid('theatre wall', side*x, table.center.y, primary+1.5);
    for (const x of [10.83, 14.26]) solid('retracted door', side*x, -6.64, primary+1.5);
    lane(primary, side*2.53, 0, side*2.53, -5.4);
    lane(primary, side*12.54, -5.4, side*12.54, -6.72, 1.8);
    lane(primary, side*11.95, -7.56, side*11.95, table.center.y);
  }
});

test('D19 has six beds between the port lift and cold aisle with two clear approaches', () => {
  const clinic = beds.filter(p => p.center.z > aft && p.center.z < aft+4);
  assert.equal(clinic.length, 6);
  assert.ok(clinic.every(p => p.box.max.x < -3 && p.box.min.y > 2 && p.box.max.y < 7.78));
  checkMonitors(clinic, profile(.786, .006, .465),
    ({ x, y }) => new Vector3(x, y+1.19, aft+1.76));
  solid('clinic bulkhead', -9.66, 7.6, aft+1.5);
  lane(aft, -2.53, 0, -2.53, 3.68);
  lane(aft, -2.53, 3.68, -14.76, 3.68);
  lane(aft, -9.66, 0, -9.66, 3.68, 1.8);
});
