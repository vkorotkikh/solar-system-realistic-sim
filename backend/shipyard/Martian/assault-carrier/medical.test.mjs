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

// A 2.496 × .968 m rescue stretcher with 10 mm clearance on every edge.
// Sweep its whole footprint in translation and its corner radius in turns.
const halfLength = 2.496/2+.01, halfWidth = .968/2+.01;
function transfer(z, axis, x1, y1, x2, y2) {
  const ends = [new Vector3(x1, y1, z+.2), new Vector3(x2, y2, z+2.3)];
  const extent = axis === 'x' ? new Vector3(halfLength,halfWidth,0) : new Vector3(halfWidth,halfLength,0);
  clear('stretcher ' + [x1,y1,x2,y2,z], new Box3().setFromPoints(ends).expandByVector(extent));
}

function turn(z, x, y) {
  const radius = Math.hypot(halfLength,halfWidth);
  const pivot = new Vector3(x,y,z);
  for (const {box,center} of parts) {
    if (box.min.z > z+2.3 || box.max.z < z+.2) continue;
    // Match the height of the fitting to measure only the plan distance.
    if (box.distanceToPoint(pivot.setZ(box.min.z)) < radius) {
      assert.fail('turn ' + [x,y,z] + ' obstructed at ' + center.toArray());
    }
  }
}

test('a stretcher clears the six D07 portals and turns between the ICU and clinical doors', () => {
  lane(primary, -18.5, 0, 18.5, 0, 1.7);
  transfer(primary, 'x', -18.1, 0, 18.1, 0);
  turn(primary, 0, 0);
  lane(primary, 0, -5.4, 0, 8.55, 1.9);
  transfer(primary, 'y', 0, -5.4, 0, 8.55);
  turn(primary, 0, -5.4);
});

test('D19 retains 3.2 m freight and pallet passages', () => {
  lane(aft, -17.9, 0, 17.9, 0, 3.2);
  turn(aft, 0, 0);
  lane(aft, 0, -8, 0, 8.81, 3.2);
});

test('four enclosed waiting rooms face the two labs and two triage rooms', () => {
  const cushions = parts.filter(profile(.728, .555, .122));
  assert.equal(cushions.length, 16);
  for (const x of [-14, -6.6, 6.6, 14]) {
    const bank = cushions.filter(p => Math.abs(p.center.x-x)<1.6);
    assert.equal(bank.length, 4);
    for (const {box,center} of bank) {
      assert.ok(box.min.y > 2.18 && box.max.y < 2.9 && Math.abs(center.z-primary-.522)<.001);
    }
    clear('paired doorways',new Box3(new Vector3(x-.78,-2,primary+.08),new Vector3(x+.78,2,primary+2.3)));
    for (const y of [-1.08,1.08]) solid('door return', x+1.3, y, primary+.45);
    solid('clinical partition',x,Math.abs(x)>10 ? -4.23 : -4.45,primary+1.2);
  }
  for (const x of [3.05,10.45,18.87]) {
    for (const side of [-1,1]) for (const y of [-2,2]) solid('side wall',side*x,y,primary+1.2);
  }
});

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
    lane(primary, side*2.6, 8.55, side*18.2, 8.55, 1.35);
  }
});

test('the six stowed stretchers have a clear transfer route to every ICU footboard', () => {
  const rails = parts.filter(profile(.064,2.496,.064));
  assert.equal(rails.length, 12);
  turn(primary, 0, 8.55);
  for (const side of [-1,1]) {
    assert.equal(rails.filter(p => side*p.center.x > 0).length, 6);
    transfer(primary, 'x', 0, 8.55, side*17.2, 8.55);
  }
  for (const {center:{x,y,z}} of beds) {
    if (z < primary || y < 0) continue;
    // Turn short of the end cabinet and slide across for the last bed.
    const pivot = Math.sign(x)*Math.min(Math.abs(x),17.2);
    turn(primary, pivot, 8.55);
    transfer(primary, 'y', pivot, 8.55, x, 8.55);
    transfer(primary, 'y', x, 8.55, x, y < 8.55 ? 7.41 : 9.4);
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
  transfer(primary, 'x', 0, -5.4, 6.35, -5.915);
  turn(primary, 6.35, -5.915);
  transfer(primary, 'y', 6.35, -5.915, 6.35, -6.03);
  for (const side of [-1, 1]) {
    const table = tables.find(p => side*p.center.x > 10 && p.center.y < -6.72);
    assert.ok(table, 'operating table on side ' + side);
    for (const x of [10, 16.99]) solid('theatre wall', side*x, table.center.y, primary+1.5);
    for (const x of [10.83, 14.26]) solid('retracted door', side*x, -6.64, primary+1.5);
    lane(primary, side*12.54, -5.7, side*12.54, -6.72, 1.8);
    lane(primary, side*11.95, -7.56, side*11.95, table.center.y);
    // Travel behind intake, then pivot at the operating room doors.
    transfer(primary, 'x', 0, -5.4, side*12.54, -5.4);
    transfer(primary, 'x', side*12.54, -5.4, side*12.54, -5.7);
    turn(primary, side*12.54, -5.7);
    transfer(primary, 'y', side*12.54, -5.7, side*11.95, -5.7);
    transfer(primary, 'y', side*11.95, -5.7, side*11.95, -8.5);
  }
});

test('D19 has six beds between the port lift and cold aisle with two clear approaches', () => {
  const clinic = beds.filter(p => p.center.z > aft && p.center.z < aft+4);
  assert.equal(clinic.length, 6);
  assert.ok(clinic.every(p => p.box.max.x < -3 && p.box.min.y > 2 && p.box.max.y < 7.78));
  checkMonitors(clinic, profile(.786, .006, .465),
    ({ x, y }) => new Vector3(x, y+1.19, aft+1.76));
  solid('clinic bulkhead', -9.66, 7.6, aft+1.5);
  lane(aft, 0, 3.68, -14.76, 3.68);
  lane(aft, -9.66, 0, -9.66, 3.68, 1.8);
  turn(aft, -9.66, 0);
  transfer(aft, 'y', -9.66, 0, -9.66, 3.43);
  turn(aft, -9.66, 3.43);
  transfer(aft, 'x', -9.66, 3.43, -9.66, 3.68);
  turn(aft, 0, 3.68);
  transfer(aft, 'x', 0, 3.68, -14.63, 3.68);
  transfer(aft, 'x', -14.63, 3.68, -4.69, 4.268);
});
