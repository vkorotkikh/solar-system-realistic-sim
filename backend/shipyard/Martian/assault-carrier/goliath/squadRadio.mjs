// A defender's own sighting may be of another Marine. Check the player's
// sightline separately, including a helmet visible above a chest screen.
export function defenderInSight(eye,position,blocked) {
  return !blocked?.(eye,position) || !blocked(eye,{x:position.x,y:position.y,z:1.8});
}

const reports = [null,'Engaging!','Taking fire!',"My suit's hit!",'Target down.'];

// Every exchange belongs to the current deck. Use the same message for
// the headset recording and the HUD, even before audio is unlocked.
export function squadRadio(plan,blocked) {
  let next = 0, previousGuard, previousRunner, requestTime = -Infinity, exchanges = 0;
  let answered = false, retreat = false;
  const voices = new WeakMap(), last = new Map();

  function transmit(time,speaker,message,voice,delay,index) {
    const wing = voice==='wing';
    const unit = wing ? 'Goliath '+(index+2) : 'UNN '+String(speaker.id+1).padStart(2,'0');
    next = time+delay;
    last.set(message,time);
    return {type:'radio',position:speaker.position.clone(),unit,message,voice,wing};
  }

  return function listen(time,targets,events,eye,wing) {
    if (!Number.isFinite(time) || time<next || !Array.isArray(targets) ||
        !Array.isArray(events) || !eye?.isVector3) return;
    const nearby = t => t?.health>0 && t.position?.isVector3 && t.position.distanceToSquared(eye)<=30**2;
    const observed = t => nearby(t) && defenderInSight(eye,t.position,blocked);
    const ready = (message,delay) => !last.has(message) || time-last.get(message)>=delay;
    const members = wing?.members ?? [wing];
    const leader = plan && !last.size && time<1 ? members.findIndex(nearby) : -1;
    if (leader>=0) {
      const line = plan.kind==='earth' && eye.y>=plan.spawn?.y ? 'Stay low on the ramp.' :
        plan.kind==='ship' && !plan.entered ? 'Watch the breach.' :
        plan.deck===2 ? 'Check those corners.' : "I'm with you. Move out.";
      return transmit(time,members[leader],line,'wing',1.85,leader);
    }

    // Pair voices once so the same guard can switch roles mid-fight.
    for (const guard of targets) {
      if (guard?.role!=='cover' || guard.partner==null || !observed(guard)) continue;
      const runner = targets[guard.partner];
      if (!observed(runner) || runner.partner!==guard.id || (!guard.visible && !runner.visible) ||
          !(runner.speed>.55)) continue;
      const withdrawing = runner.role==='fallback';
      if (!withdrawing && runner.role!=='left' && runner.role!=='right') continue;
      if (guard!==previousGuard || runner!==previousRunner || withdrawing!==retreat) {
        const replacing = previousGuard?.health===0 || previousRunner?.health===0;
        const line = replacing ? 'Taking over. Cover me!' :
          exchanges%2 && !withdrawing ? 'Crossing! Cover me!' : 'Moving. Cover me!';
        if (!ready(line,withdrawing ? 8 : 22) || (!replacing && time-requestTime<8)) continue;
        if (!voices.has(runner)) voices.set(runner,voices.get(guard)==='unnA' ? 'unnB' : 'unnA');
        voices.set(guard,voices.get(runner)==='unnA' ? 'unnB' : 'unnA');
        previousGuard = guard;
        previousRunner = runner;
        retreat = withdrawing;
        requestTime = time;
        answered = false;
        exchanges++;
        return transmit(time,runner,line,voices.get(runner),1.6);
      }
      if (!answered && time-requestTime<4 && events.some(e => e?.type==='hostile' && e.targetId===guard.id)) {
        answered = true;
        const line = retreat || exchanges%2 ? 'Covering. Go!' : "You're clear! Move!";
        return transmit(time,guard,line,voices.get(guard),3.5);
      }
    }

    // Several rifles can fire in the same frame. Keep the event and its
    // speaker together, even if the primary wingman has been lost.
    let report, priority = 0;
    for (const event of events) {
      if (!event?.wing) continue;
      const index = members.length===1 ? event.wingIndex ?? 0 : event.wingIndex;
      if (!Number.isInteger(index) || !nearby(members[index])) continue;
      const rank = event.type==='kill' ? 4 : event.type==='hostile' ? (event.damage>0 ? 3 : 2) :
        event.type==='shot' ? 1 : 0;
      if (rank>priority) {
        priority = rank;
        report = index;
      }
    }
    if (priority && ready(reports[priority],25)) {
      return transmit(time,members[report],reports[priority],'wing',4,report);
    }
    for (const target of targets) {
      if (!nearby(target)) continue;
      const withdrawing = target.breaking || (target.role==='fallback' && target.speed>.55);
      const line = withdrawing && target.health<100 ? "I'm hit! Falling back!" :
        target.sheltered && target.contact && target.speed<.6 ? "I'm in cover." :
        target.visible && target.partner==null &&
          events.some(e=>e?.type==='hostile' && e.targetId===target.id) ? 'Contact! Heavy armor!' : null;
      if (!line || !ready(line,withdrawing ? 22 : Infinity) || !observed(target)) continue;
      if (!voices.has(target)) voices.set(target,target.id%2 ? 'unnB' : 'unnA');
      return transmit(time,target,line,voices.get(target),4);
    }
  };
}
