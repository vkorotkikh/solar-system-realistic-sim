import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, OrthographicCamera, Raycaster, Vector3 } from 'three';
import { carrierDecks, createDeckTour } from './deckTour.mjs';
import { addDrives } from './drives.mjs';
import { addInterior } from './interior.mjs';
import { hullScale } from './scale.mjs';
import { landmarks, sectionLabels } from './sectionLabels.mjs';
import layout from './layout.json' with { type:'json' };

function cutaway(t, w, h) {
  const layer = { value:'section' };
  const controls = {
    '#layer':layer, '#showLabels':{ariaPressed:'true'},
    '#landmark':{replaceChildren(){},add(){},selectedIndex:0},
  };
  const toolbar = {querySelector:id => controls[id]};
  globalThis.document = {
    querySelector:() => ({textContent:''}),
    createElement:() => ({style:{},offsetWidth:96}),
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
  function aim({dir,at,w:width,h:height,labels:name}) {
    const size = Math.max(width/w,height/h);
    camera.right = w*size/2;
    camera.left = -camera.right;
    camera.top = h*size/2;
    camera.bottom = -camera.top;
    camera.position.set(...dir).setLength(550).add(new Vector3(...at));
    camera.lookAt(...at);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    labels.select(name);
    draw();
  }
  aim({dir:[-1,0,0],at:[0,-4,layout.lengthM/2],w:295,h:131,labels:'section'});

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
  return {labels,layer,marks,camera,draw,tip,aim,assembly};
}

test('cutaway links point at visible fittings in the retained half of the hull', t => {
  const w = 1600, h = 800;
  const {camera,tip,marks,layer} = cutaway(t,w,h);
  // Use the unbatched interior so we can identify a round inside its rack.
  const decks = new Group();
  addInterior(decks);
  decks.position.z = layout.deckOffsetM;
  decks.updateMatrixWorld();
  const drives = new Group();
  addDrives(drives);
  drives.scale.setScalar(hullScale);
  drives.updateMatrixWorld();
  const ray = new Raycaster();
  function check(title,href,name) {
    const {x,y} = tip(title);
    assert.equal(marks.get(title).node.href,href);
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera);
    ray.ray.origin.x = 0;
    const [hit] = ray.intersectObjects([decks,drives]);
    assert.equal(hit?.object.parent.name,name,title);
  }
  check('Main drives','#propulsion','Drive 2');
  check('CO₂ propellant','#section/tanks','CO₂ tanks and power trunk');
  check('Power trunk','#section/tanks','CO₂ tanks and power trunk');
  check('Fresh water','#section/water','Freshwater reserves');
  check('Trainer bay','#trainer/hull','Mosquito boarding trainer');
  check('Repair depot','#section/repairs','Forward replenishment');
  check('Magazines','#section/ammo','Main round');
  check('Avionics','#plan/D01','Command capsule and avionics');
  layer.value = 'systems';
  layer.onchange();
  check('Lift shaft','#section/flanks','Pressure decks and lift');
  check('Reload racks','#section/ammo','Main round');
  check('Chariot 01 tube','#section/ready1','Boarding locks');
  check('Chariot 02 tube','#section/ready','Boarding locks');
  check('Chariot 03 tube','#section/ready3','Boarding locks');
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
  const {assembly,aim,layer,marks,tip} = cutaway(t,w,h);
  layer.value = 'decks';
  layer.onchange();
  const links = [...marks.values()].map(({node}) => node.href);
  assert.deepEqual(links,carrierDecks.map(({id}) => '#plan/'+id));

  const renderer = {};
  const controls = {querySelector:() => ({add(){},setAttribute(){}})};
  const tour = createDeckTour({assembly,decks:new Group(),renderer,controls,aim,showStructure(){}});
  for (const {id} of carrierDecks) {
    tour.show('plan',id);
    const rows = landmarks['plan/'+id];
    assert.ok(rows.length >= 5,id);
    assert.equal(marks.size,rows.length,id);
    if (id !== 'D09') {
      for (const lift of ['Crew lift','Port lift','Freight lift']) assert.ok(marks.has(lift),id+' '+lift);
    }
    for (const [title,x,y,z,detail] of rows) {
      const label = id+' '+title;
      const anchor = new Vector3(x,y,z);
      assert.ok(renderer.clippingPlanes.every(plane => plane.distanceToPoint(anchor) >= 0),label);
      const dot = tip(title);
      assert.ok(dot.x >= 0 && dot.x <= w && dot.y >= 0 && dot.y <= h,label);
      assert.ok(detail && marks.get(title).node.title === detail,label);
    }
  }
});
