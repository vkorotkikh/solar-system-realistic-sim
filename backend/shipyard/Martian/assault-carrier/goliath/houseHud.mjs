import { posture, trackVitals, vitals } from './hud.mjs';

const two = n => String(n).padStart(2,'0');

export function createHouseHud(host) {
  const hud = document.createElement('div');
  hud.className = 'house-hud';
  hud.innerHTML = `
    <div class="house-bar">
      ${vitals}
      <div class="house-drones"><b id="house-left"></b><span id="house-label"></span></div>
      <div class="house-stance">
        <svg viewBox="0 0 20 24" aria-hidden="true">
          <path d="M11 4a2 2 0 1 1 0 .1M10 8 9 14 6 22M9 14 14 22M5 13 10 8 14 12 18 12"/>
          <path d="M13 8a2 2 0 1 1 0 .1M11 11 6 16 10 21 3 21M6 16 14 15 15 21M7 11 11 11 14 13 18 13"/>
        </svg>
        <span id="house-posture"></span>
      </div>
      <span id="house-time"></span>
    </div>
    <div id="house-cue">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21V3H22V21M7 14 12 9 17 14M12 9V23"/></svg>
      <div><strong>Disable all drones</strong><span>Head to Gate 01 or fire to start</span></div>
    </div>
    <div id="house-threat" role="status" hidden></div>
    <div id="house-result" hidden>
      <div role="status"><strong id="house-outcome"></strong><span id="house-summary"></span></div>
      <button id="house-replay" type="button">Run again</button>
    </div>`;
  const items = {};
  for (const item of hud.querySelectorAll('[id]')) items[item.id.split('-')[1]] = item;
  items.replay.onclick = () => document.getElementById('reset').click();
  host.classList.add('house-active');
  host.append(hud);

  function text(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }
  function visible(el, show) {
    if (el.hidden === show) el.hidden = !show;
  }
  const track = trackVitals(items);
  return {
    update(state) {
      const {health,kills,total,time,crouch,lean,sprint,slide,playing,over} = state;
      const impact = track(state);
      const left = total-kills;
      const clock = two(Math.floor(time/60))+':'+two(Math.floor(time%60));
      text(items.left,String(left));
      text(items.label,left===1 ? 'Drone left' : 'Drones left');
      text(items.time,clock);
      text(items.posture,posture(crouch,lean,sprint,slide));
      hud.classList.toggle('crouched',crouch>=.5 || slide>0);

      const struck = time<impact.until;
      hud.classList.toggle('struck',struck);
      hud.classList.toggle('wounded',struck && impact.wounded);
      text(items.threat,struck ? impact.message : 'Under fire');
      visible(items.threat,time<impact.threat);
      visible(items.cue,!playing && !over);
      visible(items.result,over);
      if (over) {
        const success = health>0 && left===0;
        hud.classList.toggle('cleared',success);
        text(items.outcome,success ? 'House clear' : 'Marine down');
        text(items.summary,kills+' / '+total+' drones disabled · '+clock);
      }
    },
    dispose() {
      host.classList.remove('house-active');
      hud.remove();
    },
  };
}
