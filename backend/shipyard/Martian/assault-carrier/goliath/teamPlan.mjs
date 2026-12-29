import { Vector3 } from 'three';
import { panels, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { walkable } from './route.mjs';

const home = ({x,y}) => new Vector3(x,y,1.38);

// Stand beside an end of a partition or behind a low screen. Discard
// positions inside adjacent walls with the same clearance as the router.
function posts(homes,panels,walkable) {
  const points = [...homes];
  for (const {x,y,hx,hy,height,open} of panels) {
    if (open) continue;
    for (const side of [-1,1]) {
      const dx = side*(hx+.68), dy = side*(hy+.68);
      points.push(new Vector3(x+dx,y+dy,1.38),new Vector3(x+dx,y-dy,1.38));
      if (height<1.8) points.push(hx>hy ? new Vector3(x,y+dy,1.38) : new Vector3(x+dx,y,1.38));
    }
  }
  return points.filter(point => walkable(point));
}

function distance(a,b) {
  return Math.hypot(a.x-b.x,a.y-b.y);
}

// Use local fire teams in the larger mission areas. One fighter covers the
// contact while the two wings alternate moving and watching the approach.
function missionPlan({plan,walkable,route,blocked}) {
  const homes = plan.starts.map(home);
  const stations = posts(homes,plan.panels,walkable);
  const patrol = homes.map(base => stations.find(point => {
    const d = distance(base,point);
    return d>2.5 && d<5.5 && walkable(base,point) &&
      homes.every(other => distance(point,other)>2);
  }) ?? base);
  const sensor = new Vector3();
  let contact = null, lastSeen = -Infinity, nextBound = 0, wing = 0;
  let contactSector, search, strength, gateOpen;

  // Cache connectivity while the door is sealed. On the first ship deck
  // the space outside the pod also wraps around both sides of the plug.
  const connected = new Map();
  function sector(point) {
    if (!plan.gate || plan.gate.open) return true;
    if (!connected.has(point)) connected.set(point,!!route(plan.spawn,point).length);
    return connected.get(point);
  }

  return function orders(time,targets,eye) {
    const live = targets.filter(t => t.health>0);
    if (gateOpen!==plan.gate?.open) {
      gateOpen = plan.gate.open;
      contact = null;
      nextBound = 0;
    }
    const observer = live.find(t => t.visible);
    if (observer) {
      contact = eye.clone();
      contactSector = sector(homes[observer.id]);
      lastSeen = time;
    } else if (time-lastSeen>=8) contact = null;

    // A nearby casualty can be reinforced. Distant posts stay staffed and
    // a sealed bulkhead isolates communications as well as movement.
    const team = [];
    for (const t of live) {
      const base = homes[t.id];
      // A long-range sighting can guide the local team, but a distant
      // spotter peeking out of a doorway must not interrupt their bound.
      if (contact && distance(t.position,contact)<(t.contact ? 25 : 22) &&
          sector(base)===contactSector) {
        t.contact = contact;
        team.push(t);
      } else if (t.visible) {
        t.contact = contact;
        t.role = 'reserve';
        t.goal = base;
      } else {
        t.contact = null;
        t.role = 'patrol';
        t.goal = Math.floor((time+t.id*2.7)/5)%2 ? patrol[t.id] : base;
      }
    }
    const lost = time-lastSeen>=.75;
    if (!team.length) {
      nextBound = 0;
      return;
    }
    if (time<nextBound && team.length===strength && search===lost &&
        team.every(t => t.role!=='patrol')) return;
    nextBound = time+3.25;
    strength = team.length;
    search = lost;

    const priority = t => distance(t.position,contact) - (t.role==='cover' ? 3 : 0);
    team.sort((a,b) => Number(b.visible)-Number(a.visible) || priority(a)-priority(b));
    const anchor = team.shift();
    const back = anchor.position.clone().sub(contact).setZ(0).normalize();
    if (!back.lengthSq()) back.y = -1;
    const right = new Vector3(-back.y,back.x,0);
    const reserved = [];
    function assign(target,role,across,depth) {
      const watch = role==='cover' || role==='support';
      const ideal = contact.clone().addScaledVector(right,across).addScaledVector(back,depth);
      let best = Infinity, goal = null;
      for (const point of stations) {
        const travel = distance(target.position,point);
        if (travel>(watch ? 5 : 18) || distance(point,contact)<2.5 ||
            reserved.some(other => distance(point,other)<3)) continue;
        const direct = walkable(target.position,point);
        const blind = blocked(sensor.copy(point).setZ(1.715),contact);
        if (watch && (!direct || (target.visible && blind))) continue;
        // Reward an open muzzle over a screen that hides the chest or legs.
        const cover = blind ? -6 : blocked(point,contact) ? 5 :
          blocked(sensor.setZ(.9),contact) ? 2 : 0;
        const score = distance(ideal,point)+.3*travel+(direct ? 0 : 2)-cover;
        if (score<best && (direct || sector(point)===contactSector)) {
          best = score;
          goal = point;
        }
      }
      target.role = role;
      target.goal = goal;
      reserved.push(goal ?? target.position);
    }

    if (search) assign(anchor,'search',0,3);
    else assign(anchor,'cover',wing ? 2 : -2,10);
    const flanks = team.splice(0,2).sort((a,b) => a.position.dot(right)-b.position.dot(right));
    for (const [i,t] of flanks.entries()) {
      const side = flanks.length===2 ? i*2-1 : Math.sign(t.position.dot(right)-contact.dot(right)) || 1;
      if (flanks.length===1 || i===wing) assign(t,side<0 ? 'left' : 'right',side*7,4);
      else assign(t,'support',side*7,12);
    }
    wing = 1-wing;
    for (const t of team) {
      t.role = 'reserve';
      t.goal = homes[t.id];
    }
  };
}

export function createTeamPlan(field) {
  if (field) return missionPlan(field);
  const homes = starts.map(home);
  const stations = posts(homes,panels,walkable);
  const patrol = homes.map(home => stations.find(point => {
    const d = distance(home,point);
    return d>2 && d<5 && walkable(home,point);
  }) ?? home);
  let contact = null, lastSeen = -Infinity, nextPlan = 0, phase, strength;

  // Called at 4 Hz. A single sighting is shared, but a lost contact stays at
  // its last reported position even if the operator moves behind cover.
  return function plan(time,targets,eye) {
    const team = targets.filter(target => target.health>0);
    if (!team.length) return;
    if (team.some(target => target.visible)) {
      contact = eye.clone();
      lastSeen = time;
    } else if (time-lastSeen>=8) contact = null;
    for (const target of team) target.contact = contact;

    const mode = !contact ? 'patrol' : time-lastSeen>=.75 ? 'search' : 'cover';
    if (mode===phase && team.length===strength && time<nextPlan) return;
    phase = mode;
    strength = team.length;
    nextPlan = time + (contact ? 2.5 : 6);
    if (!contact) {
      for (const target of team) {
        target.role = 'patrol';
        target.goal = (Math.floor(time/6)+target.id)%2 ? patrol[target.id] : homes[target.id];
      }
      return;
    }

    // Keep the rear of the house occupied. A distant radio call makes
    // the last sentry guard the approach to the depot, not charge the gate.
    const sentry = team.findIndex(t => t.id===homes.length-1 && !t.visible);
    if (sentry>=0 && contact.y>-12) {
      const [guard] = team.splice(sentry,1);
      guard.role = 'reserve';
      guard.goal = contact.x>0 ? patrol[guard.id] : homes[guard.id];
      if (!team.length) return;
    }

    // Use the squad's side of the contact to orient the two outer routes.
    const back = new Vector3();
    for (const target of team) back.add(target.position);
    back.multiplyScalar(1/team.length).sub(contact).setZ(0).normalize();
    if (!back.lengthSq()) back.y = -1;
    const right = new Vector3(-back.y,back.x,0);
    const sensor = new Vector3();
    const reserved = [];
    function assign(target,role,across,depth) {
      const ideal = contact.clone().addScaledVector(right,across).addScaledVector(back,depth);
      let goal = null, best = Infinity;
      for (const point of stations) {
        if (distance(point,contact)<1.8 || reserved.some(other => distance(point,other)<2.2)) continue;
        // The observer needs a clear sensor, preferably over a low screen
        // that still shields its torso from the operator.
        if (role==='cover' && blocked(sensor.copy(point).setZ(1.8),contact)) continue;
        const score = distance(point,ideal) + .21*distance(point,target.position)
          + (walkable(target.position,point) ? 0 : 1.4)
          - (role==='cover' && blocked(point,contact) ? 1.5 : 0);
        if (score<best) {
          best = score;
          goal = point;
        }
      }
      target.role = role;
      target.goal = goal;
      reserved.push(goal ?? target.position);
    }

    // Favour the current assignment in close calls so passing a teammate
    // in a doorway doesn't cause the two to trade routes and double back.
    const priority = t => distance(t.position,contact) - (t.role===phase ? 2 : 0);
    const side = t => t.position.dot(right) + (t.role==='left' ? -3 : t.role==='right' ? 3 : 0);
    team.sort((a,b) => Number(b.visible)-Number(a.visible) || priority(a)-priority(b));
    const shift = Math.floor(time/2.5)%2 ? 2 : -2;
    if (phase==='cover') assign(team.shift(),'cover',shift,8);
    else assign(team.shift(),'search',0,1.8);
    team.sort((a,b) => side(a)-side(b));
    if (team.length) assign(team.shift(),'left',-7,2);
    if (team.length) assign(team.pop(),'right',7,2);
    if (team.length) assign(team.shift(),'support',-4,12);
    if (team.length) assign(team.pop(),'reserve',4,12);
  };
}
