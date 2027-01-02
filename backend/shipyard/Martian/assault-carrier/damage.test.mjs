import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createDamage, damagePresets } from './damage.mjs';
import { carrierDecks } from './deckTour.mjs';
import { pressureRoom } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };
import { makeScirocco } from './model.mjs';
import { hullScale } from './scale.mjs';
import { rake } from './section.mjs';

const rail = i => ({ ...damagePresets[i], kind:'rail' });
const blast = i => ({ ...damagePresets[i], kind:'blast' });
const vec = point => new Vector3(...point);
const ids = event => event.affected.map(c => c.id);
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-5, a+' vs '+b);
const samePlace = (a,b) => near(vec(a).distanceTo(vec(b)),0);
const yard = makeScirocco();
yard.updateMatrixWorld(true);

test('entry and exit sit on the exterior triangles in the yard and in an AU-scale flight scene', async () => {
  const bytes = readFileSync(new URL('./scirocco.glb',import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const parent = new Group();
  parent.scale.setScalar(1/149597870700);
  parent.position.set(7,-3,10);
  parent.rotation.set(.94,-.71,1.27);
  parent.add(scene);
  parent.updateMatrixWorld(true);
  const local = createDamage(yard), flight = createDamage();
  flight.setHull(scene.getObjectByName('Scirocco'));
  for (const i of damagePresets.keys()) {
    const shot = rail(i), direction = vec(shot.direction).normalize();
    const left = local.impact(shot), right = flight.impact(shot);
    // Independent front-face casts from opposite sides of the model.
    const origin = vec(shot.origin), far = origin.clone().addScaledVector(direction,600);
    const hull = yard.children;
    const first = new Raycaster(origin,direction).intersectObjects(hull)[0];
    const last = new Raycaster(far,direction.clone().negate()).intersectObjects(hull)[0];
    for (const hit of [left,right]) {
      samePlace(hit.entry,first.point.toArray());
      samePlace(hit.exit,last.point.toArray());
      assert.ok(vec(hit.entryNormal).dot(direction) < 0);
      assert.ok(vec(hit.exitNormal).dot(direction) > 0);
      near(vec(hit.entryNormal).length(),1);
      near(vec(hit.exitNormal).length(),1);
      assert.ok(hit.remainingEnergy > 0 && hit.remainingEnergy < hit.energy);
    }
    assert.deepEqual(ids(left),ids(right));
    assert.deepEqual(left.affected.map(c => c.sectorIds),right.affected.map(c => c.sectorIds));
    local.reset();
    flight.reset();
  }
});

test('oblique, axial and low energy paths respect compartment order and the stopping point', () => {
  const damage = createDamage(yard);
  const oblique = damage.impact(rail(2));
  assert.deepEqual(ids(oblique),['D10','D09','D08']);
  // Enters D08 at y = -2.10 m, already inside water recovery.
  assert.deepEqual(oblique.affected.map(c => c.sectorIds),[
    ['D10-3','D10-2'], ['D09-3','D09-2','D09-1'], ['D08-1'],
  ]);
  for (const hit of oblique.affected) {
    const {stationM,height} = carrierDecks.find(c => c.id === hit.id);
    assert.ok(hit.point[2] > stationM && hit.point[2] < stationM+height);
    near(vec(hit.point).sub(vec(oblique.entry)).cross(vec(oblique.direction)).length(),0);
  }
  const axial = damage.impact(rail(3));
  assert.deepEqual(ids(axial),['reactor1','reactor2',...carrierDecks.map(c => c.id).reverse(),'magazine']);
  for (const [i,z] of layout.reactors.stations.entries()) near(axial.affected[i].point[2],z*hullScale);
  near(axial.exit[2],rake(0)*hullScale);
  assert.ok(axial.remainingEnergy < oblique.remainingEnergy);
  const {majorRadius,tubeRadius,stations} = layout.reactors;
  for (const [i,energy] of [.094,.13].entries()) {
    damage.reset();
    const stopped = damage.impact({ ...rail(3), energy });
    assert.deepEqual(ids(stopped),i ? ['reactor1','reactor2'] : ['reactor1']);
    assert.equal(stopped.exit,null);
    assert.equal(stopped.exitNormal,null);
    assert.equal(stopped.remainingEnergy,0);
    const [x,y,z] = stopped.end;
    assert.ok(Math.hypot(Math.hypot(x,y)-majorRadius*hullScale,z-stations[i]*hullScale) < tubeRadius*hullScale);
    const next = i ? 'D25' : 'reactor2';
    assert.equal(damage.compartments.find(c => c.id === next).health,1);
  }
});

test('an oblique hit entering D08 through the lift passage continues into water recovery', () => {
  const shot = rail(2), [x,y,z] = shot.origin;
  // Moving the same path 1 m toward the spine puts its D08 entry at y = -1.10 m.
  const hit = createDamage(yard).impact({...shot,origin:[x,y+1,z]});
  assert.deepEqual(hit.affected.find(c => c.id === 'D08').sectorIds,['D08-2','D08-1']);
});

test('a rail grazing the upper pressure bevel misses cabins outside the actual pressure shell', () => {
  const damage = createDamage(yard);
  const shot = { kind:'rail', origin:[pressureRoom[3].x+.4,pressureRoom[3].y-.1,40], direction:[0,0,1] };
  assert.ok(!ids(damage.impact(shot)).some(id => id.startsWith('D')));
  shot.origin[0] -= .8;
  // The five aft rooms end before the bevel of the main pressure shell.
  assert.deepEqual(ids(damage.impact(shot)).filter(id => id.startsWith('D')),
    carrierDecks.slice(0,20).map(deck => deck.id).reverse());
});

test('a nacelle rail pays for the buffer wall but traverses the shared path only once', () => {
  const damage = createDamage();
  const shot = {kind:'rail',origin:[80,0,24*hullScale],direction:[-1,0,0]};
  const shallow = damage.impact({...shot,energy:.065});
  assert.deepEqual(ids(shallow),['drive1']);
  assert.equal(damage.tankLeak,0);
  const puncture = damage.impact({...shot,energy:.09});
  assert.deepEqual(ids(puncture),['drive1','tank5']);
  assert.equal(puncture.exit,null);
  assert.ok(puncture.end[0] > 18.5*hullScale);
  const wall = (18.5+3.125)*hullScale;
  near(puncture.affected[1].point[0],(wall+puncture.end[0])/2);
  const through = damage.impact(shot);
  assert.deepEqual(ids(through),['drive1','tank5','reactor1','drive3','tank7']);
  // Two disjoint chords of one torus. Each pays a wall charge, but the
  // hollow centre costs only empty-hull transit and the report lists one hit.
  const {majorRadius,tubeRadius,stations} = layout.reactors;
  const chord = 2*Math.sqrt(tubeRadius**2-(24-stations[0])**2);
  near(through.affected[2].point[0],majorRadius*hullScale);
  const inside = (4*layout.driveCaseRadiusM+2*chord)*hullScale;
  const outside = vec(through.entry).distanceTo(vec(through.exit))-inside;
  near(through.remainingEnergy,1-2*.045-6*.005-inside*.0033-outside*.0013);
});

test('blast intensity falls off out to its radius, and pressure falls only in breached decks', () => {
  const a = createDamage(yard), b = createDamage(yard);
  const hit = a.impact(blast(2));
  assert.deepEqual(hit,b.impact(blast(2)));
  assert.equal(hit.exit,null);
  assert.ok(ids(hit).includes('D09') && !ids(hit).includes('D01'));
  let previous = 1;
  for (const {loss,point} of hit.affected) {
    assert.ok(loss <= previous && loss > 0);
    assert.ok(vec(point).distanceTo(vec(hit.end)) < hit.radius);
    previous = loss;
  }
  a.step(30);
  for (let i=0; i<600; ++i) b.step(.05);
  assert.ok(a.pressure < 1);
  near(a.pressure,b.pressure);
  for (const [i,part] of a.compartments.entries()) {
    if (part.pressure === null) continue;
    assert.equal(part.pressure < 1,ids(hit).includes(part.id));
    near(part.pressure,b.compartments[i].pressure);
    const breached = hit.affected.find(c => c.id === part.id)?.sectorIds ?? [];
    for (const [j,sector] of part.sectors.entries()) {
      assert.equal(sector.pressure < 1,breached.includes(sector.id),sector.id);
      near(sector.pressure,b.compartments[i].sectors[j].pressure);
    }
  }
  assert.equal(a.tankLeak,0);
});

test('losses accumulate independently of history limits and reset restores a pristine drill', () => {
  const damage = createDamage(), other = createDamage();
  const initial = damage.impact(rail(0));
  assert.deepEqual(ids(initial),['drive1','tank5','drive4']);
  near(damage.tankLeak,initial.affected[1].loss/28);
  assert.ok(damage.thrust < damage.hull && damage.attitude < damage.hull);
  assert.equal(damage.drives[1],1);
  damage.impact(rail(0));
  assert.equal(damage.drives[0],0);
  const leak = damage.impact(rail(1));
  // The new tank shoulders reach aft of D25. Their centreline now clears
  // all the service rooms, including the D24 pump stands.
  assert.deepEqual(ids(leak),['tank1','tank2']);
  for (const [i,part] of leak.affected.entries()) {
    samePlace(part.point,[...layout.tankAxes[i].map(n => n*hullScale),88.775]);
  }
  assert.ok(damage.isolation.sectors.every(s => s.health === 1));
  const lost = id => 1-damage.compartments.find(c => c.id===id).health;
  near(damage.tankLeak,(lost('tank5')+6*(lost('tank1')+lost('tank2')))/28);
  for (let i=0; i<25; ++i) damage.impact(rail(4));
  damage.step(90);
  assert.equal(damage.history.length,16);
  assert.ok(!damage.history.includes(initial));
  assert.equal(damage.drives[0],0);
  assert.equal(damage.hull,0);
  assert.equal(damage.thrust,0);
  assert.ok(damage.compartments.every(part => part.health >= 0 && part.health <= 1));
  assert.equal(other.hull,1);
  assert.deepEqual(other.history,[]);
  damage.reset();
  assert.deepEqual(damage.compartments,other.compartments);
  for (const key of ['history','hull','pressure','drives','thrust','attitude','tankLeak']) {
    assert.deepEqual(damage[key],other[key]);
  }
  assert.deepEqual(damage.impact(rail(0)),initial);
});

test('misses, malformed shots and invalid timesteps cannot poison state', () => {
  for (const state of [createDamage(),createDamage(yard)]) {
    for (const patch of [
      { kind:'unknown' }, { origin:[100,100,100], direction:[1,0,0] },
      { origin:[1,2,NaN] }, { direction:[0,0,0] }, { direction:[Infinity,0,0] },
      { energy:0 }, { energy:NaN }, { energy:-1 }, { energy:1.1 },
    ]) assert.equal(state.impact({...rail(0),...patch}),null);
    assert.equal(state.hull,1);
    const hit = state.impact(rail(2));
    assert.equal(hit.id,1);
    assert.equal(state.history[0],hit);
    for (const dt of [0,Infinity,NaN,-1]) state.step(dt);
    assert.equal(state.pressure,1);
  }
});

// Place two test assemblies beyond the bow, clear of the pressure shell.
function target(ship,name,x,z) {
  const body = new Group();
  body.name = name;
  body.position.set(x,0,z);
  body.add(new Mesh(new BoxGeometry(2,2,2)));
  ship.add(body);
  return body;
}

test('a stopped rail hits the first assembly only and a through shot loses energy in transit', () => {
  const ship = new Group();
  target(ship,'Starboard railgun',0,240);
  target(ship,'Port railgun',0,260);
  const state = createDamage(ship);
  const shot = {origin:[0,0,300],direction:[0,0,1],kind:'rail'};
  const stopped = state.impact({...shot,energy:.06});
  assert.equal(stopped.exit,null);
  assert.equal(stopped.entryPartId,'railgunS');
  assert.deepEqual(stopped.parts.map(part => part.id),['railgunS']);
  assert.ok(stopped.end[2] < 259*hullScale);
  assert.equal(state.parts.find(part => part.id === 'railgunP').health,1);
  state.reset();
  const through = state.impact(shot);
  assert.equal(through.exitPartId,'railgunP');
  assert.deepEqual(through.parts.map(part => part.id),['railgunS','railgunP']);
  assert.ok(through.parts[0].loss > through.parts[1].loss);
  assert.equal(state.hull,1);
  assert.equal(state.thrust,1);
  // History stores serializable snapshots independent of the mesh and of
  // subsequent damage. A new impact must not change the first hit report.
  const report = JSON.parse(JSON.stringify(through));
  state.impact(shot);
  assert.deepEqual(through,report);
});

test('a blast misses an assembly whose bounds surround the burst but whose surfaces are out of range', () => {
  const ship = new Group();
  target(ship,'Starboard railgun',0,240);
  const other = target(ship,'Port railgun',0,240);
  const left = other.children[0], right = left.clone();
  left.position.x = -30;
  right.position.x = 30;
  other.add(right);
  const state = createDamage(ship);
  const shot = {origin:[0,0,300],direction:[0,0,1],kind:'blast'};
  const burst = state.impact(shot);
  samePlace(burst.end,state.parts.find(part => part.id === 'railgunP').center);
  assert.deepEqual(burst.parts.map(part => part.id),['railgunS']);
  assert.equal(state.parts.find(part => part.id === 'railgunP').health,1);
});

test('repair observers see fully restored state before the next input and unsubscribe on disposal', () => {
  const ship = new Group();
  target(ship,'Dropship 1',0,240);
  const state = createDamage(ship), parts = state.parts;
  const shot = {origin:[0,0,300],direction:[0,0,1],kind:'blast'};
  const first = state.impact(shot);
  assert.equal(state.canLaunch(0),false);
  let count = 0;
  const unsubscribe = state.onReset(reason => {
    assert.equal(state.parts,parts);
    assert.equal(reason,'repair');
    assert.equal(state.history.length,0);
    assert.equal(state.parts[0].health,1);
    assert.equal(state.canLaunch(0),true);
    count++;
  });
  state.reset();
  assert.equal(count,1);
  assert.deepEqual(state.impact(shot),first);
  unsubscribe();
  state.reset();
  assert.equal(count,1);
  for (const invalid of [-1,.5,3,NaN]) assert.equal(state.canLaunch(invalid),false);
});
