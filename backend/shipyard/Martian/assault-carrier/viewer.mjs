import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { makeScirocco, makeDecks } from './model.mjs';
import { exteriorViews } from './exterior.mjs';
import { hullScale, hullView } from './scale.mjs';
import { chariotViews, dockedCabins, boatView, landingView } from './chariot.mjs';
import { sectionLabels } from './sectionLabels.mjs';
import { carrierDecks, createDeckTour } from './deckTour.mjs';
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
function finish(part) {
  if (!part.isMesh) return;
  if (part.geometry.hasAttribute('uv')) {
    const base = part.material;
    if (!plating.has(base)) plating.set(base, Object.assign(base.clone(), maps));
    part.material = plating.get(base);
  }
  part.castShadow = part.receiveShadow = true;
}
ship.traverse(finish);
// Show the back of the retained armor in sections, without changing the
// material shared with the closed preview and exported flight assets.
const hullPaint = new Map();
ship.traverse(part => { if (part.isMesh) hullPaint.set(part.material,part.material.side); });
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
Object.assign(key.shadow.camera, {left:-163, right:163, top:163, bottom:-163, far:750, near:120});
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

const planCamera = new T.OrthographicCamera(-1,1,1,-1,.1,1600);
const groundCamera = new T.PerspectiveCamera(29,1,.1,500);
let camera = planCamera;
// A moving work light illuminates rooms exposed by the inspection plane.
const workLight = new T.DirectionalLight(0xecf6ff, .65);
workLight.position.z = 1;
camera.add(workLight, workLight.target);
scene.add(camera);
const orbit = new OrbitControls(camera, canvas);
orbit.minDistance = 12;
orbit.maxDistance = 650;
orbit.minZoom = .45;
orbit.maxZoom = 32;
orbit.zoomToCursor = true;
const label = $('#part');
const scale = $('#scale');
const slice = $('#slice');
const deploy = $('#deploy');
const annotations = sectionLabels($('#annotations'));
const overhead = id => {
  const deck = carrierDecks[id-1];
  return deck.stationM + deck.height - .5;
};
const stations = {tanks:Math.round(70*hullScale), recon:overhead(13), troops:overhead(11),
  crew:overhead(3), bridge:overhead(2), flight:overhead(1)};
const plane = new T.Plane();
const back = new T.Plane(new T.Vector3(0,0,1));
const dropships = ship.children.filter(part => part.name.startsWith('Dropship '));
const dockedY = dropships[0]?.position.y;
const manifest = $('#manifest');
manifest.textContent = [layout.lengthM + ' m', layout.crew + ' crew',
  layout.marines + ' Marines + ' + layout.forceRecon + ' Force Recon',
  layout.dryMassT.toLocaleString('en-US') + ' t dry'].join('  ·  ');
const pressure = new T.Group();
pressure.position.z = layout.deckOffsetM;
assembly.add(pressure);
let decks, deckTour, systems, active, fit, cabins, boat;
let transverse = false, upright = false, framing = false;
let separated = false, travel = 0, animation;

function draw() {
  if (!canvas.clientWidth || !canvas.clientHeight || framing) return;
  scale.hidden = camera.isPerspectiveCamera;
  if (!scale.hidden) {
    const px = canvas.clientWidth * camera.zoom / (camera.right - camera.left);
    const span = Math.min(130, canvas.clientWidth/4) / px;
    const unit = 10 ** Math.floor(Math.log10(span));
    const metres = unit * (span >= 5*unit ? 5 : span >= 2*unit ? 2 : 1);
    scale.textContent = +metres.toPrecision(3) + ' m';
    scale.style.width = metres*px + 'px';
  }
  active?.update?.();
  renderer.render(scene,camera);
  annotations.update(camera,canvas);
}

function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w*dpr) || canvas.height !== Math.floor(h*dpr)) renderer.setSize(w,h,false);
  if (camera.isPerspectiveCamera) {
    camera.aspect = w/h;
    camera.fov = T.MathUtils.radToDeg(2*Math.atan(Math.max(.258, .42/camera.aspect)));
    camera.updateProjectionMatrix();
    draw();
    return;
  }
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
  const floor = carrierDecks.find(deck => deck.stationM < m && deck.stationM + deck.height >= m);
  // Retain the boarding locks and cradles behind the exposed deck.
  back.constant = 23.001 - m;
  renderer.localClippingEnabled = !transverse && m === 0;
  annotations.select(!transverse && m === 0 ? 'section' : null);
  renderer.clippingPlanes = transverse ? [plane,back] : [plane];
  const reading = transverse ? m + ' m from stern'
    : m ? Math.abs(m) + ' m ' + (m < 0 ? 'port' : 'starboard') : 'Centerline';
  $('#offset').textContent = reading;
  $('#location').textContent = transverse && floor ? floor.id+' · '+floor.name : 'Cutaway';
  $('#note').textContent = transverse && floor ? floor.note : transverse || m
    ? 'Move the section plane to inspect the hull.'
    : 'Cabins opened for inspection. Select a label to explore the reconstructed decks.';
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
    camera.position.set(...fit.dir).applyQuaternion(assembly.quaternion).setLength(camera.isPerspectiveCamera ? Math.hypot(...fit.dir) : 550).add(orbit.target);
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
  slice.min = across ? 1 : -48;
  slice.max = across ? layout.lengthM : 48;
  slice.value = metres;
  slice.setAttribute('aria-label', across ? 'Distance from stern' : 'Offset from centerline');
  movePlane();
  const m = slice.valueAsNumber;
  aim({
    title:$('#location').textContent, note:$('#note').textContent,
    dir:across ? [-.08,.1,1] : [-1,0,0],
    at:across ? [0,-3,m] : [m,-4,layout.lengthM/2],
    w:across ? 112 : 295, h:across ? 112 : 131,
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
  for (const root of [ship, decks, cabins, boat?.craft]) root?.traverseVisible(part => {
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
  const landing = name === 'landing', isolated = landing || name === 'boat';
  $('#boat-controls').hidden = !isolated && name !== 'bay';
  $('#bay-return').ariaPressed = String(name === 'bay');
  annotations.select(name === 'boat' ? 'boat' : null);
  camera = landing ? groundCamera : planCamera;
  orbit.object = camera;
  orbit.maxDistance = landing ? 85 : 650;
  orbit.maxPolarAngle = landing ? Math.PI/2 + .09 : Math.PI;
  orbit.enablePan = !landing;
  orbit.zoomToCursor = !landing;
  assembly.visible = ambient.visible = !isolated;
  if (isolated) {
    if (!boat) {
      boat = chariotViews(finish);
      scene.add(boat.root);
    }
    boat.show(landing);
  }
  if (boat) boat.root.visible = boat.craft.visible = isolated;
  $('#tools').hidden = !cut;
  deckPanel.hidden = !tour;
  systemPanel.hidden = !equipment;
  deploy.hidden = name !== 'bay' || !dropships.length;
  separate(name === 'bay' && detail === 'separated',false);
  $('.meta').hidden = !['overview','profile','night'].includes(name);
  for (const [paint,originalSide] of hullPaint) {
    const side = cut || reactor ? T.DoubleSide : originalSide;
    if (paint.side !== side) {
      paint.side = side;
      paint.needsUpdate = true;
    }
  }
  lighting(interior || name === 'boat',name === 'night');
  workLight.visible = interior;
  renderer.localClippingEnabled = false;
  renderer.clippingPlanes = [];
  if (interior && !decks) {
    decks = makeDecks();
    const core = createReactor();
    core.scale.setScalar(hullScale);
    core.position.z = core.position.z*hullScale - layout.deckOffsetM;
    decks.add(core);
    // Open the first cabin of each row in the annotated section. The
    // slider gives a literal slice through the walls at all other offsets.
    const reveal = [new T.Plane(new T.Vector3(1,0,0),-5.45)];
    for (const section of decks.children) {
      if (/^(Crew quarters|Marine quarters)/.test(section.name)) {
        section.traverse(part => { if (part.isMesh) part.material.clippingPlanes = reveal; });
      }
    }
    pressure.add(decks);
  }
  if (cut && !cabins) {
    cabins = dockedCabins(dropships);
    assembly.add(cabins);
  }
  if (cabins) cabins.visible = cut;
  ship.visible = !tour && !isolated;
  if (decks) decks.visible = interior;
  if (name === 'overview' && detail === 'wireframe') wireframe.ariaPressed = 'true';
  showStructure();
  if (tour) {
    deckTour ??= createDeckTour({...context, assembly:pressure, decks, showStructure, controls:deckPanel});
    active = deckTour;
  } else if (equipment) {
    systems ??= createSystems({...context, controls:systemPanel});
    active = systems;
  }
  if (reactor) renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0), .01)];
  if (active) active.show(name,detail);
  else if (cut) setPlane(Object.hasOwn(stations,detail),stations[detail]);
  else if (isolated) {
    if (!landing) renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0),.001)];
    aim(landing ? landingView : boatView);
  } else aim(hullView(exteriorViews[name]));
}

function navigate(name) {
  if (location.hash === '#' + name) select();
  else location.hash = name;
}

for (const b of buttons) b.onclick = () => navigate(b.dataset.view);
$('#bay-return').onclick = () => navigate('bay');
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
  for (const root of [ship, decks, cabins, boat?.craft]) root?.traverseVisible(part => {
    if (part.isMesh && part !== lights) parts.push(part);
  });
  const hit = ray.intersectObjects(parts,false).find(({ point,object }) =>
    renderer.clippingPlanes.every(p => p.distanceToPoint(point) >= 0) &&
    !(renderer.localClippingEnabled && object.material.clippingPlanes?.some(p => p.distanceToPoint(point) < 0)));
  active?.pick?.(hit);
  label.value = hit?.object.parent.name ?? '';
});
orbit.addEventListener('change',draw);
select();
new ResizeObserver(() => portrait() === upright ? frame() : aim(fit)).observe(canvas);
