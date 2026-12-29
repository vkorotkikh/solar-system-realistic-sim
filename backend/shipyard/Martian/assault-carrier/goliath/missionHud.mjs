import { posture } from './hud.mjs';

const two = n => String(n).padStart(2,'0');

function text(el,value) {
  if (el.textContent!==value) el.textContent = value;
}

function hide(el,hidden) {
  if (el.hidden!==hidden) el.hidden = hidden;
}

function meter(label,bar,value) {
  const percent = Number.isFinite(value) ? Math.ceil(Math.max(0,Math.min(100,value))) : 0;
  if (label.textContent===String(percent)) return;
  label.textContent = percent;
  bar.style.width = percent+'%';
}

// World yaw increases counterclockwise. A positive rotation on the glass
// points right, so subtract the waypoint angle from the operator's heading.
function point(arrow,eye,yaw,destination) {
  const dx = destination?.x-eye?.x, dy = destination?.y-eye?.y;
  const distance = Math.hypot(dx,dy);
  const angle = yaw-Math.atan2(dy,dx);
  const valid = Number.isFinite(distance) && Number.isFinite(angle);
  hide(arrow,!valid || distance<.1);
  if (!arrow.hidden) arrow.style.transform = 'rotate('+angle+'rad)';
  return valid ? distance : null;
}

export function missionHud(host,plan) {
  const hud = document.createElement('div');
  hud.className = 'mission-hud';
  hud.innerHTML = `
    <div class="mission-orders">
      <span id="mission-location"></span>
      <div class="mission-route">
        <strong id="mission-objective" role="status"></strong>
        <span id="mission-range"></span>
        <i id="mission-arrow" aria-hidden="true"></i>
      </div>
      <span id="mission-hint"><b>F</b> <span id="mission-at"></span></span>
      <span><b id="house-left"></b> UNN left</span>
    </div>
    <div class="mission-vitals">
      <div>Suit <b id="house-health"></b><i><i id="mission-suit"></i></i></div>
      <div>Armor <b id="mission-armor"></b><i><i id="mission-plates"></i></i></div>
      <div id="mission-wing" hidden>Ally <b id="mission-ally"></b><i><i id="mission-partner"></i></i></div>
      <span id="house-posture"></span>
    </div>
    <div id="mission-radio" role="status" aria-atomic="true" hidden><b id="mission-unit"></b> <span id="mission-message"></span></div>
    <div id="mission-hit" hidden><i id="mission-direction"></i></div>
    <div id="mission-fade" role="status" hidden></div>
    <div id="mission-result" hidden>
      <div role="status"><strong id="house-outcome"></strong><span id="mission-summary"></span></div>
      <button id="house-replay" type="button">Restart mission</button>
    </div>`;
  const el = {};
  for (const node of hud.querySelectorAll('[id]')) el[node.id.split('-')[1]] = node;
  el.replay.onclick = () => document.getElementById('reset').click();
  host.classList.add('mission-active');
  host.append(hud);
  const ship = plan.kind==='ship';
  text(el.location,(ship ? 'Deck '+two(plan.deck) : 'Earth')+' / '+plan.title);
  let hitUntil = 0, callUntil = 0, source;

  return {
    update({health,armor,ally,kills,total,time,crouch,events=[],playing,over,
        eye,yaw,entered,lean,call,phase='',transition='',transitionProgress=0}) {
      const left = total-kills;
      text(el.left,String(left));
      meter(el.health,el.suit,health);
      meter(el.armor,el.plates,armor);
      hide(el.wing,!Number.isFinite(ally));
      if (!el.wing.hidden) {
        meter(el.ally,el.partner,ally);
        el.wing.classList.toggle('critical',ally<=25);
      }
      text(el.posture,posture(crouch,lean));
      hud.classList.toggle('critical',health<=25);

      if (call) {
        el.radio.classList.toggle('friendly',!!call.wing);
        text(el.unit,call.unit);
        text(el.message,call.message);
        callUntil = time+4;
      }
      if (!playing || over || transition) callUntil = 0;
      hide(el.radio,!playing || over || !!transition || time>=callUntil);

      const gate = !entered && plan.gate;
      const lift = !gate && !left && plan.exit;
      // Keep altitude and countdown changes outside the live status region.
      const [stage,detail=''] = typeof phase==='string' ? phase.split(' · ') : [];
      const deploying = stage && gate && !gate.open;
      let objective = ship ? 'Clear the deck' : 'Clear the facility';
      if (deploying) objective = stage;
      else if (gate?.open) objective = ship ? 'Board the ship' : 'Enter the facility';
      else if (gate) objective = ship || gate.opening ? 'Breaching' : 'Breach the gate';
      else if (lift) objective = 'Take lift to deck '+two(plan.deck+1);
      text(el.objective,objective);
      const distance = point(el.arrow,eye,yaw,deploying ? null : gate || lift);
      text(el.range,deploying ? detail : distance===null ? '' : distance.toFixed(1)+' m');
      hide(el.hint,!lift && (ship || !gate || gate.open || gate.opening || !!deploying));
      text(el.at,lift ? 'at lift' : 'at gate');

      // Keep the last damaging bearing through a burst of misses.
      if (!playing || over) hitUntil = 0;
      else for (const event of events) {
        if (event.type!=='hostile' || event.wing || !(event.damage>0)) continue;
        hitUntil = time+.55;
        source = event.position;
      }
      hide(el.hit,time>=hitUntil);
      if (!el.hit.hidden) {
        point(el.direction,eye,yaw,source);
        el.hit.style.opacity = Math.min(1,(hitUntil-time)*3);
      }

      hide(el.fade,!transition);
      if (transition) {
        text(el.fade,transition);
        // Hold black across the scene swap at 69% of the lift ride.
        el.fade.style.opacity = Math.min(1,transitionProgress*3,(1-transitionProgress)*4);
      }
      hide(el.result,!over);
      if (over) {
        const won = health>0 && !left;
        hud.classList.toggle('secured',won);
        text(el.outcome,won ? (ship ? 'Ship secured' : 'Facility secured') : 'Suit disabled');
        const clock = two(Math.floor(time/60))+':'+two(Math.floor(time%60));
        text(el.summary,(ship ? 'Deck '+two(plan.deck) : plan.title)+' · '+kills+' / '+total+' UNN · '+clock);
      }
    },
    dispose() {
      host.classList.remove('mission-active');
      hud.remove();
    },
  };
}
