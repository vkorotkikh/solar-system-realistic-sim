import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { precursorTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { axialScale, lengthM, makeAcheron, makePavonis } from './model.mjs';
import { flankDriveX, forwardY, forwardZ, lockZ, raisedY, raisedZ, ventralZ } from './stations.mjs';
import { gunHeight, gunSpacing, muzzleZ } from './battery.mjs';
import { poseBowCovers } from './bowCovers.mjs';
import { sections } from './sections.mjs';

const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({canvas, alpha: true, antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene();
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
  note:'Light service panels cover the wing. Sensors, radio arrays and small guns line the front edge.' };
const heavyStern = { ...stern, w:246, h:176, note:'Six exhausts form two triangles, with a radiator wing between each pair of engines.' };
const heavyPlant = { ...plant, note:'The spine runs level from the reactor between the drives to the step behind Dorsal 2.' };
const thrusters = { dir:[-1,.5,.42], center:[-flankDriveX,6,78 * axialScale], w:178, h:104,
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
  profile: { ...profile, note:'Heavy armor protects the three turret bases and the missile tubes in the bow.' },
  wings:heavyWings, span:heavySpan, edge,
  bow: { dir:[0,0,1], center:[0,0,449 * axialScale], w:152, h:145,
    title:'Split bow', note:'Two packs of four tubes open between the armored jaws, above an equipment deck.' },
  sensors: { dir:[-.22,.073,1], center:[0,1.4,454 * axialScale], w:86, h:60,
    title:'Bow detail', note:'Two short arms turn each cover into a recessed bay under the brow.' },
  // Look across the recess under the brow at the two port linkages.
  arms: { dir:[-1,.025,-.22], center:[-25,0,450 * axialScale], w:33, h:21,
    title:'Swing arms', note:'The arms turn 90 degrees. The cover rests 30 degrees from the front of the bow.' },
  optics: { dir:[0,0,1], center:[0,-11,454 * axialScale], w:71, h:27,
    title:'Sensor array', note:'Select a bank. Two X-ray telescopes flank the rangefinder above the deeper side banks.' },
  mandibles: { dir:[-.42,-.52,1], center:[0,-12,453 * axialScale], w:91, h:48,
    title:'Mandibles', note:'The lower lips wrap around the outer sensors. The first pair of PDCs sits farther back on the chin.' },
  foredeck: { dir:[-.15,.62,1], center:[0,13,439 * axialScale], w:110, h:56,
    title:'Bow PDCs', note:'Two new inboard guns join the two shoulder mounts above the armored brow.' },
  underbow: { ...underbow, dir:[0,-1,.62], center:[0,-26,423 * axialScale], w:111, h:93,
    note:'Six PDCs form three staggered pairs on the chin. Two more sit on the sloping sides.' },
  ports: { dir:[-.24,.1,1], center:[0,forwardY + gunHeight,(forwardZ+17) * axialScale], w:30, h:19,
    title:'Forward turret', note:'Each gun runs between two swept rails. The ammunition bay behind has blow-off panels.' },
  battery: { dir:[-1,.27,.52], center:[0,33,(raisedZ + 32) * axialScale], w:194, h:86,
    title:'Dorsal battery', note:`Dorsal 2 sits ${((forwardZ - raisedZ) * axialScale).toFixed(1)} m aft of Dorsal 1 and ${raisedY - forwardY} m higher.` },
  house: { dir:[-1,.21,.105], center:[-8,37,270], w:106, h:70,
    title:'Superstructure', note:'Three ledges step in between the PDCs. Turn Dorsal 2 to see the bearing move above the fixed decks.' },
  houseAft: { dir:[-.93,.67,-.68], center:[-4,33,260], w:128, h:86,
    title:'Superstructure from aft', note:'The cage turns with Dorsal 2. The foundation and the armor below the ring stay fixed.' },
  houseFore: { dir:[-.84,.56,.87], center:[-5,35,267], w:122, h:83,
    title:'Superstructure from forward', note:'The forward terrace leaves a clear gap between the two railguns.' },
  cage: { dir:[-1,.68,-.63], center:[0,raisedY + 4,(raisedZ - 2) * axialScale], w:61, h:31,
    title:'Turret cage', note:'Turn the mount to inspect the side screens and the open tops over the ammunition panels.' },
  spine: { dir:[-1,.39,-.07], center:[0,32,165 * axialScale], w:288, h:110,
    title:'Aft spine', note:'One step below Dorsal 2, the deck runs level to the reactor. The ribs cross it at right angles to the keel.' },
  aft: { dir:[-1,.042,-.14], center:[0,6,raisedZ * axialScale / 2], w:320, h:154,
    title:'Aft clearance', note:'Dorsal 2 faces astern. Both orange sightlines clear the engine nacelles.' },
  pdcs: { dir:[-1,.24,.31], center:[-16,34,(raisedZ+8) * axialScale], w:94, h:47,
    title:'Deckhouse PDCs', note:'Four guns flank each side of the deckhouse. Select a gun to identify it.' },
  stern:heavyStern, plant:heavyPlant, thrusters,
  nacelles: { dir:[-.32,1,.19], center:[41,33,97 * axialScale], w:159, h:82,
    title:'Nacelle armor', note:'Each long plate bridges three rib bays. Two guards flank the exposed cooling fins.' },
  ventral: { dir:[-1,-.5,.6], center:[0,-34,(ventralZ + 9) * axialScale], w:85, h:56,
    title:'Ventral turret', note:'A third twin mount covers the underside of the bow.' },
  section: cutaway,
};

// Keep the eye at the specified distance when orbiting from the turret.
// The regular orthographic camera still sets the size of the target plane.
function fromDeck(center, eye, fov) {
  const dir = eye.map((value, i) => value - center[i]);
  const distance = Math.hypot(...dir);
  const h = 2 * distance * Math.tan(T.MathUtils.degToRad(fov) / 2);
  return { center, dir, distance, w:h * 16 / 9, h };
}

const refitViews = {
  port: { center:[-52,0,100], dir:[-1,0,0], w:226, h:126,
    title:'Port broadside', note:'The port cluster in profile, with the stern to the left.' },
  quarteraft: { center:[-36,15,93], dir:[-0.85,0.83,-0.51], w:222, h:123,
    title:'Port aft quarter', note:'The drive bells, radiator roots and forward shoulders.' },
  cross: { center:[-36,42,102], dir:[0.48,1,0.42], w:159, h:84,
    title:'Upper port nacelle', note:'The tank plates bridge three rib bays each.' },
  panels: { center:[-40,42,82], dir:[0.66,1,0.12], w:92, h:50,
    title:'Tank wall', note:'Two removable panels sit between the pipework and the service hatch.' },
  inboard: { ...fromDeck([-41,40,82], [0,68,82], 56),
    title:'Inboard profile', note:'The inner port tank wall seen from above the spine.' },
  turret: { ...fromDeck([0,37,128], [0,70,290], 34),
    title:'From Dorsal 2', note:'Looking aft over the turret roof toward the drive cluster.' },
  deck: { ...fromDeck([0,36,105], [0,54,239], 35),
    title:'Along the spine', note:'The view from the aft edge of the second turret platform.' },
  shoulder: { ...fromDeck([-30,34,98], [-19,60,248], 34),
    title:'Over the port shoulder', note:'Looking aft along the port side of the deckhouse.' },
  high: { ...fromDeck([0,28,156], [0,110,304], 44),
    title:'Above Dorsal 2', note:'A wider view of the paired nacelles and the level spine.' },
  reverse: { ...fromDeck([0,32,211], [0,79,9], 48),
    title:'Looking forward', note:'The spine and the raised second turret seen from above the engines.' },
  nose: { center:[0,-2,448], dir:[-0.32,0.03,1], w:100, h:54, open:false,
    title:'Bow close-up', note:'The two armored doors and three sensor banks.' },
  chin: { ...ascraeus.underbow,
    title:'Full underbow', note:'Three staggered pairs on the chin and two side mounts.' },
  doorsopen: { center:[0,-2,448], dir:[-0.32,0.03,1], w:100, h:54, open:true,
    title:'Missile covers open', note:'Both doors parked outboard, with all eight tube mouths exposed.' },
  jaw: { center:[0,-12,453 * axialScale], dir:[-0.42,-0.52,1], w:93, h:52, open:false,
    title:'Bow from below', note:'The outer sensor banks sit inside the raised jaws.' },
  jawopen: { center:[0,-12,453 * axialScale], dir:[-0.42,-0.52,1], w:93, h:52, open:true,
    title:'Below the open doors', note:'The lower lips frame the sensor banks above the chin guns.' },
};
Object.assign(ascraeus, refitViews);
const picker = document.querySelector('#preset');
for (const [id, shot] of Object.entries(refitViews)) picker.add(new Option(shot.title, id));
picker.onchange = () => { location.hash = 'acheron/' + picker.value; };

const angle = document.querySelector('#detail-angle');
const spineAngle = document.querySelector('#spine-angle');
const nacelleAngle = document.querySelector('#nacelle-angle');
const aftAngle = document.querySelector('#aft-angle');
const houseAngle = document.querySelector('#house-angle');
const armorLayer = document.querySelector('#armor-layer');
const houseViews = new Map([
  [ascraeus.battery, ['house','Superstructure']],
  [ascraeus.pdcs, ['house','Superstructure']],
  [ascraeus.house, ['houseAft','Aft quarter']],
  [ascraeus.houseAft, ['houseFore','Forward quarter']],
  [ascraeus.houseFore, ['house','Port side']],
]);
const jawAngle = document.querySelector('#jaw-angle');
const cageAngle = document.querySelector('#cage-angle');
const pdcAngle = document.querySelector('#pdc-angle');
const magazineAngle = document.querySelector('#magazine-angle');
const bayAngle = document.querySelector('#bay-angle');
const dockAngle = document.querySelector('#dock-angle');
const underbowAngle = document.querySelector('#underbow-angle');
const armAngle = document.querySelector('#arm-angle');
const opticsAngle = document.querySelector('#optics-angle');
const foredeckAngle = document.querySelector('#foredeck-angle');
const doors = document.querySelector('#doors');
const stroke = doors.querySelector('input');
const shutters = document.querySelector('#shutters');
const alternates = new Map([
  [stern, ['plant', 'Aft hull']],
  [plant, ['stern', 'Exhausts']],
  [pavonis.rails, ['ports', 'Gun close-up']],
  [pavonis.ports, ['rails', 'Bow armor']],
  [ascraeus.battery, ['ports', 'Gun close-up']],
  [ascraeus.ports, ['battery', 'Dorsal battery']],
  [ascraeus.pdcs, ['battery', 'Dorsal battery']],
  [ascraeus.cage, ['battery', 'Dorsal battery']],
  [ascraeus.house, ['battery', 'Dorsal battery']],
  [ascraeus.houseAft, ['battery', 'Dorsal battery']],
  [ascraeus.houseFore, ['battery', 'Dorsal battery']],
  [ascraeus.spine, ['battery', 'Dorsal battery']],
  [ascraeus.aft, ['battery', 'Dorsal battery']],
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
  [ascraeus.arms, ['sensors', 'Bow detail']],
  [ascraeus.optics, ['sensors', 'Bow detail']],
  [ascraeus.mandibles, ['sensors', 'Bow detail']],
  [ascraeus.foredeck, ['sensors', 'Bow detail']],
  [heavyWings, ['span', 'Both wings']],
  [heavySpan, ['wings', 'Port close-up']],
  [edge, ['span', 'Both wings']],
  [heavyStern, ['plant', 'Aft hull']],
  [heavyPlant, ['thrusters', 'Thrusters']],
  [thrusters, ['stern', 'Exhausts']],
  [ascraeus.nacelles, ['plant', 'Aft hull']],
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
  if (ship.name === 'Acheron') {
    poseBowCovers(ship, fraction);
    stroke.value = Math.round(100 * fraction);
    const percent = stroke.valueAsNumber;
    const phase = percent === 0 ? 'closed' : percent === 100 ? 'open'
      : 'swing';
    stroke.setAttribute('aria-valuetext', percent + '%, ' + phase);
    stroke.nextElementSibling.textContent = percent + '%';
  } else {
    for (const group of ship.children) {
      if (group.userData.travel) group.position.y = fraction * group.userData.travel;
    }
  }
  renderer.shadowMap.needsUpdate = true;
  draw();
}

function indicatePorts(open) {
  portsOpen = open;
  shutters.textContent = (open ? 'Close ' : 'Open ') + (ship.name === 'Acheron' ? 'missile covers' : 'gun ports');
}

stroke.oninput = () => {
  cancelAnimationFrame(animation);
  indicatePorts(stroke.valueAsNumber >= 50);
  slidePorts(stroke.valueAsNumber / 100);
};

function setPorts(open, animate = false) {
  cancelAnimationFrame(animation);
  indicatePorts(open);
  const from = travel, target = Number(open), start = performance.now();
  if (!animate || from === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    slidePorts(target);
    return;
  }
  function step(now) {
    const duration = ship.name === 'Acheron' ? 1800 * Math.abs(target - from) : 420;
    const t = T.MathUtils.smoothstep(now - start, 0, duration);
    slidePorts(from + t * (target - from));
    if (t < 1) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}
shutters.onclick = () => setPorts(!portsOpen, true);

const platings = {};
// `pose` names the views that open the launch bays or run the cargo docks out.
function showShip(id, pose) {
  const posed = ['launchers', 'dock'].includes(pose);
  const key = posed ? id + ' ' + pose : id;
  if (!models.has(key)) {
    const model = id === 'ascraeus' ? makeAcheron()
      : makePavonis(pose === 'launchers' ? [0, 1] : [], pose === 'dock');
    const plating = platings[id] ??= precursorTextures(id);
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      if (mesh.geometry.hasAttribute('uv')) Object.assign(mesh.material, plating(mesh.material));
      mesh.castShadow = mesh.receiveShadow = true;
    });
    models.set(key, model);
  }
  if (ship === models.get(key)) return;
  if (ship && (portsOpen || travel)) setPorts(false);
  ship?.removeFromParent();
  ship = models.get(key);
  assembly.add(ship);
  indicatePorts(false);
  renderer.shadowMap.needsUpdate = true;
  document.title = ship.name + ' · Martian Shipyard';
  canvas.setAttribute('aria-label', ship.name + ' model. Drag to orbit, scroll to zoom or select a view above.');
  for (const b of shipButtons) b.setAttribute('aria-pressed', String(b.dataset.ship === id));
}

// Use the same camera for drawing and picking, including on narrow screens.
const lens = new T.PerspectiveCamera(35, 1, .25, 2100);
function renderCamera() {
  if (!view?.distance) return camera;
  lens.position.copy(camera.position).sub(orbit.target).setLength(view.distance).add(orbit.target);
  lens.quaternion.copy(camera.quaternion);
  lens.aspect = camera.right / camera.top;
  lens.fov = 2 * T.MathUtils.radToDeg(Math.atan(camera.top / (view.distance * camera.zoom)));
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld();
  return lens;
}

function draw() {
  if (!orbit.enabled) return;
  section.updateScale();
  renderer.render(scene, renderCamera());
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

// The dark metal on Acheron's service bays needs broad reflections like
// the Hyperion inspector. Bake once, only when the exterior is first seen.
let reflections;
function workLights(enabled) {
  if (enabled && !reflections) {
    const room = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    reflections = pmrem.fromScene(room, .04).texture;
    renderer.shadowMap.needsUpdate = true;
    pmrem.dispose();
    room.dispose();
  }
  scene.environment = enabled ? reflections : null;
  scene.environmentIntensity = .56;
  renderer.toneMapping = enabled ? T.ACESFilmicToneMapping : T.NoToneMapping;
  key.intensity = enabled ? 4.7 : 3.35;
}

// In the turret's local frame both bores point along +Z. After the half
// turn the guides end 10 m past the nozzle plane. Leave picking to the ship.
const sightlines = new T.LineSegments(
  new T.BufferGeometry().setFromPoints([-gunSpacing/2, gunSpacing/2].flatMap(x => [
    new T.Vector3(x, gunHeight, muzzleZ),
    new T.Vector3(x, gunHeight, raisedZ + 10 / axialScale),
  ])),
  new T.LineBasicMaterial({ color:0xff9654, toneMapped:false, transparent:true, opacity:.9, depthWrite:false }),
);
sightlines.raycast = () => {};

// Only the gun assemblies turn. Foundations, services and ammunition
// storage remain in the ship frame, even while inspecting a cutaway.
const traverse = document.querySelector('#traverse');
const bearings = [...traverse.querySelectorAll('input')].map(input => {
  const name = input.closest('label').querySelector('small').textContent;
  function turn(degrees) {
    ship.getObjectByName(name).rotation.y = T.MathUtils.degToRad(degrees);
    input.value = degrees;
    input.nextElementSibling.textContent = degrees + '°';
    input.setAttribute('aria-valuetext', degrees + ' degrees');
    renderer.shadowMap.needsUpdate = true;
  }
  input.oninput = () => { turn(input.valueAsNumber); draw(); };
  return turn;
});

let outerPlate;
function fitPlate(fitted) {
  outerPlate.visible = fitted;
  armorLayer.textContent = fitted ? 'Show Kevlar' : 'Fit plate';
  renderer.shadowMap.needsUpdate = true;
}
armorLayer.onclick = () => {
  fitPlate(!outerPlate.visible);
  label.value = '';
  document.querySelector('#note').textContent = outerPlate.visible ? view.note
    : 'Kevlar blankets sit between the light outer plate and the deckhouse.';
  draw();
};

function setBatteryPose(name) {
  sightlines.removeFromParent();
  const house = ship.name === 'Acheron' && ['house','houseFore','houseAft'].includes(name);
  outerPlate = house ? ship.getObjectByName('Deckhouse outer plate') : null;
  armorLayer.hidden = !outerPlate;
  traverse.hidden = !house && !['battery','cage'].includes(name);
  traverse.lastElementChild.hidden = name !== 'battery';
  if (ship.name !== 'Acheron') return;
  bearings[0](name === 'aft' ? 180 : 0);
  bearings[1](0);
  if (name === 'aft') ship.getObjectByName('Dorsal 2').add(sightlines);
}

// Keep original #ascraeus and unprefixed Pavonis links working.
function select() {
  // Refit before leaving the view, including when Acheron goes back into the cache.
  if (outerPlate && !outerPlate.visible) fitPlate(true);
  const [first, second, zone] = location.hash.slice(1).split('/');
  const heavy = first === 'acheron' || first === 'ascraeus';
  const views = heavy ? ascraeus : pavonis;
  let name = heavy ? second : first;
  if (name === 'pods') name = 'wings'; // Legacy links.
  if (heavy && name === 'launchers') name = 'edge';
  if (!Object.hasOwn(views, name)) name = 'quarter';
  // Clear the previous section planes before baking reflections. Otherwise
  // the crew slice also clips the studio used to light the exterior.
  if (name !== 'section') section.show(null);
  workLights(heavy && name !== 'section');
  showShip(heavy ? 'ascraeus' : 'pavonis', name);
  setBatteryPose(name);
  const { title, note } = views[name];
  view = name === 'quarter' && canvas.clientWidth < canvas.clientHeight ? portrait : views[name];
  document.querySelector('#readings').textContent = heavy ? '455 m \u00a0 / \u00a0 6 drives' : '455 m \u00a0 / \u00a0 4 drives';
  const preset = heavy && Object.hasOwn(refitViews, name);
  picker.hidden = !preset && !(heavy && name === 'profile');
  picker.value = preset ? name : '';
  document.querySelector('.readout').hidden = name !== 'quarter' && (heavy || name !== 'profile');
  orbit.enabled = name !== 'compare';
  picture.hidden = orbit.enabled;
  canvas.tabIndex = orbit.enabled ? 0 : -1;
  document.querySelector('.controls span').hidden = !orbit.enabled;
  document.querySelector('#reset').textContent = orbit.enabled ? 'Reset' : 'Back to model';
  const alternate = alternates.get(view);
  angle.hidden = !alternate;
  if (alternate) angle.textContent = alternate[1];
  const houseLink = houseViews.get(view);
  houseAngle.hidden = !houseLink;
  if (houseLink) houseAngle.textContent = houseLink[1];
  cageAngle.hidden = !houseLink && view !== ascraeus.ports;
  nacelleAngle.hidden = ![heavyStern, heavyPlant, thrusters].includes(view);
  spineAngle.hidden = ![ascraeus.aft, ascraeus.houseAft, heavyPlant].includes(view);
  aftAngle.hidden = view !== ascraeus.battery && view !== ascraeus.spine;
  pdcAngle.hidden = view !== ascraeus.battery;
  magazineAngle.hidden = !houseLink;
  bayAngle.hidden = !['wings', 'span', 'launchers', 'edge'].includes(name);
  bayAngle.textContent = view === launchers || view === edge ? 'Port close-up' : heavy ? 'Wing edge' : 'Launch bay';
  dockAngle.hidden = heavy || !['wings', 'span', 'launchers', 'dock', 'stowed'].includes(name);
  dockAngle.textContent = view === dock || view === stowed ? 'Port close-up' : 'Cargo dock';
  underbowAngle.hidden = !['bow','sensors','mandibles'].includes(name);
  jawAngle.hidden = view !== ascraeus.optics && view !== ascraeus.underbow;
  const coverView = heavy && ['bow','sensors','foredeck','optics','mandibles','arms'].includes(name);
  armAngle.hidden = !heavy || name !== 'sensors';
  if (view === ascraeus.arms) setPorts(true);
  opticsAngle.hidden = !coverView || name === 'optics';
  foredeckAngle.hidden = !coverView || name === 'foredeck';
  const covers = coverView || view.open !== undefined;
  if (view.open !== undefined) setPorts(view.open);
  doors.hidden = !covers || name === 'bow';
  shutters.hidden = heavy ? !covers : !['rails','bow','ports'].includes(name);
  if (heavy && !covers && (portsOpen || travel)) setPorts(false);
  const tabs = { span:'wings', launchers:'wings', dock:'wings', stowed:'wings', edge:'wings', turret:'bow',
    sensors:'bow', arms:'bow', optics:'bow', mandibles:'bow', foredeck:'bow', underbow:'bow',
    plant:'stern', thrusters:'stern', nacelles:'stern', aft:'battery', spine:'battery', cage:'battery', pdcs:'battery', house:'battery',
    houseAft:'battery', houseFore:'battery', ports:heavy ? 'battery' : 'rails' };
  const tab = preset ? 'profile' : tabs[name] ?? name;
  for (const b of buttons) {
    b.hidden = !Object.hasOwn(views, b.dataset.view);
    b.setAttribute('aria-pressed', String(b.dataset.view === tab));
  }
  document.querySelector('footer strong').textContent = title + '  /  ';
  document.querySelector('#note').textContent = note;
  label.value = '';
  if (view === cutaway) section.show(ship, heavy ? zone : undefined, note);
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
  ray.setFromCamera(point, renderCamera());
  // The raycaster also hits meshes batched under hidden groups.
  const hit = ray.intersectObject(assembly).find(({ object, point }) =>
    object.visible && object.parent.visible &&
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
houseAngle.onclick = () => { location.hash = viewHash(houseViews.get(view)[0]); };
jawAngle.onclick = () => { location.hash = viewHash('mandibles'); };
armAngle.onclick = () => { location.hash = viewHash('arms'); };
opticsAngle.onclick = () => { location.hash = viewHash('optics'); };
foredeckAngle.onclick = () => { location.hash = viewHash('foredeck'); };
underbowAngle.onclick = () => {
  location.hash = viewHash('underbow');
};
cageAngle.onclick = () => { location.hash = viewHash('cage'); };
nacelleAngle.onclick = () => { location.hash = viewHash('nacelles'); };
spineAngle.onclick = () => { location.hash = viewHash('spine'); };
aftAngle.onclick = () => {
  location.hash = viewHash('aft');
};
pdcAngle.onclick = () => {
  location.hash = viewHash('pdcs');
};
magazineAngle.onclick = () => {
  location.hash = viewHash('section/magazine');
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
