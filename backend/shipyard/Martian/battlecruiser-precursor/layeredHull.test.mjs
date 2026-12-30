import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Raycaster, Vector3 } from 'three';
import { material } from './forms.mjs';
import { makeInterior } from './interior.mjs';
import { makeInterior as makePavonisInterior } from './pavonis/interior.mjs';
import { axialScale, makeAcheron, makePavonis, panelled } from './model.mjs';
import { aftStep, deckhouseY, plateauHalf, raisedZ, spineCuts } from './stations.mjs';

const acheron = makeAcheron();
acheron.updateMatrixWorld(true);
const battery = acheron.getObjectByName('Superstructure');

test('Acheron keeps its hull paint without sharing mutable inspector materials with Pavonis', () => {
  function finishes(ship) {
    const result = new Map();
    ship.traverse(mesh => {
      if (!mesh.isMesh) return;
      const { name } = mesh.material;
      if (panelled.includes(name)) {
        const { uv, position } = mesh.geometry.attributes;
        assert.equal(uv?.count, position.count, mesh.name);
      }
      const key = mesh.material.userData.casing ? 'casing ' + name : name;
      if (result.has(key)) assert.equal(mesh.material, result.get(key), mesh.name);
      result.set(key, mesh.material);
    });
    return result;
  }
  const a = finishes(acheron), p = finishes(makePavonis());
  for (const name of ['plate', 'pale', 'slate', 'steel', 'oxide', 'cream']) {
    assert.ok(panelled.includes(name), name);
    const paint = a.get(name), reference = material(name);
    assert.notEqual(paint, p.get(name), name);
    assert.ok(paint.color.equals(reference.color), name);
    assert.equal(paint.roughness, reference.roughness, name);
    assert.equal(paint.metalness, reference.metalness, name);
  }
});

test('Acheron covers three rib bays with each nacelle plate and keeps their finish separate', () => {
  const drives = acheron.children.filter(group => /^(Drive|Outer drive) /.test(group.name));
  const hull = battery.children.find(mesh => mesh.material.name === 'plate');
  for (const drive of drives) {
    for (const side of [-1, 1]) {
      const inward = new Vector3(0, -side, 0).transformDirection(drive.matrixWorld);
      for (const [start, finish] of [[59.4, 'plate'], [82.2, 'pale']]) {
        // Sample the centers and intervening ribs of three consecutive bays.
        for (const dz of [3.8, 7.6, 11.4, 15.2, 19]) {
          const origin = drive.localToWorld(new Vector3(0, side*25, start+dz));
          const [hit] = new Raycaster(origin, inward).intersectObject(drive);
          assert.equal(hit?.object.material.name, finish, drive.name);
          assert.ok(Math.abs(hit.distance - 6.55) < .01, drive.name + ' continuous cover');
          assert.ok(hit.object.material.userData.casing && hit.uv);
          assert.notEqual(hit.object.material, hull.material);
        }
      }
    }
  }
});

test('Acheron plating repeats every 32 m across and 40 m along the finished hull', () => {
  // Sample the flat turret seat in world metres after the longitudinal scale.
  function sample(x, dz) {
    const origin = new Vector3(x, 60, raisedZ * axialScale + dz);
    const [hit] = new Raycaster(origin, new Vector3(0, -1, 0)).intersectObject(battery);
    assert.ok(hit?.uv, 'missing turret seat projection');
    return hit.uv;
  }
  const start = sample(-6, -6);
  assert.ok(Math.abs(Math.abs(sample(6, -6).x - start.x) * 32 - 12) < .001);
  assert.ok(Math.abs((sample(-6, 6).y - start.y) * 40 - 12) < .001);
});

test('Acheron keeps a level 29 m crown from the reactor to the step behind Dorsal 2', () => {
  const casing = [acheron.getObjectByName('Armored keel'), battery];
  for (const z of [47, 100, 134, 161, 182, 200, 224, aftStep - 1]) {
    for (const side of [-1, 1]) {
      // Probe just inside the roof edge and just below it on the sloping cheek.
      const above = new Vector3(side * 14.3, 43, z * axialScale);
      const across = new Vector3(side * 22, 41.99, z * axialScale);
      const [roof] = new Raycaster(above, new Vector3(0, -1, 0), 0, 2).intersectObjects(casing);
      const [cheek] = new Raycaster(across, new Vector3(-side, 0, 0), 0, 9).intersectObjects(casing);
      assert.ok(Math.abs(roof?.point.y - 42) < .01, `roof height on side ${side} at z=${z}`);
      assert.ok(Math.abs(cheek?.point.x - side * 14.5) < .01, `roof edge on side ${side} at z=${z}`);
    }
  }
});

test('steel ribs cross both Acheron spine cheeks perpendicular to the keel', () => {
  const casing = [acheron.getObjectByName('Armored keel'), battery];
  for (const z of [67, 93, 149, 173, ...spineCuts]) {
    const edges = [];
    for (const side of [-1, 1]) {
      // Trace forward through the steel cap near the foot and crest of each cheek.
      for (const y of [31, 40]) {
        const x = 20.4 - (y - 30) * 5.9 / 12 + .72;
        const start = new Vector3(side * x, y, (z - 1) * axialScale);
        const [edge] = new Raycaster(start, new Vector3(0, 0, 1), 0, 1.5).intersectObjects(casing);
        assert.equal(edge?.object.material.name, 'steel', `missing rib on side ${side} at y=${y}, z=${z}`);
        edges.push(edge.point.z);
      }
    }
    assert.ok(Math.max(...edges) - Math.min(...edges) < .01, `skewed rib at z=${z}`);
  }
});

test('overlapping armor on both raised battery flanks stops outside the gun base', () => {
  for (const side of [-1, 1]) {
    function layers(dz) {
      const origin = new Vector3(side * 40, 37, (raisedZ + dz) * axialScale);
      const ray = new Raycaster(origin, new Vector3(-side, 0, 0), 0, 40);
      return ray.intersectObject(battery).map(hit => hit.object.material.name);
    }
    for (const dz of [-7, 5]) {
      const plates = layers(dz);
      assert.ok(plates.includes('plate') && plates.includes('pale'), 'missing overlapping plates');
    }
    for (const dz of [-18, 18]) {
      const bay = layers(dz);
      assert.ok(bay.includes('steel'), 'missing service fittings');
      assert.ok(!bay.includes('plate') && !bay.includes('pale'), 'armor over service bay');
    }
  }
});

test('both deckhouse flanks have spaced Kevlar under thin plating with four open PDC seats', () => {
  const plate = acheron.getObjectByName('Deckhouse outer plate');
  const blankets = acheron.getObjectByName('Kevlar blankets');
  assert.ok(plate && blankets, 'missing deckhouse protection');
  for (const side of [-1, 1]) {
    // Measure perpendicular to the original slope from (24.4, 31.5) to (13.6, 46).
    const rise = deckhouseY - 31.5;
    const out = new Vector3(side * rise, 10.8, 0).normalize();
    function rays(u, dz) {
      const face = new Vector3(side * (24.4 - 10.8 * u), 31.5 + rise * u, (raisedZ + dz) * axialScale);
      const eye = face.clone().addScaledVector(out, 3);
      return [new Raycaster(eye, out.clone().negate(), 0, 3), new Raycaster(face, out, 0, 3)];
    }
    for (const dz of [-7, 5]) {
      // Sample multiple quilt rows so a seam between sheets need not carry both layers.
      let covered = 0;
      for (const u of [.097, .255, .413, .571, .729, .887]) {
        const [inward, outward] = rays(u, dz);
        const [front] = inward.intersectObject(plate).filter(h => h.object.material.name === 'plate');
        const [pad] = inward.intersectObject(blankets);
        if (!front || !pad) continue;
        const [back] = outward.intersectObject(plate).filter(h => h.object.material.name === 'plate');
        const [lining] = outward.intersectObject(blankets);
        const label = `side ${side}, dz=${dz}, u=${u}`;
        assert.ok(Math.abs(3 - front.distance - 1.78) < .01, `outer plate at ${label}`);
        assert.ok(Math.abs(back?.distance - 1.62) < .01, `plate thickness at ${label}`);
        assert.ok(Math.abs(lining?.distance - .96) < .01, `blanket backing at ${label}`);
        const crest = 3 - pad.distance;
        assert.ok(crest > 1.15 && back.distance - crest > .15, `missing padding or gap at ${label}`);
        covered++;
      }
      assert.ok(covered >= 4, `sparse protection on side ${side} at dz=${dz}`);
    }
    for (const sign of [-1, 1]) {
      const dz = sign * (12 + plateauHalf) / 2;
      const label = `side ${side}, dz=${dz}`;
      // The roof corners must cover even the last row of blanket padding.
      const [corner] = rays(.955, sign*(plateauHalf-.57));
      const [cap] = corner.intersectObjects([plate, blankets]);
      assert.equal(cap?.object.parent, plate, `exposed blanket corner at ${label}`);
      const [above] = rays(.69525, dz);
      assert.ok(above.intersectObject(plate).some(h => h.object.material.name === 'plate'), `bare cheek at ${label}`);
      assert.ok(above.intersectObject(blankets).length, `missing cheek blanket at ${label}`);
      for (const u of [.145, .34, .53]) {
        const [seat] = rays(u, dz);
        const [hit] = seat.intersectObjects([plate, blankets, battery]);
        assert.equal(hit?.object.parent.name, 'Superstructure', `covered PDC seat at ${label}, u=${u}`);
        assert.equal(hit.object.material.name, 'steel', `missing PDC pad at ${label}, u=${u}`);
      }
    }
  }
});

test('the refit leaves all four escape pods on each of six crew decks exposed', () => {
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const out = new Vector3(x, y, 0).normalize();
    for (let deck = 0; deck < 6; deck++) {
      const z = (259.5 + (deck + .5) * 23 / 6) * axialScale;
      const skin = new Vector3(x * 26.4, y * 17.8, z);
      const origin = skin.addScaledVector(out, 100);
      const [hit] = new Raycaster(origin, out.clone().negate()).intersectObject(acheron);
      const label = `pod (${x}, ${y}) on deck ${deck + 1}`;
      assert.equal(hit?.object.parent.name, 'Forward shoulders', label);
      assert.equal(hit.object.material.name, 'steel', label);
      assert.ok(Math.abs(100 - hit.distance - .52) < .01, label);
    }
  }
});

test('crew and command decks have a protected cell, open galleries and spaced outer skin', () => {
  const cutaway = makeInterior('Acheron'), pavonis = makePavonisInterior('Pavonis');
  cutaway.scale.z = axialScale;
  cutaway.updateMatrixWorld(true);
  const armor = 'Armored crew cell', filler = 'Spaced filler panels', skin = 'Light outer skin';
  for (const name of [armor, filler, skin, 'Service corridors']) {
    assert.ok(cutaway.getObjectByName(name), name);
    assert.ok(!pavonis.getObjectByName(name), name);
  }

  for (const side of [-1, 1]) {
    function across(y, z) {
      const ray = new Raycaster(new Vector3(side * 22, y, z), new Vector3(side, 0, 0), 0, 6.6);
      return ray.intersectObject(cutaway);
    }
    for (const z of [261.5, 293]) {
      // At eye level the lock opens directly onto the grating.
      const doorway = across(0, z)[0];
      assert.ok(doorway?.distance > 4, `blocked entrance on side ${side} at ${z} m`);
      const down = new Raycaster(new Vector3(side * 24.75, 0, z), new Vector3(0, 0, -1), 0, 2.1);
      assert.equal(down.intersectObject(cutaway)[0]?.object.parent.name, 'Service corridors');

      // A parallel ray beside the lock crosses both armor layers, then two air gaps.
      const hits = across(5, z);
      const surfaces = name => hits.filter(h => h.object.parent.name === name).map(h => h.distance);
      const wall = surfaces(armor), panel = surfaces(filler), outer = surfaces(skin);
      assert.ok(wall.at(-1) - wall[0] > 1, 'missing inner armor');
      assert.ok(panel[0] - wall.at(-1) > 2.2, 'no room for a service corridor');
      assert.ok(outer[0] - panel.at(-1) > .3, 'filler touches the outer skin');
      assert.ok(outer.at(-1) - outer[0] < .3, 'heavy outer skin');
    }
    const gap = across(5, 258);
    assert.ok(gap.some(h => h.object.parent.name === skin));
    assert.ok(!gap.some(h => h.object.parent.name === filler), 'filler has become a continuous belt');
  }
});

test('the exterior leaves every crew cell doorway open to its service gallery', () => {
  const interior = makeInterior('Acheron');
  interior.scale.z = axialScale;
  interior.updateMatrixWorld(true);
  const blocked = [];
  for (let deck = -9; deck < 19; deck++) {
    const z = 256 + 3.5 * deck + 1.3;
    for (const side of [-1, 1]) {
      const check = (x, y, distance) => {
        const start = new Vector3(x * side, y * side, z);
        const outward = new Vector3(start.x, start.y, 0).normalize();
        const ray = new Raycaster(start, outward, 0, distance);
        const [hit] = ray.intersectObjects([acheron, interior]);
        if (hit) blocked.push([deck, side, x ? 'flank' : 'crown', hit.object.parent.name]);
      };
      check(21.35, 0, 3.4);
      if (deck < -3 || deck >= 6) check(0, 17.31, 3.49);
    }
  }
  assert.deepEqual(blocked, []);
});

test('the waist frame and wing roots stay outside the service galleries', () => {
  // Trace along each gallery in both directions to catch inward-facing
  // end caps as well as supports buried behind the outer skin.
  for (const side of [-1, 1]) {
    for (const [x, y] of [[24.7 * side, .5], [0, 20.75 * side], [14, 20.75 * side]]) {
      for (const dir of [-1, 1]) {
        const ray = new Raycaster(new Vector3(x, y, dir > 0 ? 223.5 : 323.5), new Vector3(0, 0, dir), 0, 100);
        const [hit] = ray.intersectObject(acheron);
        assert.ok(!hit, `gallery crossing at (${x}, ${y}) by ${hit?.object.name}`);
      }
    }
  }
});

const cutaway = makeInterior('Acheron');
cutaway.scale.z = axialScale;
cutaway.updateMatrixWorld(true);

function deckhouseRay(x, y, dz, direction, distance) {
  const origin = new Vector3(x, y, (raisedZ + dz) * axialScale);
  return new Raycaster(origin, direction, 0, distance).intersectObjects([acheron, cutaway]);
}

test('a single coaxial shaft connects the magazine deck to the upper turret bearing', () => {
  const turret = acheron.getObjectByName('Dorsal 2');
  const trunk = cutaway.getObjectByName('Dorsal 2 · central turret trunk');
  const coolant = cutaway.getObjectByName('Fixed coolant headers');
  const center = turret.getWorldPosition(new Vector3());
  const matrix = new Matrix4();
  let fullHeight = 0;
  for (const mesh of trunk.children) {
    assert.equal(mesh.geometry.type, 'CylinderGeometry');
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const p = new Vector3().setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      assert.ok(Math.hypot(p.x-center.x, p.z-center.z) < .001, 'off-axis shaft or collar');
      const h = new Vector3().setFromMatrixScale(matrix).y;
      if (h < 2) continue;
      fullHeight++;
      assert.equal(p.y + h/2, center.y);
      assert.equal(p.y - h/2, 24);
    }
  }
  assert.equal(fullHeight, 1);
  assert.equal(coolant.parent, cutaway);
  // Both horizontal headers terminate below the deckhouse roof.
  for (const x of [-8, 8]) {
    const [pipe] = new Raycaster(new Vector3(x, 51, center.z + 4), new Vector3(0,-1,0)).intersectObject(coolant);
    assert.ok(pipe.point.y > 43 && pipe.point.y < 44);
  }
});

test('a thin bumper, open mesh and inner shield stand clear of the PDC reloads', () => {
  for (const side of [-1, 1]) {
    for (const bay of [-14.8, -5.5, 5.5, 14.8]) {
      for (const row of [-2, 2]) {
        const label = `side ${side}, station ${bay + row}`;
        const across = y => deckhouseRay(side * 32, y, bay + row, new Vector3(-side, 0, 0), 18);
        const hits = across(33);
        const surfaces = (name, ray = hits) => ray.filter(h => h.object.parent.name === name).map(h => h.distance);
        const shell = surfaces('Superstructure'), belt = surfaces('Deckhouse armor belt');
        const walls = surfaces('PDC reserve containers'), drums = surfaces('PDC ammunition');
        assert.equal(belt.length, 6, `expected three shield layers at ${label}`);
        const [outer, bumper, mesh, catcher, inner, liner] = belt;
        assert.ok(outer - shell.at(-1) > .5, `no shell clearance at ${label}`);
        assert.ok(mesh - bumper > .3 && inner - catcher > .3, `closed air gap at ${label}`);
        assert.ok(bumper - outer < .15 && catcher - mesh < .1 && liner - inner < .3, `heavy shield at ${label}`);
        // The neighboring ray passes through a mesh opening but still strikes both skins.
        assert.equal(surfaces('Deckhouse armor belt', across(33.22)).length, 4, `solid mesh at ${label}`);
        assert.ok(walls[0] - liner > .5, `case touches armor at ${label}`);
        assert.equal(walls.length, 4, `missing case wall at ${label}`);
        assert.equal(drums.length, 6, `expected three drums across at ${label}`);
        assert.ok(walls[1] < drums[0] && drums.at(-1) < walls[2], `exposed drums at ${label}`);
      }
    }
  }
});

test('each twin magazine has three tiers of 406 mm rounds inside a fixed perimeter belt', () => {
  for (const [name, base, halfLength] of [['Dorsal 1', 10.25, 12.65], ['Dorsal 2', 31, 18.6], ['Ventral 1', -14, 15.1]]) {
    const center = acheron.getObjectByName(name).getWorldPosition(new Vector3());
    const part = label => cutaway.getObjectByName(name + ' · ' + label);
    const carousel = part('rail carousel'), racks = part('reserve racks');
    const belt = part('magazine armor belt'), bearing = part('carousel bearing');
    assert.ok(carousel && racks && belt && bearing, name);
    const sign = Math.sign(base);
    const above = new Vector3(center.x + 8, base + sign * 10, center.z + .07);
    const [seat] = new Raycaster(above, new Vector3(0, -sign, 0)).intersectObject(bearing);
    assert.ok(Math.abs(seat?.distance - 8.9) < .01, name + ' bearing height');

    // Include the rotating frame in the swept radius. Measure the lathed rounds
    // after both the instance transform and the ship's longitudinal scaling.
    let sweep = 0, reserve = Infinity;
    const matrix = new Matrix4(), p = new Vector3(), origin = new Vector3();
    for (const group of [carousel, racks]) {
      const tiers = new Set();
      let count = 0;
      for (const mesh of group.children) {
        const round = mesh.geometry.type === 'LatheGeometry';
        if (!round && group === racks) continue;
        const vertices = mesh.geometry.attributes.position;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          matrix.premultiply(mesh.matrixWorld);
          origin.setFromMatrixPosition(matrix);
          let lo = Infinity, hi = -Infinity, radius = 0;
          for (let j = 0; j < vertices.count; j++) {
            p.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
            if (group === carousel) sweep = Math.max(sweep, Math.hypot(p.x - center.x, p.z - center.z));
            if (!round) continue;
            lo = Math.min(lo, p.y);
            hi = Math.max(hi, p.y);
            radius = Math.max(radius, Math.hypot(p.x - origin.x, p.z - origin.z));
          }
          if (!round) continue;
          const scale = new Vector3().setFromMatrixScale(matrix);
          assert.ok(Math.abs(scale.x - scale.z) < .001, group.name + ' oval round');
          assert.ok(Math.abs(2 * radius - .406) < .001 && Math.abs(hi - lo - 1.8) < .001, group.name);
          const inner = Math.hypot(origin.x - center.x, origin.z - center.z) - radius;
          assert.ok(inner > 6.65, group.name + ' touches shaft collar');
          if (group === racks) reserve = Math.min(reserve, inner);
          tiers.add(Math.round(sign * ((lo + hi) / 2 - base) * 100) / 100);
          count++;
        }
      }
      const expected = group === carousel ? 336 : name === 'Dorsal 2' ? 660 : 420;
      assert.equal(count, expected, group.name + ' round count');
      assert.deepEqual([...tiers].sort((a, b) => a - b), [2.24, 4.91, 7.58], group.name);
    }
    assert.ok(reserve > sweep, name + ' rotating frame fouls reserve rounds');

    for (const y of [2.24, 4.91, 7.58]) {
      const start = new Vector3(center.x, base + sign * y, center.z);
      for (let i = 0; i < 72; i++) {
        const a = i * Math.PI / 36;
        const ray = new Raycaster(start, new Vector3(Math.cos(a), 0, Math.sin(a)));
        const label = name + ' at ' + y + ' m, ' + (i * 5) + '°';
        const hits = ray.intersectObject(belt);
        assert.ok(hits[0]?.distance > sweep, 'missing or obstructing belt ' + label);
        if (i % 18 === 0) {
          const extent = i % 36 === 0 ? 12.98 : halfLength;
          assert.ok(Math.abs(hits.at(-1).distance - extent) < .05, 'belt extent ' + label);
        }
        const fixed = ray.intersectObject(racks);
        if (fixed.length) {
          assert.ok(fixed[0].distance > sweep, 'rack obstructs rotation ' + label);
          assert.ok(fixed.at(-1).distance < hits[0].distance, 'exposed rack ' + label);
        }
      }
    }
  }
});

test('both service lanes and crossings stay clear between the carousel and PDC reloads', () => {
  for (const side of [-1, 1]) {
    for (const x of [13.55, 14.2, 14.85]) {
      const lane = deckhouseRay(side * x, 32.7, -20.7, new Vector3(0, 0, 1), 41.4 * axialScale);
      assert.equal(lane.length, 0, `blocked passage at x=${side * x}`);
      const [floor] = deckhouseRay(side * x, 32.7, 0, new Vector3(0, -1, 0), 2);
      assert.equal(floor?.object.parent.name, 'Battery service passages');
    }
    const crossing = deckhouseRay(-14.85, 32.7, side * 20.7, new Vector3(1, 0, 0), 29.7);
    assert.equal(crossing.length, 0, `blocked crossing at dz=${side * 20.7}`);
  }
});
