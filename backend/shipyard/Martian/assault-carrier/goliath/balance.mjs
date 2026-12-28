export function balance({walk,swing,gaitPhase,breath,room,relaxed,
  airborne,airBlend=airborne ? 1 : 0,boost,travelAngle=0}) {
  // The left boot bears weight half a step after its heel strike.
  const support = walk*Math.sin(gaitPhase);
  const forward = Math.cos(travelAngle);
  const sway = .009*(1+room)*support;
  const drive = walk*(.3+.7*room);
  const roll = .015*support + .026*drive*Math.sin(travelAngle);
  const lean = .006*breath + .012*relaxed + (boost ? .09*airBlend : 0)
    + .033*drive*forward + walk*(.036+.008*Math.cos(2*gaitPhase));
  const twist = (.062+.047*room)*forward*(swing+.07*support);
  return {lean,roll,twist,sway};
}

export function swingArm({side,upper,forearm,hand},
  {walk,swing,gaitPhase,breath,room,relaxed,airborne,airBlend=airborne ? 1 : 0,boost,display,travelAngle=0}) {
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
  const spread = (.025+(display ? .13*room : 0))*rest + .012*walk + .017*airBlend
    + room*(.095*walk*(2-walk)*Math.abs(lateral)-.018*swing*lateral);
  const across = .028*Math.min(0,reach)**2 + .095*room*reach*reach;
  const shoulder = .13*walk + .061*rest - .007*breath*(1-airBlend)
    + (.113+.099*room)*reach + (boost ? .26 : .045)*airBlend;
  const bend = -.08*rest - .11*walk + (.042+.077*room)*elbow - (boost ? .17 : .15)*airBlend;
  upper.rotation.set(shoulder,-side*spread,0,'XYZ');
  forearm.rotation.set(bend,side*(across+(boost ? 0 : .04*airBlend)),side*.18*room*reach,'XYZ');
  hand.rotation.set(-.073*wrist-.05*airBlend,0,side*.04*wrist,'XYZ');
}
