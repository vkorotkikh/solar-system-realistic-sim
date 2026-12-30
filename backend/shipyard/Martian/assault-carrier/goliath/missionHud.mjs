import { meter, posture, trackVitals, vitals } from './hud.mjs';

const two = n => String(n).padStart(2,'0');

function text(el,value) {
  if (el.textContent!==value) el.textContent = value;
}

function hide(el,hidden) {
  if (el.hidden!==hidden) el.hidden = hidden;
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
  const ship = plan.kind==='ship';
  // Goliath 2 retains the original unnumbered meter IDs.
  const crew = ship ? ['', '3', '4'] : [''];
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
      ${vitals}
      <div class="mission-allies">
        ${crew.map(id => `<div id="mission-wing${id}" role="group" aria-label="Goliath ${id||2} health" hidden>
          G${id||2} <b id="mission-ally${id}"></b><i><i id="mission-partner${id}"></i></i>
        </div>`).join('')}
      </div>
      <span id="mission-damage" role="status" hidden></span>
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
  const track = trackVitals(el);
  const allies = crew.map(id => [el['wing'+id],el['ally'+id],el['partner'+id]]);
  text(el.location,(plan.trainer ? 'Drill '+two(plan.deck) : ship ? 'Deck '+two(plan.deck) : 'Earth')+' / '+plan.title);
  let callUntil = 0;

  return {
    update(state) {
      const {health,ally,kills,total,time,crouch,playing,over,sprint,slide,
        eye,yaw,entered,lean,call,phase='',transition='',transitionProgress=0} = state;
      const left = total-kills;
      text(el.left,String(left));
      const impact = track(state);
      for (let i=0;i<allies.length;i++) {
        const [row,label,bar] = allies[i];
        const level = state.allies?.[i] ?? (i===0 ? ally : undefined);
        hide(row,!Number.isFinite(level));
        if (!row.hidden) meter(row,label,bar,level);
      }
      text(el.posture,posture(crouch,lean,sprint,slide));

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
      const deploying = stage && (!ship || gate && !gate.open);
      let objective = ship ? 'Clear the deck' : 'Clear the facility';
      const boarding = plan.airlock?.open;
      const inPosition = boarding && eye.y<=plan.spawn.y+.3;
      if (inPosition) objective = 'Start the drill';
      else if (deploying) objective = stage;
      else if (gate?.open) objective = plan.trainer ? 'Enter the mock hull' : ship ? 'Board the ship' : 'Enter the facility';
      else if (gate) objective = ship || gate.opening ? 'Breaching' : 'Breach the gate';
      else if (lift) objective = 'Take lift to deck '+two(plan.deck+1);
      text(el.objective,objective);
      const distance = point(el.arrow,eye,yaw,inPosition ? null : boarding ? plan.spawn : deploying ? null : gate || lift);
      text(el.range,deploying && (!boarding || inPosition) ? detail : distance===null ? '' : distance.toFixed(1)+' m');
      hide(el.hint,!lift && (ship || !gate || gate.open || gate.opening || !!deploying));
      text(el.at,lift ? 'at lift' : state.inCabin ? 'at aft ladder' : 'at gate');

      hide(el.hit,time>=impact.until);
      hide(el.damage,el.hit.hidden);
      hud.classList.toggle('wounded',!el.hit.hidden && impact.wounded);
      if (!el.hit.hidden) {
        text(el.damage,impact.message);
        point(el.direction,eye,yaw,impact.source);
        el.hit.style.opacity = Math.min(1,(impact.until-time)*3);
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
        text(el.outcome,won ? (plan.trainer ? 'Drill complete' : ship ? 'Ship secured' : 'Facility secured') : 'Marine down');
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
