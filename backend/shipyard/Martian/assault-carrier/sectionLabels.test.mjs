import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Group, OrthographicCamera, Plane, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { carrierDecks, createDeckTour } from './deckTour.mjs';
import { exteriorViews } from './exterior.mjs';
import { banks } from './freshwater.mjs';
import { inspectionCuts, powerView, tankStation } from './inspections.mjs';
import { addInterior } from './interior.mjs';
import { makeScirocco } from './model.mjs';
import { createReactor } from './reactors.mjs';
import { hullScale, hullView } from './scale.mjs';
import { landmarks, sectionLabels } from './sectionLabels.mjs';
import { waterPlanes, waterView } from './waterView.mjs';
import layout from './layout.json' with { type:'json' };

const halls = [
  ['D17','Chariot 01','ready1','Stretcher drills'],
  ['D13','Chariot 02','ready','Goliath service'],
  ['D09','Chariot 03','ready3','Rappel walls'],
];
const lifts = ['Port lift','Freight lift'];
const lifeSupport = 'Medical, services and engineering';
const overhead = id => carrierDecks[id-1].stationM + carrierDecks[id-1].height - .5;
const airStation = overhead(8);
const airView = {dir:[.16,-.61,1],at:[0,10,airStation-2],w:36,h:15,labels:'section/filters'};

// A roof or the deck behind a missing fitting can belong to the right
// group. Verify the first visible surface against the label itself.
function onSurface(view,title,{point}) {
  const [,x,y,z] = landmarks[view].find(([name]) => name === title);
  assert.ok(point.distanceTo(new Vector3(x,y,z)) < .02,view+' '+title);
}

// Keep the unbatched interior so a ray can distinguish a round from its rack.
const decks = new Group();
let hull;
test.before(() => {
  addInterior(decks);
  // The plan lifts the hall roof and lights by their batched finish names.
  batch(decks.getObjectByName('Chariot ready rooms'));
  decks.position.z = layout.deckOffsetM;
  const core = createReactor();
  core.scale.setScalar(hullScale);
  core.position.z = core.position.z*hullScale - layout.deckOffsetM;
  decks.add(core);
  decks.updateMatrixWorld();
  hull = makeScirocco();
  hull.traverse(part => { if (part.isMesh) part.material.side = DoubleSide; });
  hull.updateMatrixWorld();
});

function cutaway(t, w, h) {
  const layer = { value:'section' };
  const key = {replaceChildren(){ this.selectedIndex = 0; },add(){}};
  const controls = {
    '#layer':layer, '#showLabels':{ariaPressed:'true'},
    '#landmark':key,
  };
  const toolbar = {querySelector:id => controls[id]};
  globalThis.document = {
    querySelector:() => ({textContent:''}),
    createElement:() => ({style:{},offsetWidth:96,offsetHeight:28,classList:{add(){},remove(){}}}),
  };
  globalThis.Option = class {};
  t.after(() => { delete globalThis.document; delete globalThis.Option; });
  const marks = new Map();
  const host = {
    replaceChildren:() => marks.clear(),
    // Multiple landmarks can link to the same view.
    append:(line,node) => marks.set(node.textContent,{node,line}),
  };
  const assembly = new Group();
  const labels = sectionLabels(host,assembly,toolbar);
  const camera = new OrthographicCamera(-1,1,1,-1,.1,1600);
  const draw = () => labels.update(camera,{clientWidth:w,clientHeight:h});
  labels.bind(draw);
  let plan, profile;
  function aim({dir,at,w:width,h:height,labels:name,portrait,water}) {
    plan = name.startsWith('plan/');
    profile = name === 'section';
    const across = name.startsWith("section/board") && w>h;
    const upright = across || (portrait && h>w);
    assembly.rotation.set(upright && !across ? -Math.PI/2 : 0,0,water || across ? Math.PI/2 : 0);
    const target = new Vector3(...at).applyQuaternion(assembly.quaternion);
    const size = upright ? Math.max(height/w,width/h) : Math.max(width/w,height/h);
    camera.right = w*size/2;
    camera.left = -camera.right;
    camera.top = h*size/2;
    camera.bottom = -camera.top;
    camera.position.set(...dir).applyQuaternion(assembly.quaternion).setLength(550).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    labels.select(name);
    draw();
  }
  aim({dir:[-1,0,0],at:[0,-4,layout.lengthM/2],w:295,h:131,portrait:true,labels:'section'});

  // Reconstruct the dot at the tip of each rendered leader.
  function tip(title) {
    assert.ok(marks.has(title),title);
    const {node,line} = marks.get(title);
    assert.ok(!host.hidden && !node.hidden && !line.hidden,title);
    const angle = parseFloat(line.style.transform.slice('rotate('.length));
    const length = parseFloat(line.style.width);
    const x = parseFloat(line.style.left), y = parseFloat(line.style.top);
    return {x:x+length*Math.cos(angle),y:y+length*Math.sin(angle)};
  }
  function sight(title) {
    const {x,y} = tip(title);
    assert.ok(x >= 0 && x <= w && y >= 0 && y <= h,title);
    const ray = new Raycaster();
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera);
    return ray;
  }
  function projected(view,planes = [],compact = false) {
    const rows = landmarks[view];
    assert.equal(key.hidden,!compact,view);
    assert.equal(marks.size,rows.length,view);
    if (view.startsWith('plan/') || view === 'section/crew' || view === 'section/flanks') {
      assert.deepEqual([...marks.keys()].filter(title => /\blift\b/i.test(title)),lifts,view);
    }
    for (const [index,[title,x,y,z,detail,link]] of rows.entries()) {
      const label = view+' '+title;
      if (compact) {
        key.selectedIndex = index;
        key.onchange();
        const {node} = marks.get(title), dot = tip(title);
        const cx = parseFloat(node.style.left), cy = parseFloat(node.style.top);
        assert.ok(cx >= node.offsetWidth/2 && cx <= w-node.offsetWidth/2,label+' clipped horizontally');
        assert.ok(cy >= node.offsetHeight/2 && cy <= h-node.offsetHeight/2,label+' clipped vertically');
        assert.ok(Math.abs(dot.x-cx) > node.offsetWidth/2 || Math.abs(dot.y-cy) > node.offsetHeight/2,
          label+' hidden under its own button');
      }
      const anchor = new Vector3(x,y,z).applyQuaternion(assembly.quaternion);
      assert.ok(planes.every(p => p.distanceToPoint(anchor) >= 0),label);
      assert.ok(sight(title).ray.distanceToPoint(anchor) < 1e-6,label);
      assert.ok(detail && marks.get(title).node.title === detail,label);
      if (link) assert.equal(marks.get(title).node.href,'#'+link,label);
    }
  }
  function firstHit(title,planes,roots = plan ? decks.children.filter(group => group.visible) : [decks,hull]) {
    // Geometry stays in the ship frame. The water overview rotates the
    // model into the viewer's world-space clipping planes.
    const ray = sight(title);
    const inverse = assembly.quaternion.clone().invert();
    ray.ray.origin.applyQuaternion(inverse);
    ray.ray.direction.applyQuaternion(inverse);
    const first = ray.intersectObjects(roots).find(({point,object}) => {
      // The tour toggles individual meshes in the batched hall. Unbatched
      // room fittings have no floor groups, so the two plan cuts select them.
      if (!object.visible && !object.parent.userData.fittings) return false;
      if (plan && object.userData.canopy) return false;
      // The centerline view opens the first cabin and the boarding halls.
      if (profile && point.x < 5.45 && /^(Crew quarters|Marine quarters|Chariot ready rooms)/.test(object.parent.name)) return false;
      const world = point.clone().applyQuaternion(assembly.quaternion);
      return planes.every(p => p.distanceToPoint(world) >= 0);
    });
    assert.ok(first,title);
    return first;
  }
  function hit(title,name,planes,roots) {
    const first = firstHit(title,planes,roots);
    let group = first.object.parent;
    while (group && !group.name) group = group.parent;
    assert.equal(group?.name,name,title);
    return first;
  }
  return {labels,layer,marks,camera,draw,tip,aim,assembly,projected,hit,firstHit};
}

test('cutaway links point at visible fittings in the retained half of the hull', t => {
  const w = 1600, h = 800;
  const {hit,marks,layer,projected} = cutaway(t,w,h);
  const planes = [new Plane(new Vector3(1,0,0),.001)];
  function check(title,href,name) {
    assert.equal(marks.get(title)?.node.href,href,title);
    return hit(title,name,planes);
  }
  projected('section',planes);
  check('Main drives','#propulsion','Drive 2');
  check('CO₂ propellant','#section/tanks','CO₂ main tanks');
  check('Cable runs','#section/cables','Dorsal cable run');
  check('Power feeds','#section/power','Power distribution');
  check('Emergency power','#section/reserve','Emergency reserves');
  check('Fusion reactors','#reactor','Reactor 1');
  check('Fresh water','#section/water','Freshwater reserves');
  check('Bridge / CIC','#plan/D09','Command capsule and avionics');
  check('Chariot bay','#boat','Dropship 2');
  check('Marine prep','#section/prep','Marine prep and boarding');
  check('Trainer bay','#trainer/hull','Mosquito boarding trainer');
  check('Repair depot','#section/repairs','Forward replenishment');
  check('Magazines','#section/ammo','Main round');
  check('Avionics','#plan/D01','Command capsule and avionics');
  layer.value = 'systems';
  layer.onchange();
  projected('systems',planes);
  check('Dorsal truss','#section/cables','Dorsal truss and cable covers');
  check('Dorsal stores','#plan/D19','Dorsal service rooms');
  check('Hull girders','#section/flanks','Longitudinal girders');
  check('Aft decks','#plan/D23','Aft service decks');
  check('Repair stores','#plan/D21','Aft service decks');
  check('Keel cooling','#section/cooling','Secondary cooling');
  const freight = check('Freight lift','#section/flanks','Pressure decks and lift');
  onSurface('systems','Freight lift',freight);
  assert.ok(freight.point.x > 19,'starboard landing');
  check('Reload racks','#section/ammo','Main round');
  check('Fresh water','#section/water','Freshwater reserves');
  for (const [,craft,zone] of halls) check(craft+' hall','#section/'+zone,'Chariot ready rooms');
  check('Reserve Chariot','#section/spare','Stowed Chariot');
});

test('reactor cutaway exposes both plasma rings and their separate connections', t => {
  const {aim,hit,projected,marks} = cutaway(t,1600,800);
  const planes = [new Plane(new Vector3(1,0,0),.01)];
  aim({...hullView(exteriorViews.reactor),labels:'reactor'});
  projected('reactor',planes);
  for (const ring of ['Reactor 1','Reactor 2']) {
    assert.equal(hit(ring,ring,planes).object.material.name,'ion',ring);
  }
  hit('Shield plate','Reactor housing',planes);
  hit('Power outlets','Reactor 2',planes);
  assert.equal(marks.get('Power outlets').node.href,'#section/power');

  aim(powerView);
  projected('section/power');
  const exposed = ['Power distribution','Reactor'].map(name => decks.getObjectByName(name));
  const feeds = new Map([
    ['Port drive',1],['Starboard drive',2],['Dorsal drive',2],['Keel drive',1],
    ['Port railgun',1],['Starboard railgun',2],
  ]);
  for (const [title,x,y,z] of landmarks['section/power']) {
    const {point,object} = hit(title,'Power distribution',[],exposed);
    // The outlet labels mark the cable axes just below the visible jackets.
    assert.ok(point.distanceTo(new Vector3(x,y,z)) < .6,title);
    if (feeds.has(title)) {
      assert.equal(object.material.name,'Interior · Reactor '+feeds.get(title)+' feed',title);
      feeds.delete(title);
    }
  }
  assert.deepEqual([...feeds.keys()],[],'missing drive or railgun feeds');
  assert.equal(marks.get('D23 transfer').node.href,'#plan/D23');
  assert.equal(marks.get('D20 switchgear').node.href,'#plan/D20');
});

test('each inspection has a distinct station on the half-metre slider', () => {
  assert.ok(Number.isInteger(tankStation*2));
  const stations = new Map([[tankStation,'tanks']]);
  for (const [zone,[m]] of Object.entries(inspectionCuts)) {
    assert.ok(Number.isInteger(m*2),zone);
    assert.ok(!stations.has(m),zone+' collides with '+stations.get(m)+' at '+m+' m');
    stations.set(m,zone);
  }
});

test('water overview links each exposed jacket to the correct deck and transverse cut', t => {
  const {aim,hit,projected,marks} = cutaway(t,1600,800);
  aim(waterView);
  projected('section/water',waterPlanes);
  assert.equal(marks.size,4);
  for (const [i,{deck,name,side,stationM}] of banks.entries()) {
    const title = 'W0'+(i+1)+' · '+deck+' '+name;
    const zone = 'water'+(i+1);
    assert.equal(marks.get(title)?.node.href,'#section/'+zone,title);
    assert.equal(inspectionCuts[zone][0],stationM,title);
    const {point,object} = hit(title,'Freshwater reserves',waterPlanes);
    assert.equal(object.material.name,'Interior · Freshwater jacket',title);
    assert.equal(Math.sign(point.x),side,title);
    assert.ok(Math.abs(point.z-stationM) < 4.5,title);
  }
});

test('transverse labels reach hardware inside the inspection slice', t => {
  const {aim,hit,projected,marks} = cutaway(t,1600,800);
  function inspect(zone,m,view = {dir:[-.08,.1,1],at:[0,-3,m],w:112,h:112}) {
    const labels = 'section/'+zone;
    const planes = [new Plane(new Vector3(0,0,-1),m+.001),new Plane(new Vector3(0,0,1),23.001-m)];
    aim({...view,labels});
    projected(labels,planes);
    return (title,group) => {
      const first = hit(title,group,planes);
      if (/^(ready|water|tanks|cooling|recon|prep|troops|crew|flanks)/.test(zone)) onSurface(labels,title,first);
      return first;
    };
  }
  const tanks = inspect('tanks',tankStation);
  for (const [title,finish] of [
    ['Main CO₂ tanks','CO₂ liner'],['Tank cradles','oxide'],['Pump lines','steel'],
    ['CO₂ standpipe','slate'],['Tank baffles','edge'],
  ]) {
    const {object} = tanks(title,'CO₂ main tanks');
    assert.equal(object.material.name,'Interior · '+finish,title);
  }
  tanks('D25 Recovery','Aft service decks');
  tanks('Dorsal cables','Dorsal cable run');
  tanks('Deuterium','Deuterium · reactor fuel');
  tanks('Keel lines','Secondary cooling');

  const crew = inspect('crew',overhead(3));
  crew('Ration trays','Crew quarters · twin and triple cabins');
  for (const lift of lifts) crew(lift,'Pressure decks and lift');
  const filters = inspect('filters',airStation,airView);
  assert.ok(marks.has('Process panel'));
  for (const [title] of landmarks['section/filters']) {
    onSurface('section/filters',title,filters(title,lifeSupport));
  }
  assert.equal(marks.get('Dust filters').node.href,'#plan/D22');
  const prepStation = overhead(13)-.5;
  const prep = inspect('prep',prepStation,{dir:[.07,.54,1],at:[0,-7.1,prepStation-2],w:32,h:17});
  prep('Seal test bench','Marine prep and boarding');
  prep('Boarding route','Marine prep and boarding');
  prep('Boarding hatch','Pressure decks and lift');
  assert.equal(marks.get('Boarding hatch').node.href,'#section/ready');
  const recon = inspect('recon',overhead(13));
  recon('Seal test bench','Marine prep and boarding');
  recon('Goliath service','Chariot ready rooms');
  recon('Boarding hall','Chariot ready rooms');
  assert.equal(marks.get('Boarding hall').node.href,'#section/ready');
  const troops = inspect('troops',overhead(11));
  troops('Chariot 03 stores','Chariot ready rooms');
  assert.equal(marks.get('Chariot 03 stores').node.href,'#section/ready3');

  const fittings = {
    cables:[
      ['Port cable run','Dorsal cable run'], ['Starboard cable run','Dorsal cable run'],
      ['D15 stores','Dorsal service rooms'], ['Cable bench','Dorsal service rooms'],
    ],
    spine:[['Magazine taps','Magazine cable tap']],
    buffers:[['Reactor 1','Reactor 1']],
    flanks:[['Hull girders','Longitudinal girders'], ...lifts.map(title => [title,'Pressure decks and lift'])],
    cooling:[
      ['CO₂ tank','CO₂ main tanks'], ['Circulation pump','Secondary cooling'],
      ['Plate exchangers','Secondary cooling'], ['Supply header','Secondary cooling'],
      ['Service aisle','Secondary cooling'], ['Coolant return','Secondary cooling'], ['Keel lines','Secondary cooling'],
    ],
    reserve:landmarks['section/reserve'].map(([title]) => [title,'Emergency reserves']),
    spare:[
      ['Stowed PDC','Forward PDC'], ['Suit clamps','Goliath clamp'], ['Reserve cabin','Harness frame'],
      ['Skid cradle','Skid cradle'], ['Yard plug','Ventral launch bay'],
    ],
  };
  for (const [deck,craft,zone,training] of halls) {
    fittings[zone] = [
      [deck+' hatch','Pressure decks and lift'],
      ...['Suit lockers','Suit checks','Supply hatch','Boarding lane','Berth armor','Ready benches',training,craft+' ramp']
        .map(title => [title,'Chariot ready rooms']),
    ];
  }
  for (const [i,{deck,name}] of banks.entries()) {
    fittings['water'+(i+1)] = [
      deck+' · '+name,'Tank cradle','Steel bands','Cylinder valves','Pressure gauge',
      'Tank baffle','Water manifold','Bank shutoff',
    ].map(title => [title,'Freshwater reserves']);
  }
  for (const zone of Object.keys(fittings)) assert.ok(inspectionCuts[zone],zone);
  for (const [zone,[m,,,x,y,w,h]] of Object.entries(inspectionCuts)) {
    const check = inspect(zone,m,{dir:[-.045,.065,1],at:[x,y,m-1],w,h});
    for (const [title,group] of fittings[zone] ?? []) check(title,group);
    if (zone === 'flanks') {
      assert.equal(marks.get('Port lift').node.href,'#plan/D03');
      assert.equal(marks.get('Freight lift').node.href,'#plan/D19');
    }
    const hall = halls.find(([,,cut]) => cut === zone);
    if (hall) {
      const [deck,craft] = hall;
      assert.equal(marks.get(deck+' hatch').node.href,'#plan/'+deck);
      assert.equal(marks.get(craft+' ramp').node.href,'#section/board'+Number(craft.at(-1)));
    }
  }
});

test('zoom keeps visible leaders attached and hides offscreen targets', t => {
  const w = 1600, h = 800;
  const {tip,camera,draw,labels,marks} = cutaway(t,w,h);
  const start = tip('Trainer bay');
  tip('Main drives');
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  draw();
  const zoomed = tip('Trainer bay');
  assert.ok(Math.abs(zoomed.x - (2*start.x - w/2)) < .01);
  assert.ok(Math.abs(zoomed.y - (2*start.y - h/2)) < .01);
  const {node,line} = marks.get('Main drives');
  assert.ok(node.hidden && line.hidden);
  labels.select(null);
  assert.equal(marks.size,0);
});

test('each deck link opens a plan with visible labels inside its section planes', t => {
  const w = 1600, h = 800;
  const {assembly,aim,layer,marks,projected,hit,firstHit} = cutaway(t,w,h);
  layer.value = 'decks';
  layer.onchange();
  projected('decks');
  const links = [...marks.values()].map(({node}) => node.href);
  assert.equal(links.length,25);
  assert.deepEqual(links,carrierDecks.map(({id}) => '#plan/'+id));

  const renderer = {};
  const controls = {querySelector:() => ({add(){},setAttribute(){}})};
  const tour = createDeckTour({assembly,decks,renderer,controls,aim,showStructure(){}});
  t.after(() => tour.hide());
  tour.show('stack','D25');
  projected('stack',renderer.clippingPlanes);
  assert.deepEqual([...marks.values()].map(({node}) => node.href).filter(link => link?.startsWith('#plan/')),links);
  for (const {id,stationM} of carrierDecks) {
    tour.show('plan',id);
    const rows = landmarks['plan/'+id];
    assert.ok(rows.length >= 5,id);
    projected('plan/'+id,renderer.clippingPlanes);
    const hall = halls.find(([deck]) => deck === id);
    if (hall) {
      const [,craft,zone,training] = hall;
      assert.equal(marks.get(craft)?.node.href,'#section/'+zone,id+' '+craft);
      const lane = hit(craft,'Chariot ready rooms',renderer.clippingPlanes);
      assert.equal(lane.object.material.name,'Interior · oxide',id+' boarding lane');
      const station = hit(training,'Chariot ready rooms',renderer.clippingPlanes);
      assert.doesNotMatch(station.object.material.name,/Hall (overhead|lighting)/,training);
    }
    for (const lift of lifts) {
      const first = hit(lift,'Pressure decks and lift',renderer.clippingPlanes);
      onSurface('plan/'+id,lift,first);
      const port = lift === 'Port lift';
      assert.ok((port ? -1 : 1) * first.point.x > 20,id+' '+lift);
      const parked = id === (port ? 'D03' : 'D19');
      const frame = port ? 'edge' : 'oxide';
      assert.equal(first.object.material.name,'Interior · '+(parked ? frame : 'steel'),id+' '+lift);
    }
    // Each deck identifies working equipment beside the crossing. A
    // marker on a bare floor or an overhead beam does not qualify.
    const nearby = rows.filter(([,x,y,z]) => Math.abs(x)<4 && Math.abs(y)<5 && z>stationM);
    assert.ok(nearby.length,id+' crossing');
    for (const [title] of nearby) {
      const first = firstHit(title,renderer.clippingPlanes);
      assert.ok(first.object.parent.userData.fittings,id+' '+title);
      onSurface('plan/'+id,title,first);
    }
    if (id === 'D08') {
      assert.equal(marks.get('Air treatment').node.href,'#section/filters');
      assert.equal(marks.get('Backup blowers').node.href,'#plan/D09');
      for (const title of ['Cross passage','Service aisle','Control booths','Sampling bench','Test supplies']) {
        assert.ok(marks.has(title),title);
      }
      for (const [title] of rows) {
        if (lifts.includes(title)) continue;
        const passage = title === 'Cross passage' || title === 'Service aisle';
        const first = hit(title,passage ? 'Pressure decks and lift' : lifeSupport,renderer.clippingPlanes);
        onSurface('plan/D08',title,first);
      }
    }
    if (id === 'D09') {
      hit('Command table','Command capsule and avionics',renderer.clippingPlanes);
      for (const title of ['Flight control','Communications','Damage control','Data racks','Local air','Local water']) {
        hit(title,'Flight control',renderer.clippingPlanes);
      }
    }
    if (['D14','D15','D18','D19'].includes(id)) {
      hit('Spine passage','Pressure decks and lift',renderer.clippingPlanes);
      hit('Dorsal stores','Dorsal service rooms',renderer.clippingPlanes);
      hit('Cable bench','Dorsal service rooms',renderer.clippingPlanes);
    }
    if (id === 'D20') hit('Service breakers','Engineering machinery well',renderer.clippingPlanes);
    if (id >= 'D21') {
      const equipment = rows.filter(([title]) => !lifts.includes(title));
      assert.ok(equipment.length >= 5,id);
      for (const [title] of equipment) hit(title,'Aft service decks',renderer.clippingPlanes);
    }
  }
});

test('a short viewport keeps each selected ramp, life support and water marker clear of its button', t => {
  // The 800 × 600 viewer leaves roughly 195 px between the header and controls.
  const {aim,projected,assembly} = cutaway(t,800,195);
  for (const [,,zone] of halls) {
    const [m,,,x,y,w,h] = inspectionCuts[zone];
    const labels = 'section/'+zone;
    aim({dir:[-.045,.065,1],at:[x,y,m-1],w,h,labels});
    projected(labels,[],true);
  }
  aim(waterView);
  projected('section/water',waterPlanes,true);
  aim(airView);
  projected('section/filters',[],true);
  const renderer = {};
  const controls = {querySelector:() => ({add(){},setAttribute(){}})};
  const tour = createDeckTour({assembly,decks,renderer,controls,aim,showStructure(){}});
  t.after(() => tour.hide());
  tour.show('plan','D08');
  projected('plan/D08',renderer.clippingPlanes,true);
});

test('portrait key keeps the selected deck, reactor, power or water label on its target', t => {
  const {layer,marks,projected,aim} = cutaway(t,390,844);
  layer.value = 'decks';
  layer.onchange();
  projected('decks',[],true);
  const title = 'D25 Recovery';
  assert.equal(marks.get(title).node.href,'#plan/D25');
  for (const [name,{node,line}] of marks) {
    assert.equal(node.hidden,name !== title,name);
    assert.equal(line.hidden,node.hidden,name);
  }
  aim({...hullView(exteriorViews.reactor),labels:'reactor'});
  projected('reactor',[],true);
  aim(powerView);
  projected('section/power',[],true);
  aim(waterView);
  projected('section/water',waterPlanes,true);
});
