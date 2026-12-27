import { calculateBurn, maxRcsFlow } from './physicsBurn.ts';
import { scirocco } from '../../../../src/frontend/features/flight/vehicles.ts';

const byId = id => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const format = (n, digits = 0) => n.toLocaleString('en-US', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});
const presets = document.querySelectorAll('[data-g]');
const berths = [...document.querySelectorAll('[data-drop]')];
const gravity = byId('g'), time = byId('hours'), fuel = byId('fuel');
gravity.max = scirocco.maxGravityG;
if (location.protocol === 'file:') byId('fly').href = 'http://127.0.0.1:5173/?flight=scirocco';
else if (location.pathname.includes('/shipyard/scirocco/')) byId('fly').href = '../../?flight=scirocco';

function drawHeat(trace) {
  const last = trace.at(-1);
  for (const loop of ['reactor', 'nozzle']) {
    const points = trace.map(p => {
      const x = 50 + (last.t ? p.t / last.t : 0) * 520;
      return x.toFixed(2) + ',' + (270 - p[loop] / 5).toFixed(2);
    });
    if (!last.t) points.push('570,' + (270 - last[loop] / 5).toFixed(2));
    byId(loop).setAttribute('points', points.join(' '));
    set(loop + 'End', format(last[loop]));
  }
  set('chartTime', last.t / 3600 + ' h');
}

function update() {
  const released = berths.map(button => button.getAttribute('aria-pressed') === 'true');
  const plan = { gravity: gravity.valueAsNumber, hours: time.valueAsNumber, fuelPercent: fuel.valueAsNumber, released };
  const burn = calculateBurn(plan);
  set('gravity', format(plan.gravity, 2) + ' g');
  set('time', time.value + ' h');
  set('fill', fuel.value + '%');
  for (const button of presets) button.setAttribute('aria-pressed', Number(button.dataset.g) === plan.gravity);
  released.forEach((away, i) => byId('lander' + (i + 1)).setAttribute('opacity', away ? '.12' : '1'));
  set('count', released.filter(Boolean).length);
  set('startMass', format(burn.start.mass / 1000, 1));
  set('com', format(burn.end.com.z, 2));
  set('dorsal', format(burn.end.com.y, 2));
  byId('datum').setAttribute('transform', 'translate(' + (20 + burn.end.com.z * 3) + ' ' + (130 - burn.end.com.y * 3) + ')');
  byId('tank').setAttribute('width', 84 * burn.fuel / scirocco.propellantKg);
  set('force', format(burn.thrust / 1e9, 3));
  set('flow', format(burn.flow, 3));
  set('load', format(burn.load * 100, 2));
  set('dv', format(burn.dv / 1000, 2));
  set('propellant', format(burn.fuel / 1000, 2));
  set('left', burn.remainingHours === null ? '—' : format(burn.remainingHours, 1));
  set('used', format((burn.initialFuel - burn.fuel) / 1000, 2));
  set('peak', format(burn.peak));
  set('rcs', format(maxRcsFlow * 1000, 2));
  set('status', !burn.fuel
    ? (burn.initialFuel ? 'Tanks empty after ' + format(burn.powered / 60, 2) + ' min. The remaining time is spent coasting.' : 'Tanks empty. Main drive and steering jets are off.')
    : !plan.gravity ? 'Coasting. The ship keeps its velocity and uses no CO₂ here.'
    : !plan.hours ? 'Ready to burn. Readings show the initial thrust and flow.'
    : 'Holding ' + format(plan.gravity, 2) + ' g. The drives throttle down as the ship gets lighter.');
  drawHeat(burn.trace);
}

for (const control of [gravity, time, fuel]) control.addEventListener('input', update);
for (const button of presets) button.addEventListener('click', () => {
  gravity.value = button.dataset.g;
  update();
});
for (const button of berths) button.addEventListener('click', () => {
  button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
  update();
});
byId('reset').addEventListener('click', () => {
  for (const input of [gravity, time, fuel]) input.value = input.defaultValue;
  for (const button of berths) button.setAttribute('aria-pressed', 'false');
  update();
});
update();
