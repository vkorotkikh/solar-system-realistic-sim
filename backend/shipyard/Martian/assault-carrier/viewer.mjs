import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceTextures } from '../battlecruiser-heavy-v3/armour.mjs';
import { makeScirocco, makeDecks } from './model.mjs';
import { exteriorViews } from './exterior.mjs';
import { hullScale, hullView } from './scale.mjs';
import { chariotViews, dockedCabins, boatView, landingView, airframeView, skiffPlanView, mountView, cabinView, kitView, squadView } from './chariot.mjs';
import { shipMarkup } from './shipMarkup.mjs';
import { sectionLabels } from './sectionLabels.mjs';
import { banks, bankLitres } from './freshwater.mjs';
import { carrierDecks, commandDeck, createDeckTour } from './deckTour.mjs';
import { createReactor, createSystems } from './systems.mjs';
import { createDamagePanel } from './damagePanel.mjs';
import { addNavigationLights } from './lights.mjs';
import { bay } from './boardingBay.mjs';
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
const skiffPDC = $('#skiff-pdc');
const review = $('#reviewTools');
const annotations = sectionLabels($('#annotations'), assembly, review);
annotations.bind(() => annotations.update(camera,canvas));
const markup = shipMarkup({canvas, toolbar:$('#markup'), redraw:draw, drawLabels:annotations.drawLabels});
const overhead = id => {
  const deck = carrierDecks[id-1];
  return deck.stationM + deck.height - .5;
};
// Cut above the flight watch displays and below the overhead warning lights.
const stations = {tanks:Math.round(70*hullScale), recon:overhead(13), troops:overhead(11),
  bridge:commandDeck.stationM + 4.5, crew:overhead(3), flight:commandDeck.stationM+5.5,
  filters:overhead(8), prep:overhead(13)-.5};
// Stations are metres from the stern, including the deck datum. Keep
// each inspection cut on the half-metre slider grid.
const inspections = new Map();
const inspect = $('#inspect');
const inspectionCuts = {
  buffers: [32, 'Nacelle buffers', 'Each drive case carries one CO₂ buffer. Together they hold one seventh of the propellant.', 0, 0, 84, 84],
  cooling: [99.5, 'Keel cooling', 'Four divided bays carry heat exchangers on either side of the center aisle. The outboard pipes follow the keel.', 0, -22.5, 60, 14],
  cables: [136, 'Dorsal cable gallery', 'The 95.4 m gallery carries two protected cable runs from the drive section to the light magazines.', 0, 30.5, 25, 15],
  ready1: [128, 'Chariot 01 transfer', 'The tube from D17 meets the aft craft between two ready rooms.', 0, -20.25, 40, 15],
  ready3: [160, 'Chariot 03 transfer', 'The passage from D09 slopes to the forward lander, just aft of the training bay.', 0, -20.25, 40, 15],
  ready: [144, 'Chariot ready rooms', 'Two six-person kit rooms open onto the transfer sleeve for Chariot 02. Stairs meet the boarding sill.', 0, -20.25, 40, 15],
  flanks: [147, 'Flank galleries', 'Outboard liners shield inspection passages, filter stores and cable runs on both sides of the pressure hull.', 0, 0, 82, 35],
  air: [154.5, 'Air distribution', 'Protected supply and return ducts run above the occupied decks. Cross walls separate the ventilation bays.', 0, 18.5, 35, 9],
  spine: [188, 'Spine magazine', 'Two armored sections carry 48 light rounds. A protected hoist feeds the staging racks above the main launchers.', 0, 29.7, 15, 11],
  repairs: [197.5, 'Damage control', 'Twelve patch skids and 24 telescoping shores sit between the training bay and the forward workshop.', 0, -20, 48, 15],
  stores: [210.5, 'Forward replenishment', 'Forty-eight cargo cases ride below the magazines. A rail hoist serves the workshop and inspection drones.', 0, -20, 50, 15],
  ammo: [215, 'Reload magazines', 'Three racks hold 60 main reloads. Ten smaller rounds wait above the breeches, separate from the spine reserve.', 0, 2, 60, 39],
  tubes: [236.5, 'Bow launchers', 'Each octagonal cover serves four main rounds. The five smaller launchers each carry one light round.', 0, 14.5, 48, 17],
};
const litres = count => (Math.round(count*bankLitres/1000)*1000).toLocaleString('en-US');
for (const [i,{side,stationM}] of banks.entries()) {
  inspectionCuts['water'+(i+1)] = [stationM, 'Fresh water · W0'+(i+1),
    (side<0?'Port':'Starboard')+' · '+stationM+' m from stern · Four cylinders hold about '+litres(1)+' L. Each bank has its own shutoff.',
    side*9.2,29.5,15,11];
}
for (const [key,[station,title,note,x,y,w,h]] of Object.entries(inspectionCuts)) {
  const route = 'section/'+key;
  stations[key] = station;
  inspections.set(station,{route,title,note,view:{dir:[-.045,.065,1],at:[x,y,station-1],w,h}});
  inspect.add(new Option(title,route));
}
inspect.onchange = () => { if (inspect.value) navigate(inspect.value); };
const plane = new T.Plane();
const back = new T.Plane(new T.Vector3(0,0,1));
const dropships = ship.children.filter(part => part.name.startsWith('Dropship '));
const dockedY = dropships[0]?.position.y;
$('#chariot-size').textContent = 'Chariot  /  ' + layout.dropshipLengthM + ' × ' + layout.dropshipWidthM + ' m';
const manifest = $('#manifest');
manifest.textContent = [layout.lengthM + ' m', layout.crew + ' crew',
  layout.marines + ' Marines incl. ' + layout.forceRecon + ' Recon',
  layout.dryMassT.toLocaleString('en-US') + ' t dry'].join('  ·  ');
const pressure = new T.Group();
pressure.position.z = layout.deckOffsetM;
assembly.add(pressure);
let decks, deckTour, systems, damage, active, fit, cabins, boat;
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
    camera.fov = fit === kitView ? T.MathUtils.radToDeg(2*Math.atan(Math.max(.543,.785/camera.aspect)))
      : fit === cabinView ? Math.min(88,Math.max(57,66/camera.aspect)) : T.MathUtils.radToDeg(2*Math.atan(Math.max(.258, .42/camera.aspect)));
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
  renderer.clippingPlanes = transverse ? [plane,back] : [plane];
  const reading = transverse ? m + ' m from stern'
    : m ? Math.abs(m) + ' m ' + (m < 0 ? 'port' : 'starboard') : 'Centerline';
  $('#offset').textContent = reading;
  $('#location').textContent = transverse && floor ? floor.id+' · '+floor.name : 'Cutaway';
  $('#note').textContent = transverse && floor ? floor.note : transverse || m
    ? 'Move the section plane to inspect the hull.'
    : 'Choose a label or use Systems to inspect a compartment.';
  const focus = transverse && inspections.get(m);
  inspect.value = focus ? focus.route : '';
  if (transverse) {
    const info = focus ? [focus.title,focus.note]
      : m === stations.tanks ? ['Propellant and fuel','Four blue tanks hold six sevenths of the CO₂. The balance rides in the nacelles. Orange bands identify reactor fuel.']
      : m === stations.filters ? ['D08 · Air treatment','Two primary banks feed the risers. Twelve other decks have local air filters and water reserves.']
      : m === stations.prep ? ['D13 · Marine prep','Twelve kits and four Goliath service frames flank the boarding tube to Chariot 02. The lift connects to Chariot 03 on D09 and Chariot 01 on D17.']
      : m === stations.flight ? ['D09 · Flight control','The pilot, navigator and flight director sit beside the armored command capsule. D01 holds remote sensors and electronics.']
      : null;
    if (info) {
      $('#location').textContent = info[0];
      $('#note').textContent = info[1];
    }
  }
  const zone = Object.keys(stations).find(key => stations[key]===m);
  annotations.select(!transverse ? m===0 ? 'section' : null
    : zone ? 'section/'+zone : floor ? 'plan/'+floor.id : null);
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
  markup.reset();
  const previous = fit;
  fit = preset;
  label.value = '';
  $('#location').textContent = fit.title;
  $('#note').textContent = fit.note;
  if (fit.labels) annotations.select(fit.labels);
  framing = true;
  if (preserve && previous && upright === portrait()) {
    // Moving to the next deck keeps the viewer's orbit, pan and zoom.
    const delta = new T.Vector3(...fit.at).sub(new T.Vector3(...previous.at)).applyQuaternion(assembly.quaternion);
    orbit.target.add(delta);
    camera.position.add(delta);
  } else {
    upright = portrait();
    assembly.rotation.set((upright || fit.bowUp) ? -Math.PI/2 : 0, 0, fit.water ? Math.PI/2 : 0);
    renderer.shadowMap.needsUpdate = true;
    orbit.target.set(...fit.at).applyQuaternion(assembly.quaternion);
    camera.position.set(...fit.dir).applyQuaternion(assembly.quaternion).setLength(camera.isPerspectiveCamera ? Math.hypot(...fit.dir) : 550).add(orbit.target);
    camera.zoom = 1;
  }
  orbit.update();
  framing = false;
  frame();
}

function waterOverview() {
  transverse = false;
  for (const b of document.querySelectorAll('[data-axis],[data-zone]')) b.ariaPressed = 'false';
  $('#waterButton').ariaPressed = 'true';
  $('#tools .station').hidden = true;
  inspect.value = 'section/water';
  // In this dorsal view the gallery's vertical axis points along world −X.
  renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0),33.45), new T.Plane(new T.Vector3(-1,0,0),-24.9)];
  aim({dir:[0,1,0],at:[0,29.5,143.5],w:74,h:38,water:true,labels:'section/water',
    title:'Fresh water · Four reserves',
    note:'16 cylinders · About '+litres(banks.length)+' L total. Select a bank to inspect its valves and connection to the drinking water main.'});
}
$('#waterButton').onclick = () => navigate('section/water');

function setPlane(across, metres = across ? stations.troops : 0) {
  $('#waterButton').ariaPressed = 'false';
  $('#tools .station').hidden = false;
  transverse = across;
  for (const b of document.querySelectorAll('[data-axis]')) {
    b.setAttribute('aria-pressed', String((b.dataset.axis === 'transverse') === across));
  }
  slice.min = across ? 1 : -51;
  slice.max = across ? layout.lengthM : 51;
  slice.value = metres;
  slice.setAttribute('aria-label', across ? 'Distance from stern' : 'Offset from centerline');
  movePlane();
  const m = slice.valueAsNumber;
  const focus = inspections.get(m);
  const view = !across
    ? {dir:[-1,0,0], at:[m,-4,layout.lengthM/2], w:295, h:131, portrait:true}
    : focus ? {...focus.view,at:[...focus.view.at]}
    : m === stations.flight ? {dir:[.09,-.16,1],at:[-7.8,6.15,m-3],w:27,h:16.5}
    : m === stations.prep ? {dir:[.07,.54,1],at:[0,-7.1,m-2],w:32,h:17}
    : m === stations.filters ? {dir:[.16,-.61,1],at:[0,10,m-2],w:36,h:15}
    : m === stations.bridge
      ? {dir:[-.18,-.42,1], at:[0,7,m], w:13, h:14}
      : {dir:[-.08,.1,1], at:[0,-3,m], w:112, h:112};
  aim({...view, title:$('#location').textContent, note:$('#note').textContent});
}

slice.oninput = () => {
  markup.reset();
  const axis = transverse ? 'z' : 'x';
  const index = transverse ? 2 : 0;
  const delta = slice.valueAsNumber - fit.at[index];
  fit.at[index] = slice.valueAsNumber;
  camera.position[axis] += delta;
  orbit.target[axis] += delta;
  movePlane();
  draw();
};
// Switching presets inside the cutaway keeps the loaded scene and camera controls.
function choosePlane(zone) {
  history.replaceState(history.state,'',zone ? '#section/'+zone : '#section');
  setPlane(Boolean(zone),stations[zone]);
}
for (const b of document.querySelectorAll('[data-axis]')) b.onclick = () => choosePlane(b.dataset.axis === 'transverse' ? 'troops' : '');
for (const b of document.querySelectorAll('[data-zone]')) b.onclick = () => choosePlane(b.dataset.zone);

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

let extension = 0, raised = false, liftAnimation;
function movePDC(open, animate) {
  cancelAnimationFrame(liftAnimation);
  raised = open;
  skiffPDC.textContent = open ? 'Stow PDC' : 'Deploy PDC';
  const from = extension, target = Number(open), start = performance.now();
  const duration = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 1800*Math.abs(target-from) : 0;
  function step(now) {
    const t = duration ? T.MathUtils.clamp((now-start)/duration,0,1) : 1;
    extension = T.MathUtils.lerp(from,target,t);
    boat.movePDC(extension);
    renderer.shadowMap.needsUpdate = true;
    if (animate) draw();
    skiffPDC.setAttribute('aria-busy',String(t<1));
    if (t<1) liftAnimation = requestAnimationFrame(step);
  }
  step(start);
}
skiffPDC.onclick = () => movePDC(!raised,true);

// A light, opaque surface hides the far side of each triangle mesh. Build
// the line buffers on demand and reuse them across identical drives and boats.
const wireframe = $('#wireframe');
const paper = new T.MeshLambertMaterial({ color:0xbac7cf, polygonOffset:true,
  polygonOffsetFactor:1, polygonOffsetUnits:1, side:T.DoubleSide });
const ink = new T.LineBasicMaterial({ color:0x111827, transparent:true, opacity:.56, depthWrite:false });
const outlines = new Map();
const surfaces = new Map();
// A fracture swaps a mesh's triangle buffer and compacts its index on
// subsequent hits. Rebuild only the outlines whose triangles changed.
function outline(geo) {
  let cache = outlines.get(geo);
  if (!cache) {
    cache = {};
    outlines.set(geo,cache);
    geo.addEventListener('dispose', () => {
      cache.edges.dispose();
      outlines.delete(geo);
    });
  }
  const version = geo.index?.version ?? -1;
  if (cache.version !== version) {
    cache.edges?.dispose();
    cache.edges = new T.WireframeGeometry(geo);
    cache.version = version;
  }
  return cache.edges;
}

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
    const edges = outline(part.geometry);
    if (!surfaces.has(part)) {
      const lines = new T.LineSegments(edges,ink);
      lines.raycast = () => {};
      part.add(lines);
      surfaces.set(part,{lines, original:part.material});
    }
    const surface = surfaces.get(part);
    surface.lines.geometry = edges;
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
const damagePanel = $('#damage-controls');
const damageSection = $('#damage-section');
damageSection.onchange = select;
const buttons = document.querySelectorAll('[data-view]');
const names = new Set(Array.from(buttons, button => button.dataset.view));
const context = {ship, assembly, aim, draw, canvas, camera, renderer,
  baseMaterial:mesh => surfaces.get(mesh)?.original ?? mesh.material};

function updateHull(parts) {
  // The cutaway adds a separate cabin to each docked Chariot. Remove it
  // with the airframe, then restore it on repair or leaving the drill.
  cabins?.children.forEach((cabin,i) => {
    cabin.visible = parts?.get('dropship'+(i+1))?.health !== 0;
  });
  renderer.shadowMap.needsUpdate = true;
  if (parts && wireframe.ariaPressed === 'true') showStructure();
}

function select(event) {
  // Gallery links include the state pictured in the still.
  const [hash, detail] = location.hash.slice(1).split('/');
  const name = names.has(hash) ? hash : 'overview';
  for (const b of buttons) b.ariaPressed = String(name === b.dataset.view);
  $('#views [aria-pressed=true]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  $('#exterior').ariaPressed = String(Object.hasOwn(exteriorViews, name));
  active?.hide();
  active = undefined;
  const cut = name === 'section', reactor = name === 'reactor';
  const exposed = name === 'damage' && damageSection.checked;
  const tour = name === 'stack' || name === 'plan';
  const equipment = name === 'propulsion' || name === 'pdc';
  const trainer = name==='trainer', inHull = trainer && detail==='hull';
  const interior = cut || exposed || reactor || tour || trainer;
  const inside = name === 'cabin' || name === 'kit';
  const landing = name === 'landing' || name === 'squad' || inside;
  const skiffView = {airframe:airframeView, boat:boatView, cabin:cabinView, kit:kitView, squad:squadView, landing:landingView,
    'skiff-plan':skiffPlanView, 'skiff-mount':mountView}[name];
  const isolated = !!skiffView;
  cancelAnimationFrame(liftAnimation);
  $('#climb').hidden = !inside;
  skiffPDC.hidden = !isolated || inside;
  $('#boat-controls').hidden = !isolated && name !== 'bay';
  $('#bay-return').ariaPressed = String(name === 'bay');
  markup.reset();
  review.hidden = !(cut || tour || trainer || reactor || isolated);
  annotations.select(null);
  camera = landing ? groundCamera : planCamera;
  orbit.object = camera;
  orbit.minDistance = inside ? .04 : landing ? 2.5 : 12;
  orbit.maxDistance = inside ? .04 : landing ? 85 : 650;
  orbit.rotateSpeed = inside ? -.35 : 1;
  orbit.enableZoom = !inside;
  orbit.maxPolarAngle = landing && !inside ? Math.PI/2 + .09 : Math.PI;
  orbit.enablePan = !landing;
  orbit.zoomToCursor = !landing;
  assembly.visible = ambient.visible = !isolated;
  if (isolated) {
    if (!boat) {
      boat = chariotViews(finish);
      scene.add(boat.root);
    }
    boat.show(landing,inside,name === 'boat');
    movePDC(skiffView !== skiffPlanView && detail !== 'stowed',false);
  }
  if (boat) boat.root.visible = boat.craft.visible = isolated;
  $('#tools').hidden = !cut;
  $('#trainer-controls').hidden = !trainer;
  $('#trainer-compare').textContent = inHull ? 'Isolate bay' : 'Show in hull';
  $('#trainer-compare').onclick = () => navigate(inHull ? 'trainer' : 'trainer/hull');
  deckPanel.hidden = !tour;
  systemPanel.hidden = !equipment;
  damagePanel.hidden = name !== 'damage';
  deploy.hidden = name !== 'bay' || !dropships.length;
  separate(name === 'bay' && detail === 'separated',false);
  $('.meta').hidden = !['overview','profile','night'].includes(name);
  for (const [paint,originalSide] of hullPaint) {
    const side = cut || exposed || reactor || inHull ? T.DoubleSide : originalSide;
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
      if (/^(Crew quarters|Marine quarters|Chariot ready rooms)/.test(section.name)) {
        section.traverse(part => { if (part.isMesh) part.material.clippingPlanes = reveal; });
      }
    }
    pressure.add(decks);
  }
  if ((cut || exposed) && !cabins) {
    cabins = dockedCabins(dropships);
    assembly.add(cabins);
  }
  if (cabins) cabins.visible = cut || exposed;
  ship.visible = !tour && !isolated && (!trainer || inHull);
  if (trainer) {
    const others = inHull ? [] : decks.children.filter(g=>g.visible && g.name!=='Mosquito boarding trainer');
    for (const group of others) group.visible = false;
    // Turn the thrust axis upright and cut through the pod aisle. Leave
    // the positive-Y half of the compartment behind the inspection plane.
    renderer.clippingPlanes = [new T.Plane(new T.Vector3(0,0,-1),.45-bay.offsetY)];
    active = {hide() { for (const group of others) group.visible = true; }};
  }
  if (decks) decks.visible = interior;
  if (name === 'overview' && detail === 'wireframe') wireframe.ariaPressed = 'true';
  showStructure();
  if (name === 'damage') {
    // Cut the armor and cabins at the keel. The hit-test copies keep
    // both sides, so exposing a deck never changes the simulated shot.
    if (exposed) {
      renderer.localClippingEnabled = true;
      renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0),.001)];
    }
    damage ??= createDamagePanel({...context, controls:damagePanel, updateHull});
    active = damage;
    damage.show(event?.target === damageSection);
    return;
  } else if (tour) {
    deckTour ??= createDeckTour({...context, assembly:pressure, decks, showStructure, controls:deckPanel});
    active = deckTour;
  } else if (equipment) {
    systems ??= createSystems({...context, controls:systemPanel});
    active = systems;
  }
  if (reactor) renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0), .01)];
  if (trainer) {
    const station = layout.deckOffsetM + bay.station;
    aim({bowUp:true,dir:inHull ? [.32,-1,.21] : [.17,-1,.165],
      at:[0,bay.offsetY,station+2*bay.pitch],w:inHull?92:48,h:inHull?69:22,
      title:'Boarding trainer  /  '+station+'–'+(station+4*bay.pitch)+' m',
      note:'The gangway leads to Mosquito 01. Three target decks stand over the service pit.'});
  } else if (active) active.show(name,detail);
  else if (cut && detail==='water') waterOverview();
  else if (cut) setPlane(Object.hasOwn(stations,detail),stations[detail]);
  else if (isolated) {
    if (name === 'boat') renderer.clippingPlanes = [new T.Plane(new T.Vector3(1,0,0),.001)];
    aim(skiffView);
  } else aim(hullView(exteriorViews[name]));
  if (trainer || reactor || name === 'boat') {
    annotations.select(inHull ? 'trainer/hull' : name);
    annotations.update(camera,canvas);
  }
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
$('#reset').onclick = () => select();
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
  if (active?.shoot) {
    if (e.isPrimary && e.button === 0) active.shoot(ray.ray);
    return;
  }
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
orbit.addEventListener('change',() => { markup.reset(); draw(); });
select();
new ResizeObserver(() => portrait() === upright ? frame() : aim(fit)).observe(canvas);
