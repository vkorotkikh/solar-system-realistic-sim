import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { makeScirocco, makeDecks } from './model.mjs';
import { addNavigationLights } from './lights.mjs';
import layout from './layout.json' with { type: 'json' };

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const renderer = new T.WebGLRenderer({ canvas, alpha:true, antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene();
const assembly = new T.Group();
const ship = makeScirocco();
const maps = surfaceTextures();
// The interior uses the same base palette with no armor texture coordinates.
const plating = new Map();
ship.traverse(part => {
  if (!part.isMesh) return;
  if (part.geometry.hasAttribute('uv')) {
    const base = part.material;
    if (!plating.has(base)) plating.set(base, Object.assign(base.clone(), maps));
    part.material = plating.get(base);
  }
  part.castShadow = part.receiveShadow = true;
});
const lights = addNavigationLights(ship);
assembly.add(ship);
scene.add(assembly, new T.HemisphereLight(0xd9eaff, 0xb2bed0, 1.03));
function sun(color, power, x,y,z) {
  const light = new T.DirectionalLight(color, power);
  light.target.position.z = layout.lengthM/2;
  light.position.set(x,y,z+layout.lengthM/2);
  scene.add(light, light.target);
  return light;
}
const key = sun(0xffefe0, 3.9, -180, 295, 240);
key.castShadow = true;
key.shadow.mapSize.set(2048,2048);
Object.assign(key.shadow.camera, {left:-125, right:125, top:125, bottom:-125, far:750, near:120});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias = .072;
key.shadow.bias = -.00007;
sun(0xadcfff, 2.65, 160, 150, -285);
sun(0xffe2c9, 1.7, -120, -290, 100);

const camera = new T.OrthographicCamera(-1,1,1,-1,.1,1600);
// A moving work light illuminates rooms exposed by the inspection plane.
const workLight = new T.DirectionalLight(0xecf6ff, .65);
workLight.position.z = 1;
camera.add(workLight, workLight.target);
scene.add(camera);
const orbit = new OrbitControls(camera, canvas);
orbit.minZoom = .45;
orbit.maxZoom = 32;
orbit.zoomToCursor = true;
const label = $('output');
const scale = $('#scale');
const slice = $('#slice');
const deploy = $('#deploy');
const views = {
  overview: { dir:[-1,-.76,.94], at:[0,-1,98], w:217,h:161, title:'Scirocco', note:'Three dropships ride beneath the troop decks. Select a part to identify it.' },
  profile: { dir:[-1,0,0], at:[0,0,100], w:227,h:105, title:'Port profile', note:'Six breaching pods line each flank. A railgun sits above each shoulder.' },
  dorsal: { dir:[-.00001,1,0], at:[0,0,100], w:227,h:104, title:'Dorsal spine', note:'Two forward point-defense mounts sit above the command section.' },
  bow: { dir:[0,0,1], at:[0,0,155], w:105,h:92, title:'Bow', note:'The armored brow shelters two rows of recessed launch tubes.' },
  stern: { dir:[0,0,-1], at:[0,0,38], w:100,h:92, title:'Stern', note:'The four main drives form a cross around the central thrust frame.' },
  pods: { dir:[-1,.22,.16], at:[-30,-2,116], w:77,h:41, title:'Port breaching pods', note:'Six sealed collars connect the pods to the boarding locks.' },
  bay: { dir:[-1,-.48,.21], at:[0,-32,115], w:84,h:53, title:'Ventral bay', note:'Separate the three dropships to inspect their docking collars.' },
  section: { title:'Cutaway', note:'Slide the plane through the hull or choose a compartment.' },
};
const stations = {tanks:72, troops:109, crew:153, bridge:163};
const plane = new T.Plane();
const back = new T.Plane(new T.Vector3(0,0,1));
const dropships = ship.children.filter(part => part.name.startsWith('Dropship '));
const dockedY = dropships[0].position.y;
const manifest = $('#manifest');
manifest.textContent = [layout.lengthM + ' m', layout.crewDecks.length * layout.berthsPerDeck + ' crew',
  layout.troopDecks.length * layout.berthsPerDeck + ' marines'].join('  ·  ');
let view, decks, transverse = false, upright = false;
let separated = false, travel = 0, animation;

function draw() {
  const px = canvas.clientWidth * camera.zoom / (camera.right - camera.left);
  const span = Math.min(130, canvas.clientWidth/4) / px;
  const unit = 10 ** Math.floor(Math.log10(span));
  const metres = unit * (span >= 5*unit ? 5 : span >= 2*unit ? 2 : 1);
  scale.textContent = +metres.toPrecision(3) + ' m';
  scale.style.width = metres*px + 'px';
  renderer.render(scene,camera);
}

function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w,h,false);
  const fit = view === views.section ? (transverse ? {w:86,h:86} : views.profile) : view;
  const size = upright ? Math.max(fit.h/w,fit.w/h) : Math.max(fit.w/w,fit.h/h);
  camera.right = w*size/2;
  camera.top = h*size/2;
  camera.left = -camera.right;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
  draw();
}

function movePlane() {
  const m = slice.valueAsNumber;
  plane.normal.set(transverse ? 0 : 1, 0, transverse ? -1 : 0);
  // Keep coplanar tank caps and locker faces just inside the slice.
  plane.constant = (transverse ? m : -m) + .001;
  back.constant = 16.001-m;
  renderer.clippingPlanes = transverse ? [plane,back] : [plane];
  const reading = transverse ? m + ' m from stern'
    : m ? Math.abs(m) + ' m ' + (m < 0 ? 'port' : 'starboard') : 'Centerline';
  $('#offset').textContent = reading;
  slice.setAttribute('aria-valuetext',reading);
  for (const b of document.querySelectorAll('[data-zone]')) {
    b.setAttribute('aria-pressed',String(transverse && stations[b.dataset.zone] === m));
  }
  label.value = '';
}

function portrait() {
  return canvas.clientHeight > canvas.clientWidth && (
    view === views.profile || view === views.overview || view === views.section && !transverse);
}

function aim() {
  upright = portrait();
  const cut = view === views.section;
  const m = slice.valueAsNumber;
  const at = cut ? (transverse ? [0,0,m] : [m,0,100]) : view.at;
  const dir = cut ? (transverse ? [-.08,.1,1] : [-1,.06,.075]) : view.dir;
  assembly.rotation.x = upright ? -Math.PI / 2 : 0;
  key.target.position.set(0,0,100).applyQuaternion(assembly.quaternion);
  renderer.shadowMap.needsUpdate = true;
  orbit.target.set(...at).applyQuaternion(assembly.quaternion);
  camera.position.set(...dir).applyQuaternion(assembly.quaternion).setLength(550).add(orbit.target);
  camera.zoom = 1;
  orbit.update();
  frame();
}

function setPlane(across, metres = across ? stations.troops : 0) {
  transverse = across;
  for (const b of document.querySelectorAll('[data-axis]')) {
    b.setAttribute('aria-pressed', String((b.dataset.axis === 'transverse') === across));
  }
  slice.min = across ? 1 : -35;
  slice.max = across ? layout.lengthM : 35;
  slice.value = metres;
  slice.setAttribute('aria-label', across ? 'Distance from stern' : 'Offset from centerline');
  movePlane();
  aim();
}

slice.oninput = () => {
  const axis = transverse ? 'z' : 'x';
  const delta = slice.valueAsNumber - orbit.target[axis];
  camera.position[axis] += delta;
  orbit.target[axis] += delta;
  movePlane();
  draw();
};
for (const b of document.querySelectorAll('[data-axis]')) b.onclick = () => setPlane(b.dataset.axis === 'transverse');
for (const b of document.querySelectorAll('[data-zone]')) b.onclick = () => setPlane(true,stations[b.dataset.zone]);

// Exploded inspection only. Displace each lander along its docking axis.
// All three remain part of the fixed manifest in the orbital simulation.
function separate(open, animate) {
  cancelAnimationFrame(animation);
  separated = open;
  deploy.textContent = open ? 'Return to bay' : 'Separate dropships';
  const from = travel, start = performance.now();
  function step(now) {
    const t = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? T.MathUtils.smoothstep(now-start,0,1100) : 1;
    travel = from + t*(Number(open)-from);
    dropships.forEach((craft,i) => {
      craft.position.y = dockedY - 18*T.MathUtils.smoothstep(travel,i*.08,.84+i*.08);
    });
    renderer.shadowMap.needsUpdate = true;
    if (animate) draw();
    if (t < 1) animation = requestAnimationFrame(step);
  }
  step(start);
}
deploy.onclick = () => separate(!separated,true);

// A light, opaque surface hides the far side of each triangle mesh. Build
// the line buffers on demand and reuse them across identical drives and boats.
const wireframe = $('#wireframe');
const paper = new T.MeshLambertMaterial({ color:0xbac7cf, polygonOffset:true,
  polygonOffsetFactor:1, polygonOffsetUnits:1, side:T.DoubleSide });
const ink = new T.LineBasicMaterial({ color:0x111827, transparent:true, opacity:.56, depthWrite:false });
const outlines = new Map();
const surfaces = new Map();
function showStructure() {
  const enabled = wireframe.ariaPressed === 'true';
  lights.visible = !enabled && view !== views.section;
  assembly.traverseVisible(part => {
    if (!part.isMesh || part === lights) return;
    if (enabled && !surfaces.has(part)) {
      const geo = part.geometry;
      if (!outlines.has(geo)) outlines.set(geo,new T.WireframeGeometry(geo));
      const lines = new T.LineSegments(outlines.get(geo),ink);
      lines.raycast = () => {};
      part.add(lines);
      surfaces.set(part,{lines, original:part.material});
    }
    const surface = surfaces.get(part);
    if (!surface) return;
    surface.lines.visible = enabled;
    part.material = enabled ? paper : surface.original;
  });
}
wireframe.onclick = () => {
  wireframe.ariaPressed = String(wireframe.ariaPressed !== 'true');
  showStructure();
  draw();
};

function select() {
  const name = location.hash.slice(1);
  view = Object.hasOwn(views,name) ? views[name] : views.overview;
  for (const b of document.querySelectorAll('[data-view]')) {
    b.setAttribute('aria-pressed',String(view === views[b.dataset.view]));
  }
  label.value = '';
  $('#location').textContent = view.title;
  $('#note').textContent = view.note;
  const cut = view === views.section;
  $('#tools').hidden = !cut;
  deploy.hidden = view !== views.bay;
  separate(false,false);
  $('.meta').hidden = view === views.bay || view === views.pods;
  workLight.visible = cut;
  renderer.shadowMap.enabled = !cut;
  renderer.clippingPlanes = [];
  if (cut && !decks) {
    decks = makeDecks();
    assembly.add(decks);
  }
  if (decks) decks.visible = cut;
  showStructure();
  if (cut) setPlane(false);
  else aim();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => {
  if (location.hash === '#' + b.dataset.view) select();
  else location.hash = b.dataset.view;
};
$('#reset').onclick = () => view === views.section ? setPlane(transverse) : select();
window.addEventListener('hashchange', select);

let start;
canvas.addEventListener('pointerdown', e => { start = [e.clientX,e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1]) > 4) return;
  const rect = canvas.getBoundingClientRect();
  const pt = new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  const ray = new T.Raycaster();
  ray.setFromCamera(pt,camera);
  const hit = ray.intersectObjects(decks?.visible ? [ship,decks] : [ship]).find(({ point }) =>
    renderer.clippingPlanes.every(p => p.distanceToPoint(point) >= 0));
  label.value = hit?.object.parent.name ?? '';
});
orbit.addEventListener('change',draw);
select();
new ResizeObserver(() => portrait() === upright ? frame() : aim()).observe(canvas);
