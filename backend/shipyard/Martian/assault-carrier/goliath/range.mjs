import * as T from 'three';
import { Crew } from '../../../../../src/frontend/features/flight/interior/crew.ts';
import { GOLIATH, SuitPhysics } from '../../../../../src/frontend/features/flight/interior/suitPhysics.ts';
import { wornGoliath } from '../../../../../src/frontend/features/flight/interior/wornGoliath.ts';
import { rangeAudio } from './audio.mjs';
import { rangeMotion, followCamera } from './rangeMotion.mjs';
import { createObstacleLean } from './lean.mjs';
import { createFireteam } from './fireteam.mjs';
import { createMouseSettings } from './mouse.mjs';
import { warmup } from './warmup.mjs';
import { squadInspector } from './squadInspector.mjs';
import { createDrill } from './drill.mjs';
import { createEffects } from './effects.mjs';
import { buildHall } from './hall.mjs';
import { createSquad } from './squad.mjs';
import { humanoid } from './humanoid.mjs';
import { createHouseHud } from './houseHud.mjs';
import { houseObstacles, houseBounds } from './houseFloor.mjs';
import { blocked } from './houseTrace.mjs';
import { alignShot } from './houseView.mjs';
import { flightAccess, ladderStart } from './flightAccess.mjs';
import { ladderHands } from './ladderHands.mjs';
import { missionWorld } from './missionWorld.mjs';
import { missionState, missionObstacles, exercise } from './missionState.mjs';
import { bodyCamera } from './bodyCamera.mjs';
import { missionHud } from './missionHud.mjs';
import { squadRadio } from './squadRadio.mjs';
import { soldier } from './soldier.mjs';
import { spawn } from './houseLayout.mjs';
import { drawTacticalMap } from './tacticalMap.mjs';
import { createVisor } from './hud.mjs';
import { makeDrone } from './drone.mjs';
import { rangeInput } from './rangeInput.mjs';
import { createSight } from './sight.mjs';

const prompts = {
  seal:'F · Seal & start drill', breach:'F · Breach gate', lift:'F · Take lift',
  climb:'F · Open hatch & climb', descend:'F · Climb down',
};
const $ = id => document.getElementById(id);
const base = location.protocol === 'file:' ? 'http://127.0.0.1:5173/'
  : location.pathname.includes('/shipyard/scirocco/') ? '../../' : '/';
$('wear').href = base + '?flight=scirocco&aboard=walk&deck=13&station=goliath';

function start() {
  const mode = exercise(location.hash);
  const house = mode!=='lanes', mission = mode==='earth' || mode==='ship' || mode==='trainer';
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
  const mouse = createMouseSettings();
  let pendingWarmup = true;
  const inspector = squadInspector();
  let wing, leanController, radio, operation, plan, field, world, effects, status, drill, drones, crew, bodies;
  let ladder, transfer, focus = 0, elapsed = 0;
  const removeHall = mission ? null : buildHall(scene,house);
  // A soft camera-side reflection separates the graphite armor from the dark lanes.
  const fill = new T.PointLight(0xd9eaff,mission ? 7 : 14,mission ? 4 : 6);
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
  const hands = mode==='earth' ? ladderHands(actor) : null;
  if (hands) scene.add(hands.root);
  const rotor = actor.getObjectByName('Wrist rotor');
  const axis = actor.getObjectByName('Right wrist').position.clone().normalize();
  const round = actor.getObjectByName('Pod round');
  const hud = createVisor($('hud'));
  const radar = $('hud-radar');
  const gravity = new T.Vector3(0,0,-(mode==='earth' ? 1 : .38)*9.80665);
  const acceleration = () => gravity;
  let audio;
  function unload() {
    for (const unit of drones) {
      unit.root.removeFromParent();
      unit.dispose();
    }
    wing?.dispose();
    status?.dispose();
    effects.dispose();
    world?.dispose();
  }
  function stage(deck=1,healths=[]) {
    pendingWarmup = true;
    if (drill) unload();
    if (mission) {
      operation = missionState(mode,deck);
      ({plan,field} = operation);
      world = missionWorld(scene,plan);
      if (hands) {
        ladder = flightAccess(world.moveHatch);
        hands.update(0);
      }
      radio = squadRadio(plan,field.blocked);
    }
    if (audio) audio.setPlan(plan);
    else audio = rangeAudio(camera,plan);
    effects = createEffects(scene,house,field);
    if (mission) status = missionHud($('hud'),plan);
    else if (house) status = createHouseHud($('hud'));
    const edge = 10 + GOLIATH.radius;
    const walls = mission ? missionObstacles(plan) : house ? houseObstacles : [
      {x:-edge-1,y:0,hx:1,hy:12,angle:0}, {x:edge+1,y:0,hx:1,hy:12,angle:0},
      {x:0,y:edge+1,hx:12,hy:1,angle:0}, {x:0,y:-4-GOLIATH.radius,hx:12,hy:1,angle:0},
    ];
    leanController = field?.lean ?? createObstacleLean(walls);
    drill = createDrill(house ? createSquad(field,leanController) : undefined,field);
    if (mission) {
      wing = createFireteam({scene,makeSuit:()=>wornGoliath(renderer,true),plan,field,drill,
        healths,floor:world.floor});
    }
    drones = drill.targets.map(({id}) => {
      const unit = mission ? soldier(id,field) : house ? humanoid(id) : makeDrone(id);
      scene.add(unit.root);
      return unit;
    });
    // The lift collars, service trays and façade lintel cap suit boosts.
    const bounds = mission ? {ceiling:plan.trainer ? 3.42 : 4.65,radius:60} : house ? houseBounds : {ceiling:9.6,radius:25};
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
    mission, interact, mouse, isOver:()=>drill.over, toggleDiagnostics() { inspector.toggle(); },
    select,reload,reset,unlock:audio.unlock,
    toggleCrouch() { if (!ladder?.moving) setCrouch(!duck); },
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
    if (ladder?.moving || ladder?.upper) return;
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
    const inspect = !!ladder && location.hash==='#chariot';
    const start = inspect ? ladderStart : plan?.insertion ?? plan?.spawn ?? spawn;
    leanController.reset();
    yaw = inspect || (plan?.trainer && plan.deck>1) ? Math.PI/2 : -Math.PI/2;
    time = hit = kick = crouch = focus = 0;
    constrained = false;
    setCrouch(false);
    visor = house;
    cameraMotion.reset();
    sight.carry(0,0,true);
    syncBodies();
    const first = drill.targets[0].position;
    pitch = plan?.airlock ? .05 : mission ? -.037 : house ? Math.atan2(first.z-(GOLIATH.eyeHeight-.032),start.y-first.y) : 0;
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
    if (!mission || (!world.ready && !plan.airlock?.open) || transfer || drill.over || !crew.grounded) return null;
    if (ladder?.moving) return null;
    return ladder?.action(crew.position) ?? operation.action(crew.position,drill.kills===drill.targets.length);
  }
  function interact() {
    const action = available();
    if (action==='climb' || action==='descend') {
      if (ladder.begin(crew,yaw,pitch)) {
        leanController.reset();
        cameraMotion.reset();
        setCrouch(false);
        crouch = focus = 0;
        audio.emit({type:'unseal',reduced:mouse.reducedMotion});
      }
    } else if (action==='seal' && operation.seal(crew.obstacles,crew.position)) {
      crew.velocity.set(0,0,0);
      crew.suit.resetMotion();
      leanController.reset();
      setCrouch(false);
      audio.emit({type:'unseal',reduced:mouse.reducedMotion});
    } else if (action==='breach') {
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
      stage(transfer.to,wing.members.map(member=>member.health));
      drill.restore(supplies);
      arrive(suit,weapon);
    }
    if (transfer.time>=1.6) transfer = undefined;
  }
  if (location.hash === '#lanes-visor') {
    visor = true;
    select('rifle');
  }
  const quality = $('quality');
  const storageKey = 'goliath.graphics';
  // Standalone pages can run with storage disabled.
  try {
    const saved = localStorage.getItem(storageKey);
    if ([...quality.options].some(option => option.value===saved)) quality.value = saved;
  } catch { /* Use the selected default. */ }
  quality.onchange = () => {
    pendingWarmup = true;
    try { localStorage.setItem(storageKey,quality.value); } catch { /* Current run only. */ }
    resize();
  };
  function resize() {
    const fast = quality.value==='fast';
    renderer.shadowMap.enabled = !fast;
    // Limit physical pixels as well as device ratio on ultrawide displays.
    const budget = fast ? 1.2e6 : quality.value==='high' ? 8.3e6 : 3.7e6;
    const ratio = fast ? .8 : quality.value==='high' ? 2 : 1.75;
    renderer.setPixelRatio(Math.min(devicePixelRatio,ratio,Math.sqrt(budget/(innerWidth*innerHeight))));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect = innerWidth/Math.max(innerHeight,1);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize',resize);

  const forward = new T.Vector3(), right = new T.Vector3(), direction = new T.Vector3();
  const eye = new T.Vector3(), point = new T.Vector3(), travel = new T.Vector3();
  const muzzle = new T.Vector3(), projection = new T.Vector3();
  const motion = {camera,cameraMotion,forward,right,travel,eye,point,direction,projection,
    house,mission,walkSpeed:GOLIATH.walkSpeed};
  function follow(dt,input,floor) {
    const frame = followCamera(motion,dt,input,{crew,field,leanController,pitch,crouch,landing:suit.landing,
      kick,visor,constrained,focus,floor,shake:world?.shake,steady:mouse.reducedMotion});
    const {inside} = frame;
    constrained = frame.constrained;
    focus = frame.focus;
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
        world.contacts?.(drones);
        effects.update(dt,[]);
        world.update(eye,dt,mouse.reducedMotion);
      }
      inspector.update({dt,mode,plan,field,eye,yaw,drill,wing,events:[]});
      renderer.render(scene,camera);
      return;
    }
    // Move the cabin and release the hull collider before solving the pose.
    // Looking around stays live while the restraint is engaged.
    if (world) {
      if (world.update(eye,dt,mouse.reducedMotion)) operation.open(crew.obstacles);
      if (world.contact) audio.emit({type:'touchdown',reduced:mouse.reducedMotion});
      if (world.bang) {
        // Alert the watch to the noise. The pressure doors still block
        // sight, rounds and movement until both leaves have withdrawn.
        drill.begin();
        audio.emit({type:'breach',position:new T.Vector3(plan.gate.x,plan.gate.y,1.5),reduced:mouse.reducedMotion});
      }
      if (world.unseal) audio.emit({type:'unseal',reduced:mouse.reducedMotion});
      if (plan.airlock?.open) {
        input.jump = false;
        input.lift = 0;
      } else if (!world.ready) {
        input = {forward:0,right:0,lift:0,turn:input.turn,tilt:input.tilt,aimX:0,aimY:0};
      } else if (world.floor(crew.position.x,crew.position.y)>0) {
        // The raised aisle has only suit-height clearance.
        input.jump = false;
        input.lift = 0;
      }
    }
    const climbing = ladder?.step(crew,dt,mouse.reducedMotion);
    const staging = !!plan?.airlock && !world.ready;
    const safe = !!climbing || !!ladder?.upper || staging;
    if (climbing) {
      ({yaw,pitch} = climbing);
      input = {forward:0,right:0,lift:0,aimX:0,aimY:0};
    } else if (safe) {
      // Keep the two-seat cockpit clear of raised weapons and jet thrust.
      input.aiming = input.trigger = input.single = input.jog = false;
      input.lean = 0;
    }
    if (input.jump || input.lift>0) setCrouch(false);
    if (!staging && (input.jump || input.lift || input.forward || input.right || input.lean ||
        (mission && inspector.visible && world.ready && !transfer))) drill.begin();
    time += dt;
    ({yaw,pitch,crouch} = rangeMotion(motion,dt,input,{yaw,pitch,crouch,duck,grounded:crew.grounded,suit:crew.suit}));
    if (input.jump) crew.suit.requestJump();
    syncBodies();
    if (!climbing) crew.step(dt,travel,acceleration);
    operation?.visit(crew.position);
    const floor = climbing?.floor ?? (ladder?.upper ? ladder.floor : world?.floor(crew.position.x,crew.position.y) ?? 0);
    const inside = follow(dt,input,floor);
    hands?.update(climbing?.progress ?? 0,eye);
    const {aimX,aimY} = input;
    const aim = sight.aim(eye,point,aimX,aimY);
    kick *= Math.exp(-dt*15);
    hit = Math.max(0,hit-4*dt);
    // The stowed rifle keeps its suspended reload while the active feed runs.
    const {weapon,rifleSpares,rifleSlot} = drill;
    // Feed can finish and release a held shot during this frame. Bring the
    // hologram and both muzzles back on aim before tracing that shot.
    const exchange = weapon==='rifle' && drill.reloading<=dt ? 0 : drill.rifleReloadProgress;
    const {sprint,slide} = crew.suit;
    const carry = sight.carry(sprint,dt,input.trigger || input.single);
    suit.update(crew,floor,time,dt,aim.yaw,aim.pitch,weapon,kick,exchange,rifleSpares,rifleSlot,crouch,leanController.amount,carry,slide);
    sight.update(inside && !safe ? weapon : undefined,kick,time,aim.pitch,weapon==='rifle' ? exchange : drill.reloadProgress,
      focus,crew.velocity.length()/GOLIATH.walkSpeed,carry,slide);
    if (safe) muzzle.copy(eye);
    else if (inside) muzzle.copy(sight.muzzle(weapon));
    else actor.getObjectByName(muzzles[weapon]).getWorldPosition(muzzle);
    const ray = house ? (field?.alignShot ?? alignShot)(eye,camera.position,aim.direction,drill.targets)
      : {origin:camera.position,direction:aim.direction};
    const events = drill.step(dt,!safe && input.trigger,ray.origin,ray.direction,muzzle,!safe && input.single);
    if (wing) events.push(...wing.update(dt,eye,world.ready && !transfer && !drill.over,yaw,world.boarding,world.cabinTime));
    const call = mission && drill.playing && !transfer && radio(drill.elapsed,drill.targets,events,eye,wing);
    inspector.update({dt,mode,plan,field,eye,yaw,drill,wing,events,call});
    if (call) audio.emit(call);
    if (input.reloadAfterShot) reload();
    if (drill.over && document.pointerLockElement) document.exitPointerLock();
    rotor.quaternion.setFromAxisAngle(axis,drill.rotorAngle);
    sight.rotor.quaternion.copy(rotor.quaternion);
    round.visible = drill.chambered;
    for (const event of events) {
      effects.emit(event);
      audio.emit(event);
      if (event.wing) continue;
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
    world?.contacts?.(drones);
    const {reloading,reloadStage,reloadProgress} = drill;
    if (mission) {
      const action = available(), key = $('interact');
      key.hidden = !action;
      if (action) {
        const prompt = prompts[action];
        if (key.textContent!==prompt) key.textContent = prompt;
      }
    }
    const canSlide = !safe && crew.grounded && !duck && crew.suit.canSlide(crew.velocity);
    const stance = canSlide ? 'Slide' : duck ? 'Stand' : 'Crouch';
    if ($('stance-label').textContent!==stance) $('stance-label').textContent = stance;
    document.body.classList.toggle('on-ladder',safe);
    document.body.classList.toggle('slide-ready',canSlide);
    if (house) status.update({health:drill.health,kills:drill.kills,total:drones.length,
      time:elapsed+drill.elapsed,crouch,sprint,slide,allies:wing?.members.map(member=>member.health),events,playing:drill.playing,over:drill.over,
      eye,yaw,call,inCabin:!!ladder && floor>=ladder.floor,phase:ladder?.label || world?.phase,ally:wing?.health,lean:leanController.amount,armor:drill.armor,entered:plan?.entered,
      transition:transfer ? 'Lift · Deck 0'+transfer.to : '',transitionProgress:transfer ? transfer.time/1.6 : 0});
    if (inside) drawTacticalMap(radar,{plan,field,wing,drill,eye,yaw,mode});
    hud.update({weapon,sprint,slide,armor:house ? drill.armor : undefined,health:house ? drill.health : undefined,ammo:drill.ammo,reloadRequested:time<noticeUntil,capacity:drill.capacity,reloading,kills:drill.kills,
      reloadProgress,reloadStage,rifleSpares:drill.rifleSpares,aimX,aimY,altitude:crew.footroom,
      speed:crew.velocity.length(),fuel:crew.suit.fuelKg/GOLIATH.fuelKg*100,
      boost:crew.suit.boosting,boots:crew.suit.boots,aim:inside,
      crouch,lean:leanController.amount,lowReady:inside && weapon==='rifle' && focus<1,hit,seeker:drill.seeker,targets:contacts(),time,yaw,pitch});
    if (pendingWarmup) {
      warmup(renderer,scene,camera);
      pendingWarmup = false;
    }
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
    hands?.dispose();
    inspector.dispose();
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
