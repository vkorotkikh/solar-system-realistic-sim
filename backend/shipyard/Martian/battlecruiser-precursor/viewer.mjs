import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { lengthM, makeAscraeus, makePavonis, panelled } from './model.mjs';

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

const quarter = { dir:[-1,.58,.66], center:[0,25,211], w:501, h:269 };
const portrait = { dir:[-.49,.95,1], center:[0,10,206], w:337, h:450 };
const profile = { dir:[-1,0,0], center:[0,0,lengthM/2], w:527, h:196, title:'Port profile' };
const pods = { dir:[-1,2,.39], center:[-75,0,268], w:215, h:125,
  title:'Port pod', note:'Two struts connect each armored pod to the shoulders of the hull.' };
const stern = { dir:[0,0,-1], center:[0,0,63], w:222, h:168,
  title:'Stern', note:'Four parallel exhausts frame the central pressure plug.' };
const pavonis = {
  quarter: { ...quarter, title:'Pavonis', note:'Four drive pods taper into a common armored keel.' },
  profile: { ...profile, note:'The forebody carries the main battery within the hull.' },
  pods,
  bow: { dir:[0,0,1], center:[0,0,407], w:222, h:166,
    title:'Bow', note:'The two recessed openings flank the central spine.' },
  rails: { dir:[-.52,.92,1], center:[0,5,409], w:155, h:135,
    title:'Rail bays', note:'Two fixed rails sit beneath the edges of the armored cheeks.' },
  stern,
  compare: { title:'Same scale', note:'Pavonis is 100 m shorter than Arsia.' },
};
const ascraeus = {
  quarter: { ...quarter, center:[0,16,223], title:'Ascraeus', note:'Four triple turrets guard the bow.' },
  profile: { ...profile, center:[0,18,lengthM/2], note:'Three turrets rise in steps above the bow. A fourth hangs below.' },
  pods,
  bow: { dir:[0,0,1], center:[0,0,449], w:112, h:99,
    title:'Split bow', note:'Missile tubes sit in the recess between the upper and lower armor.' },
  battery: { dir:[-1,.39,.77], center:[0,64,379], w:164, h:123,
    title:'Dorsal battery', note:'Each triple railgun mount sits 20 m above the one ahead of it.' },
  stern: { ...stern, center:[0,19,63], h:202 },
  ventral: { dir:[-1,-.5,.6], center:[0,-33,415], w:84, h:58,
    title:'Ventral turret', note:'The fourth triple mount sits beneath the narrower half of the bow.' },
};

const label = document.querySelector('output');
const buttons = document.querySelectorAll('[data-view]');
const shipButtons = document.querySelectorAll('[data-ship]');
const picture = document.querySelector('figure');
const models = new Map();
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
  scene.add(ship);
  renderer.shadowMap.needsUpdate = true;
  document.title = ship.name + ' · Martian Shipyard';
  canvas.setAttribute('aria-label', ship.name + ' model. Drag to orbit, scroll to zoom or select a view above.');
  for (const b of shipButtons) b.setAttribute('aria-pressed', String(b.dataset.ship === id));
}

function draw() {
  if (orbit.enabled) renderer.render(scene, camera);
}

function frame() {
  if (!orbit.enabled) return;
  const {clientWidth: w, clientHeight: h} = canvas;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const scale = Math.max(view.w/w, view.h/h);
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
  if (!Object.hasOwn(views, name)) name = 'quarter';
  const { title, note } = views[name];
  view = name === 'quarter' && canvas.clientWidth < canvas.clientHeight ? portrait : views[name];
  document.querySelector('.readout').hidden = !['quarter', 'profile', 'stern'].includes(name);
  orbit.enabled = name !== 'compare';
  picture.hidden = orbit.enabled;
  canvas.tabIndex = orbit.enabled ? 0 : -1;
  document.querySelector('.controls span').hidden = !orbit.enabled;
  document.querySelector('#reset').textContent = orbit.enabled ? 'Reset' : 'Back to model';
  for (const b of buttons) {
    b.hidden = !Object.hasOwn(views, b.dataset.view);
    b.setAttribute('aria-pressed', String(b.dataset.view === name));
  }
  document.querySelector('footer strong').textContent = title + '  /  ';
  document.querySelector('#note').textContent = note;
  label.value = '';
  if (!orbit.enabled) return;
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
  label.value = ray.intersectObject(ship)[0]?.object.parent.name ?? '';
});
orbit.addEventListener('change', draw);
new ResizeObserver(() => {
  const vertical = canvas.clientWidth < canvas.clientHeight;
  const overview = view === pavonis.quarter || view === ascraeus.quarter;
  if ((overview && vertical) || (view === portrait && !vertical)) select();
  else frame();
}).observe(canvas);
for (const button of shipButtons) button.onclick = () => {
  location.hash = button.dataset.ship === 'ascraeus' ? 'ascraeus' : 'quarter';
};
for (const button of buttons) button.onclick = () => {
  const name = button.dataset.view;
  const hash = ship.name === 'Ascraeus' ? (name === 'quarter' ? 'ascraeus' : 'ascraeus/' + name) : name;
  if (location.hash === '#' + hash) select();
  else location.hash = hash;
};
document.querySelector('#reset').onclick = () => {
  if (!orbit.enabled) location.hash = 'quarter';
  else select();
};
window.addEventListener('hashchange', select);
select();
