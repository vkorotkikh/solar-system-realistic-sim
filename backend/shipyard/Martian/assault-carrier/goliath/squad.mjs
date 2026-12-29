import { MathUtils, Vector3 } from 'three';
import { starts as houseStarts } from './houseLayout.mjs';
import { blocked as houseBlocked } from './houseTrace.mjs';
import { createRouter, walkable as houseWalkable } from './route.mjs';
import { createTeamPlan } from './teamPlan.mjs';
import { createDroneFire } from './droneFire.mjs';

const arrivalSq = .04**2, topSpeed = 2.6;

function face(target,point,dt) {
  const {position,yaw} = target;
  const angle = Math.atan2(point.y-position.y,point.x-position.x)-yaw;
  const turn = Math.atan2(Math.sin(angle),Math.cos(angle));
  target.yaw += MathUtils.clamp(turn,-5*dt,5*dt);
}

// Turn an approaching velocity into a sidestep. If the operator keeps
// advancing, give ground even when holding a station.
function separate({position,velocity},other,spacing) {
  const x = position.x-other.x, y = position.y-other.y;
  const distanceSq = x*x+y*y;
  if (!distanceSq || distanceSq>=(spacing+.4)**2) return;
  const r = Math.sqrt(distanceSq);
  const outward = (x*velocity.x+y*velocity.y)/r;
  const limit = (spacing-r)*7;
  if (outward>=limit) return;
  const correction = (limit-outward)/r;
  const pass = Math.min(1.4,Math.max(0,-outward))/r;
  velocity.x += x*correction-y*pass;
  velocity.y += y*correction+x*pass;
}

export function createSquad(field) {
  const starts = field?.plan.starts ?? houseStarts;
  const blocked = field?.blocked ?? houseBlocked;
  const walkable = field?.walkable ?? houseWalkable;
  const route = field?.route ?? createRouter();
  const gate = field?.plan.gate;
  const targets = starts.map((_,id) => ({id,position:new Vector3(),velocity:new Vector3()}));
  const paths = targets.map(() => []);
  const sensor = new Vector3(), next = new Vector3(), desired = new Vector3();
  let plan, fire, time, nextPlan, gateOpen, strength, sighted;

  function reset() {
    plan = createTeamPlan(field);
    fire = createDroneFire(field);
    gateOpen = gate?.open;
    time = nextPlan = 0;
    strength = targets.length;
    sighted = false;
    for (const target of targets) {
      const {x,y} = starts[target.id];
      target.position.set(x,y,1.38);
      target.velocity.set(0,0,0);
      Object.assign(target,{health:100,yaw:Math.PI/2,speed:0,aim:0,flash:0,
        visible:false,role:'patrol',contact:null,goal:null});
      if (field) {
        const {spawn} = field.plan;
        target.yaw = Math.atan2(spawn.y-y,spawn.x-x);
        target.pitch = 0;
        target.partner = null;
      }
      paths[target.id].length = 0;
    }
  }

  function sense(target,eye) {
    if (field && !target.contact && !target.impact) {
      // Beyond earshot an unalerted patrol can be approached from behind.
      const dx = eye.x-target.position.x, dy = eye.y-target.position.y;
      if (dx*dx+dy*dy>36 && dx*Math.cos(target.yaw)+dy*Math.sin(target.yaw)<0) {
        target.visible = false;
        return;
      }
    }
    target.visible = !blocked(sensor.copy(target.position).setZ(1.8),eye);
  }

  function navigate({position,id,goal}) {
    const path = paths[id], end = path.at(-1);
    if (!goal || position.distanceToSquared(goal)<arrivalSq) path.length = 0;
    else if (!end || end.x!==goal.x || end.y!==goal.y || !walkable(position,path[0])) {
      paths[id] = route(position,goal);
    }
  }

  function clear(target,dx,dy) {
    const {position} = target;
    next.set(position.x+dx,position.y+dy,position.z);
    if (!walkable(position,next)) return false;
    for (const other of targets) {
      if (other!==target && other.health>0 && next.distanceToSquared(other.position)<1) return false;
    }
    return true;
  }

  // Sidestepping can push a teammate off its planned route. Slide along
  // a wall until the next route check, never through its corner.
  function slide(target,dt) {
    const {velocity,position} = target;
    velocity.clampLength(0,topSpeed);
    const dx = velocity.x*dt, dy = velocity.y*dt;
    if (!dx && !dy) return;
    if (clear(target,dx,dy) || (dx && clear(target,dx,0)) || (dy && clear(target,0,dy))) {
      velocity.subVectors(next,position).multiplyScalar(1/dt);
      position.copy(next);
    } else {
      velocity.set(0,0,0);
    }
  }

  function move(target,eye,dt) {
    const {id,position,velocity,visible,role} = target;
    const path = paths[id];
    while (path.length && position.distanceToSquared(path[0])<arrivalSq) path.shift();
    const waypoint = path[0];
    desired.set(0,0,0);
    if (waypoint) {
      const moving = target.partner!=null && role!=='cover';
      const pace = visible && !moving ? (role==='cover' ? 1 : 1.5) :
        (role==='patrol' ? 1.3 : topSpeed);
      const distance = position.distanceTo(waypoint);
      const speed = Math.min(pace,target.speed+dt*7,distance/dt,field ? Math.sqrt(14*distance) : Infinity);
      desired.subVectors(waypoint,position).multiplyScalar(speed/distance);
    }
    // Limit changes of direction at a corner or when taking a firing stance.
    if (field) velocity.add(desired.sub(velocity).clampLength(0,8*dt));
    else velocity.copy(desired);
    for (const other of targets) {
      if (other!==target && other.health>0) separate(target,other.position,1.1);
    }
    if (visible && eye.z<3.9) separate(target,eye,1.4);
    slide(target,dt);
    target.speed = velocity.length();
    if (target.speed>0) sense(target,eye);
    const focus = target.visible ? eye : waypoint ?? target.contact ?? field?.plan.spawn;
    if (focus) face(target,focus,dt);
  }

  function step(dt,eye,events) {
    if (!(dt>=Number.EPSILON && Number.isFinite(dt))) return;
    if (field && (!eye?.isVector3 || !field.hall.containsPoint(eye))) return;
    if (gateOpen!==gate?.open) {
      // The field has refreshed its visibility graph. Drop outstanding orders
      // and recompute immediately, even between the regular planning ticks.
      gateOpen = gate.open;
      for (const path of paths) path.length = 0;
      nextPlan = time;
    }
    // Share sightings and choose routes at 4 Hz. Recheck each combatant's own
    // sight line after moving, before it can send a round downrange.
    let live = 0, seen = false;
    for (const target of targets) if (target.health>0) {
      sense(target,eye);
      live++;
      seen ||= target.visible;
    }
    // Replace fallen partners and share fresh contact on the same tick.
    if (field && (live!==strength || (seen && !sighted))) nextPlan = time;
    strength = live;
    sighted = seen;
    if (time+1e-9>=nextPlan) {
      plan(nextPlan,targets,eye);
      for (const target of targets) if (target.health>0) navigate(target);
      nextPlan += .25;
    }
    for (const target of targets) if (target.health>0) move(target,eye,dt);
    for (const target of targets) if (target.health>0) fire(dt,target,eye,targets,events);
    time += dt;
  }

  reset();
  return {targets,step,reset};
}
