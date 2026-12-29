import { posture } from './hud.mjs';

const two = n => String(n).padStart(2,'0');

export function createHouseHud(host) {
  const hud = document.createElement('div');
  hud.className = 'house-hud';
  hud.innerHTML = `
    <div class="house-bar">
      <div class="house-integrity">
        <svg viewBox="0 0 20 22" aria-hidden="true">
          <path d="M10 1 18 4V11Q17 17 10 21Q3 17 2 11V4Z M10 6V15 M6 10H14"/>
        </svg>
        <b id="house-health"></b>
        <span>Suit<span class="house-wide"> integrity</span><i><i id="house-gauge"></i></i></span>
      </div>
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
    <div id="house-threat" hidden></div>
    <div id="house-result" hidden>
      <div role="status"><strong id="house-outcome"></strong><span id="house-summary"></span></div>
      <button id="house-replay" type="button">Run again</button>
    </div>`;
  const items = {};
  for (const item of hud.querySelectorAll('[id]')) items[item.id.slice(6)] = item;
  items.replay.onclick = () => document.getElementById('reset').click();
  host.classList.add('house-active');
  host.append(hud);

  function text(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }
  function visible(el, show) {
    if (el.hidden === show) el.hidden = !show;
  }
  let hitUntil = 0, threatUntil = 0;
  return {
    update({health,kills,total,time,crouch,lean,events=[],playing,over}) {
      const hp = Math.ceil(Math.max(0,health)), left = total-kills;
      const clock = two(Math.floor(time/60))+':'+two(Math.floor(time%60));
      if (items.health.textContent !== String(hp)) {
        items.health.textContent = hp;
        items.gauge.style.width = hp+'%';
        hud.classList.toggle('critical',hp<=25);
      }
      text(items.left,String(left));
      text(items.label,left===1 ? 'Drone left' : 'Drones left');
      text(items.time,clock);
      text(items.posture,posture(crouch,lean));
      hud.classList.toggle('crouched',crouch>=.5);

      // A miss in a burst should never erase the cue from an earlier hit.
      if (!playing || over) hitUntil = threatUntil = 0;
      else for (const event of events) {
        if (event.type !== 'hostile') continue;
        threatUntil = time+.65;
        if (event.damage>0) hitUntil = time+.42;
      }
      hud.classList.toggle('struck',time<hitUntil);
      text(items.threat,time<hitUntil ? 'Suit hit' : 'Under fire');
      visible(items.threat,time<threatUntil);
      visible(items.cue,!playing && !over);
      visible(items.result,over);
      if (over) {
        const success = hp>0 && left===0;
        hud.classList.toggle('cleared',success);
        text(items.outcome,success ? 'House clear' : 'Suit disabled');
        text(items.summary,kills+' / '+total+' drones disabled · '+clock);
      }
    },
    dispose() {
      host.classList.remove('house-active');
      hud.remove();
    },
  };
}
