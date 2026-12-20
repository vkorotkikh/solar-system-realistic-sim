import { exitSeconds } from './cycle.mjs';
import { railLimits } from './exercise.mjs';
import { projections } from './projections.mjs';

const $ = id => document.getElementById(id);
const km = m => +(m / 1000).toFixed(1) + ' km';
const pct = p => p > .999 ? '>99.9%' : p < .001 ? '<0.1%' : (100 * p).toFixed(1) + '%';
const type = t => t.kind === 'missile' ? 'Missile' : 'Skiff';

export function rangeControls(sim, drill, {write, preset, sync, send, project}) {
  const {speed, trackingM, maxM, massKg, minChance} = railLimits;
  const scale = x => Math.min(100, 100*x/trackingM) + '%';
  const bar = $('ruler').children;
  write('speed', speed / 1000 + ' km/s');
  write('reach', km(maxM));
  write('tracking', km(trackingM));
  $('offset').oninput = () => {
    sim.rangeOffset = Number($('offset').value) * 1000;
    sync();
  };
  $('auto-fire').onchange = () => { sim.autoFire = $('auto-fire').checked; };
  function compare() {
    const scatter = Number($('sensitivity').value);
    write('scatter-label', scatter + ' µrad');
    const d = sim.drone;
    write('conditions', d.name + ' · ' + d.radius + ' m target radius · ' + massKg.toLocaleString('en-US') +
      ' kg practice round. Each row uses the same error assumptions.');
    write('uncertainty', 'The model combines 0.35 m of tracking noise, ' + scatter + ' µrad of angular scatter and ' +
      d.uncertainty + ' m/s² of residual motion uncertainty per axis. All are assumed. The 50% radius encloses half the predicted impacts.');
    $('comparison-rows').replaceChildren(...projections(d, scatter).map(row => {
      const tr = document.createElement('tr');
      for (const value of [row.speedKmS+' km/s', row.energyGJ+' GJ', +row.flight100s.toFixed(2)+' s', row.effectiveKm.toFixed(1)+' km']) {
        tr.insertCell().textContent = value;
      }
      return tr;
    }));
  }
  $('sensitivity').oninput = compare;
  $('compare').onclick = () => {
    $('sensitivity').value = railLimits.scatterUrad;
    compare();
    $('scenarios').showModal();
  };
  function mode(pd) {
    $('pd-panel').hidden = !pd;
    $('rails-panel').hidden = pd;
    $('pd-tab').setAttribute('aria-pressed', pd);
    $('rails-tab').setAttribute('aria-pressed', !pd);
    preset(pd ? 'defence' : 'sight');
  }
  $('pd-tab').onclick = () => mode(true);
  $('rails-tab').onclick = () => mode(false);
  $('pd-auto').onchange = () => { drill.automatic = $('pd-auto').checked; };
  $('send-wave').onclick = () => send($('wave').value);
  $('pd-overview').onclick = () => preset('defence');
  $('pd-follow').onclick = () => preset('follow');
  write('pd-total', drill.clearance.stations.length + ' stations');
  let lastDrone, cards = [];
  function display(view) {
    const s = sim.gun.solution;
    $('auto-fire').checked = sim.autoFire;
    write('auto-state', sim.autoFire ? sim.autoHold || 'Armed' : 'Manual');
    write('distance', s.tracked ? km(s.distance) : '—');
    const valid = sim.drone.health && s.tracked && s.reachable && sim.predict && s.within;
    write('eta', valid ? s.seconds.toFixed(2) + ' s' : '—');
    write('chance', valid ? pct(s.chance) : '—');
    write('spread', valid ? s.spreadM.toFixed(2) + ' m' : '—');
    write('flight-time', valid ? s.flightSeconds.toFixed(2) + ' s' : '—');
    $('offset').disabled = !sim.canSetRange;
    $('offset').value = sim.rangeOffset / 1000;
    write('shift', '+' + km(sim.rangeOffset));
    if (lastDrone !== sim.drone) {
      lastDrone = sim.drone;
      write('effective', km(s.effectiveM));
      write('limit-note', 'Auto waits for a lock and at least ' + minChance*100 + '% hit chance. Intercept includes ' + exitSeconds.toFixed(2) + ' s before release.');
      bar[0].style.width = scale(s.effectiveM);
      bar[1].style.width = scale(maxM - s.effectiveM);
    }
    bar[2].style.left = scale(s.distance);
    const active = drill.active;
    const blocked = Array.from(drill.holds.values()).filter(h => h === 'rail').length;
    const n = drill.aims.size;
    $('pd-auto').checked = drill.automatic;
    $('pd-follow').disabled = !active;
    $('wave').disabled = drill.busy;
    $('send-wave').disabled = sim.paused || drill.busy;
    write('send-wave', active ? 'Exercise running' : drill.busy ? 'Cease fire' : drill.threats.length ? 'Run again' : 'Start exercise');
    write('pd-state', sim.paused ? 'Paused' : !drill.automatic ? 'Hold fire' : n ? 'Engaging' : active ? 'Tracking' : 'Ready');
    write('pd-result', !drill.threats.length ? 'No contacts' : drill.kills + ' of ' + drill.threats.length + ' stopped');
    write('pd-hits', drill.hits + ' hits / ' + drill.shots + ' shots');
    write('pd-active', n);
    write('pd-rail', blocked);
    write('pd-hull', drill.holds.size - blocked);
    write('pd-hint', !drill.automatic ? 'Fire held. An incoming missile can strike the bow.' :
      blocked ? 'A railgun crosses a firing line. The affected PDC waits for it to clear.' :
      'Missiles take priority. Each PDC checks the hull and both moving railguns before firing.');
    if (cards.length !== drill.threats.length) {
      cards = drill.threats.map(() => {
        const div = document.createElement('div');
        div.className = 'line';
        div.append(document.createElement('b'), document.createElement('span'));
        return div;
      });
      $('pd-contacts').replaceChildren(...cards);
    }
    for (let i=0; i<2; i++) {
      const t = drill.threats[i], id = 'contact' + i;
      if (!t) { $(id).hidden = true; continue; }
      const row = cards[i].children;
      const remaining = t.result || (t.duration - drill.age).toFixed(1) + ' s to ' + (t.site ? 'impact' : 'exit');
      if (row[0].textContent !== type(t)) row[0].textContent = type(t);
      if (row[1].textContent !== remaining) row[1].textContent = remaining;
      write(id, type(t));
      $(id).classList.toggle('ship', !t.site);
      project(id, t.position, t.health && (view === 'defence' || view === 'overview'));
    }
  }
  return { display, mode };
}
