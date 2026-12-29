import { MathUtils, Vector3 } from 'three';
import { starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { createRouter, walkable } from './route.mjs';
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

export function createSquad() {
  const targets = starts.map((_,id) => ({id,position:new Vector3(),velocity:new Vector3()}));
  const route = createRouter(), paths = [];
  const sensor = new Vector3(), next = new Vector3();
  let plan, fire, time, nextPlan;

  function reset() {
    plan = createTeamPlan();
    fire = createDroneFire();
    time = nextPlan = 0;
    for (const target of targets) {
      const {x,y} = starts[target.id];
      target.position.set(x,y,1.38);
      target.velocity.set(0,0,0);
      Object.assign(target,{health:100,yaw:Math.PI/2,speed:0,aim:0,flash:0,
        visible:false,role:'patrol',contact:null,goal:null});
      paths[target.id] = [];
    }
  }

  function sense(target,eye) {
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

  // Sidestepping can push a drone off its planned route. Slide along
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
    velocity.set(0,0,0);
    if (waypoint) {
      const pace = visible ? (role==='cover' ? 1 : 1.5) : (role==='patrol' ? 1.3 : topSpeed);
      const distance = position.distanceTo(waypoint);
      const speed = Math.min(pace,target.speed+dt*7,distance/dt);
      velocity.subVectors(waypoint,position).multiplyScalar(speed/distance);
    }
    for (const other of targets) {
      if (other!==target && other.health>0) separate(target,other.position,1.1);
    }
    if (visible && eye.z<3.9) separate(target,eye,1.4);
    slide(target,dt);
    target.speed = velocity.length();
    if (target.speed>0) sense(target,eye);
    const focus = target.visible ? eye : waypoint ?? target.contact;
    if (focus) face(target,focus,dt);
  }

  function step(dt,eye,events) {
    if (!(dt>0 && Number.isFinite(dt))) return;
    // Share sightings and choose routes at 4 Hz. Recheck each drone's own
    // sight line after moving, before it can send a round downrange.
    for (const target of targets) if (target.health>0) sense(target,eye);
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
