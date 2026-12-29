// Short intercepted calls are tied to the current pair's actual movement
// and gunfire. A patrol behind a sealed gate never broadcasts a position.
export function squadRadio() {
  let next = 0, previousGuard, previousRunner, answered = false;
  return function listen(time,targets,events,eye) {
    if (time<next) return;
    const guard = targets.find(t => t.health>0 && t.role==='cover' && t.partner!=null);
    if (!guard) return;
    const runner = targets[guard.partner];
    if (!runner || runner.health<=0 || runner.partner!==guard.id ||
        (!guard.visible && !runner.visible)) return;
    const moving = runner.speed>.55 && (runner.role==='left' || runner.role==='right');
    if (!moving) return;
    const request = guard!==previousGuard || runner!==previousRunner;
    const speaker = request ? runner : guard;
    if (speaker.position.distanceToSquared(eye)>30**2) return;
    if (!request && (answered || !events.some(e => e.type==='hostile' && e.targetId===guard.id))) return;

    const replacing = request && (previousGuard?.health===0 || previousRunner?.health===0);
    const message = request ? (replacing ? 'Taking over. Cover me!' : 'Moving. Cover me!') : 'Covering. Go!';
    next = time+(request ? 1.25 : 2.3);
    answered = !request;
    previousGuard = guard;
    previousRunner = runner;
    return {type:'radio',position:speaker.position,unit:'UNN '+String(speaker.id+1).padStart(2,'0'),message};
  };
}
