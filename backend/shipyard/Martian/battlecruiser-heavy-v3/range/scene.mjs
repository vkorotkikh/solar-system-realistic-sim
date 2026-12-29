import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { starField } from '../stars.mjs';
import { makeHull } from '../model.mjs';
import { hyperionTextures } from '../armour.mjs';
import spec from '../flight.json';
import { makeClearance } from './clearance.mjs';
import { DefenceDrill } from './defence.mjs';
import { defenceDisplay } from './defenceDisplay.mjs';
import { aimStation } from './pdcRig.mjs';
import { rangeControls } from './controls.mjs';
import { chargeSeconds } from './cycle.mjs';
import { Exercise, names } from './exercise.mjs';
import { shotDisplay } from './rounds.mjs';
import { rigBattery } from './mount.mjs';
import { fitFeed } from './feeder.mjs';
import { railDischarge } from './discharge.mjs';
import { rangeEffects } from './effects.mjs';
import { damageModel, hullContact } from './damage.mjs';
import { makeDrone } from './targets.mjs';

const $ = id => document.getElementById(id);
const V = T.Vector3;
function write(id, value) {
  const node = $(id);
  if (node.textContent !== String(value)) node.textContent = value;
}

function stage(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const env = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, .04).texture;
  env.dispose();
  pmrem.dispose();
  const sun = new T.DirectionalLight(0xffead5, 3.15);
  // Keep the key light's shadow frustum tight enough to separate adjacent
  // ribs. Only the two animated batteries cast into this inspection light.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.0001;
  Object.assign(sun.shadow.camera, {left:-64, right:64, top:64, bottom:-64, near:40, far:230});
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new T.DirectionalLight(0xc1d9ff, 2.7);
  const fill = new T.DirectionalLight(0xe4eeff, 1.1);
  scene.add(sun, sun.target, rim, fill, new T.HemisphereLight(0xbfd7ff, 0x847563, .45));

  const stars = starField();
  scene.add(stars);
  const camera = new T.PerspectiveCamera(36, 1, .12, 600_000);
  function lighting(view, side) {
    const profile = view === 'profile';
    const rails = view === 'rails';
    sun.castShadow = profile || rails || view === 'feed' || view === 'muzzle';
    renderer.toneMappingExposure = profile ? .86 : 1.06;
    scene.background = rails ? new T.Color(0x040912) : null;
    sun.color.set(rails ? 0xbcd9ff : 0xffead5);
    sun.intensity = rails ? .5 : 3.15;
    rim.intensity = rails ? 1.35 : 2.7;
    scene.environmentIntensity = rails ? .09 : profile ? .28 : .55;
    fill.intensity = rails ? .2 : profile ? .45 : 1.1;
    rim.position.set(-250 * (sun.castShadow ? side : 1), 200, -350);
    sun.target.position.set(0, 0, 0);
    sun.position.set(300, 500, 120);
  }
  function render(target, rig) {
    if (sun.castShadow) {
      sun.target.position.copy(rig.carriage.localToWorld(new V(0, 0, 25)));
      sun.position.set(68 * Math.sign(rig.pivot.x), 84, 82).add(sun.target.position);
    }
    fill.position.copy(camera.position).sub(target);
    stars.position.copy(camera.position);
    renderer.render(scene, camera);
  }
  return { renderer, scene, camera, lighting, render };
}

function controls(camera, canvas, profile, railsUp = 0) {
  // OrbitControls takes its polar axis from camera.up at construction.
  camera.up.set(railsUp, profile || railsUp ? 0 : 1, profile ? 1 : 0);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = 4;
  orbit.maxDistance = 1900;
  orbit.enablePan = profile;
  orbit.zoomToCursor = profile;
  return orbit;
}

function start() {
  const canvas = document.querySelector('canvas');
  const {renderer, scene, camera, lighting, render} = stage(canvas);
  let orbit = controls(camera, canvas, false);
  const textures = hyperionTextures();
  const hull = makeHull(window.shipData, textures);
  // Use the metre-scale body frame from the generator, with the bow at +Z.
  hull.rotation.set(0, 0, 0);
  scene.add(hull);
  const rigs = [1, -1].map(side => rigBattery(hull, side));
  const pdc = window.shipData.pdc;
  const drill = new DefenceDrill(makeClearance(hull, rigs, pdc), pdc);
  const defence = defenceDisplay(scene);
  const aimed = new Map();
  const feeds = rigs.map((rig, i) => fitFeed(rig.carriage, i ? -1 : 1));
  hull.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.userData.group === 'battery';
    mesh.receiveShadow = true;
  });
  const arcs = rigs.map(railDischarge);
  const marks = damageModel(hull);
  const sim = new Exercise(spec, rigs, marks);
  const targets = names.map((_, index) => makeDrone(scene, index));
  const fx = rangeEffects(scene, textures), rounds = shotDisplay(scene);
  const inbound = new T.Mesh(new T.SphereGeometry(1, 10, 6),
    new T.MeshBasicMaterial({ color: 0xff743a, toneMapped: false }));
  scene.add(inbound);

  let view = 'sight', innerFace = false, rate = 1, notice = '', expires = 0;
  let selectedSite = null, inspection = null, lastHit = null;
  const intact = $('report').textContent;
  const viewButtons = document.querySelectorAll('[data-view]');
  const rateButtons = document.querySelectorAll('[data-rate]');
  const cells = Array.from({length: sim.gun.magazine.capacity}, () => document.createElement('i'));
  $('cells').replaceChildren(...cells);
  const progress = document.querySelector('#progress i');

  function sync(dt = 0) {
    hull.position.copy(sim.body.world(new V()));
    hull.quaternion.copy(sim.body.orientation);
    rigs.forEach((rig, i) => {
      const cut = view === 'feed' && i === sim.selected;
      const gun = sim.guns[i];
      rig.set(gun.direction, gun.magazine.recoil, cut);
      feeds[i](gun.magazine, cut);
      arcs[i](gun.magazine, cut);
    });
    targets.forEach((target, i) => {
      const d = sim.drones[i];
      target.root.position.copy(d.position);
      target.update(sim.time, d.health / 3);
    });
    rounds.sync(sim);
    if (drill.busy && dt) {
      hull.updateMatrixWorld(true);
      drill.step(dt, sim, notify);
    }
    for (const [mount] of aimed) {
      if (!drill.aims.has(mount)) {
        aimStation(mount, null, pdc);
        aimed.delete(mount);
      }
    }
    for (const [mount, pose] of drill.aims) {
      if (aimed.get(mount) !== pose) aimStation(mount, pose, pdc);
      aimed.set(mount, pose);
    }
    defence.sync(drill);
    const inc = sim.incoming;
    inbound.visible = !!inc;
    if (inc) {
      const axis = inc.normal.clone().applyQuaternion(sim.body.orientation);
      const half = Math.min(7, inc.age * 71);
      inbound.quaternion.setFromUnitVectors(new V(0, 0, 1), axis);
      inbound.position.copy(inc.position).addScaledVector(axis, half);
      inbound.scale.set(.48, .48, half);
    }
  }

  const currentShot = () => sim.projectiles.find(p => p.mount === sim.selected && p.age < .42);
  // Cut back to the barrel instead of drifting through kilometres of empty space.
  const nextContact = () => drill.threats.find(t => t.health > 0);
  function muzzleAnchor() {
    const rig = rigs[sim.selected];
    const lip = rig.carriage.localToWorld(new V(0, 0, rig.length - 1));
    const shot = currentShot();
    return shot ? shot.position.clone() : lip;
  }
  function preset(next) {
    const side = sim.selected ? -1 : 1;
    const face = innerFace ? -side : side;
    $('flip-rail').hidden = next !== 'rails';
    write('flip-rail', innerFace ? 'Show outer face' : 'Show inner face');
    $('setback').hidden = !['rails','feed','profile'].includes(next);
    // Keep the selected rail face uppermost on either side of the hull.
    if ((view === 'profile') !== (next === 'profile') || view === 'rails' || next === 'rails') {
      orbit.dispose();
      orbit = controls(camera, canvas, next === 'profile', next === 'rails' ? face : 0);
    }
    view = next;
    // The long lens puts the gun hundreds of metres from the eye. Move
    // the near plane out to preserve depth precision on the fine rib edges.
    camera.near = view === 'profile' ? 2 : .12;
    camera.fov = view === 'profile' ? 12 : 36;
    if (view === 'sight') {
      const slope = Math.max(Math.tan(Math.PI/10), .31/camera.aspect, canvas.clientHeight < 400 ? .46 : 0);
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(slope));
    }
    camera.updateProjectionMatrix();
    for (const b of viewButtons) b.setAttribute('aria-pressed', b.dataset.view === view);
    sync();
    lighting(view, side);
    function frame(center, offset, width, height) {
      const distance = Math.max(width / camera.aspect, height) / (2 * Math.tan(camera.fov * Math.PI / 360));
      orbit.target.copy(center);
      camera.position.copy(center).add(offset.setLength(distance));
    }
    if (view === 'profile') {
      const carriage = rigs[sim.selected].carriage;
      const center = carriage.localToWorld(new V(0, 0, 25));
      const normal = new V(side, 0, 0).applyQuaternion(carriage.getWorldQuaternion(new T.Quaternion()));
      const usable = Math.max(.5, 1 - 152 / canvas.clientHeight);
      frame(center, normal, 38, 107 / usable);
    } else if (view === 'rails') {
      const carriage = rigs[sim.selected].carriage;
      const rotation = carriage.getWorldQuaternion(new T.Quaternion());
      if (innerFace) {
        // Look aft through the gap from just beyond the muzzle. Fix the eye
        // in that gap even in portrait, widening the lens on narrow screens.
        const eye = new V(16 * face, 6 * side, 97);
        const center = new V(3.6 * face, 0, 59);
        camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(.42, .34 / camera.aspect)));
        camera.updateProjectionMatrix();
        orbit.target.copy(carriage.localToWorld(center));
        camera.position.copy(carriage.localToWorld(eye));
      } else {
        const center = carriage.localToWorld(new V(5 * side, -side, 43));
        frame(center, new V(33 * side, -18 * side, -47).applyQuaternion(rotation), 45, 33);
      }
    } else if (view === 'feed') {
      const carriage = rigs[sim.selected].carriage;
      const center = carriage.localToWorld(new V(0, 0, -2));
      const offset = carriage.localToWorld(new V(60 * side, 3, -6)).sub(center);
      frame(center, offset, 55, 25);
    } else if (view === 'muzzle') {
      const offset = new V(14 * side, 4, 10);
      const rotation = rigs[sim.selected].carriage.getWorldQuaternion(new T.Quaternion());
      frame(muzzleAnchor(), offset.applyQuaternion(rotation), 23, 16);
    } else if (view === 'defence') {
      const eye = new V(.68, .47, -.91).applyQuaternion(sim.body.orientation);
      frame(sim.body.world(new V(20, 0, 660)), eye, 595, 384);
    } else if (view === 'follow' && nextContact()) {
      frame(nextContact().position, new V(36, 13, -62), 86, 54);
    } else if (view === 'chase') {
      frame(sim.drone.position, new V(16, 8, -60), 65, 45);
    } else if (view === 'damage') {
      const { point, eye } = inspection || { point: new V(32, 0, 326), eye: new V(80, 11, -26) };
      frame(sim.body.world(point), eye.clone().applyQuaternion(sim.body.orientation), 61, 42);
    } else if (view === 'overview') {
      frame(sim.body.world(new V(0, 0, spec.lengthM / 2)), new V(1, .62, -.52), 686, 420);
    } else {
      orbit.target.copy(sim.body.world(new V(42 * side, -6, 552)));
      camera.position.copy(sim.body.world(new V(83 * side, 20, 317)));
    }
    orbit.update();
    write('hint', view === 'overview' || view === 'damage' ? 'Tap a plate to place a hit · Drag to orbit' :
      view === 'profile' ? 'Drag to orbit · Right drag to pan · Scroll to zoom' : 'Drag to orbit · Scroll to zoom');
  }

  function resize() {
    const {clientWidth: width, clientHeight: height} = canvas;
    if (!height || !width) return;
    camera.aspect = width / height;
    renderer.setSize(width, height, false);
    preset(view);
  }

  function project(id, point, enabled) {
    const el = $(id);
    const p = point.clone().project(camera);
    el.hidden = !enabled || Math.max(Math.abs(p.z), Math.abs(p.x), Math.abs(p.y)) > 1;
    if (el.hidden) return;
    el.style.left = ((p.x + 1) * 50) + '%';
    el.style.top = ((1 - p.y) * 50) + '%';
  }

  function announce(message) {
    notice = message;
    expires = sim.time + 1.65;
  }
  function notify(event, data) {
    if (event === 'launch') {
      fx.flash(data.point, data.direction);
      announce('Round in flight');
    } else if (event === 'hit') {
      const d = data.drone;
      fx.hit(d.position.clone().addScaledVector(data.direction, 4.3), data.direction, 'kinetic');
      announce(d.name + (d.health ? ' hit' : ' disabled'));
    } else if (event === 'defence-hit') {
      fx.hit(data.position, data.velocity, data.health ? 'kinetic' : 'blast');
      if (!data.health) announce(data.site ? 'Missile intercepted' : 'Skiff disabled');
    } else if (event === 'escaped') {
      announce('Skiff escaped');
    } else if (event === 'miss') {
      announce('Round missed');
    } else if (event === 'strike') {
      const hit = data.hit;
      const label = data.kind === 'blast' ? 'Missile blast' : 'Kinetic hit';
      if (!hit.parts) {
        const result = hit.stage === 'open' ? 'Open breach · No further plate damage' : 'No contact';
        announce(result);
        write('report', label + ' · ' + result);
        return;
      }
      fx.hit(sim.body.world(hit.point), hit.normal.clone().applyQuaternion(sim.body.orientation),
        data.kind, hit, sim.body.velocity);
      const stage = { buckled: 'Buckled', cracked: 'Cracked', breached: 'Breached' }[hit.stage];
      const measure = hit.diameter ? hit.diameter.toFixed(1) + ' m opening' : hit.depth.toFixed(2) + ' m peak dent';
      announce(stage + ' · ' + measure);
      write('report', label + ' · ' + stage + ' · ' + measure + ' · ' + hit.parts + ' mesh sections affected');
    }
  }

  function send(scenario) {
    const body = sim.body;
    const start = body.world(new V(6, 0, 1100));
    const axis = new V(0, 0, -1).applyQuaternion(body.orientation);
    const site = hullContact(hull, new T.Raycaster(start, axis));
    if (!drill.start(scenario, body, site)) return announce('Bow contact unavailable');
    expires = 0;
    preset('defence');
  }
  const panel = rangeControls(sim, drill, {write, preset, sync, send, project});

  function display() {
    const {drone, gun} = sim;
    const {magazine: mag, solution} = gun;
    const mount = sim.selected ? 'Port' : 'Starboard';
    const lock = !drone.health ? 'Disabled' : !solution.tracked ? 'Lost track' :
      !solution.reachable ? 'Out of range' : !solution.within ? 'Out of arc' : sim.lock ? 'Locked' : 'Slewing';
    const phase = mag.phase[0].toUpperCase() + mag.phase.slice(1);
    const modes = {
      rails: mount + ' channel', profile: mount + ' profile', muzzle: mount + ' muzzle', sight: mount + ' battery', feed: mount + ' cutaway', damage: inspection ? 'Hull inspection' : 'Starboard armour',
      defence: 'Point defence · Bow', follow: nextContact()?.site ? 'Missile' : 'Skiff',
      chase: drone.name + ' · Practice drone', overview: 'Hyperion · ' + spec.lengthM + ' m',
    };
    write('mode', modes[view]);
    const pdStatus = !drill.threats.length ? 'Awaiting exercise' : !drill.active ?
      drill.kills + ' of ' + drill.threats.length + ' stopped' : !drill.automatic ? 'Holding fire' :
      drill.aims.size ? drill.aims.size + ' PDCs engaging' : 'Tracking contacts';
    const status = view === 'defence' || view === 'follow' ? pdStatus : view === 'damage' ? (sim.incoming ? 'Incoming' : 'Impact site') :
      view === 'feed' && !mag.loaded ? phase : !drone.health ? 'Drone disabled' :
      view === 'feed' ? phase : 'Tracking ' + drone.name;
    write('message', sim.paused ? 'Paused' : gun.pending ? phase : sim.time < expires ? notice :
      view === 'rails' ? phase :
      view === 'muzzle' || view === 'profile' ? 'Ribbed channel' : status);
    write('clock', [3600, 60, 1].map(k => String(Math.floor(sim.time / k) % (k === 3600 ? 100 : 60)).padStart(2, '0')).join(':'));
    write('pause', sim.paused ? 'Resume' : 'Pause');
    document.body.classList.toggle('paused', sim.paused);
    write('lock', lock);
    $('lock').classList.toggle('wait', !sim.lock);
    write('phase', phase);
    write('setback', mag.phase === 'charging' ? 'Charge ' + mag.elapsed.toFixed(2) + ' / ' + chargeSeconds.toFixed(2) + ' s' :
      'Recoil ' + mag.recoil.toFixed(2) + ' m');
    $('phase').classList.toggle('wait', !mag.loaded);
    write('count', mag.remaining + ' / ' + mag.capacity);
    write('reserve', mag.reserve);
    $('replace').hidden = !!drone.health;
    $('replace').disabled = !sim.canReplace;
    panel.display(view);
    write('integrity', Math.round(drone.health / 3 * 100) + '%');
    write('hits', sim.hits);
    write('shots', sim.shots);
    write('strikes', sim.strikes);
    write('drift', (sim.body.velocity.length() * 1000).toFixed(2));
    write('trigger', sim.paused ? 'Paused' : !mag.loaded ? phase : sim.lock ? 'Fire' : lock);
    $('fire').disabled = !sim.ready;
    $('kinetic').disabled = $('blast').disabled = sim.paused || !!sim.incoming;
    $('repeat').disabled = !lastHit || sim.paused || !!sim.incoming;
    cells.forEach((cell, i) => {
      cell.classList.toggle('live', i < mag.remaining);
      cell.classList.toggle('chamber', i === 0 && mag.chambered);
    });
    progress.style.transform = 'scaleX(' + mag.progress + ')';
    write('tag', drone.name);
    if (selectedSite) project('pin', sim.body.world(selectedSite.point), view === 'overview' || view === 'damage');
    else $('pin').hidden = true;
    project('reticle', drone.position, solution.tracked && (view === 'sight' || view === 'overview'));
    project('lead', solution.aim, view === 'sight' && sim.predict && solution.tracked && solution.reachable && solution.within && drone.health);
  }

  function setRate(value) {
    rate = value;
    for (const b of rateButtons) b.setAttribute('aria-pressed', Number(b.dataset.rate) === rate);
  }
  for (const b of rateButtons) b.onclick = () => setRate(Number(b.dataset.rate));
  $('flip-rail').onclick = () => {
    innerFace = !innerFace;
    preset('rails');
    canvas.focus({preventScroll: true});
  };
  for (const b of viewButtons) b.onclick = e => {
    if (b.dataset.view === 'rails') setRate(1);
    if (b.dataset.view === 'muzzle') setRate(.25);
    preset(b.dataset.view);
    if (e.detail) canvas.focus({preventScroll: true});
  };
  function select() {
    sim.selected = $('mount').value === '1' ? 0 : 1;
    sim.target = Number($('target').value);
    sim.predict = $('predict').checked;
    sim.updateAim(0);
    expires = 0;
    display();
  }
  $('target').onchange = $('predict').onchange = select;
  $('mount').onchange = () => {
    select();
    if (['sight', 'feed', 'muzzle', 'profile', 'rails'].includes(view)) preset(view);
  };
  $('replace').onclick = () => {
    if (sim.replaceDrone()) {
      expires = 0;
      sync();
      display();
    }
  };
  $('fire').onclick = () => {
    if (sim.fire()) display();
  };
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || $('rails-panel').hidden || $('scenarios').open ||
        e.target.closest('select,input,button,a,summary')) return;
    e.preventDefault();
    if (!e.repeat) $('fire').click();
  });
  $('pause').onclick = () => {
    sim.paused = !sim.paused;
    display();
  };
  $('reset').onclick = () => {
    innerFace = false;
    selectedSite = inspection = lastHit = null;
    sim.reset();
    marks.reset();
    drill.reset();
    $('wave').value = 'mixed';
    fx.reset();
    targets.forEach(target => target.reset());
    $('mount').value = '1';
    $('target').value = '0';
    $('predict').checked = true;
    expires = 0;
    write('report', intact);
    setRate(1);
    panel.mode(false);
    display();
  };
  // Only a tap marks the hull. A drag remains a camera gesture.
  let pointer;
  canvas.addEventListener('pointerdown', e => {
    pointer = e.isPrimary && !e.button ? new T.Vector2(e.clientX, e.clientY) : null;
  });
  canvas.addEventListener('pointerup', e => {
    const start = pointer;
    pointer = null;
    if (!start || start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4 ||
        sim.incoming || (view !== 'damage' && view !== 'overview')) return;
    const rect = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(
      2 * (e.clientX - rect.left) / rect.width - 1,
      1 - 2 * (e.clientY - rect.top) / rect.height,
    ), camera);
    selectedSite = hullContact(hull, ray);
    write('report', selectedSite ? 'Marked · ' + selectedSite.label : intact);
    display();
  });

  // With no selected plate, probe two repeatable sites on the starboard belt.
  // Repeat hits begin on the already-deformed surface.
  function belt(kind) {
    const origin = kind === 'kinetic' ? new V(120, 4, 318) : new V(120, -7, 336);
    const inward = new V(-1, 0, 0).applyQuaternion(sim.body.orientation);
    return hullContact(hull, new T.Raycaster(sim.body.world(origin), inward));
  }
  function impact(kind, site, focus) {
    if (!site) {
      write('report', 'No surface at this point. Tap an intact plate.');
      return;
    }
    if (!sim.incomingTest(kind, site.point, site.normal, site.key)) return;
    inspection = focus;
    const repeat = lastHit?.site === site;
    lastHit = { kind, site, focus };
    selectedSite = null;
    expires = 0;
    // Preserve an inspector's zoom and orbit when following a fracture.
    if (!repeat || view !== 'damage') preset('damage');
    display();
  }
  for (const kind of ['kinetic', 'blast']) {
    $(kind).onclick = () => impact(kind, selectedSite || belt(kind), selectedSite);
  }
  $('repeat').onclick = () => {
    if (lastHit) impact(lastHit.kind, lastHit.site, lastHit.focus);
  };

  // Production assets are hashed. Only the standalone yard contains index.html.
  if (location.pathname.includes('/assets/')) {
    $('yard').href = '../?flight=arsia';
    document.querySelector('.footnote a').hidden = true;
    write('yard', 'Flight ↗');
  }
  if (location.hash === '#defence') panel.mode(true);
  if (location.hash === '#accuracy') $('envelope').open = true;
  if (location.hash === '#rails' || location.hash === '#inner-rails') {
    innerFace = location.hash === '#inner-rails';
    preset('rails');
  }
  if (location.hash === '#profile') preset('profile');
  if (location.hash === '#damage') preset('damage');
  resize();
  new ResizeObserver(resize).observe(canvas);
  let last = null;
  document.addEventListener('visibilitychange', () => { last = null; });
  function frame(now) {
    const dt = last === null ? 0 : Math.min((now - last) / 1000, .2) * rate;
    last = now;
    if (!sim.paused) {
      sim.step(dt, notify);
      marks.step(dt);
      fx.step(dt);
      // Keep inspection cameras attached to the drifting and rotating ship.
      if (view !== 'chase' && view !== 'muzzle') {
        const rotation = sim.body.orientation.clone().multiply(hull.quaternion.clone().invert());
        const origin = sim.body.world(new V());
        for (const p of [camera.position, orbit.target]) {
          p.sub(hull.position).applyQuaternion(rotation).add(origin);
        }
      }
      sync(dt);
    }
    if (view === 'follow' && !nextContact()) preset('defence');
    if (view === 'chase' || view === 'muzzle' || view === 'follow') {
      const point = view === 'follow' ? nextContact().position : view === 'chase' ? sim.drone.position : muzzleAnchor();
      camera.position.add(point).sub(orbit.target);
      orbit.target.copy(point);
    }
    orbit.update();
    render(orbit.target, rigs[sim.selected]);
    display();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

try {
  start();
} catch (error) {
  $('error').hidden = false;
  throw error;
}
