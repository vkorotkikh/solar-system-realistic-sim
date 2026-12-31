import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, OrthographicCamera, Raycaster } from 'three';
import { addDrives } from './drives.mjs';
import { addInterior } from './interior.mjs';
import { hullScale } from './scale.mjs';
import { sectionLabels } from './sectionLabels.mjs';
import layout from './layout.json' with { type:'json' };

function cutaway(t, w, h) {
  globalThis.document = {createElement:() => ({style:{setProperty(){}}})};
  t.after(() => { delete globalThis.document; });
  const marks = new Map();
  const host = {
    replaceChildren:() => marks.clear(),
    append:(node,line) => marks.set(node.href,{node,line}),
  };
  const labels = sectionLabels(host);
  const size = Math.max(295/w,131/h);
  const camera = new OrthographicCamera(-w*size/2,w*size/2,h*size/2,-h*size/2,.1,1600);
  camera.position.set(-550,-4,layout.lengthM/2);
  camera.lookAt(0,-4,layout.lengthM/2);
  camera.updateMatrixWorld();
  const draw = () => labels.update(camera,{clientWidth:w,clientHeight:h});
  labels.select('section');
  draw();
  // Reconstruct the dot at the tip of each rendered leader.
  function tip(href) {
    assert.ok(marks.has(href),href);
    const {node,line} = marks.get(href);
    assert.ok(!host.hidden && !node.hidden && !line.hidden,href);
    const angle = parseFloat(line.style.transform.slice('rotate('.length));
    const length = parseFloat(line.style.width);
    const x = parseFloat(line.style.left), y = parseFloat(line.style.top);
    return {x:x+length*Math.cos(angle),y:y+length*Math.sin(angle),startX:x,startY:y};
  }
  return {labels,host,marks,camera,draw,tip};
}

test('cutaway links point at visible fittings in the retained half of the hull', t => {
  const w = 1200, h = 600;
  const {camera,tip} = cutaway(t,w,h);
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
  for (const [href,name] of [
    ['#propulsion','Drive 2'],
    ['#section/tanks','CO₂ tanks and power trunk'],
    ['#trainer/hull','Mosquito boarding trainer'],
    ['#section/ammo','Main round'],
    ['#plan/D01','Command capsule and avionics'],
  ]) {
    const {x,y} = tip(href);
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera);
    ray.ray.origin.x = 0;
    const [hit] = ray.intersectObjects([decks,drives]);
    assert.equal(hit?.object.parent.name,name,href);
  }
});

test('the trainer leader clears Marine quarters on wide screens and hides on close-ups', t => {
  const {tip,camera,draw,host,labels,marks} = cutaway(t,1800,390);
  const room = tip('#trainer/hull'), quarters = tip('#plan/D11');
  const progress = (room.y-quarters.startY)/(quarters.y-quarters.startY);
  const crossing = quarters.startX + progress*(quarters.x-quarters.startX);
  assert.ok(room.x > crossing+6);
  camera.zoom = 2;
  draw();
  assert.ok(host.hidden);
  labels.select(null);
  assert.equal(marks.size,0);
});
