import { MathUtils, Vector3 } from 'three';
import { starts as houseStarts } from './houseLayout.mjs';
import { blocked as houseBlocked } from './houseTrace.mjs';
import { createRouter, walkable as houseWalkable } from './route.mjs';
import { createTeamPlan } from './teamPlan.mjs';
import { createDroneFire, rifleOffset } from './droneFire.mjs';
import { sheltered } from './firingPosts.mjs';

const arrivalSq = .04**2, topSpeed = 2.6;

function face(target,point,dt,practice) {
  const {position,yaw} = target;
  const dx = point.x-position.x, dy = point.y-position.y;
  // Bring the right shoulder onto the sightline at close range. Ease
  // the final few degrees so passing a doorway doesn't snap the torso.
  const offset = practice && target.visible ? Math.asin(rifleOffset/Math.max(.62,Math.hypot(dx,dy))) : 0;
  const angle = Math.atan2(dy,dx)+offset-yaw;
  const turn = Math.atan2(Math.sin(angle),Math.cos(angle));
  const step = practice ? MathUtils.damp(0,turn,15,dt) : turn;
  target.yaw += MathUtils.clamp(step,-5*dt,5*dt);
}

// Turn an approaching velocity into a sidestep. If the operator keeps
// advancing, give ground even when holding a station.
function separate(target,other,spacing,checkSight) {
  const {position,velocity} = target;
  const x = position.x-other.x, y = position.y-other.y;
  const distanceSq = x*x+y*y;
  if (!distanceSq || distanceSq>=(spacing+.4)**2) return;
  if (checkSight && !checkSight(target,other)) return;
  const r = Math.sqrt(distanceSq);
  const outward = (x*velocity.x+y*velocity.y)/r;
  const limit = (spacing-r)*7;
  if (outward>=limit) return;
  const correction = (limit-outward)/r;
  const pass = Math.min(1.4,Math.max(0,-outward))/r;
  velocity.x += x*correction-y*pass;
  velocity.y += y*correction+x*pass;
}

export function createSquad(field,lean) {
  const starts = field?.plan.starts ?? houseStarts;
  const blocked = field?.blocked ?? houseBlocked;
  const walkable = field?.walkable ?? houseWalkable;
  const route = field?.route ?? createRouter();
  const gate = field?.plan.gate;
  const limitY = field?.plan.defenseLimitY ?? Infinity;
  const targets = starts.map((_,id) => ({id,position:new Vector3(),velocity:new Vector3()}));
  const paths = targets.map(() => []);
  const wings = [];
  const sensor = new Vector3(), next = new Vector3(), desired = new Vector3();
  let plan, fire, time, nextPlan, gateOpen, strength, sighted;

  function reset() {
    plan = createTeamPlan(field);
    fire = createDroneFire(field,lean);
    gateOpen = gate?.open;
    time = nextPlan = 0;
    strength = targets.length;
    sighted = false;
    for (const target of targets) {
      const {x,y} = starts[target.id];
      target.position.set(x,y,1.38);
      target.velocity.set(0,0,0);
      Object.assign(target,{health:100,yaw:Math.PI/2,pitch:0,speed:0,aim:0,flash:0,
        visible:false,role:'patrol',contact:null,goal:null});
      if (field) {
        const {spawn} = field.plan;
        target.yaw = Math.atan2(spawn.y-y,spawn.x-x);
        target.wingIndex = -1;
        target.partner = target.impact = target.refuge = null;
        target.wing = target.sheltered = target.breaking = false;
      }
      paths[target.id].length = 0;
    }
  }

  function sees(target,eye) {
    if (field && !target.contact && !target.impact) {
      // Beyond earshot an unalerted patrol can be approached from behind.
      const dx = eye.x-target.position.x, dy = eye.y-target.position.y;
      if (dx*dx+dy*dy>36 && dx*Math.cos(target.yaw)+dy*Math.sin(target.yaw)<0) {
        return false;
      }
    }
    return !blocked(sensor.copy(target.position).setZ(1.8),eye);
  }

  function sense(target,eye) {
    target.visible = sees(target,eye);
    if (!field) return;
    // Each guard favours a different suit at similar ranges and tracks it
    // through small changes in distance. Never score a hidden visor.
    const preferred = target.id%(wings.length+1)-1;
    let choice = -1;
    let best = target.visible ? target.position.distanceTo(eye)
      -(preferred===-1 ? 2 : 0)-(target.aim && !target.wing ? 1 : 0) : Infinity;
    for (let i=0;i<wings.length;i++) {
      const visor = wings[i];
      if (!visor || !sees(target,visor)) continue;
      const score = target.position.distanceTo(visor)-(preferred===i ? 2 : 0)
        -(target.aim && target.wingIndex===i ? 1 : 0);
      if (score<best) {
        best = score;
        choice = i;
      }
    }
    target.wingIndex = choice;
    target.wing = choice>=0;
    target.visible ||= target.wing;
  }

  function navigate({position,id,refuge,goal}) {
    goal = refuge ?? goal;
    const path = paths[id], end = path.at(-1);
    if (!goal || position.distanceToSquared(goal)<arrivalSq) path.length = 0;
    else if (!end || end.x!==goal.x || end.y!==goal.y || !walkable(position,path[0])) {
      paths[id] = route(position,goal);
    }
  }

  function clear(target,dx,dy) {
    const {position} = target;
    next.set(position.x+dx,position.y+dy,position.z);
    if (next.y>limitY || !walkable(position,next)) return false;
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
    // Plant the feet for the final part of the warning and the burst.
    // Separation below still lets a shooter give ground when rushed.
    if (waypoint && (field || target.aim<.75)) {
      const moving = target.breaking || role==='fallback' || (target.partner!=null && role!=='cover');
      const pace = visible && !moving ? (role==='cover' ? 1 : 1.5) :
        (role==='patrol' ? 1.3 : topSpeed);
      const distance = position.distanceTo(waypoint);
      const speed = Math.min(pace,target.speed+dt*7,distance/dt,Math.sqrt(14*distance));
      desired.subVectors(waypoint,position).multiplyScalar(speed/distance);
    }
    // Limit changes of direction at a corner or when taking a firing stance.
    velocity.add(desired.sub(velocity).clampLength(0,8*dt));
    for (const other of targets) {
      if (other!==target && other.health>0) separate(target,other.position,1.1);
    }
    // Only nearby suits can affect separation. Recheck the other suit's
    // sightline inside this radius so a hidden operator cannot push a guard.
    if (visible && eye.z<3.9) separate(target,eye,1.4,target.wing ? sees : null);
    if (visible) for (const visor of wings) {
      if (visor?.z<3.9) separate(target,visor,1.4,sees);
    }
    slide(target,dt);
    target.speed = velocity.length();
    if (target.speed>0) sense(target,eye);
    const threat = target.visible ? (target.wing ? wings[target.wingIndex] : eye) : target.contact;
    if (field) target.sheltered = sheltered(position,threat,blocked);
    const focus = target.visible || target.refuge ? threat : waypoint ?? target.contact ?? field?.plan.spawn;
    if (focus) face(target,focus,dt,!field);
  }

  function step(dt,eye,events,wing=null) {
    if (!(dt>=Number.EPSILON && Number.isFinite(dt))) return;
    if (field && (!eye?.isVector3 || !field.hall.containsPoint(eye))) return;
    // Preserve each marine's slot even after an earlier teammate goes down.
    wings.length = !field || !wing ? 0 : Array.isArray(wing) ? wing.length : 1;
    for (let i=0;i<wings.length;i++) {
      const visor = Array.isArray(wing) ? wing[i] : wing;
      wings[i] = visor?.isVector3 && field.hall.containsPoint(visor) ? visor : null;
    }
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
      plan(nextPlan,targets,eye,wings);
      for (const target of targets) if (target.health>0) navigate(target);
      nextPlan += .25;
    }
    for (const target of targets) if (target.health>0) move(target,eye,dt);
    for (const target of targets) if (target.health>0) fire(dt,target,eye,targets,events,wings);
    time += dt;
  }

  reset();
  return {targets,step,reset};
}
