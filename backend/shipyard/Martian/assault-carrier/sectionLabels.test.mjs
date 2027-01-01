import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Group, OrthographicCamera, Plane, Raycaster, Vector3 } from 'three';
import { carrierDecks, createDeckTour } from './deckTour.mjs';
import { exteriorViews } from './exterior.mjs';
import { inspectionCuts, powerView } from './inspections.mjs';
import { addInterior } from './interior.mjs';
import { makeScirocco } from './model.mjs';
import { createReactor } from './reactors.mjs';
import { hullScale, hullView } from './scale.mjs';
import { landmarks, sectionLabels } from './sectionLabels.mjs';
import layout from './layout.json' with { type:'json' };

// Keep the unbatched interior so a ray can distinguish a round from its rack.
const decks = new Group();
let hull;
test.before(() => {
  addInterior(decks);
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
    createElement:() => ({style:{},offsetWidth:96,classList:{add(){},remove(){}}}),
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
  let plan;
  function aim({dir,at,w:width,h:height,labels:name,portrait}) {
    plan = name.startsWith('plan/');
    const upright = portrait && h>w;
    assembly.rotation.x = upright ? -Math.PI/2 : 0;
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
    for (const [index,[title,x,y,z,detail,link]] of rows.entries()) {
      if (compact) {
        key.selectedIndex = index;
        key.onchange();
      }
      const label = view+' '+title;
      const anchor = new Vector3(x,y,z).applyQuaternion(assembly.quaternion);
      assert.ok(planes.every(p => p.distanceToPoint(anchor) >= 0),label);
      assert.ok(sight(title).ray.distanceToPoint(anchor) < 1e-6,label);
      assert.ok(detail && marks.get(title).node.title === detail,label);
      if (link) assert.equal(marks.get(title).node.href,'#'+link,label);
    }
  }
  function hit(title,name,planes,roots = plan ? decks.children.filter(group => group.visible) : [decks,hull]) {
    // Unbatched fittings have no floor groups. The two plan cuts select
    // the floor and the canopy flag identifies the removable CIC armor.
    const first = sight(title).intersectObjects(roots).find(({point,object}) =>
      !(plan && object.userData.canopy) && planes.every(p => p.distanceToPoint(point) >= 0));
    let group = first?.object.parent;
    while (group && !group.name) group = group.parent;
    assert.equal(group?.name,name,title);
    return first;
  }
  return {labels,layer,marks,camera,draw,tip,aim,assembly,projected,hit};
}

test('cutaway links point at visible fittings in the retained half of the hull', t => {
  const w = 1600, h = 800;
  const {hit,marks,layer,projected} = cutaway(t,w,h);
  const planes = [new Plane(new Vector3(1,0,0),.001)];
  function check(title,href,name) {
    assert.equal(marks.get(title)?.node.href,href,title);
    hit(title,name,planes);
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
  check('Lift shaft','#section/flanks','Pressure decks and lift');
  check('Reload racks','#section/ammo','Main round');
  check('Chariot 01 tube','#section/ready1','Boarding locks');
  check('Chariot 02 tube','#section/ready','Boarding locks');
  check('Chariot 03 tube','#section/ready3','Boarding locks');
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

test('transverse labels reach hardware inside the inspection slice', t => {
  const {aim,hit,projected} = cutaway(t,1600,800);
  function inspect(zone,m,view) {
    const labels = 'section/'+zone;
    const planes = [new Plane(new Vector3(0,0,-1),m+.001),new Plane(new Vector3(0,0,1),23.001-m)];
    aim({...view,labels});
    projected(labels,planes);
    return (title,group) => hit(title,group,planes);
  }
  const station = Math.round(70*hullScale);
  const tanks = inspect('tanks',station,{dir:[-.08,.1,1],at:[0,-3,station],w:112,h:112});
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

  const fittings = {
    cables:[
      ['Port cable run','Dorsal cable run'], ['Starboard cable run','Dorsal cable run'],
      ['D15 stores','Dorsal service rooms'], ['Cable bench','Dorsal service rooms'],
    ],
    spine:[['Magazine taps','Magazine cable tap']],
    ready1:[['D17 hatch','Pressure decks and lift'], ['Berth armor','Chariot ready rooms']],
    buffers:[['Reactor 1','Reactor 1']],
    flanks:[['Hull girders','Longitudinal girders']],
    cooling:[
      ['CO₂ tank','CO₂ main tanks'], ['Circulation pump','Secondary cooling'],
      ['Plate exchangers','Secondary cooling'],
    ],
    reserve:landmarks['section/reserve'].map(([title]) => [title,'Emergency reserves']),
    spare:[
      ['Stowed PDC','Forward PDC'], ['Suit clamps','Goliath clamp'], ['Reserve cabin','Harness frame'],
      ['Skid cradle','Skid cradle'], ['Yard plug','Ventral launch bay'],
    ],
  };
  for (const zone of Object.keys(fittings)) assert.ok(inspectionCuts[zone],zone);
  for (const [zone,[m,,,x,y,w,h]] of Object.entries(inspectionCuts)) {
    const check = inspect(zone,m,{dir:[-.045,.065,1],at:[x,y,m-1],w,h});
    for (const [title,group] of fittings[zone] ?? []) check(title,group);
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
  const {assembly,aim,layer,marks,projected,hit} = cutaway(t,w,h);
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
  for (const {id} of carrierDecks) {
    tour.show('plan',id);
    const rows = landmarks['plan/'+id];
    assert.ok(rows.length >= 5,id);
    projected('plan/'+id,renderer.clippingPlanes);
    const lifts = ['Crew lift','Port lift','Freight lift'];
    for (const lift of lifts) {
      assert.ok(marks.has(lift),id+' '+lift);
      if (id === 'D09' || id >= 'D21') hit(lift,'Pressure decks and lift',renderer.clippingPlanes);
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

test('portrait key keeps the selected deck, reactor or power label on its target', t => {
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
});
