import * as T from 'three';
import { Crew } from '../../../../../src/frontend/features/flight/interior/crew.ts';
import { GOLIATH, SuitPhysics } from '../../../../../src/frontend/features/flight/interior/suitPhysics.ts';
import { wornGoliath } from '../../../../../src/frontend/features/flight/interior/wornGoliath.ts';
import { rangeAudio } from './audio.mjs';
import { crouchDrop } from './rig.mjs';
import { createDrill } from './drill.mjs';
import { createEffects } from './effects.mjs';
import { buildHall } from './hall.mjs';
import { createSquad } from './squad.mjs';
import { humanoid } from './humanoid.mjs';
import { createHouseHud } from './houseHud.mjs';
import { houseObstacles, houseBounds } from './houseFloor.mjs';
import { blocked } from './houseTrace.mjs';
import { alignShot, confined } from './houseView.mjs';
import { missionWorld } from './missionWorld.mjs';
import { missionState, missionObstacles, exercise } from './missionState.mjs';
import { bodyCamera } from './bodyCamera.mjs';
import { missionHud } from './missionHud.mjs';
import { squadRadio } from './squadRadio.mjs';
import { soldier } from './soldier.mjs';
import { spawn } from './houseLayout.mjs';
import { createVisor } from './hud.mjs';
import { makeDrone } from './drone.mjs';
import { rangeInput } from './rangeInput.mjs';
import { createSight } from './sight.mjs';

const $ = id => document.getElementById(id);
const base = location.protocol === 'file:' ? 'http://127.0.0.1:5173/'
  : location.pathname.includes('/shipyard/scirocco/') ? '../../' : '/';
$('wear').href = base + '?flight=scirocco&aboard=walk&deck=13&station=goliath';

function start() {
  const mode = exercise(location.hash);
  const house = mode!=='lanes', mission = mode==='earth' || mode==='ship';
  document.body.classList.toggle('mission',mission);
  $('scenario').value = mode;
  $('scenario').onchange = () => { location.hash = $('scenario').value; };
  $('mode').href = house ? '#lanes' : '#house';
  $('mode').textContent = house ? 'Lanes' : 'CQB';
  // Recreate the scene and controls when navigating between exercises.
  window.addEventListener('hashchange',() => location.reload());
  const renderer = new T.WebGLRenderer({canvas:$('range'),antialias:true});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const camera = new T.PerspectiveCamera(55,1,.035,mission ? 185 : 85);
  camera.up.set(0,0,1);
  const scene = new T.Scene();
  scene.add(camera);
  const cameraMotion = bodyCamera();
  const steady = window.matchMedia('(prefers-reduced-motion: reduce)');
  let radio, operation, plan, field, world, effects, status, drill, drones, crew, bodies;
  let transfer, focus = 0, elapsed = 0;
  const removeHall = mission ? null : buildHall(scene,house);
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
  const hud = createVisor($('hud'));
  const gravity = new T.Vector3(0,0,-(mode==='earth' ? 1 : .38)*9.80665);
  const acceleration = () => gravity;
  let audio;
  function unload() {
    for (const unit of drones) {
      unit.root.removeFromParent();
      unit.dispose();
    }
    status?.dispose();
    effects.dispose();
    world?.dispose();
  }
  function stage(deck=1) {
    if (drill) unload();
    if (mission) {
      radio = squadRadio();
      operation = missionState(mode,deck);
      ({plan,field} = operation);
      world = missionWorld(scene,plan);
    }
    if (audio) audio.setPlan(plan);
    else audio = rangeAudio(camera,plan);
    effects = createEffects(scene,house,field);
    if (mission) status = missionHud($('hud'),plan);
    else if (house) status = createHouseHud($('hud'));
    drill = createDrill(house ? createSquad(field) : undefined,field);
    drones = drill.targets.map(({id}) => {
      const unit = mission ? soldier(id,field) : house ? humanoid(id) : makeDrone(id);
      scene.add(unit.root);
      return unit;
    });
    const edge = 10 + GOLIATH.radius;
    const walls = mission ? missionObstacles(plan) : house ? houseObstacles : [
      {x:-edge-1,y:0,hx:1,hy:12,angle:0}, {x:edge+1,y:0,hx:1,hy:12,angle:0},
      {x:0,y:edge+1,hx:12,hy:1,angle:0}, {x:0,y:-4-GOLIATH.radius,hx:12,hy:1,angle:0},
    ];
    // The lift collars, service trays and façade lintel cap suit boosts.
    const bounds = mission ? {ceiling:4.65,radius:60} : house ? houseBounds : {ceiling:9.6,radius:25};
    crew = new Crew(walls,0,bounds);
    bodies = house ? drill.targets.map(() => {
      const body = {x:0,y:0,hx:.23,hy:.23,angle:0,c:1,s:0,maxZ:0};
      crew.obstacles.push(body);
      return body;
    }) : [];
  }
  stage();
  function syncBodies() {
    bodies.forEach((body,i) => {
      const {position,health} = drill.targets[i];
      body.x = position.x;
      body.y = position.y;
      body.maxZ = health ? 1.97 : 0;
    });
  }
  const controls = rangeInput({
    mission, interact, canInteract:available,
    select,reload,reset,unlock:audio.unlock,
    toggleCrouch() { setCrouch(!duck); },
    toggleView() { visor = !visor; },
    toggleLock() {
      drill.toggleLock();
      $('lock').setAttribute('aria-pressed',String(drill.seeker.enabled));
    },
    toggleBoots() {
      crew.suit.boots = !crew.suit.boots;
      crew.wear(crew.suit,acceleration);
      $('boots').setAttribute('aria-pressed',String(crew.suit.boots));
    },
  });
  let yaw,pitch,visor,constrained,kick,hit,time,duck,crouch,noticeUntil;
  function setCrouch(value) {
    duck = value;
    $('crouch').setAttribute('aria-pressed',String(duck));
  }
  function reload() {
    drill.reload();
    if (!drill.reloading) noticeUntil = time+1.6;
  }
  function select(weapon) {
    noticeUntil = 0;
    drill.select(weapon);
    $('lock').hidden = drill.weapon !== 'missile';
    $('lock').setAttribute('aria-pressed',String(drill.seeker.enabled));
    kick=0;
    for (const b of document.querySelectorAll('button[data-weapon]')) {
      b.setAttribute('aria-pressed',String(b.dataset.weapon===drill.weapon));
    }
  }
  function reset() {
    if (mission) stage();
    else drill.reset();
    transfer = undefined;
    elapsed = 0;
    arrive();
  }
  function arrive(suitState=new SuitPhysics(),weapon=house ? 'rifle' : 'wrist') {
    const start = plan?.spawn ?? spawn;
    yaw = -Math.PI/2;
    time = hit = kick = crouch = focus = 0;
    constrained = false;
    setCrouch(false);
    visor = house;
    cameraMotion.reset();
    syncBodies();
    const first = drill.targets[0].position;
    pitch = mission ? -.037 : house ? Math.atan2(first.z-(GOLIATH.eyeHeight-.032),start.y-first.y) : 0;
    crew.velocity.set(0,0,0);
    crew.position.set(start.x,start.y,crew.eyeHeight);
    crew.wear(suitState,acceleration);
    suit.face(yaw);
    $('boots').setAttribute('aria-pressed',String(suitState.boots));
    effects.update(5);
    select(weapon);
  }
  arrive();
  function available() {
    if (!mission || transfer || drill.over || !crew.grounded) return null;
    return operation.action(crew.position,drill.kills===drill.targets.length);
  }
  function interact() {
    const action = available();
    if (action==='breach') {
      operation.breach();
      drill.begin();
      audio.emit({type:action,position:new T.Vector3(plan.gate.x,plan.gate.y,1.5)});
    } else if (action==='lift') {
      transfer = {time:0,to:plan.deck+1};
      audio.emit({type:action,position:crew.position.clone()});
    }
  }
  function ride(dt) {
    transfer.time += dt;
    if (transfer.time>=1.1 && transfer.to!==plan.deck) {
      const {suit} = crew;
      const supplies = drill.supplies(), weapon = drill.weapon;
      elapsed += drill.elapsed;
      stage(transfer.to);
      drill.restore(supplies);
      arrive(suit,weapon);
    }
    if (transfer.time>=1.6) transfer = undefined;
  }
  if (location.hash === '#lanes-visor') {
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
  function follow(dt,aiming,lean) {
    // Converge the chase and visor sights at the middle practice target's
    // starting distance. The offset camera keeps the barrel out of the reticle.
    eye.copy(crew.position);
    eye.z -= .032 + .085*suit.landing + crouchDrop*crouch;
    field?.lean.update(eye,right,crew.grounded ? lean : 0,dt);
    direction.copy(forward).multiplyScalar(Math.cos(pitch)).setZ(Math.sin(pitch));
    point.copy(eye).addScaledVector(direction,house ? 12 : 18);
    const c = camera.position;
    const offset = T.MathUtils.clamp(camera.aspect*1.18,.8,1.97);
    c.copy(eye).addScaledVector(direction,-3.23).addScaledVector(right,offset);
    c.z += house ? .25 : -.85;
    if (mission) {
      // Retract the boom as it approaches an outer wall. Keep the
      // unobstructed shoulder shot when there is still room behind us.
      const {minX,maxX,minY,maxY} = plan.bounds;
      c.x = T.MathUtils.clamp(c.x,minX+.3,maxX-.3);
      c.y = T.MathUtils.clamp(c.y,minY+.3,maxY-.3);
      c.z = T.MathUtils.clamp(c.z,.3,crew.ceiling-.05);
    } else {
      c.x = T.MathUtils.clamp(c.x,-10.8,10.8);
      c.y = T.MathUtils.clamp(c.y,-37.5,11.25);
      c.z = T.MathUtils.clamp(c.z,.14,9.8);
    }
    // At the walls switch to the faceplate before clipping the helmet.
    constrained = projection.subVectors(eye,c).dot(direction) < (constrained ? 1.2 : .95)
      || projection.subVectors(c,eye).dot(right) < (constrained ? .79 : .76);
    const inside = visor || aiming || constrained || (house && (field?.confined ?? confined)(eye,c));
    if (inside) c.copy(eye);
    if (mission) {
      focus = T.MathUtils.damp(focus,aiming ? 1 : 0,22,dt);
      if (focus>.988) focus = 1;
    }
    const fov = inside ? (mission ? 68-19*focus : 62) : T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.38/camera.aspect)),55,88);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(point);
    if (mission) cameraMotion.update(camera,crew,dt,{inside,aiming,kick,crouch});
    if (mission && inside && !steady.matches) camera.rotateZ(-.067*field.lean.amount);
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
    const occluded = field?.blocked ?? blocked;
    for (const {position,id,health} of drill.targets) {
      if (health<=0 || (house && (occluded(eye,position) || occluded(camera.position,position)))) continue;
      const depth = projection.subVectors(position,camera.position).dot(direction);
      if (depth<=camera.near) continue;
      projection.copy(position).project(camera);
      if (Math.abs(projection.x)>1 || Math.abs(projection.y)>1) continue;
      const radius = (house ? .38 : .9)*camera.projectionMatrix.elements[5]/(2*depth);
      targets.push({id,health,radius,distance:position.distanceTo(eye),
        x:(1+projection.x)/2,y:(1-projection.y)/2});
    }
    return targets;
  }

  function advance(dt) {
    let input = controls.read(dt);
    if (transfer) {
      ride(dt);
      input = {forward:0,right:0,lift:0,turn:0,tilt:0,aimX:0,aimY:0};
    }
    if (drill.over) {
      // The last impact still has a fall, a flash and a cloud of debris.
      if (mission) {
        if (document.pointerLockElement) document.exitPointerLock();
        time += dt;
        drones.forEach((unit,i) => {
          const target = drill.targets[i];
          if (target.health>0) {
            target.velocity.set(0,0,0);
            target.aim = target.flash = 0;
          }
          unit.update(time,target,dt);
        });
        effects.update(dt,[]);
        world.update(eye,dt);
      }
      renderer.render(scene,camera);
      return;
    }
    if (input.jump || input.lift>0) setCrouch(false);
    if (input.jump || input.lift || input.forward || input.right || input.lean) drill.begin();
    time += dt;
    yaw += input.turn;
    pitch = T.MathUtils.clamp(pitch + input.tilt,-.8,.65);
    forward.set(Math.cos(yaw),Math.sin(yaw),0);
    right.set(forward.y,-forward.x,0);
    travel.copy(forward).multiplyScalar(input.forward).addScaledVector(right,input.right).setZ(input.lift);
    // A deliberate walk leaves the lead hand steady. Shift engages the
    // suit's full pace. Airborne inputs retain full directional thrust.
    crouch = T.MathUtils.damp(crouch,duck && crew.grounded ? 1 : 0,14,dt);
    if (crew.grounded && !input.lift) {
      const pace = T.MathUtils.lerp(input.jog ? GOLIATH.walkSpeed : mission ? (input.aiming ? 1.1 : 1.85) : 1.22,.86,crouch);
      travel.clampLength(0,1).multiplyScalar(pace/GOLIATH.walkSpeed);
    }
    if (input.jump) crew.suit.requestJump();
    syncBodies();
    crew.step(dt,travel,acceleration);
    operation?.visit(crew.position);
    const inside = follow(dt,mission && !!input.aiming,input.lean);
    if (world?.update(eye,dt)) operation.open(crew.obstacles);
    const {aimX,aimY} = input;
    const aim = sight.aim(eye,point,aimX,aimY);
    kick *= Math.exp(-dt*15);
    hit = Math.max(0,hit-4*dt);
    // The stowed rifle keeps its suspended reload while the active feed runs.
    const {weapon,rifleSpares,rifleSlot} = drill;
    // Feed can finish and release a held shot during this frame. Bring the
    // hologram and both muzzles back on aim before tracing that shot.
    const exchange = weapon==='rifle' && drill.reloading<=dt ? 0 : drill.rifleReloadProgress;
    suit.update(crew,0,time,dt,aim.yaw,aim.pitch,weapon,kick,exchange,rifleSpares,rifleSlot,crouch,field?.lean.amount);
    sight.update(inside ? weapon : undefined,kick,time,aim.pitch,weapon==='rifle' ? exchange : drill.reloadProgress,
      mission ? focus : 1,crew.velocity.length()/GOLIATH.walkSpeed);
    if (inside) muzzle.copy(sight.muzzle(weapon));
    else actor.getObjectByName(muzzles[weapon]).getWorldPosition(muzzle);
    const ray = house ? (field?.alignShot ?? alignShot)(eye,camera.position,aim.direction,drill.targets)
      : {origin:camera.position,direction:aim.direction};
    const events = drill.step(dt,input.trigger,ray.origin,ray.direction,muzzle,input.single);
    const call = mission && drill.playing && !transfer && radio(drill.elapsed,drill.targets,events,eye);
    if (call) audio.emit(call);
    if (input.reloadAfterShot) reload();
    if (drill.over && document.pointerLockElement) document.exitPointerLock();
    rotor.quaternion.setFromAxisAngle(axis,drill.rotorAngle);
    sight.rotor.quaternion.copy(rotor.quaternion);
    round.visible = drill.chambered;
    for (const event of events) {
      effects.emit(event);
      audio.emit(event);
      if (event.type==='shot') kick = weapon==='rifle' ? 1 : .55;
      if (event.type!=='hostile' && event.damage>0) hit = 1;
    }
    effects.update(dt,drill.missiles);
    drones.forEach((drone,i) => {
      const target = drill.targets[i];
      if (house) drone.update(time,target,dt);
      else {
        drone.root.position.copy(target.position);
        drone.update(time,target.health);
      }
    });
    const {reloading,reloadStage,reloadProgress} = drill;
    if (mission) {
      const action = available(), key = $('interact');
      key.hidden = !action;
      if (action) {
        const prompt = action==='lift' ? 'Tap E · Take lift' : mode==='ship' ? 'Tap E · Breach hull' : 'Tap E · Breach gate';
        if (key.textContent!==prompt) key.textContent = prompt;
      }
    }
    if (house) status.update({health:drill.health,kills:drill.kills,total:drones.length,
      time:elapsed+drill.elapsed,crouch,events,playing:drill.playing,over:drill.over,
      eye,yaw,call,lean:field?.lean.amount,armor:drill.armor,entered:plan?.entered,
      transition:transfer ? 'Lift · Deck 0'+transfer.to : '',transitionProgress:transfer ? transfer.time/1.6 : 0});
    hud.update({weapon,ammo:drill.ammo,reloadRequested:time<noticeUntil,capacity:drill.capacity,reloading,kills:drill.kills,
      reloadProgress,reloadStage,rifleSpares:drill.rifleSpares,aimX,aimY,altitude:crew.footroom,
      speed:crew.velocity.length(),fuel:crew.suit.fuelKg/GOLIATH.fuelKg*100,
      boost:crew.suit.boosting,boots:crew.suit.boots,aim:inside,
      lowReady:mission && inside && weapon==='rifle' && focus<1,hit,seeker:drill.seeker,targets:contacts(),time,yaw,pitch});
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
    unload();
    for (const item of [sight,suit,audio,hud]) item.dispose();
    removeHall?.();
    renderer.dispose();
  });
}

try { start(); }
catch (error) {
  $('loading').textContent = 'Could not start the range. Check that WebGL 2 is enabled, then reload.';
  throw error;
}
