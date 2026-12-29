export function balance({walk,swing,gaitPhase,breath,room,relaxed,
  airBlend,thrust,rise,fall,landing,kick,travelAngle}) {
  // The left boot bears weight half a step after its heel strike.
  const support = walk*Math.sin(gaitPhase);
  const forward = Math.cos(travelAngle);
  const sway = (.009+.018*room)*support;
  const drive = walk*(.3+.7*room);
  const roll = .019*support + .035*drive*Math.sin(travelAngle);
  // Sit back over the heels while the knees travel forward. The loaded
  // pack tips forward with the chest, keeping the head over the soles.
  const setback = (.088+.028*room)*landing + .014*kick;
  const lean = .006*breath + .012*relaxed + (.071*thrust+.045*rise-.015*fall)*airBlend
    + .054*drive*forward + walk*(.022+.008*Math.cos(2*gaitPhase))
    + (.112+.056*room)*landing - .034*kick;
  const twist = (.062+.047*room)*forward*(swing+.12*support);
  return {lean,roll,twist,sway,setback};
}

export function swingArm({side,upper,forearm,hand},
  {walk,swing,gaitPhase,breath,room,relaxed,airBlend,thrust,landing,display,travelAngle}) {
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
  const spread = (.025+(display ? .13*room : 0))*rest + .012*walk + .017*airBlend + (.13*room-.037)*landing
    + room*(.095*walk*(2-walk)*Math.abs(lateral)-.018*swing*lateral);
  const across = .028*Math.min(0,reach)**2 + .095*room*reach*reach;
  const shoulder = .13*walk + .061*rest - .007*breath*(1-airBlend)
    + (.113+.099*room)*reach + (.045+.215*thrust)*airBlend - .16*landing;
  const bend = -.08*rest - .11*walk + (.042+.077*room)*elbow - (.15+.02*thrust)*airBlend - .25*room*landing;
  upper.rotation.set(shoulder,-side*spread,0,'XYZ');
  forearm.rotation.set(bend,side*(across+.04*(1-thrust)*airBlend),side*.18*room*reach,'XYZ');
  hand.rotation.set(-.073*wrist-.05*airBlend,0,side*.04*wrist,'XYZ');
}
