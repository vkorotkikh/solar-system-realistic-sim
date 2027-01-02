import { Vector3 } from 'three';
import { panels, starts } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { walkable } from './route.mjs';
import { clearRifle } from './droneFire.mjs';
import { firingPosts, liftPosts, shieldsVest, takeCover } from './firingPosts.mjs';

const home = ({x,y}) => new Vector3(x,y,1.38);
const observed = (t,eye,wings) => !t.wing ? eye : Array.isArray(wings) ? wings[t.wingIndex] : wings;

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

// The watch at the breach and the detail guarding the lift have separate
// orders. Losing the watch signals withdrawal without giving away a suit.
function liftDefense(field,homes,screens) {
  const {plan,route} = field;
  const reserve = t => homes[t.id].y<plan.corridor.minY;
  const strength = homes.filter(p => p.y<plan.corridor.minY).length;
  const posts = liftPosts(field,screens);
  const orders = new Map();
  let report = null, lastSeen = -Infinity, withdrawAt = Infinity;
  let guard, watch, release;

  function assign(t,time) {
    const old = orders.get(t);
    const reserved = Array.from(orders.values());
    // Shortest actual route keeps each runner in its own aisle and avoids
    // choosing a post on the other side of an impassable partition.
    let best = Infinity, goal;
    for (const post of posts) {
      if (reserved.some(other => distance(other.goal,post)<2)) continue;
      let from = t.position, cost = 0;
      const path = route(from,post);
      for (const point of path) {
        cost += distance(from,point);
        from = point;
      }
      if (path.length && cost<best) {
        best = cost;
        goal = post;
      }
    }
    orders.set(t,{goal:goal ?? old?.goal ?? homes[t.id],mark:t.position.clone(),check:time+2});
  }

  return function defend(time,live,eye,wings) {
    const rear = live.filter(reserve);
    if (!rear.length) return live;
    const front = live.filter(t => !reserve(t));
    const observer = rear.find(t => t.visible);
    if (observer) {
      report = observed(observer,eye,wings).clone();
      lastSeen = time;
      withdrawAt = Math.min(withdrawAt,time+3);
    } else if (time-lastSeen>=8) report = null;
    for (const t of rear) {
      t.partner = null;
      t.contact = report;
    }
    if (!orders.size) {
      // Hold the entrances for a short exchange if boarders bypass the
      // watch. A loss in the rear or silence from the watch overrides it.
      if (front.length && rear.length===strength && time<withdrawAt) {
        for (const t of rear) {
          t.role = t.visible ? 'cover' : report ? 'support' : 'patrol';
          t.goal = homes[t.id];
        }
        return front;
      }
      for (const t of rear) assign(t,time);
      guard = observer ?? rear[0];
      watch = guard.position.clone();
      release = time+2.5;
    }
    for (const t of orders.keys()) if (!t.health) orders.delete(t);
    // The last guard keeps a firing lane until relieved. Release it even
    // if a partner falls or is pinned in a doorway. Do not reverse course.
    if (time>=release || !guard?.health || rear.length<2) guard = null;
    for (const t of rear) {
      const order = orders.get(t);
      if (t===guard) {
        t.goal = watch;
        t.role = 'cover';
        order.check = time+2;
        continue;
      }
      // A boarder can pin a runner at a doorway or occupy its post.
      // Fight back there, then resume the route when the lane clears.
      const remaining = distance(t.position,order.goal);
      const pinned = time>=order.check && distance(t.position,order.mark)<.5;
      const threat = t.visible && observed(t,eye,wings);
      if (threat && (remaining<3 || pinned || order.stand) &&
          distance(t.position,threat)<(order.stand ? 4 : 3) && clearRifle(t.position,threat,field)) {
        order.stand ??= t.position.clone();
        t.goal = order.stand;
        t.role = remaining<3 ? 'hold' : 'cover';
        order.check = time+2;
        continue;
      }
      order.stand = null;
      t.goal = order.goal;
      t.role = remaining>.35 ? 'fallback' : 'hold';
      if (t.role!=='fallback' || time<order.check) continue;
      // If an occupied corner has pinned a runner, try the spare lane.
      if (pinned) {
        assign(t,time);
        t.goal = orders.get(t).goal;
      } else {
        order.mark.copy(t.position);
        order.check = time+2;
      }
    }
    const runner = rear.find(t => t.role==='fallback');
    const cover = guard ?? rear.find(t => t.role==='hold' && t.visible);
    if (runner && cover) {
      cover.role = 'cover';
      cover.partner = runner.id;
      runner.partner = cover.id;
    }
    return front;
  };
}

// Keep the local pair together for a whole route. Other posts can contribute a
// sighting without repeatedly reversing the mover in the middle of an aisle.
function missionPlan(field) {
  const {plan,walkable,route,blocked} = field;
  const homes = plan.starts.map(home);
  const breachPoint = plan.corridor && new Vector3(plan.gate.x,plan.corridor.maxY-.12,1.7);
  // The operator can walk the landing ramp. The defenders hold the plaza.
  const limitY = plan.defenseLimitY ?? Infinity;
  const stations = posts(homes,plan.panels,walkable).filter(p => p.y<=limitY);
  const screens = firingPosts(field);
  const defend = plan.corridor && plan.exit ? liftDefense(field,homes,screens) : null;
  const respond = takeCover(field,screens);
  const patrol = homes.map(base => stations.find(point => {
    const d = distance(base,point);
    return d>2.5 && d<5.5 && walkable(base,point) &&
      homes.every(other => distance(point,other)>2);
  }) ?? base);
  for (const {hide,height} of screens) if (height<1.8) stations.push(hide);
  const sensor = new Vector3();
  const sight = (point,contact) => !blocked(sensor.copy(point).setZ(1.715),contact)
    && clearRifle(point,contact,field);
  const down = new Set();
  let contact = null, lastSeen = -Infinity, bound = null;
  let contactSector, gateOpen;

  // The pod's apron wraps around the sealed door, so use reachability
  // instead of comparing coordinates with the plane of the gate.
  const connected = new Map();
  function sector(point) {
    if (!plan.gate || plan.gate.open) return true;
    if (!connected.has(point)) connected.set(point,!!route(plan.spawn,point).length);
    return connected.get(point);
  }

  function choose(target,ideal,reserved,side,right) {
    const {position} = target;
    const moving = side!==0;
    let goal = moving ? null : position.clone(), best = Infinity;
    const options = [];
    for (const point of stations) {
      const travel = distance(position,point);
      if (travel>(moving ? 23 : 5) || distance(point,contact)<2.5 ||
          reserved.some(other => distance(point,other)<2.6)) continue;
      const lateral = point.dot(right)-contact.dot(right);
      if (moving && (travel<3 || Math.abs(lateral)<1)) continue;
      const direct = walkable(position,point);
      const clear = sight(point,contact);
      if (!moving && (!direct || !clear)) continue;
      const shelter = !clear ? -24 : shieldsVest(point,contact,blocked) ? 8 :
        blocked(sensor.setZ(.9),contact) ? 1.5 : 0;
      const score = distance(ideal,point)+.28*travel+(direct ? 0 : 1.2)-shelter;
      if (moving) {
        // A partner coming up on the same line adds little crossfire.
        const shift = Math.abs(point.dot(right)-position.dot(right));
        options.push({point,direct,score:score+(side*lateral<0 ? 10 : 0)+(shift<2 ? 2 : 0)});
      } else if (score<best) {
        best = score;
        goal = point;
      }
    }
    // Check only the most promising approaches. Prefer a route where
    // the mover can see the contact for more than just the final step.
    options.sort((a,b) => a.score-b.score);
    let checked = 0;
    for (const {point,score,direct} of options) {
      if (score>=best || checked===8) break;
      if (!direct && sector(point)!==contactSector) continue;
      checked++;
      const path = direct ? [point] : route(position,point);
      if (!path.length || path.some(point => point.y>limitY)) continue;
      let from = position, travel = 0, blind = 0;
      for (const to of path) {
        const leg = distance(from,to), samples = Math.ceil(leg/2);
        travel += leg;
        for (let i=0;i<samples;i++) {
          sensor.lerpVectors(from,to,(i+.5)/samples).setZ(1.715);
          if (blocked(sensor,contact)) blind += leg/samples;
        }
        from = to;
      }
      const cost = score+.8*blind+.5*(travel-distance(position,point));
      if (cost<best) {
        best = cost;
        goal = point;
      }
    }
    return goal;
  }

  function orders(time,targets,eye,wing) {
    let live = targets.filter(t => t.health>0);
    if (gateOpen!==plan.gate?.open) {
      gateOpen = plan.gate.open;
      contact = bound = null;
    }
    let casualty;
    for (const t of targets) if (t.health<=0 && !down.has(t.id)) {
      t.partner = null;
      t.wingIndex = -1;
      t.sheltered = t.visible = t.wing = false;
      down.add(t.id);
      casualty = t;
    }
    // The blast gives away the breach location, never the positions inside
    // the sealed pod. The local watch holds its posts until it has a sighting.
    if (breachPoint && plan.gate.ruptured && !gateOpen) {
      for (const t of live) {
        const base = homes[t.id];
        t.goal = base;
        t.partner = null;
        t.contact = base.y>=plan.corridor.minY ? breachPoint : null;
        t.role = t.contact ? 'cover' : 'reserve';
      }
      return;
    }
    if (defend && gateOpen) live = defend(time,live,eye,wing);
    if (!live.length) return;
    const observer = live.find(t => t.visible);
    if (observer) {
      contact = observed(observer,eye,wing).clone();
      contactSector = sector(homes[observer.id]);
      lastSeen = time;
    } else if (time-lastSeen>=8) contact = null;
    if (!contact && casualty) {
      // Even a first-shot loss gives the squad somewhere to investigate.
      // The operator's hidden position is never part of this report.
      contact = casualty.position.clone();
      contactSector = sector(homes[casualty.id]);
      lastSeen = time-.75;
    }

    // A spotter in a long passage can be more than 22 m from the contact.
    // Call the nearest replacements up to one three-person team, leaving
    // the rest on their own patrols beyond the local engagement.
    const range = t => distance(t.position,contact);
    const nearby = contact ? live.filter(t => sector(homes[t.id])===contactSector)
      .sort((a,b) => range(a)-range(b)) : [];
    const team = nearby.filter((t,i) => range(t)<(i<3 ? 34 : t.contact ? 25 : 22));
    // Keep a distant observer on the watch if nobody closer can see.
    if (observer && !team.some(t => t.visible)) team.push(observer);
    if (team.length===1) {
      const relief = nearby.find(t => t!==team[0] && distance(t.position,team[0].position)<20);
      if (relief) team.push(relief);
    }
    for (const t of live) {
      if (team.includes(t)) {
        t.contact = contact;
        continue;
      }
      const base = homes[t.id];
      t.partner = null;
      t.contact = t.visible ? contact : null;
      t.role = t.visible ? 'reserve' : 'patrol';
      // Keep the sentry opposite the sealed boarding pod on watch.
      const guard = plan.kind==='ship' && plan.gate && !gateOpen && t.id===0;
      t.goal = !guard && !t.visible && distance(t.position,base)<6 &&
        Math.floor((time+t.id*2.7)/5)%2 ? patrol[t.id] : base;
    }
    if (!team.length) {
      bound = null;
      return;
    }

    const search = time-lastSeen>=.75;
    const available = t => t.visible && !t.breaking;
    const previous = bound?.mover;
    const arrived = previous && distance(previous.position,previous.goal)<.3;
    if (bound && bound.search===search && team.includes(bound.anchor) &&
        (!team.some(available) || available(bound.anchor)) && team.every(t => bound.team.includes(t))) {
      // Rotate on arrival. Keep advancing across long routes while there
      // is progress, but let another wing take over a stalled approach.
      if (previous && team.includes(previous) && !arrived) {
        if (distance(previous.position,bound.mark)>.7) {
          bound.mark.copy(previous.position);
          bound.timeout = time+3.25;
        }
        if (time<bound.timeout && distance(bound.report,contact)<6) return;
      } else if (!previous && time<bound.timeout) return;
    }

    // A mover who can see from the new post takes the watch. Otherwise
    // retain the old observer and send the other wing on its next route.
    const priority = t => range(t) - (t.visible ? 50 : 0) + (t.breaking ? 35 : 0) -
      (sight(t.position,contact) ? 8 : 0) - (t===bound?.anchor ? 4 : 0);
    team.sort((a,b) => priority(a)-priority(b));
    const anchor = arrived && team.includes(previous) && available(previous) &&
      sight(previous.position,contact) ? previous : team[0];
    const back = anchor.position.clone().sub(contact).setZ(0).normalize();
    if (!back.lengthSq()) back.y = -1;
    const right = new Vector3(-back.y,back.x,0);
    const across = t => t.position.dot(right)-contact.dot(right);
    const wings = team.filter(t => t!==anchor).slice(0,2).sort((a,b) => across(a)-across(b));
    // Let nearby support rotate in while a distant guard keeps its post.
    const relief = wings.find(t => t.role==='support' && range(t)<22);
    // At the breach both central sentries have a firing lane. Bring up
    // an outboard guard first instead of abandoning one of those lanes.
    const flank = breachPoint && !bound ? wings.find(t => !t.visible) : null;
    const mover = flank ?? relief ?? wings.find(t => t!==previous) ?? wings[0];
    const support = wings.find(t => t!==mover);
    for (const t of team) {
      t.partner = null;
      t.role = 'reserve';
      t.goal = homes[t.id];
    }
    anchor.role = search && !mover ? 'search' : 'cover';
    // Hold a clear shot while the partner is moving. A short step to a
    // protective screen is useful only if the rifle clears its top.
    anchor.goal = choose(anchor,anchor.position,[],0,right);
    if (anchor.visible && sight(anchor.position,contact) &&
        (distance(anchor.position,anchor.goal)>3 || !shieldsVest(anchor.goal,contact,blocked))) {
      anchor.goal = anchor.position.clone();
    }
    if (mover) {
      const side = Math.sign(across(mover)) || 1;
      const ideal = contact.clone().addScaledVector(right,side*(search ? 3 : 4.8))
        .addScaledVector(back,search ? 2 : 9);
      const goal = choose(mover,ideal,[anchor.goal],side,right);
      if (goal) {
        mover.role = search ? 'search' : goal.dot(right)<contact.dot(right) ? 'left' : 'right';
        mover.goal = goal;
        mover.partner = anchor.id;
        anchor.partner = mover.id;
      }
      if (support) {
        support.role = 'support';
        support.goal = choose(support,support.position,[anchor.goal,mover.goal],0,right);
      }
    }
    bound = {team,anchor,mover:anchor.partner==null ? null : mover,search,
      mark:mover?.position.clone(),report:contact,timeout:time+3.25};
  }

  return function planTeam(time,targets,eye,wing) {
    orders(time,targets,eye,wing);
    for (const target of targets) {
      const threat = target.visible ? observed(target,eye,wing) : target.contact;
      respond(time,target,threat,targets);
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
