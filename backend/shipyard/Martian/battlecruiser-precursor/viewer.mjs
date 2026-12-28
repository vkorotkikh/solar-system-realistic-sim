import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pavonisTextures, surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { axialScale, lengthM, makeAcheron, makePavonis, panelled } from './model.mjs';
import { forwardZ, lockZ, raisedZ, ventralZ } from './stations.mjs';
import { sections } from './sections.mjs';

const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({canvas, alpha: true, antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene();
const finishes = { Pavonis: pavonisTextures(), Acheron: surfaceTextures() };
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
sun(0xffe3ce, 2.05, 150, -320, 130);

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
const nearWing = { dir:[-.74,.52,1], title:'Port wing' };
const wings = { ...nearWing, center:[-46,2,216 * axialScale], w:202, h:122,
  note:'Armor covers the missile store. Behind it come the cargo dock and a frame open to the engine collars.' };
const cargo = { dir:[-.9,.46,.6], center:[-68,0,lockZ(false) * axialScale], w:66, h:40 };
// Both states share a camera, so switching between them shows the travel.
const dock = { ...cargo, title:'Port cargo dock',
  note:'The collar runs out 12 m to meet a supply ship. Bulk cargo rolls straight through to the keel.' };
const stowed = { ...cargo, title:'Port cargo dock',
  note:'Stowed. The doors shut the 14 m tunnel and the collar draws back against the hull.' };
const launchers = { dir:[-.8,1,.42], center:[-44.7,14,251 * axialScale], w:62, h:36,
  title:'Port launch bays', note:'Each bay lifts three missiles clear of the wing. Shown with the doors open.' };
const span = { dir:[-.00001,1,0], center:[0,0,lengthM/2], w:490, h:177,
  title:'Both wings', note:'Dorsal view, bow to the right. A cargo dock reaches past each edge behind the launch bays.' };
const stern = { dir:[0,0,-1], center:[0,0,63], w:222, h:168,
  title:'Stern', note:'Four parallel exhausts frame the central pressure plug.' };
const plant = { dir:[-.69,.93,-.34], center:[0,22,103 * axialScale], w:260, h:174,
  title:'Aft hull', note:'The hull rises between the four drives. Shield panels cover the lines running down the spine.' };
const underbow = { dir:[-.23,-1,.07], w:74, h:56,
  title:'Underbow', note:'Tracking cameras and radio arrays look down between two guard rails.' };
// Acheron has six engines, a radiator wing in each gap and no launch bays.
const edge = { dir:[-.62,.2,1], center:[-54,0,291 * axialScale], w:66, h:38,
  title:'Wing edge', note:'Telescopes and flat radio arrays look forward between two small guns.' };
const heavySpan = { ...span, h:236, note:'Dorsal view, bow to the right. The four radiator wings reach 221 m from tip to tip.' };
const heavyWings = { ...nearWing, center:[-48,5,238 * axialScale], w:173, h:101,
  note:'Layered armor covers the wing. Its front edge carries sensors, radio arrays and small guns.' };
const heavyStern = { ...stern, w:246, h:176, note:'Six exhausts form two triangles, with a radiator wing between each pair of engines.' };
const heavyPlant = { ...plant, note:'The hull rises between the six drives. Light panels cover the lines running down the spine.' };
const thrusters = { dir:[-1,.5,.42], center:[-58,6,78 * axialScale], w:178, h:104,
  title:'Maneuvering thrusters', note:'Twelve packs sit ahead of the radiator wings and six behind, so no exhaust lands on them.' };
const pavonis = {
  quarter: { ...quarter, title:'Pavonis', note:'The keel deepens aft between the four drives.' },
  profile: { ...profile, note:'The forebody carries the main battery within the hull.' },
  wings, span, launchers, dock, stowed,
  bow: { dir:[0,0,1], center:[0,0,407 * axialScale], w:222, h:166,
    title:'Bow', note:'Two shuttered ports flank the armored stem.' },
  turret: { dir:[-1,.5,.7], center:[0,33,304 * axialScale], w:54, h:32,
    title:'Dorsal turret', note:'One light railgun covers each face of the hull. The ammunition bay sits behind it.' },
  underbow: { ...underbow, center:[0,-6,432 * axialScale] },
  rails: { dir:[-.71,.63,1], center:[0,7,405 * axialScale], w:143, h:100,
    title:'Rail bays', note:'A sloped armored brow shields the two fixed rails.' },
  ports: { dir:[-.12,.05,1], center:[0,8,448 * axialScale], w:48, h:28,
    title:'Bow ports', note:'Split shutters slide clear of the recessed rails.' },
  stern, plant,
  section: cutaway,
  compare: { title:'Same scale', note:'Pavonis is 108 m shorter than Hyperion.' },
};
const ascraeus = {
  quarter: { ...quarter, center:[0,15,222 * axialScale], title:'Acheron', note:'Three twin light railgun turrets cover the wide, split bow.' },
  profile: { ...profile, note:'The aft turret fires over the forward pair of rails from a raised armored deck.' },
  wings:heavyWings, span:heavySpan, edge,
  bow: { dir:[0,0,1], center:[0,0,449 * axialScale], w:152, h:145,
    title:'Split bow', note:'Two packs of four tubes open between the armored jaws, above an equipment deck.' },
  sensors: { dir:[-.48,.06,1], center:[0,0,451 * axialScale], w:87, h:40,
    title:'Bow detail', note:'Each pack of four tubes shares one loading bay. Sensors and optics fill the deck below.' },
  underbow: { ...underbow, center:[0,-30,399 * axialScale], note:'Tracking cameras and radio arrays look down from a rack sunk in the lower bow.' },
  ports: { dir:[-.24,.1,1], center:[0,35.2,(forwardZ+17) * axialScale], w:30, h:19,
    title:'Forward turret', note:'Each gun runs between two swept rails. The ammunition bay behind has blow-off panels.' },
  battery: { dir:[-1,.42,.54], center:[0,45,(raisedZ + 28) * axialScale], w:153, h:88,
    title:'Dorsal battery', note:'The aft mount sits 16 m above the forward mount.' },
  stern:heavyStern, plant:heavyPlant, thrusters,
  ventral: { dir:[-1,-.5,.6], center:[0,-34,(ventralZ + 9) * axialScale], w:85, h:56,
    title:'Ventral turret', note:'A third twin mount covers the underside of the bow.' },
  section: cutaway,
};

const angle = document.querySelector('#detail-angle');
const bayAngle = document.querySelector('#bay-angle');
const dockAngle = document.querySelector('#dock-angle');
const underbowAngle = document.querySelector('#underbow-angle');
const shutters = document.querySelector('#shutters');
const alternates = new Map([
  [stern, ['plant', 'Aft hull']],
  [plant, ['stern', 'Exhausts']],
  [pavonis.rails, ['ports', 'Gun close-up']],
  [pavonis.ports, ['rails', 'Bow armor']],
  [ascraeus.battery, ['ports', 'Gun close-up']],
  [ascraeus.ports, ['battery', 'Dorsal battery']],
  [pavonis.underbow, ['bow', 'Head-on view']],
  [ascraeus.underbow, ['bow', 'Head-on view']],
  [wings, ['span', 'Both wings']],
  [span, ['wings', 'Port close-up']],
  [launchers, ['span', 'Both wings']],
  [dock, ['stowed', 'Stow the collar']],
  [stowed, ['dock', 'Run the collar out']],
  [pavonis.bow, ['turret', 'Dorsal turret']],
  [pavonis.turret, ['bow', 'Head-on view']],
  [ascraeus.bow, ['sensors', 'Bow detail']],
  [ascraeus.sensors, ['bow', 'Head-on view']],
  [heavyWings, ['span', 'Both wings']],
  [heavySpan, ['wings', 'Port close-up']],
  [edge, ['span', 'Both wings']],
  [heavyStern, ['plant', 'Aft hull']],
  [heavyPlant, ['thrusters', 'Thrusters']],
  [thrusters, ['stern', 'Exhausts']],
]);
const sharedViews = ['wings', 'span', 'section', 'ports', 'underbow', 'plant'];
const label = document.querySelector('output');
const buttons = document.querySelectorAll('[data-view]');
const shipButtons = document.querySelectorAll('[data-ship]');
const picture = document.querySelector('figure');
const models = new Map();
const assembly = new T.Group();
scene.add(assembly);
const section = sections({ renderer, assembly, camera, orbit, canvas, label, frame });
let ship, view;
let travel = 0, portsOpen = false, animation;

function slidePorts(fraction) {
  travel = fraction;
  for (const group of ship.children) {
    if (group.userData.travel) group.position.y = fraction * group.userData.travel;
  }
  renderer.shadowMap.needsUpdate = true;
  draw();
}

function setPorts(open, animate = false) {
  cancelAnimationFrame(animation);
  portsOpen = open;
  shutters.textContent = open ? 'Close gun ports' : 'Open gun ports';
  const from = travel, target = Number(open), start = performance.now();
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    slidePorts(target);
    return;
  }
  function step(now) {
    const t = T.MathUtils.smoothstep(now - start, 0, 420);
    slidePorts(from + t * (target - from));
    if (t < 1) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}
shutters.onclick = () => setPorts(!portsOpen, true);

// `pose` names the views that open the launch bays or run the cargo docks out.
function showShip(id, pose) {
  const posed = ['launchers', 'dock'].includes(pose);
  const key = posed ? id + ' ' + pose : id;
  if (!models.has(key)) {
    const model = id === 'ascraeus' ? makeAcheron()
      : makePavonis(pose === 'launchers' ? [0, 1] : [], pose === 'dock');
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (panelled.includes(mesh.material.name)) Object.assign(mesh.material, finishes[model.name]);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    models.set(key, model);
  }
  if (ship === models.get(key)) return;
  if (ship && (portsOpen || travel)) setPorts(false);
  ship?.removeFromParent();
  ship = models.get(key);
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

// Keep original #ascraeus and unprefixed Pavonis links working.
function select() {
  const [first, second] = location.hash.slice(1).split('/');
  const heavy = first === 'acheron' || first === 'ascraeus';
  const views = heavy ? ascraeus : pavonis;
  let name = heavy ? second : first;
  if (name === 'pods') name = 'wings'; // Legacy links.
  if (heavy && name === 'launchers') name = 'edge';
  if (!Object.hasOwn(views, name)) name = 'quarter';
  showShip(heavy ? 'ascraeus' : 'pavonis', name);
  const { title, note } = views[name];
  view = name === 'quarter' && canvas.clientWidth < canvas.clientHeight ? portrait : views[name];
  document.querySelector('#readings').textContent = heavy ? '455 m \u00a0 / \u00a0 6 drives' : '455 m \u00a0 / \u00a0 4 drives';
  document.querySelector('.readout').hidden = !['quarter', 'profile'].includes(name);
  orbit.enabled = name !== 'compare';
  picture.hidden = orbit.enabled;
  canvas.tabIndex = orbit.enabled ? 0 : -1;
  document.querySelector('.controls span').hidden = !orbit.enabled;
  document.querySelector('#reset').textContent = orbit.enabled ? 'Reset' : 'Back to model';
  const alternate = alternates.get(view);
  angle.hidden = !alternate;
  if (alternate) angle.textContent = alternate[1];
  bayAngle.hidden = !['wings', 'span', 'launchers', 'edge'].includes(name);
  bayAngle.textContent = view === launchers || view === edge ? 'Port close-up' : heavy ? 'Wing edge' : 'Launch bay';
  dockAngle.hidden = heavy || !['wings', 'span', 'launchers', 'dock', 'stowed'].includes(name);
  dockAngle.textContent = view === dock || view === stowed ? 'Port close-up' : 'Cargo dock';
  underbowAngle.hidden = name !== 'bow' && name !== 'sensors';
  // Acheron's guns fire through open slots, so only Pavonis has shutters.
  shutters.hidden = heavy || !['rails', 'bow', 'ports'].includes(name);
  const tabs = { span:'wings', launchers:'wings', dock:'wings', stowed:'wings', edge:'wings',
    sensors:'bow', underbow:'bow', turret:'bow', plant:'stern', thrusters:'stern', ports:heavy ? 'battery' : 'rails' };
  const tab = tabs[name] ?? name;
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
function viewHash(name, heavy = ship === models.get('ascraeus')) {
  if (!heavy) return name;
  return name === 'quarter' ? 'acheron' : 'acheron/' + name;
}
for (const button of shipButtons) button.onclick = () => {
  const heavy = button.dataset.ship === 'ascraeus';
  const shared = view === launchers || view === edge ? (heavy ? 'edge' : 'launchers')
    : view === dock || view === stowed ? 'wings'
    : sharedViews.find(name => pavonis[name] === view || ascraeus[name] === view);
  location.hash = viewHash(shared ?? 'quarter', heavy);
};
underbowAngle.onclick = () => {
  location.hash = viewHash('underbow');
};
bayAngle.onclick = () => {
  const heavy = ship === models.get('ascraeus');
  location.hash = viewHash(view === launchers || view === edge ? 'wings' : heavy ? 'edge' : 'launchers');
};
dockAngle.onclick = () => {
  location.hash = viewHash(view === dock || view === stowed ? 'wings' : 'dock');
};
angle.onclick = () => {
  location.hash = viewHash(alternates.get(view)[0]);
};
for (const button of buttons) button.onclick = () => {
  const hash = viewHash(button.dataset.view);
  if (location.hash === '#' + hash) select();
  else location.hash = hash;
};
document.querySelector('#reset').onclick = () => {
  if (view === cutaway) section.reset();
  else if (!orbit.enabled) location.hash = 'quarter';
  else {
    setPorts(false);
    select();
  }
};
window.addEventListener('hashchange', select);
select();
