import * as T from 'three';
import { Crew } from '../../../../../src/frontend/features/flight/interior/crew.ts';
import { GOLIATH, SuitPhysics } from '../../../../../src/frontend/features/flight/interior/suitPhysics.ts';
import { wornGoliath } from '../../../../../src/frontend/features/flight/interior/wornGoliath.ts';
import { rangeAudio } from './audio.mjs';
import { createDrill } from './drill.mjs';
import { createEffects } from './effects.mjs';
import { buildHall } from './hall.mjs';
import { createVisor } from './hud.mjs';
import { makeDrone } from './drone.mjs';
import { rangeInput } from './rangeInput.mjs';
import { createSight } from './sight.mjs';

const $ = id => document.getElementById(id);
const base = location.protocol === 'file:' ? 'http://127.0.0.1:5173/'
  : location.pathname.includes('/shipyard/scirocco/') ? '../../' : '/';
$('wear').href = base + '?flight=scirocco&aboard=walk&deck=13&station=goliath';

function start() {
  const renderer = new T.WebGLRenderer({canvas:$('range'),antialias:true});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const camera = new T.PerspectiveCamera(55,1,.035,85);
  camera.up.set(0,0,1);
  const scene = new T.Scene();
  scene.add(camera);
  const removeHall = buildHall(scene);
  // A soft camera-side reflection separates the graphite armor from the dark lanes.
  const fill = new T.PointLight(0xd9eaff,14,6);
  fill.position.set(-1,1.6,0);
  camera.add(fill);
  const suit = wornGoliath(renderer,true);
  const actor = suit.root;
  scene.add(actor);
  actor.traverse(mesh => {
    if (mesh.isMesh && mesh.material.isMeshStandardMaterial) mesh.castShadow = true;
  });
  const muzzles = {wrist:'Wrist muzzle',rifle:'Rifle muzzle',missile:'Missile muzzle'};
  const sight = createSight(camera,actor);
  const rotor = actor.getObjectByName('Wrist rotor');
  const axis = actor.getObjectByName('Right wrist').position.clone().normalize();
  const round = actor.getObjectByName('Pod round');
  const effects = createEffects(scene);
  const audio = rangeAudio(camera);
  const hud = createVisor($('hud'));
  const drill = createDrill();
  const drones = drill.targets.map(({id}) => {
    const drone = makeDrone(id);
    scene.add(drone.root);
    return drone;
  });

  // Keep the operator behind the firing line. Use the carrier's contact
  // solver for walking, traction, low-g flight and headroom on the range.
  const edge = 10 + GOLIATH.radius;
  const crew = new Crew([
    {x:-edge-1,y:0,hx:1,hy:12,angle:0}, {x:edge+1,y:0,hx:1,hy:12,angle:0},
    {x:0,y:edge+1,hx:12,hy:1,angle:0}, {x:0,y:-4-GOLIATH.radius,hx:12,hy:1,angle:0},
  ],0,{ceiling:9.6,radius:25});
  const gravity = new T.Vector3(0,0,-.38*9.80665);
  const field = () => gravity;
  const controls = rangeInput({
    select,reload:()=>drill.reload(),reset,unlock:audio.unlock,
    toggleView() { visor = !visor; },
    toggleLock() {
      drill.toggleLock();
      $('lock').setAttribute('aria-pressed',String(drill.seeker.enabled));
    },
    toggleBoots() {
      crew.suit.boots = !crew.suit.boots;
      crew.wear(crew.suit,field);
      $('boots').setAttribute('aria-pressed',String(crew.suit.boots));
    },
  });
  let yaw,pitch,visor,constrained,kick,hit,time;
  function select(weapon) {
    drill.select(weapon);
    $('lock').hidden = drill.weapon !== 'missile';
    $('lock').setAttribute('aria-pressed',String(drill.seeker.enabled));
    kick=0;
    for (const b of document.querySelectorAll('button[data-weapon]')) {
      b.setAttribute('aria-pressed',String(b.dataset.weapon===drill.weapon));
    }
  }
  function reset() {
    yaw = -Math.PI/2;
    pitch = time = hit = kick = 0;
    visor = constrained = false;
    crew.velocity.set(0,0,0);
    crew.position.set(0,8,crew.eyeHeight);
    crew.wear(new SuitPhysics(),field);
    suit.face(yaw);
    $('boots').setAttribute('aria-pressed','true');
    drill.reset();
    effects.update(5);
    select('wrist');
  }
  reset();
  if (location.hash === '#visor') {
    visor = true;
    select('rifle');
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect = innerWidth/Math.max(innerHeight,1);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize',resize);

  const forward = new T.Vector3(), right = new T.Vector3(), direction = new T.Vector3();
  const eye = new T.Vector3(), point = new T.Vector3(), travel = new T.Vector3();
  const muzzle = new T.Vector3(), projection = new T.Vector3();
  function follow() {
    // Converge the chase and visor sights at the middle practice target's
    // starting distance. The offset camera keeps the barrel out of the reticle.
    eye.copy(crew.position);
    eye.z -= .032 + .085*suit.landing;
    direction.copy(forward).multiplyScalar(Math.cos(pitch)).setZ(Math.sin(pitch));
    point.copy(eye).addScaledVector(direction,18);
    const c = camera.position;
    const offset = T.MathUtils.clamp(camera.aspect*1.18,.8,1.97);
    c.copy(eye).addScaledVector(direction,-3.23).addScaledVector(right,offset);
    c.z -= .85;
    c.x = T.MathUtils.clamp(c.x,-10.8,10.8);
    c.y = Math.min(c.y,11.25);
    c.z = T.MathUtils.clamp(c.z,.14,9.8);
    // At the walls switch to the faceplate before clipping the helmet.
    constrained = projection.subVectors(eye,c).dot(direction) < (constrained ? 1.2 : .95)
      || projection.subVectors(c,eye).dot(right) < (constrained ? .79 : .76);
    const inside = visor || constrained;
    if (inside) c.copy(eye);
    const fov = inside ? 62 : T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.38/camera.aspect)),55,88);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(point);
    camera.updateMatrixWorld();
    camera.getWorldDirection(direction);
    actor.visible = !inside;
    const view = $('view');
    if (view.getAttribute('aria-pressed') !== String(inside)) {
      view.setAttribute('aria-pressed',String(inside));
      view.querySelector('span').textContent = inside ? 'Chase' : 'Visor';
    }
    return inside;
  }

  function contacts() {
    const targets = [];
    for (const {position,id,health} of drill.targets) {
      if (health<=0) continue;
      const depth = projection.subVectors(position,camera.position).dot(direction);
      if (depth<=camera.near) continue;
      projection.copy(position).project(camera);
      if (Math.abs(projection.x)>1 || Math.abs(projection.y)>1) continue;
      const radius = .9*camera.projectionMatrix.elements[5]/(2*depth);
      targets.push({id,health,radius,distance:position.distanceTo(eye),
        x:(1+projection.x)/2,y:(1-projection.y)/2});
    }
    return targets;
  }

  function advance(dt) {
    const input = controls.read(dt);
    time += dt;
    yaw += input.turn;
    pitch = T.MathUtils.clamp(pitch + input.tilt,-.8,.65);
    forward.set(Math.cos(yaw),Math.sin(yaw),0);
    right.set(forward.y,-forward.x,0);
    travel.copy(forward).multiplyScalar(input.forward).addScaledVector(right,input.right).setZ(input.lift);
    // A deliberate walk leaves the lead hand steady. Shift engages the
    // suit's full pace. Airborne inputs retain full directional thrust.
    if (crew.grounded && !input.jog && !input.lift) {
      travel.clampLength(0,1).multiplyScalar(1.22/GOLIATH.walkSpeed);
    }
    if (input.jump) crew.suit.requestJump();
    crew.step(dt,travel,field);
    const inside = follow();
    const {aimX,aimY} = input;
    const aim = sight.aim(eye,point,aimX,aimY);
    kick *= Math.exp(-dt*15);
    hit = Math.max(0,hit-4*dt);
    // The stowed rifle keeps its suspended reload while the active feed runs.
    const {weapon,rifleSpares,rifleSlot} = drill;
    // Feed can finish and release a held shot during this frame. Bring the
    // hologram and both muzzles back on aim before tracing that shot.
    const exchange = weapon==='rifle' && drill.reloading<=dt ? 0 : drill.rifleReloadProgress;
    suit.update(crew,0,time,dt,aim.yaw,aim.pitch,weapon,kick,exchange,rifleSpares,rifleSlot);
    sight.update(inside ? weapon : undefined,kick,time,aim.pitch,weapon==='rifle' ? exchange : drill.reloadProgress);
    if (inside) muzzle.copy(sight.muzzle(weapon));
    else actor.getObjectByName(muzzles[weapon]).getWorldPosition(muzzle);
    const events = drill.step(dt,input.trigger,camera.position,aim.direction,muzzle,input.single);
    rotor.quaternion.setFromAxisAngle(axis,drill.rotorAngle);
    sight.rotor.quaternion.copy(rotor.quaternion);
    round.visible = drill.chambered;
    for (const event of events) {
      effects.emit(event);
      audio.emit(event);
      if (event.type==='shot') kick = weapon==='rifle' ? 1 : .55;
      if (event.damage>0) hit = 1;
    }
    effects.update(dt,drill.missiles);
    drones.forEach((drone,i) => {
      const target = drill.targets[i];
      drone.root.position.copy(target.position);
      drone.update(time,target.health);
    });
    const {reloading,reloadStage,reloadProgress} = drill;
    hud.update({weapon,ammo:drill.ammo,capacity:drill.capacity,reloading,kills:drill.kills,
      reloadProgress,reloadStage,rifleSpares:drill.rifleSpares,aimX,aimY,altitude:crew.footroom,
      speed:crew.velocity.length(),fuel:crew.suit.fuelKg/GOLIATH.fuelKg*100,
      boost:crew.suit.boosting,boots:crew.suit.boots,aim:inside,hit,seeker:drill.seeker,targets:contacts(),time,yaw,pitch});
    renderer.render(scene,camera);
  }
  advance(0);
  $('loading').hidden = true;
  let previous;
  renderer.setAnimationLoop(stamp => {
    const dt = previous === undefined ? 0 : Math.min(.1,(stamp-previous)/1000);
    previous = stamp;
    if (dt>0 && !controls.paused) advance(dt);
  });
  window.addEventListener('pagehide',e => {
    if (e.persisted) return;
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize',resize);
    for (const item of [sight,suit,...drones,effects,audio,hud]) item.dispose();
    removeHall();
    renderer.dispose();
  });
}

try { start(); }
catch (error) {
  $('loading').textContent = 'Could not start the range. Check that WebGL 2 is enabled, then reload.';
  throw error;
}
