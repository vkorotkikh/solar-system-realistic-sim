import { Vector3 } from 'three';
import { panels, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { walkable } from './route.mjs';

const homes = starts.map(({x,y}) => new Vector3(x,y,1.38));

// Stand beside an end of a partition or behind a low screen. Discard
// positions inside adjacent walls with the same clearance as the router.
function posts() {
  const points = [...homes];
  for (const {x,y,hx,hy,height} of panels) {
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

export function createTeamPlan() {
  const stations = posts();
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
