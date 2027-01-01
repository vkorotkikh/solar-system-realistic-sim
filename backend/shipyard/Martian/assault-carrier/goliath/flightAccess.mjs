// The ground solver works relative to the occupied deck. The climb samples
// the same path in both directions. Only the eye and hands enter the shaft.
import { MathUtils } from 'three';
import { flightCell, flightLanding, landingRamp, touchdownY } from '../dropshipHull.mjs';
import { sternY } from './earthPlan.mjs';

const {smoothstep,lerp} = MathUtils;
const landingStation = 5.43, approachStation = 6.8;
export const ladderStart = {x:0,y:sternY-approachStation};
const align = .68, opening = 1.15, climb = 3.65;
const duration = opening+climb;
const towards = (a,b,t) => a + t*Math.atan2(Math.sin(b-a),Math.cos(b-a));

export function flightAccess(moveHatch) {
  // Limit the upper landing to the rail return and backs of the two seats.
  const lowerBanks = new Map();
  const stops = [
    {y:sternY-flightLanding.forward-1,hy:1}, {y:sternY-flightLanding.aft+1,hy:1},
  ].map(row => ({...row,x:0,hx:flightCell.halfWidth,angle:0,c:1,s:0}));

  function changeDeck(crew,upper) {
    if (upper) {
      // Only the crew solver's copies move. The lower cabin, squad and
      // projectile traces retain the clearance between the Marine racks.
      for (const bank of crew.obstacles) {
        if (bank.kind!=='skiff' || Math.abs(bank.y-(sternY-landingStation))>=bank.hy) continue;
        lowerBanks.set(bank,bank.x);
        bank.x = Math.sign(bank.x)*(bank.hx+flightLanding.halfWidth);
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
  return ladderMotion(moveHatch,sternY,landingRamp.y-touchdownY,1,changeDeck);
}

// The Earth approach faces +Y at the ladder. The berth faces -Y and
// already uses the Marine deck as its vertical datum.
export function ladderMotion(moveHatch,stern,marine,facing,changeDeck) {
  let upper = false, trip;
  const turn = facing*Math.PI/2;
  const hatchY = stern-facing*4.4, landingY = stern-facing*landingStation;
  const cockpit = marine+flightLanding.floor;

  function action({x,y}) {
    if (trip) return null;
    if (upper) return 'descend';
    const z = facing*(stern-y);
    if (Math.abs(x)<1.36 && z<=approachStation+.05 && z>4.4) return 'climb';
    return null;
  }

  function begin(crew,yaw,pitch) {
    if (!crew.grounded || !action(crew.position)) return false;
    const {x,y} = crew.position;
    trip = {x,y,yaw,pitch,time:0};
    crew.velocity.set(0,0,0);
    crew.suit?.resetMotion();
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
    const approach = smoothstep(elapsed,0,align);
    const landing = smoothstep(t,0,align);
    const nearY = upper ? stern-facing*5.34 : start.y;
    const shaftY = hatchY-facing*.15*grip;
    const y = lerp(lerp(nearY,shaftY,reach),landingY,exit);
    const offset = upper ? 1-landing : 1-approach;
    crew.position.x = start.x*offset;
    crew.position.y = upper ? lerp(start.y,y,landing) : y;
    // Aim at the rungs from either end, then pivot towards the exit.
    // Interpolating towards a rotating target could reverse the turn
    // halfway through a descent as the angle passed the opposite heading.
    const pivot = smoothstep(p,.78,.98);
    const yaw = towards(start.yaw,turn,upper ? 1-pivot : approach)
      - 2*turn*(upper ? 1-approach : pivot);
    // Track the centre seam as it approaches, including when the
    // operator starts right up against the ladder.
    const elevation = Math.atan2(.62,facing*(hatchY-y)+.16);
    const watch = elevation*(1-smoothstep(elapsed,.87,1.48));
    const glance = .08-.34*smoothstep(p,.26,.42)+.31*smoothstep(p,.6,.78)-.33*exit;
    let pitch = lerp(upper ? -.04 : start.pitch,glance+watch,approach);
    if (upper) pitch = lerp(start.pitch,pitch,landing);
    moveHatch(MathUtils.clamp((elapsed-.43)/(opening-.43),0,1));
    if (t>=duration) {
      upper = !upper;
      changeDeck(crew,upper);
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
