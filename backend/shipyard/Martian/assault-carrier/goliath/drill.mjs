import { QuadraticBezierCurve3, Ray, Sphere, Vector3 } from 'three';
import { rifleReload } from './reload.mjs';
import { rifleSpareCount } from './vestSlots.mjs';

import { hall } from './houseView.mjs';
import { traceHouse } from './houseHits.mjs';
import { blocked } from './houseTrace.mjs';

const stations = [[0,-10,2.048],[8,-15,3.5],[-8,-15,3.5],[4,-26,5.5],[-4,-26,5.5]];
const hz = 120, radius = .9, blastRadius = 5;
// Practice rounds clear the pack at low speed before the motor lights.
const launchTime = .2, launchSpeed = 11, acceleration = 48, topSpeed = 38;
const lockTicks = Math.round(.32 * hz);

function reloadProgress({refill,reload}) {
  const duration = reload*hz;
  return refill ? (duration-refill)/duration : 0;
}

function rifleStage(progress) {
  if (progress < rifleReload.release) return 'reach';
  if (progress < rifleReload.swap) return 'remove';
  if (progress < rifleReload.insert) return 'swap';
  if (progress < rifleReload.seat) return 'insert';
  if (progress < rifleReload.chamber) return 'seat';
  return 'aim';
}

// Eject through the top of the pack, outboard on the operator's left.
// Match the tangent and speed at motor takeover. A guided round keeps its
// own contact, independently of the operator's next selection.
function launch(position,direction,aim,target) {
  const dive = Math.max(0,-direction.z);
  const control = new Vector3(-direction.y,direction.x,0).normalize().multiplyScalar(.65);
  // Carry a steeply aimed round forward before it turns down, so a
  // running operator cannot catch up with the descending arc.
  control.addScaledVector(direction,.3+1.2*dive);
  // Shorten the loft near the deckhead. A diving arc peaks well below
  // its control point, so retain enough lift to clear the shoulder.
  control.z = Math.min(1.3,.8*(hall.max.z-position.z)+dive);
  control.add(position);
  const velocity = aim.clone().sub(control);
  // A very close ceiling or wall can put the reticle inside the turn.
  // Extend that sight line to avoid steering back across the helmet.
  const turn = launchSpeed*launchTime/2;
  if (velocity.lengthSq() < turn*turn) velocity.addScaledVector(direction,turn);
  velocity.setLength(launchSpeed);
  const end = control.clone().addScaledVector(velocity,launchTime/2);
  const arc = new QuadraticBezierCurve3(position,control,end);
  return {arc,velocity,position,previous:position,age:0,target};
}

export function createDrill(squad) {
  const targets = squad?.targets ?? stations.map((_,id) => ({id,position:new Vector3()}));
  const weapons = {
    wrist:{capacity:90,rate:15,damage:18,reload:1.8},
    rifle:{capacity:50,rate:10,damage:42,reload:2},
    missile:{capacity:4,rate:1,reload:2.5},
  };
  const magazines = Object.values(weapons);
  const { rifle } = weapons;
  const missiles = [];
  let weapon, kills, tick, fraction, health, activeTicks, playing;
  const over = () => !!squad && (health === 0 || kills === targets.length);
  function begin() { if (!over()) playing = true; }

  let dwell = 0;
  const seeker = {
    enabled:true,
    target:undefined,
    get progress() { return dwell/lockTicks; },
  };
  function releaseLock() {
    seeker.target = undefined;
    dwell = 0;
  }
  function toggleLock() {
    if (weapon!=='missile') return;
    seeker.enabled = !seeker.enabled;
    releaseLock();
  }

  function reset() {
    seeker.enabled = true;
    releaseLock();
    weapon = 'wrist';
    rifle.stage = '';
    rifle.spares = rifleSpareCount;
    rifle.slot = 0;
    kills = tick = fraction = activeTicks = 0;
    health = 100;
    playing = !squad;
    missiles.length = 0;
    for (const gun of magazines) {
      gun.ammo = gun.capacity;
      gun.ready = gun.refill = 0;
    }
    if (squad) return squad.reset();
    for (const target of targets) {
      target.position.fromArray(stations[target.id]);
      target.health = 100;
      target.respawn = 0;
    }
  }

  function reload() {
    const gun = weapons[weapon];
    if (over() || gun.refill || gun.ammo===gun.capacity) return;
    if (gun===rifle) {
      if (!rifle.spares) return;
      // The hand animation needs the same slot after the magazine leaves the vest.
      rifle.slot = rifleSpareCount-rifle.spares;
      rifle.stage = 'reach';
    }
    gun.refill = gun.reload*hz;
  }

  // The mounted feeds can run unattended. The rifle needs both hands,
  // so changing weapons suspends the exchange at its current pose.
  function feed(gun,events,muzzle) {
    if (!gun.refill || (gun===rifle && weapon!=='rifle')) return;
    if (--gun.refill===0) {
      if (gun===rifle) rifle.stage = '';
      else gun.ammo = gun.capacity;
      return;
    }
    if (gun!==rifle) return;
    const stage = rifleStage(reloadProgress(rifle));
    if (stage===rifle.stage) return;
    rifle.stage = stage;
    if (stage==='remove') rifle.ammo = 0;
    if (stage==='insert') rifle.spares--;
    if (stage==='seat') rifle.ammo = rifle.capacity;
    events.push({type:'reload',weapon,stage,position:muzzle?.clone()});
  }

  function chambered({ammo,ready,rate}) {
    return ammo>0 && tick>=ready-hz/(2*rate);
  }

  // Both the camera ray and missile segments stop at the first surface.
  const sphere = new Sphere(), point = new Vector3();
  function trace(origin,direction) {
    const ray = new Ray(origin,direction);
    const end = ray.intersectBox(hall,new Vector3());
    if (squad) return {end,hit:traceHouse(origin,direction,targets,end)};
    let hit;
    for (const target of targets) {
      if (!target.health || !ray.intersectSphere(sphere.set(target.position,radius),point)) continue;
      if (origin.distanceToSquared(point) < origin.distanceToSquared(end)) {
        end.copy(point);
        hit = target;
      }
    }
    return {end,hit};
  }

  // Aim at another drone to transfer the track. Looking off the drone
  // during acquisition breaks dwell. A completed lock survives hand sway.
  function acquire(origin,direction,count) {
    if (!seeker.enabled || weapon!=='missile') return;
    const {hit} = trace(origin,direction);
    if (seeker.target && (!seeker.target.health ||
        (squad && blocked(origin,seeker.target.position)) ||
        seeker.target.position.clone().sub(origin).normalize().dot(direction)<.75)) releaseLock();
    if (!hit && dwell===lockTicks) return;
    if (hit!==seeker.target) {
      dwell = 0;
      seeker.target = hit;
    }
    if (hit && count) dwell = Math.min(lockTicks,dwell+1);
  }

  function damage(events,event,target,amount) {
    if (!target.health || amount <= 0) return;
    event.damage += Math.min(amount,target.health);
    target.health = Math.max(0,target.health-amount);
    if (!target.health) {
      if (target===seeker.target) releaseLock();
      kills++;
      if (!squad) target.respawn = tick + 3*hz;
      events.push({type:'kill',weapon:event.weapon,position:target.position.clone()});
    }
  }

  function fire(events,origin,direction,muzzle) {
    const gun = weapons[weapon];
    gun.ready = tick + hz/gun.rate;
    if (--gun.ammo === 0) reload();
    const {end,hit} = trace(origin,direction);
    // The hand or pod may protrude through a panel at point-blank range.
    const clipped = squad && (blocked(origin,muzzle) || !hall.containsPoint(muzzle));
    const shot = {type:'shot',weapon,position:(clipped ? origin : muzzle).clone()};
    events.push(shot);
    if (weapon === 'missile') {
      const target = dwell===lockTicks ? seeker.target : undefined;
      missiles.push(launch(shot.position,direction,(target ?? hit)?.position ?? end,target));
    } else {
      shot.end = end;
      const impact = {type:'impact',weapon,position:end,damage:0};
      events.push(impact);
      if (hit) damage(events,impact,hit,gun.damage);
    }
  }

  function fly(events,missile) {
    const {position,arc,velocity} = missile;
    const age = ++missile.age/hz;
    if (!missile.target?.health) missile.target = undefined;
    let next;
    if (age <= launchTime) {
      next = arc.getPoint(age/launchTime);
    } else {
      const speed = Math.min(topSpeed,velocity.length()+acceleration/hz);
      if (missile.target) velocity.subVectors(missile.target.position,position);
      velocity.setLength(speed);
      next = position.clone().addScaledVector(velocity,1/hz);
    }
    const {end} = trace(position,next.clone().sub(position).normalize());
    const contact = position.distanceToSquared(end) <= position.distanceToSquared(next);
    missile.previous = position;
    missile.position = contact ? end : next;
    events.push({type:'trail',weapon:'missile',position,end:missile.position,powered:age>launchTime});
    if (contact) {
      const blast = {type:'blast',weapon:'missile',position:end,damage:0};
      events.push(blast);
      for (const target of targets) {
        if (squad && blocked(end,target.position)) continue;
        const distance = end.distanceTo(target.position);
        damage(events,blast,target,Math.round(100*(blastRadius-distance)/(blastRadius-radius)));
      }
    }
    return contact;
  }

  function move(target) {
    if (target.respawn === tick) target.health = 100;
    if (!target.id) return;
    const t = tick/hz, last = (tick-1)/hz;
    const rate = .49 + .13*target.id;
    const swing = target.id%2 ? 1.45 : -1.45;
    target.position.x += swing*(Math.sin(t*rate)-Math.sin(last*rate));
    target.position.z += .6*(Math.sin(t+target.id)-Math.sin(last+target.id));
  }

  // Integer ticks keep cooldowns, target movement and curved launch sweeps
  // independent of render rate. Resolve even a sub-tick tap immediately,
  // while the weapon, muzzle and camera still match the input.
  function step(dt,trigger,origin,direction,muzzle,single=false) {
    const events = [];
    if (!(dt>0 && Number.isFinite(dt)) || over()) return events;
    if (trigger) begin();
    const gun = weapons[weapon];
    fraction += dt*hz;
    let count = Math.floor(fraction+1e-9);
    fraction -= count;
    do {
      acquire(origin,direction,count);
      if (trigger && !gun.refill && gun.ammo && tick >= gun.ready) {
        fire(events,origin,direction,muzzle);
        if (single) trigger = false;
      }
      if (!count) break;
      tick++;
      for (const item of magazines) feed(item,events,muzzle);
      if (!squad) for (const target of targets) move(target);
      for (let i=missiles.length-1; i>=0; i--) {
        if (fly(events,missiles[i])) missiles.splice(i,1);
      }
      if (squad && playing) {
        activeTicks++;
        if (!over()) {
          const start = events.length;
          squad.step(1/hz,origin,events);
          for (let i=start;i<events.length;i++) {
            if (events[i].type==='hostile') health = Math.max(0,health-events[i].damage);
          }
        }
        if (over()) {
          playing = false;
          releaseLock();
          break;
        }
      }
    } while (--count);
    return events;
  }

  reset();
  return {
    targets,missiles,step,reset,reload,seeker,toggleLock,begin,
    get health() { return health; },
    get playing() { return playing && !over(); },
    get over() { return over(); },
    get elapsed() { return activeTicks/hz; },
    select(name) {
      if (weapon===name || !Object.hasOwn(weapons,name)) return;
      releaseLock();
      weapon = name;
    },
    get weapon() { return weapon; },
    get ammo() { return weapons[weapon].ammo; },
    get capacity() { return weapons[weapon].capacity; },
    // One sixth-turn per shot. The angle repeats when the next bore indexes.
    get rotorAngle() {
      const left = Math.max(0,weapons.wrist.ready-tick-fraction);
      return -Math.PI/3 * left * weapons.wrist.rate/hz;
    },
    get chambered() { return chambered(weapons.missile); },
    get rifleChambered() { return rifle.stage!=='seat' && chambered(rifle); },
    get rifleSpares() { return rifle.spares; },
    get rifleSlot() { return rifle.slot; },
    get rifleReloadProgress() { return reloadProgress(rifle); },
    get reloading() { return weapons[weapon].refill/hz; },
    get reloadProgress() { return reloadProgress(weapons[weapon]); },
    get reloadStage() { return weapon==='rifle' ? rifle.stage : ''; },
    get kills() { return kills; },
  };
}
