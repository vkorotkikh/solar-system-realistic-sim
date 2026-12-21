import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { axialScale, lengthM, makeAscraeus, makePavonis, panelled } from './model.mjs';
import { bay, raisedZ, ventralZ } from './stations.mjs';
import { sections } from './sections.mjs';

const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({canvas, alpha: true, antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene();
const finish = surfaceTextures();
scene.add(new T.HemisphereLight(0xe3f1ff, 0x97a3b8, 1.13));

function sun(color, power, x, y, z) {
  const light = new T.DirectionalLight(color, power);
  light.target.position.z = lengthM / 2;
  light.position.set(x, y, z + lengthM / 2);
  scene.add(light, light.target);
  return light;
}
const key = sun(0xffead3, 3.35, -325, 535, 250);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, {left:-244, right:244, top:212, bottom:-212, far:1050, near:230});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias = .18;
key.shadow.bias = -.00012;
sun(0xaccfff, 2.2, 120, 140, -260);
sun(0xffc4a1, 1.52, 150, -320, 130);

const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 2100);
const orbit = new OrbitControls(camera, canvas);
orbit.enablePan = false;
orbit.minZoom = .45;
orbit.maxZoom = 10;
orbit.zoomToCursor = true;

const cutaway = { title:'Cutaway', note:'Move the slice or choose a compartment. Click a part to identify it.' };
const quarter = { dir:[-1,.58,.66], center:[0,25,211 * axialScale], w:501, h:269 };
const portrait = { dir:[-.49,.95,1], center:[0,10,206 * axialScale], w:337, h:450 };
const profile = { dir:[-1,0,0], center:[0,0,lengthM/2], w:527, h:196, title:'Port profile' };
const wings = { dir:[-.55,.36,1], center:[-48,0,255 * axialScale], w:154, h:91,
  title:'Port wing', note:'The launcher bank sits inboard of the two rotary cannons.' };
const launchers = { dir:[-.09,.012,1], center:[-40.25,0,bay.rim * axialScale], w:38, h:22,
  title:'Port launch bay', note:'All four tubes open toward the bow, parallel to the keel.' };
const span = { dir:[-.00001,1,0], center:[0,0,lengthM/2], w:490, h:165,
  title:'Both wings', note:'Dorsal view, bow to the right. The launch bays run parallel to the keel.' };
const stern = { dir:[0,0,-1], center:[0,0,63], w:222, h:168,
  title:'Stern', note:'Four parallel exhausts frame the central pressure plug.' };
const pavonis = {
  quarter: { ...quarter, title:'Pavonis', note:'Four drive casings taper into a common armored keel.' },
  profile: { ...profile, note:'The forebody carries the main battery within the hull.' },
  wings, span, launchers,
  bow: { dir:[0,0,1], center:[0,0,407 * axialScale], w:222, h:166,
    title:'Bow', note:'The two recessed openings flank the central spine.' },
  rails: { dir:[-.52,.92,1], center:[0,5,409 * axialScale], w:155, h:135,
    title:'Rail bays', note:'Two fixed rails sit beneath the edges of the armored cheeks.' },
  stern,
  section: cutaway,
  compare: { title:'Same scale', note:'Pavonis is 108 m shorter than Arsia.' },
};
const ascraeus = {
  quarter: { ...quarter, center:[0,15,222 * axialScale], title:'Ascraeus', note:'Three twin light railgun turrets cover the split bow.' },
  profile: { ...profile, note:'The aft turret fires over the forward pair of rails from a raised armored deck.' },
  wings, span, launchers,
  bow: { dir:[0,0,1], center:[0,0,449 * axialScale], w:152, h:145,
    title:'Split bow', note:'Four forward tubes flank a sensor array between the armored jaws.' },
  sensors: { dir:[-.48,.06,1], center:[0,0,451 * axialScale], w:87, h:40,
    title:'Bow detail', note:'Two sensor heads sit between the tubes. Exposed pipes wrap around the sides.' },
  battery: { dir:[-1,.42,.54], center:[0,45,(raisedZ + 28) * axialScale], w:153, h:88,
    title:'Dorsal battery', note:'The aft mount sits 16 m above the forward mount.' },
  stern,
  ventral: { dir:[-1,-.5,.6], center:[0,-34,(ventralZ + 9) * axialScale], w:85, h:56,
    title:'Ventral turret', note:'A third twin mount covers the underside of the bow.' },
  section: cutaway,
};

const angle = document.querySelector('#detail-angle');
const bayAngle = document.querySelector('#bay-angle');
const alternates = new Map([
  [wings, ['span', 'Both wings']],
  [span, ['wings', 'Port close-up']],
  [launchers, ['span', 'Both wings']],
  [ascraeus.bow, ['sensors', 'Bow detail']],
  [ascraeus.sensors, ['bow', 'Head-on view']],
]);
const sharedViews = new Map([[wings, 'wings'], [span, 'span'], [launchers, 'launchers'], [cutaway, 'section']]);
const label = document.querySelector('output');
const buttons = document.querySelectorAll('[data-view]');
const shipButtons = document.querySelectorAll('[data-ship]');
const picture = document.querySelector('figure');
const models = new Map();
const assembly = new T.Group();
scene.add(assembly);
const section = sections({ renderer, assembly, camera, orbit, canvas, label, frame });
let ship, view;

function showShip(id) {
  if (!models.has(id)) {
    const model = id === 'ascraeus' ? makeAscraeus() : makePavonis();
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (panelled.includes(mesh.material.name)) Object.assign(mesh.material, finish);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    models.set(id, model);
  }
  if (ship === models.get(id)) return;
  ship?.removeFromParent();
  ship = models.get(id);
  assembly.add(ship);
  renderer.shadowMap.needsUpdate = true;
  document.title = ship.name + ' · Martian Shipyard';
  canvas.setAttribute('aria-label', ship.name + ' model. Drag to orbit, scroll to zoom or select a view above.');
  for (const b of shipButtons) b.setAttribute('aria-pressed', String(b.dataset.ship === id));
}

function draw() {
  if (!orbit.enabled) return;
  section.updateScale();
  renderer.render(scene, camera);
}

function frame() {
  if (!orbit.enabled) return;
  const {clientWidth: w, clientHeight: h} = canvas;
  if (!w || !h) return;
  const ratio = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
    renderer.setSize(w, h, false);
  }
  const fit = view === cutaway ? section.fit() : view;
  const scale = Math.max(fit.w/w, fit.h/h);
  camera.right = w*scale/2;
  camera.left = -camera.right;
  camera.top = h*scale/2;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  draw();
}

// Keep the original Pavonis links (#stern, #rails, …) alongside #ascraeus/stern.
function select() {
  const [first, second] = location.hash.slice(1).split('/');
  const heavy = first === 'ascraeus';
  const views = heavy ? ascraeus : pavonis;
  showShip(heavy ? 'ascraeus' : 'pavonis');
  let name = heavy ? second : first;
  if (name === 'pods') name = 'wings'; // Legacy links.
  if (!Object.hasOwn(views, name)) name = 'quarter';
  const { title, note } = views[name];
  view = name === 'quarter' && canvas.clientWidth < canvas.clientHeight ? portrait : views[name];
  document.querySelector('.readout').hidden = !['quarter', 'profile', 'stern'].includes(name);
  orbit.enabled = name !== 'compare';
  picture.hidden = orbit.enabled;
  canvas.tabIndex = orbit.enabled ? 0 : -1;
  document.querySelector('.controls span').hidden = !orbit.enabled;
  document.querySelector('#reset').textContent = orbit.enabled ? 'Reset' : 'Back to model';
  const alternate = alternates.get(view);
  angle.hidden = !alternate;
  if (alternate) angle.textContent = alternate[1];
  bayAngle.hidden = view !== wings && view !== span && view !== launchers;
  bayAngle.textContent = view === launchers ? 'Port close-up' : 'Launch bay';
  const tab = view === span || view === launchers ? 'wings' : name === 'sensors' ? 'bow' : name;
  for (const b of buttons) {
    b.hidden = !Object.hasOwn(views, b.dataset.view);
    b.setAttribute('aria-pressed', String(b.dataset.view === tab));
  }
  document.querySelector('footer strong').textContent = title + '  /  ';
  document.querySelector('#note').textContent = note;
  label.value = '';
  section.show(view === cutaway ? ship : null);
  if (!orbit.enabled || view === cutaway) return;
  orbit.target.set(...view.center);
  camera.position.set(...view.dir).setLength(900).add(orbit.target);
  camera.zoom = 1;
  orbit.update();
  frame();
}

let start;
canvas.addEventListener('pointerdown', event => { start = [event.clientX, event.clientY]; });
canvas.addEventListener('pointerup', event => {
  if (!start || Math.hypot(event.clientX-start[0],event.clientY-start[1]) > 4) return;
  const rect = canvas.getBoundingClientRect();
  const point = new T.Vector2(2*(event.clientX-rect.left)/rect.width-1, 1-2*(event.clientY-rect.top)/rect.height);
  const ray = new T.Raycaster();
  ray.setFromCamera(point, camera);
  const hit = ray.intersectObject(assembly).find(({ point }) =>
    renderer.clippingPlanes.every(plane => plane.distanceToPoint(point) >= 0));
  label.value = hit?.object.parent.name ?? '';
});
orbit.addEventListener('change', draw);
new ResizeObserver(() => {
  const vertical = canvas.clientWidth < canvas.clientHeight;
  const overview = view === pavonis.quarter || view === ascraeus.quarter;
  if ((overview && vertical) || (view === portrait && !vertical)) select();
  else frame();
}).observe(canvas);
for (const button of shipButtons) button.onclick = () => {
  const heavy = button.dataset.ship === 'ascraeus';
  const shared = sharedViews.get(view);
  if (shared) location.hash = heavy ? 'ascraeus/' + shared : shared;
  else location.hash = heavy ? 'ascraeus' : 'quarter';
};
bayAngle.onclick = () => {
  location.hash = (ship.name === 'Ascraeus' ? 'ascraeus/' : '') + (view === launchers ? 'wings' : 'launchers');
};
angle.onclick = () => {
  location.hash = (ship.name === 'Ascraeus' ? 'ascraeus/' : '') + alternates.get(view)[0];
};
for (const button of buttons) button.onclick = () => {
  const name = button.dataset.view;
  const hash = ship.name === 'Ascraeus' ? (name === 'quarter' ? 'ascraeus' : 'ascraeus/' + name) : name;
  if (location.hash === '#' + hash) select();
  else location.hash = hash;
};
document.querySelector('#reset').onclick = () => {
  if (view === cutaway) section.reset();
  else if (!orbit.enabled) location.hash = 'quarter';
  else select();
};
window.addEventListener('hashchange', select);
select();
