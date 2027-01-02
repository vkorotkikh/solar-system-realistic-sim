import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createDamage, damagePresets } from './damage.mjs';
import layout from './layout.json' with { type: 'json' };
import { makeScirocco } from './model.mjs';
import { hullScale } from './scale.mjs';
import { keel } from './section.mjs';

const yard = makeScirocco();
yard.updateMatrixWorld(true);
const bytes = readFileSync(new URL('./scirocco.glb', import.meta.url));
const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
const orbit = new Group();
orbit.position.set(-3, 7, 1.2);
orbit.rotation.set(.43, -1.26, 2.97);
orbit.scale.setScalar(1 / 149597870700);
orbit.add(scene);
orbit.updateMatrixWorld(true);
const flight = scene.getObjectByName('Scirocco');

const vec = point => new Vector3(...point);
const part = (damage, id) => damage.parts.find(p => p.id === id);
const surface = ({origin, direction}, model = yard) =>
  new Raycaster(vec(origin), vec(direction).normalize()).intersectObject(model)[0];
const boatShot = index => ({
  kind:'rail', origin:[3, -90, layout.dropshipStations[index] * hullScale], direction:[0, 1, 0],
});

test('a transverse ray on the main tank armor seam reaches the same plates in decimal metres', () => {
  for (const model of [yard,flight]) {
    const damage = createDamage(model);
    for (const [i,degrees] of [42,78,245,300].entries()) {
      const [x,y] = layout.tankAxes[i];
      const a = degrees*Math.PI/180, dx = Math.cos(a), dy = Math.sin(a);
      const fire = z => {
        damage.reset();
        return damage.impact({kind:'rail',direction:[-dx,-dy,0],
          origin:[x*hullScale+90*dx,y*hullScale+90*dy,z]});
      };
      const drawn = fire(72*hullScale), decimal = fire(95.4);
      assert.equal(decimal.entry[2],95.4);
      assert.ok(decimal.affected.some(c => c.id === 'tank'+(i+1)));
      assert.deepEqual(decimal.parts.map(p => p.id),drawn.parts.map(p => p.id));
      assert.equal(decimal.remainingEnergy,drawn.remainingEnergy);
    }
  }
});

test('each nacelle buffers CO₂ inside a drive in the hull envelope and the flight mesh', () => {
  const {aftM,lengthM,radiusM} = layout.nacelleTank;
  const z = (aftM+lengthM/2)*hullScale;
  for (const model of [null,flight]) {
    const damage = createDamage(model);
    for (const [i,[x,y]] of layout.nozzles.entries()) {
      const sx = Math.sign(x), sy = Math.sign(y);
      const radial = {kind:'rail',origin:[80*sx,80*sy,z],direction:[-sx,-sy,0]};
      const axial = {kind:'rail',origin:[x*hullScale,y*hullScale,-20],direction:[0,0,1]};
      const tank = 'tank'+(5+i);
      for (const shot of [axial,radial]) {
        const {affected} = damage.impact(shot);
        assert.deepEqual(affected.slice(0,2).map(c => c.id),['drive'+(i+1),tank]);
        assert.equal(affected.filter(c => c.id === tank).length,1);
        assert.ok(affected[1].loss > 0);
        assert.ok(vec(affected[1].point).distanceTo(new Vector3(x*hullScale,y*hullScale,z)) < 1e-5);
        const breached = affected.filter(c => c.id.startsWith('tank'));
        assert.equal(breached.length,shot === axial ? 1 : 2);
        const leak = breached.reduce((sum,c) => sum+c.loss,0)/28;
        assert.ok(Math.abs(damage.tankLeak-leak) < 1e-10);
        damage.reset();
        assert.equal(damage.tankLeak,0);
      }
      const miss = damage.impact({...axial,origin:[
        (x+sx*(radiusM+.1))*hullScale,(y+sy*(radiusM+.1))*hullScale,-20,
      ]});
      assert.equal(miss.affected[0].id,'drive'+(i+1));
      assert.equal(damage.tankLeak,0);
      damage.reset();
      const blast = damage.impact({...radial,kind:'blast'});
      assert.ok(blast.affected.some(c => c.id === tank && c.loss > 0));
      assert.ok(damage.tankLeak > 0);
      damage.reset();
    }
  }
});

// Exercise the simulation without a view. Removed components must stop
// intercepting the ray even while the original model still has every triangle.
function destroy(damage, shot, kind, entry) {
  const first = damage.impact(shot);
  assert.equal(first.parts[0].kind, kind);
  const target = part(damage, first.parts[0].id);
  const bounds = new Box3(vec(target.bounds.min), vec(target.bounds.max));
  assert.ok(bounds.expandByScalar(1e-5).containsPoint(entry), target.name);
  const health = [];
  let before = 1;
  for (let i = 0; i < 4; ++i) {
    const hit = i ? damage.impact(shot) : first;
    assert.equal(hit.entryPartId, target.id);
    assert.ok(vec(hit.entry).distanceTo(entry) < 1e-5, target.name);
    const contacts = hit.parts.filter(p => p.id === target.id);
    assert.equal(contacts.length, 1, target.name);
    const [contact] = contacts;
    assert.ok(vec(contact.point).distanceTo(entry) < 1e-5);
    assert.ok(contact.loss > 0 && contact.loss <= before);
    assert.equal(contact.health, before - contact.loss);
    assert.equal(target.health, contact.health);
    assert.equal(target.disabled, target.health < .5);
    health.push(target.health);
    before = target.health;
    if (!before) break;
  }
  assert.ok(health.length >= 2 && target.health === 0, target.name);
  assert.equal(first.parts[0].health, health[0]);
  const next = damage.impact(shot);
  assert.ok(!next?.parts.some(p => p.id === target.id));
  // These isolated gun and boat rays emerge into space. The plate and
  // spine have hull behind them, so a new strike must reach deeper.
  if (kind === 'railgun' || kind === 'dropship') {
    assert.equal(next, null);
    assert.equal(damage.hull, 1);
    assert.equal(damage.thrust, 1);
  } else {
    assert.ok(next && vec(next.entry).distanceTo(entry) > 1e-5);
  }
  return {id:target.id, health};
}

test('component presets strike the same surface and destroy the same part in the yard and flight', () => {
  const local = createDamage(yard), remote = createDamage(flight);
  for (const [name, kind, id] of [
    ['Railgun', 'railgun', 'railgunS'], ['Dropship', 'dropship', 'dropship1'],
    ['Armor plate', 'armor'], ['Superstructure', 'structure'],
  ]) {
    const preset = damagePresets.find(p => p.name === name);
    assert.ok(preset, name);
    const shot = {...preset, kind:'rail'};
    const {point, object} = surface(shot);
    assert.ok(point.distanceTo(vec(shot.focus)) < .2, name);
    const result = destroy(local, shot, kind, point);
    assert.equal(result.id, shot.partId);
    if (id) assert.equal(result.id, id);
    assert.ok(part(local, result.id).meshes.some(m => m.mesh === object));
    assert.deepEqual(destroy(remote, shot, kind, point), result);
    if (kind === 'dropship') assert.equal(remote.canLaunch(0), false);
    for (const state of [local, remote]) {
      state.reset();
      assert.ok(state.parts.every(p => p.health === 1 && !p.disabled));
      assert.equal(state.canLaunch(0), true);
    }
  }
});

test('severing a keel stringer leaves the neighboring spans intact in both models', () => {
  const local = createDamage(yard), remote = createDamage(flight);
  for (const side of [-1,1]) {
    // Aim through a single foot toward D11, well clear of the boat cradles.
    const x = side*(keel.x-.7)*hullScale, y = keel.y*hullScale;
    const shot = {kind:'rail',origin:[x+side*30,y-60,151.3],direction:[-side*.5,1,0]};
    const {point} = surface(shot);
    const result = destroy(local,shot,'structure',point);
    assert.match(result.id,/^stringer-/);
    assert.deepEqual(destroy(remote,shot,'structure',point),result);
    for (const state of [local,remote]) {
      const damaged = state.parts.filter(p => p.id.startsWith('stringer-') && p.health < 1);
      assert.deepEqual(damaged.map(p => p.id),[result.id]);
      state.reset();
      assert.equal(state.impact(shot).entryPartId,result.id);
      state.reset();
    }
  }
});

test('rails and blasts still reach the pressure shell after both sides lose their armor', () => {
  const damage = createDamage(flight);
  const shot = {...damagePresets.find(p => p.name === 'Crew quarters'), kind:'rail'};
  for (let i = 0; i < 4; ++i) assert.ok(damage.impact(shot));

  const rail = damage.impact(shot);
  assert.ok(rail?.exit);
  assert.deepEqual(rail.parts, []);
  assert.ok(Math.abs(rail.entry[1] - 14.57) < 1e-5);
  assert.ok(Math.abs(rail.exit[1] + 14.57) < 1e-5);
  assert.deepEqual(rail.affected.map(c => c.id), ['D03']);
  const blast = damage.impact({...shot, kind:'blast'});
  assert.deepEqual(blast.entry, rail.entry);
  assert.ok(blast.affected.some(c => c.id === 'D04' && c.loss > 0));
});

test('a blast at the middle berth also damages the adjacent boats but spares distant guns', () => {
  const damage = createDamage(flight);
  const hit = damage.impact({...boatShot(1), kind:'blast'});
  const boats = hit.parts.filter(p => p.kind === 'dropship');
  assert.deepEqual(boats.map(p => p.id).sort(), ['dropship1', 'dropship2', 'dropship3']);
  const direct = boats.find(p => p.id === 'dropship2');
  for (const contact of boats) {
    assert.ok(vec(contact.point).distanceTo(vec(hit.end)) < hit.radius);
    if (contact !== direct) assert.ok(contact.loss > 0 && contact.loss < direct.loss);
  }
  assert.ok(damage.dropHealth(1) > 0 && damage.dropHealth(1) < .5);
  assert.equal(damage.canLaunch(1), false);
  assert.ok(damage.canLaunch(0) && damage.canLaunch(2));
  for (const id of ['railgunS', 'railgunP']) assert.equal(part(damage, id).health, 1);
});

test('launched, hidden and detached boats expose their berths to rails and blasts', () => {
  const model = flight.clone();
  const damage = createDamage(model);
  for (const i of layout.dropshipStations.keys()) {
    const hit = damage.impact(boatShot(i));
    assert.equal(hit.parts[0].id, 'dropship' + (i + 1));
    assert.equal(damage.dropHealth(i), hit.parts[0].health);
  }
  damage.setLaunched(0, true);
  model.getObjectByName('Dropship_2').visible = false;
  model.getObjectByName('Dropship_3').removeFromParent();
  for (const i of layout.dropshipStations.keys()) {
    const shot = boatShot(i);
    const bay = surface(shot, yard.getObjectByName('Ventral launch bay'));
    for (const kind of ['rail', 'blast']) {
      damage.reset();
      const hit = damage.impact({...shot, kind});
      assert.ok(vec(hit.entry).distanceTo(bay.point) < 1e-5);
      assert.ok(!hit.parts.some(p => p.kind === 'dropship'));
    }
    // A small burst at the jamb should vent the apron, stopping short of
    // the carrier deck and the other two halls.
    damage.reset();
    const hall = ['D17-4','D13-4','D09-4'][i];
    const burst = damage.impact({...shot,kind:'blast',energy:.01});
    assert.deepEqual(burst.affected.map(c => c.sectorIds),[[hall]]);
    damage.step(20);
    assert.deepEqual(damage.isolation.sectors.filter(s => s.pressure < 1).map(s => s.id),[hall]);
    assert.ok(!burst.parts.some(p => p.kind === 'dropship'));
  }
  assert.equal(damage.canLaunch(0), false);
  damage.setLaunched(0, false);
  assert.equal(damage.canLaunch(0), true);
  assert.equal(damage.impact(boatShot(0)).parts[0].id, 'dropship1');
});

test('removed parts and the last contact on a damaged boat survive history rollover and rebinding', () => {
  const damage = createDamage(yard), other = createDamage(yard);
  // From the bow this ray crosses the port turret and nothing behind it.
  const shot = {kind:'rail', origin:[-33 * hullScale, 19 * hullScale, 270], direction:[0, 0, -1]};
  assert.equal(destroy(damage, shot, 'railgun', surface(shot).point).id, 'railgunP');
  assert.equal(part(other, 'railgunP').health, 1);
  const first = other.impact(shot);

  // Change the point and angle so restoring the first strike would leave
  // the wrong patch of surviving geometry on the new model.
  damage.impact({...boatShot(1), energy:.2});
  const blast = damage.impact({...boatShot(1), kind:'blast', direction:[.02, 1, 0]});
  const lastHit = {point:blast.entry, direction:blast.direction};
  const injured = damage.dropHealth(1);
  assert.ok(injured > 0 && injured < .5);
  const lastId = damage.history.at(-1).id;
  for (let i = 0; i < 20; ++i) damage.impact({...damagePresets[0], kind:'rail'});
  assert.ok(damage.history[0].id > lastId);
  assert.deepEqual(part(damage, 'dropship2').lastHit, lastHit);
  damage.setHull(null);
  assert.equal(damage.dropHealth(1), injured);
  assert.equal(damage.canLaunch(1), false);
  damage.setHull(flight);
  assert.equal(part(damage, 'dropship2').health, injured);
  assert.deepEqual(part(damage, 'dropship2').lastHit, lastHit);
  assert.equal(part(damage, 'railgunP').health, 0);
  assert.equal(damage.impact(shot), null);
  damage.reset();
  assert.ok(damage.parts.every(p => p.lastHit === undefined));
  assert.deepEqual(damage.impact(shot), first);
});
