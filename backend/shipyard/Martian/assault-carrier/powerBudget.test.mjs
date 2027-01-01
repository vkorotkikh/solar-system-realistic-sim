import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Box3, Group, Line3, Raycaster, Triangle, Vector3 } from 'three';
import { aftOutfit } from './aftOutfit.mjs';
import { addBattery } from './battery.mjs';
import { dorsalPlant } from './dorsalPlant.mjs';
import { engineeringPlant } from './engineeringPlant.mjs';
import layout from './layout.json' with { type: 'json' };
import { nacelleTanks } from './nacelleTanks.mjs';
import { powerFeeds, powerRoutes, powerTaps } from './powerFeeds.mjs';
import { createReactor } from './reactors.mjs';
import { hullScale } from './scale.mjs';
import { tankage } from './tankPlant.mjs';

const round = (value, digits = 2) => Number(value.toFixed(digits));

test('the flight model and the installed drive feeds agree on the departure budget', async () => {
  // Resolve the same TypeScript dependencies as the burn calculator, entirely in memory.
  const { outputFiles } = await build({
    stdin: {
      contents: `
        export { departureThrustN } from './physicsBurn.ts';
        export { scirocco } from '../../../../src/frontend/features/flight/vehicles.ts';
        export { DriveThermal } from '../../../../src/frontend/features/flight/thermal.ts';`,
      resolveDir: fileURLToPath(new URL('.', import.meta.url)),
    },
    bundle: true, platform: 'node', format: 'esm', write: false,
  });
  const { departureThrustN, scirocco, DriveThermal } = await import('data:text/javascript;base64,' +
    Buffer.from(outputFiles[0].contents).toString('base64'));
  const thermal = new DriveThermal(scirocco);
  const auxiliary = thermal.instruments(0).generation;
  const burn = thermal.instruments(departureThrustN);
  const drives = powerRoutes.filter(route => route.target.startsWith('drive'));
  const rings = layout.reactors.stations.length;
  assert.equal(drives.length, rings * scirocco.nozzles.length);
  assert.equal(scirocco.reactorPowerW, rings * layout.reactors.powerW);
  assert.equal(auxiliary, 10e6);
  assert.equal(round(burn.generation / 1e15, 3), 158.594);
  assert.equal(round((burn.generation - auxiliary) / drives.length / 1e15, 3), 19.824);
  assert.equal(round(burn.absorbed / 1e6, 3), 374.767);
  assert.ok(thermal.instruments(scirocco.thrustN).generation <= scirocco.reactorPowerW);
});

test('each ring connects through the housing to four winding packs, both gun bearings and one bus', () => {
  const frame = new Group(), drives = new Group(), guns = new Group(), reactor = createReactor();
  nacelleTanks(drives);
  addBattery(guns);
  frame.add(drives, guns, reactor);
  frame.scale.setScalar(hullScale);
  frame.updateMatrixWorld(true);

  const loads = new Map(drives.children.map((drive, i) => ['drive' + (i + 1), drive]));
  loads.set('railgunP', guns.getObjectByName('Port railgun'));
  loads.set('railgunS', guns.getObjectByName('Starboard railgun'));
  const ray = (from, to) => new Raycaster(from, to.clone().sub(from).normalize());
  for (const [i, bus] of ['shipP', 'shipS'].entries()) {
    const lines = powerRoutes.filter(route => route.source === 'reactor' + (i + 1));
    assert.deepEqual(lines.map(line => line.target).sort(), [...loads.keys(), bus].sort());
    for (const { id, target, points } of lines) {
      const path = points.map(point => new Vector3(...point));
      // Looking back from outside the housing must reveal the correct
      // source terminal first, with neither a gap nor a shield in the way.
      const [socket] = ray(path[1], path[0]).intersectObject(reactor);
      assert.equal(socket?.object.parent.name, 'Reactor ' + (i + 1), id);
      assert.ok(socket.point.distanceTo(path[0]) < 1e-5, id);
      if (target === bus) continue;
      const end = path.at(-1);
      const hits = ray(path.at(-2), end).intersectObject(loads.get(target));
      if (target.startsWith('drive')) {
        assert.ok(hits.some(hit => hit.point.distanceTo(end) < 1e-5), id);
      } else {
        // The gun leads terminate inside the steel bearing, 0.26 drawing units in.
        assert.equal(hits[0]?.object.material.name, 'steel', id);
        assert.ok(Math.abs(path.at(-2).distanceTo(end) - hits[0].distance - .26 * hullScale) < 1e-5, id);
      }
    }
  }
});

test('both service lines meet D20, the D23 transfer glands and the dorsal trays', () => {
  const engineering = new Group(), aft = new Group(), spine = new Group();
  engineeringPlant(engineering);
  aftOutfit(aft);
  dorsalPlant(spine);
  engineering.position.z = aft.position.z = layout.deckOffsetM;
  spine.scale.setScalar(hullScale);
  for (const part of [engineering, aft, spine]) part.updateMatrixWorld(true);

  function checkFace(route, group, sign) {
    assert.ok(route, 'missing service route');
    const point = new Vector3(...route.points.at(-1));
    const direction = new Vector3(0, sign, 0);
    const origin = point.clone().addScaledVector(direction, -.1);
    const [hit] = new Raycaster(origin, direction, 0, .2).intersectObject(group);
    assert.ok(hit && hit.point.distanceTo(point) < 1e-5, route.id);
  }
  for (const side of ['P', 'S']) {
    const bus = powerRoutes.find(route => route.target === 'ship' + side);
    checkFace(bus, engineering, -1);
    const taps = powerTaps.filter(route => route.source === bus.target);
    const lastLeg = new Line3(...bus.points.slice(-2).map(point => new Vector3(...point)));
    for (const tap of taps) {
      const start = new Vector3(...tap.points[0]);
      const nearest = lastLeg.closestPointToPoint(start, true, new Vector3());
      assert.ok(nearest.distanceTo(start) < 1e-5, tap.id);
    }
    checkFace(taps.find(route => route.target === 'D23' + side), aft, -1);
    checkFace(taps.find(route => route.target === 'dorsal' + side), spine, 1);
  }
});

test('the power feeds and fittings leave 200 mm around the main tanks and risers', () => {
  const feeds = new Group(), tanks = new Group();
  powerFeeds(feeds);
  tankage(tanks);
  feeds.position.z = layout.deckOffsetM;
  tanks.scale.setScalar(hullScale);
  feeds.updateMatrixWorld(true);
  tanks.updateMatrixWorld(true);

  // The gun leads skirt the curved faces of the upper tanks. The corners
  // of an overall tank box would falsely obstruct both routes.
  const clearance = feeds.children.map(part => new Box3().setFromObject(part,true).expandByScalar(.2));
  const face = new Triangle();
  for (const tank of tanks.children) {
    const bounds = new Box3().setFromObject(tank,true);
    const nearby = clearance.filter(box => bounds.intersectsBox(box));
    if (!nearby.length) continue;
    const { index, attributes: { position } } = tank.geometry;
    const vertex = i => index ? index.getX(i) : i;
    for (let i=0; i<(index ?? position).count; i+=3) {
      face.setFromAttributeAndIndices(position,vertex(i),vertex(i+1),vertex(i+2));
      for (const p of [face.a,face.b,face.c]) p.applyMatrix4(tank.matrixWorld);
      assert.ok(!nearby.some(box => box.intersectsTriangle(face)),tank.material.name+' at '+tank.position.toArray());
    }
  }
});

function volume(box) {
  const { x, y, z } = box.getSize(new Vector3());
  return x * y * z;
}

test('cable jackets, fittings and dorsal trays fit the published volume budget', () => {
  const feeds = new Group(), spine = new Group();
  powerFeeds(feeds);
  dorsalPlant(spine);
  feeds.position.z = layout.deckOffsetM;
  spine.scale.setScalar(hullScale);
  feeds.updateMatrixWorld(true);
  spine.updateMatrixWorld(true);

  let length = 0, nominal = 0, boxed = 0;
  for (const route of [...powerRoutes, ...powerTaps]) {
    const legs = feeds.getObjectsByProperty('name', route.id);
    assert.equal(legs.length, route.points.length - 1, route.id);
    for (const [i, leg] of legs.entries()) {
      const { height, radiusTop } = leg.geometry.parameters;
      assert.equal(radiusTop, route.radius);
      // The mesh uses deck coordinates. Its transformed ends must match
      // the stern-relative route used for the damage calculation.
      for (const side of [0, 1]) {
        const tip = new Vector3(0, 0, (side - .5) * height).applyMatrix4(leg.matrixWorld);
        assert.ok(tip.distanceTo(new Vector3(...route.points[i + side])) < 1e-5, route.id);
      }
      length += height;
      nominal += Math.PI * radiusTop ** 2 * height;
    }
  }
  // Enclose every part in its own local box, then include any world scaling.
  // This deliberately counts overlaps at bends and under ferrules twice.
  feeds.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    boxed += volume(mesh.geometry.boundingBox) * Math.abs(mesh.matrixWorld.determinant());
  });
  assert.equal(round(length), 601.94);
  assert.equal(round(nominal), 48.91);
  assert.equal(round(boxed), 79.16);

  let trays = 0, fullHeight = 0;
  for (const run of spine.getObjectsByProperty('name', 'Dorsal cable run')) {
    fullHeight += volume(new Box3().setFromObject(run, true));
    const cover = new Box3();
    for (const part of run.children) {
      if (part.isMesh) cover.expandByObject(part, true);
      else trays += volume(new Box3().setFromObject(part, true));
    }
    trays += volume(cover);
  }
  const oldGallery = 5.4 ** 2 * 72 * hullScale ** 3;
  assert.equal(round(trays), 109.01);
  assert.equal(round(100 * trays / oldGallery), 2.23);
  assert.equal(round(fullHeight), 406.79);
  assert.ok(fullHeight <= oldGallery / 10);
});
