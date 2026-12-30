import { MathUtils } from 'three';
import { poseGlove } from './glove.mjs';
import { kneelWeight } from './step.mjs';

export function balance(motion) {
  const {walk,swing,gaitPhase,breath,room,relaxed,airBlend,thrust,rise,fall,brace,
    landing,rebound,aiming,stowed,wristGun,kick,travelAngle,crouch=0,peek=0} = motion;
  // The left boot bears weight half a step after its heel strike.
  const support = walk*Math.sin(gaitPhase);
  const forward = Math.cos(travelAngle);
  const drive = walk*(.3+.7*room);
  // At a run the operator drives out of each planted boot, loading
  // the opposite shoulder. Keep the compact stance beside a wall.
  const freeSpace = aiming || wristGun ? room : 0;
  const run = freeSpace*(1-crouch)*Math.max(0,(walk-.8)*5)**2;
  // Load the left boot as the right knee swings back, then settle between
  // the two supports. Once planted, take recoil in the shoulders alone.
  const plant = kneelWeight(motion);
  const shoulder = freeSpace*kick*kick;
  const sway = (.009+.018*room)*support - .012*shoulder*(1-plant)
    + (.003+.042*room+.095*room*(1-plant))*plant;
  // The right knee leads the jump. Counter with the left shoulder, then
  // let the heavier cannon side settle last as the legs take the load.
  const free = aiming ? 0 : room;
  const lift = rise*airBlend;
  const settle = crouch*(2-crouch)-plant;
  // Square the rifle stance as the thigh rises under the magazine row.
  // Lead with the support shoulder again to reach the grip on a lean.
  const square = aiming ? crouch*crouch*(1-plant)*(1-MathUtils.smoothstep(Math.abs(peek),0,.85)) : 0;
  // Draw the stowed optic in as the pack rocks toward a bulkhead.
  const load = MathUtils.lerp(.7*walk,1,landing);
  const tuck = stowed ? (1-room)*MathUtils.lerp(settle,1,load) : 0;
  const recoil = kick*(1-.8*tuck);
  const roll = (.019+.014*run)*support + .035*drive*Math.sin(travelAngle)
    + free*(.036*lift-.024*brace+.032*landing-.016*rebound)
    + (aiming ? .036 : .012-.042*room)*plant + .045*square + .02*tuck;
  // Sit back over both heels on a low stride. Over the grounded knee,
  // bring the hips forward and straighten the pack to centre the visor.
  const yieldOnImpact = 1-.85*crouch;
  const setback = (.088+.028*room-.008*walk*(1-room))*landing*yieldOnImpact
    + (.014*recoil+.009*shoulder)*(1-plant) + (.123+.037*room)*settle + .10*plant;
  const lean = .006*breath + .012*relaxed + (.071*thrust+.045*rise-.015*fall)*airBlend
    + .054*drive*forward + walk*(.022+.008*Math.cos(2*gaitPhase))
    + run*forward*(.036+.012*Math.sin(2*gaitPhase))
    + (.112+.056*room)*landing*yieldOnImpact - .034*recoil
    + free*(.044*brace+.051*landing+.027*rebound)*yieldOnImpact
    + (.16+.048*room)*settle + .13*plant - .07*square + .04*tuck;
  const twist = (.062+.047*room)*forward*(swing+.12*support)
    + free*(-.096*lift+.054*brace-.065*landing+.032*rebound-.086*plant) + .50*square;
  return {lean,roll,twist,sway,setback};
}

export function swingArm({side,upper,forearm,hand},
  {walk,swing,gaitPhase,breath,room,armRoom,relaxed,airBlend,thrust,rise,fall,brace,landing,rebound,
    display,travelAngle,aiming,wristGun,crouch=0}) {
  if (aiming || (wristGun && side<0)) {
    // The IK pass supplies all three joint rotations. Keep the authored
    // palm and grip even if we just switched weapons during a jump.
    poseGlove(hand,0);
    return;
  }
  // Swing back at heel strike. During a sidestep the smaller swing peaks
  // at midstance. The elbow and wrist trail the shoulder through each turn.
  const forward = Math.cos(travelAngle), lateral = Math.sin(travelAngle);
  const counter = .22*room*lateral;
  const phase = gaitPhase-Math.atan2(counter,forward);
  const arc = side*walk*Math.hypot(forward,counter);
  const reach = arc*Math.cos(phase-.12);
  const elbow = arc*Math.cos(phase-.32);
  const wrist = arc*Math.cos(phase-.56);
  const rest = Math.min(relaxed,1-walk);

  // Keep the gloves outside the thigh plates until the boots draw together
  // on lift-off. Tuck the wrists in at the ends of the swing in an aisle.
  const spread = (.025+(display ? .13*room : 0))*rest + .012*walk + .017*airBlend - .034*landing
    + room*(.095*walk*(2-walk)*Math.abs(lateral)-.018*swing*lateral);
  const across = .028*Math.min(0,reach)**2 + .095*room*reach*reach;
  const shoulder = .13*walk + .061*rest - .007*breath*(1-airBlend)
    + (.113+.099*room)*reach + (.045+.215*thrust)*airBlend - .16*landing;
  const bend = -.08*rest - .11*walk + (.042+.077*room)*elbow - (.15+.02*thrust)*airBlend;

  // The arms stay up as the legs extend for touchdown, fold under
  // compression and follow through on the slower return stroke.
  // Narrow aisles retain the compact swing above.
  const load = armRoom*landing;
  const catchDeck = (armRoom-load)*brace;
  const flight = (armRoom-load-catchDeck)*airBlend;
  const trail = (armRoom-load-catchDeck-flight)*rebound;
  // When low, draw the elbow back and carry the free hand above the thigh.
  const guard = (1-load-catchDeck-flight-trail)*crouch;
  const compact = 1-load-catchDeck-flight-trail-guard;
  const lift = flight*rise, drop = flight*fall;
  // Beside a wall, draw the elbow back as it bends so the glove lifts
  // close to the hip while the fingers can still release and tighten.
  const draw = (1-armRoom)*(1-landing)*(airBlend*(.12*side*rise+.035*fall)+.05*brace);
  const raise = shoulder*compact + .42*draw + (.12*thrust-.035)*flight - .29*side*lift - .12*drop
    - (.33+.045*side)*catchDeck - (.44-.065*side)*load + (.23+.05*side)*trail;
  const open = spread*compact + (.21+.023*side)*flight + .066*lift + .16*drop
    + (.42+.04*side)*catchDeck + (.29-.04*side)*load + .13*trail;
  const flex = bend*compact - draw - .32*flight - (.14+.18*side)*lift - .12*drop
    - (.38-.07*side)*catchDeck - (.76+.08*side)*load - .31*trail;
  const guardReach = .45+armRoom*(.11+.08*reach);
  upper.rotation.set(raise+guardReach*guard,-side*(open+(.24*armRoom-.19)*guard),0,'XYZ');
  // Roll the palms outward to balance, then turn them down to brace.
  const roll = .18*room*reach*compact + .12*flight + .19*drop + .38*catchDeck + .21*load - .12*trail;
  const tuck = (across+.04*(1-thrust)*airBlend)*compact + .1*catchDeck + .21*load;
  forearm.rotation.set(flex-1.93*guard,side*(tuck+.04*(1-armRoom)*guard),side*roll,'XYZ');
  const flick = (-.073*wrist-.05*airBlend)*compact + .4*draw - .14*side*lift + .19*catchDeck + .31*load - .18*trail;
  hand.rotation.set(flick,side*(.11*drop+.19*catchDeck-.15*load),side*(.04*wrist*compact+.17*flight+.2*catchDeck),'XYZ');
  poseGlove(hand,(1-armRoom)*(.22*airBlend+.32*brace-.52*landing) + (.43+.08*side)*flight-.32*lift+.36*drop
    + (.94+.06*side)*catchDeck - (.64-.16*side)*load + (.46+.12*side)*trail);
}
