// Every exchange belongs to the current deck. Use the same message for
// the headset recording and the HUD, even before audio is unlocked.
export function squadRadio(plan) {
  let next = 0, previousGuard, previousRunner, requestTime = -Infinity, exchanges = 0;
  let answered = false;
  const voices = new WeakMap(), last = new Map();

  function transmit(time,speaker,message,voice,delay) {
    const wing = voice==='wing';
    const unit = wing ? 'Goliath 2' : 'UNN '+String(speaker.id+1).padStart(2,'0');
    next = time+delay;
    last.set(message,time);
    return {type:'radio',position:speaker.position.clone(),unit,message,voice,wing};
  }

  return function listen(time,targets,events,eye,wing) {
    if (!Number.isFinite(time) || time<next || !Array.isArray(targets) ||
        !Array.isArray(events) || !eye?.isVector3) return;
    const nearby = t => t?.health>0 && t.position?.isVector3 && t.position.distanceToSquared(eye)<=30**2;
    const ready = (message,delay) => !last.has(message) || time-last.get(message)>=delay;
    const ally = nearby(wing);
    if (ally && plan && !last.size && time<1) {
      const line = plan.kind==='earth' && eye.y>=plan.spawn?.y ? 'Stay low on the ramp.' :
        plan.kind==='ship' && !plan.entered ? 'Watch the breach.' :
        plan.deck===2 ? 'Check those corners.' : "I'm with you. Move out.";
      return transmit(time,wing,line,'wing',1.85);
    }

    // Pair voices once so the same guard can switch roles mid-fight.
    for (const guard of targets) {
      if (guard?.role!=='cover' || guard.partner==null || !nearby(guard)) continue;
      const runner = targets[guard.partner];
      if (!nearby(runner) || runner.partner!==guard.id || (!guard.visible && !runner.visible) ||
          !(runner.speed>.55) || (runner.role!=='left' && runner.role!=='right')) continue;
      if (guard!==previousGuard || runner!==previousRunner) {
        const replacing = previousGuard?.health===0 || previousRunner?.health===0;
        const line = replacing ? 'Taking over. Cover me!' :
          exchanges%2 ? 'Crossing! Cover me!' : 'Moving. Cover me!';
        if (!ready(line,22) || (!replacing && time-requestTime<8)) continue;
        if (!voices.has(runner)) voices.set(runner,voices.get(guard)==='unnA' ? 'unnB' : 'unnA');
        voices.set(guard,voices.get(runner)==='unnA' ? 'unnB' : 'unnA');
        previousGuard = guard;
        previousRunner = runner;
        requestTime = time;
        answered = false;
        exchanges++;
        return transmit(time,runner,line,voices.get(runner),1.6);
      }
      if (!answered && time-requestTime<4 && events.some(e => e?.type==='hostile' && e.targetId===guard.id)) {
        answered = true;
        const line = exchanges%2 ? 'Covering. Go!' : "You're clear! Move!";
        return transmit(time,guard,line,voices.get(guard),3.5);
      }
    }

    // Report actual damage, kills or fire, never an old queued observation.
    if (ally) {
      const action = events.find(e=>e?.wing && e.type==='hostile');
      const line = events.some(e=>e?.wing && e.type==='kill') ? 'Target down.' :
        action?.damage>0 ? "My suit's hit!" : action ? 'Taking fire!' :
        events.some(e=>e?.wing && e.type==='shot') ? 'Engaging!' : null;
      if (line && ready(line,25)) return transmit(time,wing,line,'wing',4);
    }
    for (const target of targets) {
      if (!nearby(target)) continue;
      const line = target.breaking && target.health<100 ? "I'm hit! Falling back!" :
        target.sheltered && target.contact && target.speed<.6 ? "I'm in cover." :
        target.visible && target.partner==null &&
          events.some(e=>e?.type==='hostile' && e.targetId===target.id) ? 'Contact! Heavy armor!' : null;
      if (!line || !ready(line,target.breaking ? 22 : Infinity)) continue;
      if (!voices.has(target)) voices.set(target,target.id%2 ? 'unnB' : 'unnA');
      return transmit(time,target,line,voices.get(target),4);
    }
  };
}
