import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { makeScirocco, makeDecks } from './model.mjs';
import { exteriorViews } from './exterior.mjs';
import { createDeckTour } from './deckTour.mjs';
import { createReactor, createSystems } from './systems.mjs';
import { addNavigationLights } from './lights.mjs';
import layout from './layout.json' with { type: 'json' };

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
// The bundled inspector also runs from disk. Its simulator link uses the
// local development server there, and the site's base on hosted copies.
if (location.protocol === 'file:') $('#fly').href = 'http://127.0.0.1:5173/?flight=scirocco';
else if (location.pathname.includes('/shipyard/scirocco/')) $('#fly').href = '../../?flight=scirocco';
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
const ambient = new T.HemisphereLight(0xd9eaff, 0xb2bed0, 1.03);
scene.add(assembly, ambient);
function sun(color, power, x,y,z) {
  const light = new T.DirectionalLight(color, power);
  light.target.position.z = layout.lengthM/2;
  light.position.set(x,y,z+layout.lengthM/2);
  assembly.add(light, light.target);
  return light;
}
const key = sun(0xffefe0, 3.9, -180, 295, 240);
key.castShadow = true;
key.shadow.mapSize.set(2048,2048);
Object.assign(key.shadow.camera, {left:-125, right:125, top:125, bottom:-125, far:750, near:120});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias = .072;
key.shadow.bias = -.00007;
const rim = sun(0xadcfff, 2.65, 160, 150, -285);
const fill = sun(0xffe2c9, 1.7, -120, -290, 100);

function lighting(interior, night) {
  $('main').classList.toggle('night',night);
  ambient.intensity = night ? .13 : 1.03;
  key.intensity = night ? .95 : 3.9;
  key.color.setHex(night ? 0x99cfff : 0xffefe0);
  rim.intensity = night ? 1.2 : 2.65;
  fill.intensity = night ? .36 : 1.7;
  workLight.visible = interior;
  renderer.shadowMap.enabled = !interior;
}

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
const label = $('#part');
const scale = $('#scale');
const slice = $('#slice');
const deploy = $('#deploy');
const stations = {tanks:72, troops:109, crew:153, bridge:163};
const plane = new T.Plane();
const back = new T.Plane(new T.Vector3(0,0,1));
const dropships = ship.children.filter(part => part.name.startsWith('Dropship '));
const dockedY = dropships[0]?.position.y;
const manifest = $('#manifest');
manifest.textContent = [layout.lengthM + ' m', layout.crewDecks.length * layout.berthsPerDeck + ' crew',
  layout.troopDecks.length * layout.berthsPerDeck + ' marines'].join('  ·  ');
let decks, deckTour, systems, active, fit;
let transverse = false, upright = false, framing = false;
let separated = false, travel = 0, animation;

function draw() {
  if (!canvas.clientWidth || !canvas.clientHeight || framing) return;
  const px = canvas.clientWidth * camera.zoom / (camera.right - camera.left);
  const span = Math.min(130, canvas.clientWidth/4) / px;
  const unit = 10 ** Math.floor(Math.log10(span));
  const metres = unit * (span >= 5*unit ? 5 : span >= 2*unit ? 2 : 1);
  scale.textContent = +metres.toPrecision(3) + ' m';
  scale.style.width = metres*px + 'px';
  active?.update?.();
  renderer.render(scene,camera);
}

function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w*dpr) || canvas.height !== Math.floor(h*dpr)) renderer.setSize(w,h,false);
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
  return !!fit.portrait && canvas.clientHeight > canvas.clientWidth;
}

function aim(preset, preserve = false) {
  const previous = fit;
  fit = preset;
  label.value = '';
  $('#location').textContent = fit.title;
  $('#note').textContent = fit.note;
  framing = true;
  if (preserve && previous && upright === portrait()) {
    // Moving to the next deck keeps the viewer's orbit, pan and zoom.
    const delta = new T.Vector3(...fit.at).sub(new T.Vector3(...previous.at)).applyQuaternion(assembly.quaternion);
    orbit.target.add(delta);
    camera.position.add(delta);
  } else {
    upright = portrait();
    assembly.rotation.x = upright ? -Math.PI / 2 : 0;
    renderer.shadowMap.needsUpdate = true;
    orbit.target.set(...fit.at).applyQuaternion(assembly.quaternion);
    camera.position.set(...fit.dir).applyQuaternion(assembly.quaternion).setLength(550).add(orbit.target);
    camera.zoom = 1;
  }
  orbit.update();
  framing = false;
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
  const m = slice.valueAsNumber;
  aim({
    title:'Cutaway', note:'Slide the plane through the hull or choose a compartment.',
    dir:across ? [-.08,.1,1] : [-1,.06,.075],
    at:across ? [0,0,m] : [m,0,100],
    w:across ? 86 : exteriorViews.profile.w, h:across ? 86 : exteriorViews.profile.h,
    portrait:!across,
  });
}

slice.oninput = () => {
  const axis = transverse ? 'z' : 'x';
  const index = transverse ? 2 : 0;
  const delta = slice.valueAsNumber - fit.at[index];
  fit.at[index] = slice.valueAsNumber;
  camera.position[axis] += delta;
  orbit.target[axis] += delta;
  movePlane();
  draw();
};
for (const b of document.querySelectorAll('[data-axis]')) b.onclick = () => setPlane(b.dataset.axis === 'transverse');
for (const b of document.querySelectorAll('[data-zone]')) b.onclick = () => setPlane(true,stations[b.dataset.zone]);

// Exploded inspection only. Displace each lander along its docking axis.
// Live releases in the Mars simulator are independent of this preview.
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
  lights.visible = !enabled && !workLight.visible;
  if (!enabled) {
    for (const [part,surface] of surfaces) {
      surface.lines.visible = false;
      part.material = surface.original;
    }
    return;
  }
  for (const root of [ship, decks]) root?.traverseVisible(part => {
    if (!part.isMesh || part === lights) return;
    if (!surfaces.has(part)) {
      const geo = part.geometry;
      if (!outlines.has(geo)) outlines.set(geo,new T.WireframeGeometry(geo));
      const lines = new T.LineSegments(outlines.get(geo),ink);
      lines.raycast = () => {};
      part.add(lines);
      surfaces.set(part,{lines, original:part.material});
    }
    const surface = surfaces.get(part);
    surface.lines.visible = true;
    part.material = paper;
  });
}
wireframe.onclick = () => {
  wireframe.ariaPressed = String(wireframe.ariaPressed !== 'true');
  showStructure();
  draw();
};

const deckPanel = $('#deck-controls');
const systemPanel = $('#system-controls');
const buttons = document.querySelectorAll('[data-view]');
const names = new Set(Array.from(buttons, button => button.dataset.view));
const context = {ship, assembly, aim, draw, canvas, camera, renderer,
  baseMaterial:mesh => surfaces.get(mesh)?.original ?? mesh.material};

function select() {
  // Gallery links include the state pictured in the still.
  const [hash, detail] = location.hash.slice(1).split('/');
  const name = names.has(hash) ? hash : 'overview';
  for (const b of buttons) b.ariaPressed = String(name === b.dataset.view);
  $('#views [aria-pressed=true]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  $('#exterior').ariaPressed = String(Object.hasOwn(exteriorViews, name));
  active?.hide();
  active = undefined;
  const cut = name === 'section', reactor = name === 'reactor';
  const tour = name === 'stack' || name === 'plan';
  const equipment = name === 'propulsion' || name === 'pdc';
  const interior = cut || reactor || tour;
  $('#tools').hidden = !cut;
  deckPanel.hidden = !tour;
  systemPanel.hidden = !equipment;
  deploy.hidden = name !== 'bay' || !dropships.length;
  separate(name === 'bay' && detail === 'separated',false);
  $('.meta').hidden = !['overview','profile','night'].includes(name);
  lighting(interior,name === 'night');
  renderer.clippingPlanes = [];
  if (interior && !decks) {
    decks = makeDecks();
    decks.add(createReactor());
    assembly.add(decks);
  }
  ship.visible = !tour;
  if (decks) decks.visible = interior;
  if (name === 'overview' && detail === 'wireframe') wireframe.ariaPressed = 'true';
  showStructure();
  if (tour) {
    deckTour ??= createDeckTour({...context, decks, controls:deckPanel});
    active = deckTour;
  } else if (equipment) {
    systems ??= createSystems({...context, controls:systemPanel});
    active = systems;
  }
  if (reactor) renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0), .01)];
  if (active) active.show(name,detail);
  else if (cut) setPlane(Object.hasOwn(stations,detail),stations[detail]);
  else aim(exteriorViews[name]);
}

function navigate(name) {
  if (location.hash === '#' + name) select();
  else location.hash = name;
}

for (const b of buttons) b.onclick = () => navigate(b.dataset.view);
$('#exterior').onclick = () => navigate('overview');
for (const nav of document.querySelectorAll('nav')) nav.onkeydown = e => {
  const row = [...nav.querySelectorAll('button')];
  const i = row.indexOf(e.target);
  const key = {ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:row.length-1};
  if (!Object.hasOwn(key,e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const next = row[(key[e.key]+row.length)%row.length];
  next.focus();
  next.click();
};
$('#reset').onclick = () => $('#tools').hidden ? select() : setPlane(transverse);
canvas.onkeydown = e => { if (e.key === 'Escape') $('#reset').click(); };
window.addEventListener('hashchange',select);

let start;
canvas.addEventListener('pointerdown', e => { start = [e.clientX,e.clientY]; });
canvas.addEventListener('pointercancel', () => { start = undefined; });
canvas.addEventListener('pointerup', e => {
  if (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1]) > 4) return;
  const rect = canvas.getBoundingClientRect();
  const pt = new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  const ray = new T.Raycaster();
  ray.setFromCamera(pt,camera);
  // Raycaster also visits hidden children. Inspect only parts actually drawn.
  const parts = [];
  for (const root of [ship, decks]) root?.traverseVisible(part => {
    if (part.isMesh && part !== lights) parts.push(part);
  });
  const hit = ray.intersectObjects(parts,false).find(({ point }) =>
    renderer.clippingPlanes.every(p => p.distanceToPoint(point) >= 0));
  active?.pick?.(hit);
  label.value = hit?.object.parent.name ?? '';
});
orbit.addEventListener('change',draw);
select();
new ResizeObserver(() => portrait() === upright ? frame() : aim(fit)).observe(canvas);
