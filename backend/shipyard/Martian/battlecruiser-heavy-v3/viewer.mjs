import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { pdcView } from './pdcView.mjs';
import { starField } from './stars.mjs';
import { forwardPart, mountLayout } from './layout.mjs';
import { makeHull } from './model.mjs';
import { hyperionTextures } from './armour.mjs';
import { attachHullLights } from '../../../../src/frontend/features/flight/hullLights.ts';
import { createDriveGlare } from '../../../../src/frontend/features/flight/driveGlare.ts';
import { rigBrakes } from '../../../../src/frontend/features/flight/brakingRig.ts';
import { kiteAspect } from '../../../../src/frontend/features/flight/interior/kiteAspect.ts';
import { createKiteMarkup } from '../../../../src/frontend/features/flight/interior/kiteMarkup.ts';
import { brakes, corvette } from './flight.json';
import { bayPreview } from './bayPreview.mjs';

const data = window.shipData;
const $ = id => document.getElementById(id);
const nightButton = $('night');
$('length').textContent = data.length + ' M';
$('levels').textContent = data.hangar.levels + ' levels · ' + data.hangar.heightM + ' m high';
$('aperture').textContent = data.hangar.openingWidthM + ' × ' + data.hangar.openingHeightM + ' m';
const canvas = document.querySelector('canvas');
const markup = createKiteMarkup($('viewport'), canvas);
const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
// The Starship inspector can change resolution without resetting the camera.
if (window.parent !== window) window.shipViewer = { renderer, render };
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene();
const stars = starField();
scene.add(stars);
const perspective = new T.PerspectiveCamera(30, 1, .25, 5000);
let camera = perspective;
const controls = new OrbitControls(camera, canvas);
controls.minDistance = 4;
controls.maxDistance = 3000;
controls.zoomToCursor = true;
const ship = makeHull(data, hyperionTextures());
const frame = new T.Group();
scene.add(frame);
frame.add(ship);

const env = new RoomEnvironment();
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(env, .04).texture;
env.dispose();
pmrem.dispose();
const sky = new T.HemisphereLight(0xc1d7ff, 0x897562, .43);
const sun = new T.DirectionalLight(0xfff0da, 3.15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.normalBias = .1;
sun.shadow.bias = -.000065;
Object.assign(sun.shadow.camera, {left:-290,right:290,top:290,bottom:-290,near:100,far:1200});
sun.shadow.camera.updateProjectionMatrix();
const rim = new T.DirectionalLight(0xc6dcff, 2.65);
rim.position.set(1,.3,-1.2);
const bounce = new T.DirectionalLight(0xdce6ff);
bounce.position.set(.8,-.8,.31);
scene.add(sun, sky, rim, bounce);

const meshes = [];
const deckViews = ['stack','plan','command','cic'];
const stackCut = [new T.Plane(new T.Vector3(0,0,-1),0)];
const floorCut = [
  new T.Plane(new T.Vector3(0,1,0),0),
  new T.Plane(new T.Vector3(0,-1,0),data.pitch)
];
const pressureParts = new Set(['shell','ends']);
const isPressurePart = key => pressureParts.has(key) || key.startsWith('citadel-');
// The reactor camera centres the vessel in a ventral elevation. World X
// points toward the bow and +Z toward the eye. Cut only the machinery bay,
// retaining the four nacelles and the adjacent hangar as landmarks.
const depth = new T.Plane(new T.Vector3(0,0,-1),32);
const reactorCut = [
  depth,
  new T.Plane(new T.Vector3(1,0,0),-31), new T.Plane(new T.Vector3(-1,0,0),-31),
  new T.Plane(new T.Vector3(0,1,0),-32), new T.Plane(new T.Vector3(0,-1,0),-32)
];
ship.traverse(m => {
  if (!m.isMesh) return;
  m.castShadow = m.receiveShadow = true;
  // Throttling the nozzles must not dim the reactor's shared plasma finish.
  if (m.userData.key === 'reactor-core') {
    m.material = m.material.clone();
    m.material.color.set(0x75c5ff);
    m.material.emissive.set(0x146bb0);
    m.material.emissiveIntensity = .6;
    m.material.metalness = .2;
    m.material.roughness = .42;
  }
  // Only the vessel and belt are cut back to expose the selected decks.
  if (isPressurePart(m.userData.key)) m.material = m.material.clone();
  m.material.clippingPlanes = reactorCut;
  m.material.clipIntersection = m.material.clipShadows = true;
  if (m.material.name === 'deck') m.material.color.set(0x57616c);
  meshes.push(m);
});
attachHullLights(ship);
const reactor = meshes.find(m => m.userData.key==='reactor');
reactor.geometry.computeBoundingBox();
const reactorZ = reactor.geometry.boundingBox.getCenter(new T.Vector3()).z + reactor.position.z;
$('reactor-station').textContent = 'Ventral cutaway · ' + reactorZ.toFixed(1) + ' m from nozzle plane';
function revealCore(core) {
  // Stop just short of the 11.5 m core so its entire front face survives.
  depth.constant = core ? 12 : 32;
  $('core').setAttribute('aria-pressed',core);
  $('vessel').setAttribute('aria-pressed',!core);
  $('picked').hidden = true;
  renderer.shadowMap.needsUpdate = true;
  render();
}
$('core').onclick = () => revealCore(true);
$('vessel').onclick = () => revealCore(false);
const glare = createDriveGlare(data.drives);
ship.add(glare.root);
const updateBrakes = rigBrakes(ship, brakes);
const layout = mountLayout(meshes,$('codes'),data.length,data.pdc);
ship.add(layout.markers);
const pdc = pdcView(ship,layout.markers,data.pdc,show,render);
const highlight = new T.MeshStandardMaterial({color:0xff863a, emissive:0xa4360a});
const plasma = meshes.find(m=>m.userData.key==='exit').material;
const deckParts = new Set(['rooms','decks']);
// Include D17 below the command decks so the well opens onto the receiving hatches.
const commandBase = data.decks[16].floor_m;
const commandTop = data.decks[13].floor_m + data.pitch;
const commandCentre = (commandBase + commandTop) / 2;
// Measure the clear deck, the protected hall and the outermost frame separately.
const verticesOf = key => data.parts.find(p => p.key===key).v;
const sizeOf = vertices => new T.Box3().setFromArray(vertices).getSize(new T.Vector3());
const deckWidth = sizeOf(verticesOf('floors')).x;
const hall = sizeOf(verticesOf('command-sump'));
const belt = verticesOf('citadel-ends');
const planWidth = sizeOf(belt).x;
const routes = {
  14: `The gallery crosses the ventral side of the ${hall.x} × ${hall.y} m hall.`,
  15: 'GNC opens onto the first crossing from lift B. Follow the centre bridge to the Gunnery spur.',
  16: 'Cross the bridge from lift B to the CIC vestibule. Take either side catwalk to lift A.',
  17: 'Both hatches facing lift B open into one medical receiving room. Side aisles connect the lifts.'
};
const bay = bayPreview(ship, meshes, controls, () => { renderer.shadowMap.needsUpdate = true; render(); }, position);
let interior = false;
const zones = $('schedule');
const format = n => n.toString().padStart(2,'0');
for (const d of data.decks) zones.add(new Option(format(d.number)+'   '+d.use, d.number));
$('floor').max = data.decks.length;

let mode = 'orbit', current = 16, setting = .38;
let braking = false, doors = 0, previous = 0;
const hullCentre = new T.Vector3();
function updateMarkup() {
  if (mode !== 'kite') return markup.update(false, '', '');
  // Kite is upright in the yard. World +Y points to the bow and +Z is ventral.
  const {x, y, z} = camera.position.clone().sub(controls.target);
  const pose = [...camera.position.toArray(), ...controls.target.toArray(), camera.zoom];
  const key = [$('kite-camera').value, bay.deckCentre, $('kite-stop').disabled,
    $('kite-pdc').getAttribute('aria-pressed'), ...pose.map(n => n.toFixed(4))].join('|');
  markup.update(true, kiteAspect(x, -z, y), key);
}
let queued = false;
function render() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(time => {
    queued = false;
    if (mode==='pdc-close' && pdc.tick(time)) render();
    if (doors !== Number(braking)) {
      const step = Math.max(0, time - previous) / (1000 * brakes.travelSeconds);
      previous = time;
      doors = T.MathUtils.clamp(doors + (braking ? step : -step), 0, 1);
      renderer.shadowMap.needsUpdate = true;
      if (doors === Number(braking)) updatePilot();
      else {
        updateBrakes(doors, 0);
        render();
      }
    }
    // Keep shallow relief legible at overview range. Base near clipping
    // on the hull itself so panning off an inspection target stays safe.
    if (camera === perspective) {
      ship.localToWorld(hullCentre.set(0, 0, data.length / 2));
      const distance = camera.position.distanceTo(hullCentre);
      const near = T.MathUtils.clamp((distance - 300) * .05, .25, 20);
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
    }
    // Keep the distant stars inside the far plane at every orbit distance.
    if (stars.visible) stars.position.copy(camera.position);
    updateMarkup();
    renderer.render(scene,camera);
  });
}
controls.addEventListener('change', render);
function updatePilot() {
  const coast = mode==='kite' || (mode==='hangar' && (interior || bay.playing));
  const g = coast || braking ? 0 : setting;
  const reverse = braking && doors === 1 ? brakes.maxG : 0;
  updateBrakes(doors, reverse);
  $('brakes').setAttribute('aria-pressed', braking);
  const omit = data.parts.filter(p=>omitted(p.key)).reduce((sum,p)=>sum+p.mass_kg*p.places.length,0);
  const force = (data.summary.total_solids_kg-omit)*(g+reverse)*data.g0;
  // The transverse components cancel, but all four nozzles consume propellant.
  const flow = force / data.impulsePerKg / (reverse ? brakes.axialFraction : 1);
  $('gravity').textContent = (g-reverse).toFixed(2)+' g';
  $('force').textContent = (force/1e9).toFixed(2)+' GN';
  $('flow').textContent = flow.toFixed(2)+' kg/s';
  $('status').textContent = reverse ? 'Braking · Down is toward the bow'
    : braking ? 'Opening shoulder shutters…'
    : g ? 'Full tanks · Down is toward the engines' : doors ? 'Closing shoulder shutters…' : 'Coasting · No thrust gravity';
  deckDetail(g);
  for (const b of document.querySelectorAll('[data-g]')) {
    b.disabled = coast;
    b.setAttribute('aria-pressed',!braking && g===Number(b.dataset.g));
  }
  glare.setPower(deckViews.includes(mode) ? 0 : Math.sqrt(g/(1+g)));
  plasma.emissiveIntensity = Math.min(8,g*6);
  plasma.color.set(g ? 0x85c5ff : 0x1e242c);
  render();
}
function thrust(g, reverse) {
  setting = g;
  braking = reverse;
  previous = performance.now();
  updatePilot();
}
for (const b of document.querySelectorAll('[data-g]')) b.onclick = () => thrust(Number(b.dataset.g), false);
$('brakes').onclick = () => thrust(0, !braking);

function omitted(key) {
  return (key==='pdc-yellow' && !$('variant').checked) || (forwardPart(key) && !$('forward-kit').checked);
}
function deckDetail(g) {
  const detail = $('detail');
  const width = deckWidth+' m across flats';
  if (mode==='cic') {
    detail.textContent = 'Deck 16 · The CIC has one entrance. Return through the vestibule to the landing on the lift B side.';
  } else if (mode==='stack') {
    detail.textContent = 'Pressure hull · '+width+'. '+(g ? 'The bow is up. Your feet point toward the drives.'
      : 'In free fall, use the handrails to move between levels.');
  } else if (mode==='command' || mode==='plan') {
    const route = mode==='command' && current===14
      ? `Select a lower deck to see inside the ${hall.x} × ${hall.y} m armoured hall.`
      : routes[current] || 'Looking aft. Follow the central aisle between the lifts or take the perimeter walk.';
    detail.textContent = 'Deck '+format(current)+' · '+width+'. '+route;
  }
}
function setDeck(n) {
  current = n;
  if ((mode==='cic' && n!==16) || (mode==='command' && (n<14 || n>16))) return show('plan');
  const cut = mode==='stack' ? stackCut : floorCut;
  floorCut[0].constant = mode==='command' ? commandCentre - commandBase : 0;
  floorCut[1].constant = mode==='command'
    ? data.decks[n-1].floor_m + data.pitch - commandCentre : data.pitch;
  const deck = data.decks[n-1];
  deckDetail(setting);
  $('floor').value = n;
  zones.value = n;
  $('drawing').href = 'plans/deck-'+format(n)+'.svg';
  $('count').textContent = 'Deck '+format(n)+' / '+data.decks.length;
  $('use').textContent = deck.use;
  $('level').textContent = deck.floor_m.toFixed(1)+' m';
  $('level').title = 'Base of the floor above the nozzle plane';
  $('prev').disabled=n===1;
  $('next').disabled=n===data.decks.length;
  for (const m of meshes) {
    const {key, group} = m.userData;
    const level = deckParts.has(group);
    const active = m.position.z===deck.floor_m;
    const shell = isPressurePart(key);
    if (shell) {
      m.material.clippingPlanes = deckViews.includes(mode) ? cut : reactorCut;
      m.material.clipIntersection = !deckViews.includes(mode);
    }
    if (mode==='cic') m.visible = level && (key==='cic' || key.startsWith('cic-'));
    else if (mode==='command') {
      m.visible = shell || key==='command-sump' || key.startsWith('receiving-lintel') ||
        ((level || key==='command-supports') && m.position.z>=commandBase && m.position.z<=deck.floor_m);
    } else if (mode==='plan') {
      m.visible = key==='shell' || (n>=14 && n<=16 && key.startsWith('citadel-')) || (level && active);
    } else if (mode==='stack') {
      m.visible = shell || level || key.startsWith('receiving-lintel') || key.startsWith('command-') ||
        ['guides', 'lifts', 'cic-overhead'].includes(key);
    } else if (mode==='kite') m.visible = false;
    else m.visible = !omitted(key);
    if (key==='floors' || key==='command-floors' || key==='command-landing-16' || key.startsWith('command-bridges-')) {
      m.userData.standard ??= m.material;
      m.material = mode==='stack' && active ? highlight : m.userData.standard;
    }
  }
  const total = layout.refresh(mode==='pdc',$('variant').checked,$('forward-kit').checked);
  $('mount-count').textContent = total+' mounts';
  if (mode==='plan') ship.position.y = -deck.floor_m;
  renderer.shadowMap.needsUpdate = true;
  $('picked').hidden=true;
  render();
}
zones.onchange = ()=>setDeck(Number(zones.value));
$('floor').oninput = ()=>setDeck(Number($('floor').value));
$('prev').onclick = ()=>setDeck(current-1);
$('next').onclick = ()=>setDeck(current+1);
$('doors').onclick = ()=>{
  interior = !interior;
  bay.reset(mode,interior);
  updatePilot();
  renderer.shadowMap.needsUpdate = true;
  $('doors').textContent = interior ? 'Show doors' : 'Show interior';
};
$('preview').onclick = ()=>{
  if (bay.playing) return show('hangar');
  position();
  bay.play(interior);
  $('preview').title = 'Stop the preview and restore the hangar';
  updatePilot();
};

// Orientation, look-at station, eye direction, minimum visible height and width in metres.
const presets = {
  orbit:  [0, data.length/2, [.59,.36,1], 200, 482],
  side:   [0, data.length/2, [0,0,1], 2*data.radius, data.length],
  ventral: [1, data.length/2, [0,0,1], 2*data.radius, data.length],
  ports:  [1, 322, [1.1,.24,1], 109, 164],
  shoulders: [0, 263, [1,.1,.65], 120, 140],
  bow:    [0, data.length/2, [1,0,0], 2*data.radius, 2*data.radius],
  forecastle: [0, 463, [1,.46,.68], 147, 188],
  instruments: [1, 511, [0,0,1], 50, 107],
  underbow: [1, 443, [.55,.2,1], 172, 265],
  stern:  [0,  40, [-1,0,0], 244, 241],
  nacelle: [0, 131, [1,-.18,-.75], 112, 185],
  reactor:[1, reactorZ, [0,0,1], 98, 116],
  hangar: [1, data.hangar.centreZM, [.06,.045,1], 112, 100],
  get kite() {
    // Upright, the ventral cut faces +Z in world space and starboard faces +X.
    const angle = $('kite-camera').value;
    const eye = angle==='side' ? [1,0,0] : angle==='front' ? [0,0,1] : [.22,.12,1];
    const z = data.hangar.centreZM;
    // Keep the full cabin and half a deck on either side of the landing.
    if (bay.deckCentre !== null) return [1, z + bay.deckCentre, eye, 2 * corvette.pitchM, 13];
    const orbit = angle==='orbit';
    return [1, z, eye, orbit ? 77 : corvette.lengthM, orbit ? 42 : corvette.beamM];
  },
  drives: [0, 104, [-1,.32,.46], 307, 348],
  stack:  [1, data.decks[15].floor_m, [.50,.26,1]],
  command:[1, commandCentre, [-.42,1,.65]],
  cic:    [1, data.decks[15].floor_m+1.55, [-.87,1,.58], 15, 18],
  plan:   [1,   0, [0,1,.001], planWidth, planWidth]
};
const ventralViews = ['ventral', 'instruments', 'reactor'];
function lighting() {
  // Keep a cool grazing rim on the armour. With exposure held steady
  // the running lights retain their white cores as the fill dims.
  const night = !nightButton.hidden && nightButton.getAttribute('aria-pressed')==='true';
  const close = mode==='pdc-close';
  stars.visible = close || (night && camera === perspective);
  stars.material.opacity = night ? .24 : .65;
  scene.background = close || night ? new T.Color(0x050b12) : null;
  // Light the aft face across its bevels when looking straight into the bells.
  if (mode==='stern') sun.position.set(-510,370,210);
  else if (mode==='nacelle') sun.position.set(210,310,-440);
  else sun.position.set(-230,540,330);
  sun.color.set(close ? 0xdceaff : night ? 0xbfdbff : 0xfff0da);
  sun.intensity = close ? 1.48 : night ? 1.24 : 3.15;
  rim.color.set(night ? 0x91bfff : 0xc6dcff);
  rim.intensity = night ? 2.1 : 2.65;
  const workLights = [...deckViews, 'hangar', 'kite', 'reactor', 'nacelle'].includes(mode);
  renderer.toneMappingExposure = workLights ? 1.05 : .93;
  scene.environmentIntensity = close ? .16 : night ? .11 : workLights ? .43 : .24;
  sky.intensity = night ? .13 : workLights ? .43 : .29;
  bounce.position.set(mode==='stern' ? -1 : .8,-.8,.31);
  bounce.color.set(night ? 0x9ac4ff : 0xdce6ff);
  bounce.intensity = night ? .72 : mode==='stern' ? 1.35 : mode==='underbow' ? 1.6 : ventralViews.includes(mode) ? 2.8 : workLights ? .91 : .64;
}
nightButton.onclick = () => {
  nightButton.setAttribute('aria-pressed', nightButton.getAttribute('aria-pressed')!=='true');
  lighting();
  render();
};
function position() {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  renderer.setSize(w,h,false);
  const ventral = ventralViews.includes(mode);
  const kite = mode==='kite';
  const orthographic = mode==='side' || ventral || mode==='bow' || mode==='plan' ||
    (kite && $('kite-camera').value!=='orbit');
  camera=mode==='pdc' || orthographic ? layout.camera : perspective;
  lighting();
  perspective.zoom=1;
  controls.object=camera;
  controls.minDistance=mode==='pdc-close' ? .7 : 4;
  if(mode==='pdc'){
    frame.rotation.z=0;
    layout.position(ship,$('angle').value,w,h,innerWidth<=860);
    updateCamera(300);
    return;
  }
  if (mode==='pdc-close') {
    frame.rotation.z=0;
    pdc.position(camera,w,h);
    updateCamera(7);
    return;
  }
  const [upright,z,eye,height,width]=presets[mode];
  const small = innerWidth<=860;
  // The narrow, single-row camera strip ends with Rear hangar and Kite.
  const bayView = mode==='hangar' || kite;
  if (bayView && small) $('views').scrollLeft=$('views').scrollWidth;
  const decks = deckViews.includes(mode);
  const panel = $('decks');
  const sidePanel = decks && panel.offsetWidth < w/2;
  const kitePanel = $('kite');
  // On short phones the two rows of controls leave more room to their right.
  const besideKite = kite && (small ? h < 270 && kitePanel.offsetWidth < .8*w : bay.deckCentre !== null);
  if (kite) {
    kitePanel.classList.toggle('beside', besideKite);
    $('viewport').style.setProperty('--kite-controls', h - kitePanel.offsetTop + 'px');
  }
  const margin = sidePanel ? panel.offsetLeft + panel.offsetWidth
    : besideKite ? kitePanel.offsetLeft + kitePanel.offsetWidth : 0;
  const locator = document.querySelector('.locator');
  const deckTop = decks && locator.offsetTop < h/2 ? locator.offsetTop + locator.offsetHeight : 0;
  const bottom = decks && !sidePanel ? h - panel.offsetTop - $('drawing').offsetTop + 8
    : decks && locator.offsetTop > h/2 ? h - locator.offsetTop : 0;
  // Both elevations keep +Z to the right at every aspect ratio. Profile
  // looks along +X with +Y up. Ventral rolls the hangar doors toward us.
  frame.rotation.z = ventral ? -Math.PI/2 : 0;
  if (mode==='orbit') frame.rotation.z = w < h ? 1.34 : -.145;
  if (mode==='underbow') frame.rotation.z = -1.31;
  if (mode==='ports') frame.rotation.z = -1.24;
  ship.rotation.set(upright?-Math.PI/2:0, upright?0:Math.PI/2, 0);
  ship.position.set(upright?0:-z, mode==='plan' ? -data.decks[current-1].floor_m : upright?-z:0,0);
  // Centre the near plating between the docking ring and the two shoulder banks.
  if (mode==='ports') ship.position.z = -32;
  if (mode==='cic') ship.position.x = -8.15;
  // Sight along the arm to the paired lights and the return under the casing.
  if (mode==='nacelle') ship.position.set(-z,-60,51);
  // Fit the exterior to the actual projection, including perspective at the near fins.
  // The empty strip at top leaves the view controls and length above the ship.
  const full = mode==='orbit' || (orthographic && !decks && !kite);
  const inspect = ['nacelle','stern','shoulders'].includes(mode);
  const top = full || bayView || inspect ? $('views').offsetHeight + (small ? 18 : 28) : deckTop;
  // The launch readout stacks above the buttons on narrow screens.
  let foot = bottom;
  if (full || inspect) foot = small ? 44 : 32;
  else if (kite && !small) foot = 32;
  else if (kite) foot = besideKite ? 8 : h - kitePanel.offsetTop + 56;
  else if (bayView && small) foot = h - $('bay').offsetTop + 8;
  const availW = Math.max(1,w-margin), availH = Math.max(1,h-foot-top);
  if (orthographic) {
    const scale = Math.max(width/(availW*.90), height/(availH*.95));
    camera.zoom=1;
    camera.left=(-w-margin)*scale/2;
    camera.right=(w-margin)*scale/2;
    camera.top=(h+top-foot)*scale/2;
    camera.bottom=(-h+top-foot)*scale/2;
    camera.position.set(...eye).setLength(800);
    camera.updateProjectionMatrix();
    updateCamera(mode==='plan' ? 37 : kite ? 40 : mode==='reactor' ? 95 : 300);
    return;
  }
  camera.aspect=w/h;
  const slope = Math.tan(camera.fov*Math.PI/360);
  camera.setViewOffset(w,h,-margin/2,(foot-top)/2,w,h);
  camera.position.set(...eye).normalize();
  camera.lookAt(0,0,0);
  let distance;
  if (full || mode==='stack' || mode==='command') {
    scene.updateMatrixWorld(true);
    const inv = new T.Matrix4().makeRotationFromQuaternion(camera.quaternion).transpose();
    const view = new T.Matrix4(), v = new T.Vector3();
    const bounds = new T.Box3();
    const vertices = [];
    if (full) {
      for (const m of meshes) {
        if (deckParts.has(m.userData.group) || m.userData.key.startsWith('running-')) continue;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const {min,max}=m.geometry.boundingBox;
        view.multiplyMatrices(inv,m.matrixWorld);
        for(const x of [min.x,max.x]) for(const y of [min.y,max.y]) for(const z of [min.z,max.z]) {
          vertices.push(new T.Vector3(x,y,z).applyMatrix4(view));
        }
      }
    } else {
      // Project the short-cornered belt outline at both ends of the cutaway.
      // Keep this framing as the user peels back the upper command decks.
      const span = mode==='stack' ? data.decks.length * data.pitch : commandTop - commandBase;
      for (let i=0; i<belt.length; i+=3) for (const y of [-span/2, span/2]) {
        vertices.push(new T.Vector3(belt[i], y, -belt[i+1]).applyMatrix4(inv));
      }
    }
    let low=Math.max(...vertices.map(p=>p.z))+1, high=4000;
    for (let pass=0;pass<16;pass++) {
      distance=(low+high)/2;
      bounds.makeEmpty();
      for (const p of vertices) bounds.expandByPoint(v.copy(p).multiplyScalar(h/(2*slope*(distance-p.z))));
      const {x,y}=bounds.getSize(v);
      if (x>availW*.90 || y>availH*.95) low=distance;
      else high=distance;
    }
    const center=bounds.getCenter(v);
    camera.setViewOffset(w,h,center.x-margin/2,(foot-top)/2-center.y,w,h);
  } else distance = Math.max(height/availH,width/availW)*h/(2*slope);
  camera.position.setLength(distance);
  // Give the deck smaller shadow texels than the full-size cruiser.
  updateCamera(mode==='cic' ? 10 : mode==='command' ? 37 : mode==='stack' ? 78 : mode==='hangar' ? 105 : mode==='kite' ? 40 : mode==='shoulders' || mode==='nacelle' ? 120 : 300);
}
function updateCamera(range) {
  Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = mode==='pdc-close' ? .008 : deckViews.includes(mode) ? .018 : .09;
  controls.target.set(0,0,0);
  controls.update();
  renderer.shadowMap.needsUpdate=true;
  render();
}
function show(view) {
  mode=view==='exterior'?'orbit':view;
  const exterior=['orbit','side','ventral','ports','shoulders','bow','forecastle','underbow','instruments','stern','nacelle','reactor','hangar','kite'].includes(mode);
  for (const b of document.querySelectorAll('[data-view]')) {
    b.setAttribute('aria-pressed',b.dataset.view===mode || (mode==='pdc-close' && b.dataset.view==='pdc') || (exterior && b.dataset.view==='exterior'));
  }
  $('layout').hidden=mode!=='pdc';
  $('pdc-close').hidden=mode!=='pdc-close';
  $('views').hidden=!exterior;
  nightButton.hidden = !(exterior || mode==='drives') || mode==='kite';
  $('brakes').hidden = !(exterior || mode === 'drives') || ['kite', 'hangar', 'reactor'].includes(mode);
  if ($('brakes').hidden) {
    braking = false;
    doors = 0;
  }
  $('reactor').hidden=mode!=='reactor';
  renderer.localClippingEnabled=mode==='reactor' || deckViews.includes(mode);
  if (mode==='cic') current=16;
  if (mode==='command') current=14;
  $('bay').hidden=mode!=='hangar';
  $('kite').hidden=mode!=='kite';
  $('ship-data').hidden=mode==='kite';
  $('kite-data').hidden=mode!=='kite';
  document.querySelector('.locator').hidden=mode==='kite' || mode==='pdc-close';
  bay.reset(mode,interior);
  $('doors').textContent=interior ? 'Show doors' : 'Show interior';
  $('preview').title = 'Watch Kite turn in place and fly out through the ventral doors';
  $('decks').hidden=!deckViews.includes(mode);
  setDeck(current);
  pdc.reset(mode==='pdc-close');
  // The pilot readouts set the footer height. Fit the camera to the remaining space.
  updatePilot();
  position();
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = ()=>show(b.dataset.view);
$('angle').onchange=position;
$('forward-kit').onchange=$('variant').onchange=()=>{setDeck(current);updatePilot();};
window.addEventListener('resize',()=>{
  if (bay.playing) {
    // Retain the launch camera on rotation, including its displacement from the doors.
    const w=canvas.clientWidth, h=canvas.clientHeight;
    const target=controls.target.clone();
    const offset=camera.position.clone().sub(target);
    offset.multiplyScalar(Math.min(1,camera.aspect)/Math.min(1,w/h));
    position();
    controls.target.copy(target);
    camera.position.copy(target).add(offset);
    controls.update();
  } else position();
});
const ray=new T.Raycaster();
let start;
canvas.onpointerdown=e=>{start=[e.clientX,e.clientY];};
canvas.onpointerup=e=>{
  if (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>4) return;
  const r=canvas.getBoundingClientRect();
  ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},camera);
  const visible=meshes.filter(m=>m.visible);
  bay.group.traverseVisible(node=>{ if (node.isMesh) visible.push(node); });
  if (mode==='pdc-close') pdc.root.traverseVisible(node=>{if (node.isMesh) visible.push(node);});
  // Raycasting still intersects the faces removed by the cutaway shader.
  const hit=ray.intersectObjects(visible,false).find(h => {
    if (mode==='reactor') return reactorCut.some(plane => plane.distanceToPoint(h.point) >= 0);
    return !deckViews.includes(mode) || !isPressurePart(h.object.userData.key)
      || h.object.material.clippingPlanes.every(plane => plane.distanceToPoint(h.point) >= 0);
  });
  if (mode==='pdc' && pdc.pick(ray,hit)) return;
  const picked=hit?.object;
  if (picked && mode==='stack' && deckParts.has(picked.userData.group)) {
    setDeck(data.decks.find(d=>d.floor_m===picked.position.z).number);
  }
  $('picked').hidden=!picked;
  if (picked) {
    const deck=mode==='kite' ? bay.pickDeck(hit.point) : null;
    $('picked').textContent=deck || picked.userData.label || picked.name;
    $('picked').hidden=false;
  }
};
function openLinkedView() {
  const fragment = location.hash.slice(1);
  const dayView = fragment.replace(/-night$/, '');
  const linked = dayView === 'stern-coast' ? 'stern' : dayView;
  if (dayView === 'stern-coast') {
    setting = 0;
    braking = false;
  }
  interior = linked === 'hangar-interior';
  const known = Array.from(document.querySelectorAll('[data-view]')).some(b => b.dataset.view === linked);
  nightButton.setAttribute('aria-pressed', fragment !== dayView && (known || interior));
  if (['bow-pair','shoulder','forward'].includes(linked)) {
    $('angle').value=linked;
    return show('pdc');
  }
  show(interior ? 'hangar' : known ? linked : 'orbit');
}
window.addEventListener('hashchange', openLinkedView);
openLinkedView();
