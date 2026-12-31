// The ground solver works relative to the occupied deck. The climb samples
// the same path in both directions. Only the eye and hands enter the shaft.
import { MathUtils } from 'three';
import { flightCell, landingRamp, touchdownY } from '../dropshipHull.mjs';
import { sternY } from './earthPlan.mjs';

const {smoothstep,lerp} = MathUtils;
const marine = landingRamp.y - touchdownY, cockpit = flightCell.floor - touchdownY;
// The sloped light housings and their end brackets project up to 418 mm.
const landingHalfWidth = flightCell.halfWidth-.42;
const turn = Math.PI/2;
const hatchY = sternY-4.4, landingY = sternY-5.43;
export const ladderStart = {x:0,y:sternY-6.8};
const align = .68, opening = 1.15, climb = 3.65;
const duration = opening+climb;
const towards = (a,b,t) => a + t*Math.atan2(Math.sin(b-a),Math.cos(b-a));

export function flightAccess(moveHatch) {
  let upper = false, trip;
  // Limit the upper landing to the rail return and backs of the two seats.
  const lowerBanks = new Map();
  const stops = [
    {y:sternY-7.90,hy:1}, {y:sternY-3.8,hy:1},
  ].map(row => ({...row,x:0,hx:flightCell.halfWidth,angle:0,c:1,s:0}));

  function changeDeck(crew) {
    upper = !upper;
    if (upper) {
      // Only the crew solver's copies move. The lower cabin, squad and
      // projectile traces retain the clearance between the Marine racks.
      for (const bank of crew.obstacles) {
        if (bank.kind!=='skiff' || Math.abs(bank.y-landingY)>=bank.hy) continue;
        lowerBanks.set(bank,bank.x);
        bank.x = Math.sign(bank.x)*(bank.hx+landingHalfWidth);
      }
      crew.obstacles.push(...stops);
    } else {
      for (const [bank,x] of lowerBanks) bank.x = x;
      lowerBanks.clear();
      for (const stop of stops) {
        const index = crew.obstacles.indexOf(stop);
        if (index!==-1) crew.obstacles.splice(index,1);
      }
    }
  }

  function action({x,y}) {
    if (trip) return null;
    if (upper) return 'descend';
    if (Math.abs(x)<1.36 && y>=ladderStart.y-.05 && y<hatchY) return 'climb';
    return null;
  }

  function begin(crew,yaw,pitch) {
    if (!crew.grounded || !action(crew.position)) return false;
    const {x,y} = crew.position;
    trip = {x,y,yaw,pitch,time:0};
    crew.velocity.set(0,0,0);
    crew.suit.resetMotion();
    return true;
  }

  function step(crew,dt,steady) {
    const start = trip;
    if (!start) return null;
    if (Number.isFinite(dt)) start.time += Math.max(0,dt);
    const t = Math.min(duration,start.time);
    const elapsed = upper ? duration-t : t;
    const p = MathUtils.clamp((elapsed-opening)/climb,0,1);
    const grip = smoothstep(p,.35,.52);
    const exit = smoothstep(p,.78,.985);
    // Step under the lip before the leaves separate, even from the
    // far end of the interaction zone. Reverse that step on the way down.
    const reach = smoothstep(elapsed,.06,.85);
    const height = MathUtils.clamp((p-.14)/.64,0,1);
    const stepLift = steady ? 0 : .014*Math.sin(height*18*Math.PI);
    const rise = cockpit-marine;
    const floor = marine+(rise-.4)*height+.4*exit+stepLift;
    const face = upper ? -turn : start.yaw;
    const approach = smoothstep(elapsed,0,align);
    const landing = smoothstep(t,0,align);
    const nearY = upper ? sternY-5.34 : start.y;
    const shaftY = hatchY-.15*grip;
    const y = lerp(lerp(nearY,shaftY,reach),landingY,exit);
    const offset = upper ? 1-landing : 1-approach;
    crew.position.x = start.x*offset;
    crew.position.y = upper ? lerp(start.y,y,landing) : y;
    // Look up to watch the plugs withdraw, then track handholds. At the
    // top, pivot on the landing before walking forward between the rails.
    const angle = turn-Math.PI*smoothstep(p,.78,.98);
    // Track the centre seam as it approaches, including when the
    // operator starts right up against the ladder.
    const elevation = Math.atan2(.62,hatchY+.16-y);
    const watch = elevation*(1-smoothstep(elapsed,.87,1.48));
    const glance = .08-.34*smoothstep(p,.26,.42)+.31*smoothstep(p,.6,.78)-.33*exit;
    let yaw = towards(face,angle,approach);
    let pitch = lerp(upper ? -.04 : start.pitch,glance+watch,approach);
    if (upper) {
      yaw = towards(start.yaw,yaw,landing);
      pitch = lerp(start.pitch,pitch,landing);
    }
    moveHatch(MathUtils.clamp((elapsed-.43)/(opening-.43),0,1));
    if (t>=duration) {
      changeDeck(crew);
      trip = null;
    }
    return {yaw,pitch,floor,progress:p};
  }
  return {
    begin,step,action,
    get moving() { return !!trip; },
    get upper() { return upper; },
    get floor() { return upper ? cockpit : marine; },
    get label() {
      if (!trip) return upper ? 'Flight deck' : '';
      if (upper) return trip.time<climb ? 'Descending' : 'Sealing hatch';
      return trip.time<opening ? 'Opening hatch' : 'Climbing';
    },
  };
}
