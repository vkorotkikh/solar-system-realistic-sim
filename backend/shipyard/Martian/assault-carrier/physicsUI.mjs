import { calculateBurn, departureMassKg, departureThrustN, maxRcsFlow } from './physicsBurn.ts';
import { foreJet } from './jetLayout.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import {
  arsia, ascraeus, kite, pavonis, scirocco, DROPSHIP_BERTH_Y_M, DROPSHIP_COM_Z_M, DROPSHIP_STATIONS,
} from '../../../../src/frontend/features/flight/vehicles.ts';
import { crewMassKg } from '../../../../src/frontend/features/flight/massProperties.ts';
import { jetDiameters, jetSpread, steeringOutput } from '../../../../src/frontend/features/flight/rcsPhysics.ts';

const byId = id => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const format = (n, digits = 0) => n.toLocaleString('en-US', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});
const presets = document.querySelectorAll('[data-g]');
const berths = [...document.querySelectorAll('[data-drop]')];
const gravity = byId('g'), time = byId('hours'), fuel = byId('fuel');
gravity.max = scirocco.maxGravityG;
// The section spans 600 drawing units from the nozzle datum at x=20.
// Keep the unscaled boat drawings (3 units per metre) on the moving seals.
const profileScale = 600 / scirocco.lengthM;
const profileX = z => 20 + z * profileScale;
const profileY = y => 130 - y * profileScale;
byId('boat').setAttribute('transform', `translate(0 ${profileY(DROPSHIP_BERTH_Y_M + DROPSHIP_COM_Z_M)}) scale(${profileScale/3})`);
DROPSHIP_STATIONS.forEach((z,i) => byId('lander' + (i + 1)).setAttribute('x', profileX(z)));
const [, spareY, spareZ] = layout.reserveChariotM;
byId('spare').setAttribute('transform',
  `translate(${profileX(spareZ + DROPSHIP_COM_Z_M)} ${profileY(spareY)}) rotate(90) scale(${-profileScale/3} ${profileScale/3})`);
const { reactors, aftDecks, aftRoom, deckOffsetM } = layout;
byId('serviceDecks').setAttribute('d', aftDecks.map(({ z }) =>
  `M${profileX(z + deckOffsetM)} ${profileY(aftRoom.spanY)}V${profileY(-aftRoom.spanY)}`).join(' '));
const ringStations = reactors.stations.map(z => z * hullScale);
set('ringStations', ringStations.map(z => format(z, 3)).join(' and '));
set('ringRating', format(reactors.powerW / 1e15, 1));
set('plantRating', format(scirocco.reactorPowerW / 1e15));
// A longitudinal cut intersects each torus above and below the axis.
for (const z of ringStations) for (const side of [-1, 1]) {
  const tube = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  tube.setAttribute('cx', profileX(z));
  tube.setAttribute('cy', profileY(side * reactors.majorRadius * hullScale));
  tube.setAttribute('r', reactors.tubeRadius * hullScale * profileScale);
  byId('rings').append(tube);
}
// Split the silhouette of port/starboard pairs so both levels are visible.
const gauges = scirocco.tanks.map(tank => {
  const [, y, z] = tank.aftEndM;
  const row = scirocco.tanks.filter(({aftEndM}) => aftEndM[1] === y && aftEndM[2] === z);
  const height = 2 * tank.radiusM * profileScale / row.length;
  const level = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  level.setAttribute('x', profileX(z));
  level.setAttribute('y', profileY(y + tank.radiusM) + row.indexOf(tank) * height);
  level.setAttribute('width', tank.lengthM * profileScale);
  level.setAttribute('height', height);
  const shell = level.cloneNode();
  shell.setAttribute('fill', '#0d2433');
  level.classList.add('level');
  byId('tanks').append(shell, level);
  return level;
});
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
  byId('datum').setAttribute('transform', `translate(${profileX(burn.end.com.z)} ${profileY(burn.end.com.y)})`);
  gauges.forEach((level,i) => level.setAttribute('width',
    profileScale * scirocco.tanks[i].lengthM * burn.fuel / scirocco.propellantKg));
  set('force', format(burn.thrust / 1e9, 3));
  set('flow', format(burn.flow, 3));
  set('load', format(burn.load * 100, 2));
  const ringPower = burn.load * reactors.powerW;
  set('ringOutput', ringPower < 1e12 ? format(ringPower / 1e6) + ' MW' : format(ringPower / 1e15, 3) + ' PW');
  set('dv', format(burn.dv / 1000, 2));
  set('propellant', format(burn.fuel / 1000, 2));
  set('left', burn.remainingHours === null ? '—' : format(burn.remainingHours, 1));
  set('used', format((burn.initialFuel - burn.fuel) / 1000, 2));
  set('peak', format(burn.peak));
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

set('manifest', `${scirocco.crew.complement} crew and ${scirocco.marines} Marines (${scirocco.forceRecon} in Force Recon)`);
set('personnel', format(crewMassKg(scirocco) / 1000, 1));
set('capacity', format(scirocco.propellantKg / 1000, 1));
const bufferKg = scirocco.tanks.slice(-scirocco.nozzles.length).reduce((kg,tank) => kg + tank.capacityKg, 0);
set('buffers', format(bufferKg / 1000, 1));
set('departureMass', format(departureMassKg / 1000, 1));
set('departureThrust', format(departureThrustN / 1e9, 3));
set('rcs', format(maxRcsFlow * 1000, 2));
set('pitchArm', scirocco.rcs.pitchArmM);
set('rollArm', scirocco.rcs.rollArmM);

const fleet = [scirocco, arsia, pavonis, ascraeus, kite];
const ship = byId('pulseShip'), axis = byId('pulseAxis');
const fraction = byId('pulseFraction'), duration = byId('pulseSeconds');
for (const vehicle of fleet) ship.add(new Option(vehicle.name, vehicle.id));
// Keep even a short pulse at 1% on Kite visible in grams.
const reading = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 });

function updatePulse() {
  const vehicle = fleet[ship.selectedIndex];
  const { jetN, pitchArmM, rollArmM } = vehicle.rcs;
  const arm = axis.value === 'Roll' ? rollArmM : pitchArmM;
  const share = fraction.valueAsNumber / 100;
  const force = jetN * share;
  const seconds = duration.valueAsNumber;
  const pulse = steeringOutput(vehicle, 2 * force, 2 * force * seconds);
  set('pulsePercent', fraction.value + '%');
  set('pulseTime', duration.value + ' s');
  set('pulseArm', reading.format(arm) + ' m');
  const label = reading.format(force / 1000) + ' kN';
  set('pulseLeft', label);
  set('pulseRight', label);
  byId('pulseUp').setAttribute('transform', 'translate(66 55) scale(1 ' + share + ')');
  byId('pulseDown').setAttribute('transform', 'translate(414 87) scale(1 ' + -share + ')');
  set('pulseForce', reading.format(pulse.forceN / 1000));
  set('pulseTorque', reading.format(force * arm / 1e6));
  set('pulseImpulse', reading.format(pulse.impulseNs / 1000));
  set('pulseBaseline', reading.format(pulse.baselineKgS * 1000));
  set('pulseFlow', reading.format(pulse.tankKgS * 1000));
  set('pulseUsed', reading.format(pulse.tankKgS * seconds * 1000));
  set('pulsePower', reading.format(pulse.powerW / 1e12));
  set('pulseInput', reading.format(pulse.inputW / 1e12));
  set('pulseEnergy', reading.format(pulse.energyJ / 1e12));
  set('pulseSummary', vehicle.name + ' · ' + axis.value + ' · ' + label + ' per bank across '
    + reading.format(arm) + ' m. Net force on the hull is zero.');
}

for (const control of [ship, axis, fraction, duration]) control.addEventListener('input', updatePulse);
byId('pulseReset').addEventListener('click', () => {
  ship.selectedIndex = axis.selectedIndex = 0;
  for (const control of [fraction, duration]) control.value = control.defaultValue;
  updatePulse();
});
updatePulse();

// One diameter occupies 60 SVG units. Sample the same side-on brightness
// law as the flight shader before the artistic fade at the end of the mesh.
const sample = byId('sampleRange');
const diameter = 2 * foreJet.radius * hullScale;
const extent = jetDiameters * diameter;
sample.max = extent.toFixed(3);
set('outlet', format(diameter, 3) + ' m');
set('sampleMiddle', format(extent / 2, 3) + ' m');
set('sampleEnd', format(extent, 2) + ' m');
const relativeLight = d => (1 + 2 * d * jetSpread) ** -3;
const radius = d => 30 + d * 60 * jetSpread;
byId('cone').setAttribute('d', `M76 60L436 ${90-radius(jetDiameters)}V${90+radius(jetDiameters)}L76 120Z`);
for (let i = 0; i <= 24; i++) {
  const stop = document.createElementNS('http://www.w3.org/2000/svg','stop');
  stop.setAttribute('offset', String(i / 24));
  stop.setAttribute('stop-color','#91d7ff');
  stop.setAttribute('stop-opacity',String(relativeLight(jetDiameters * i / 24)));
  byId('falloff').append(stop);
}
function sampleLight() {
  const d = sample.valueAsNumber / diameter;
  set('sampleAt', format(sample.valueAsNumber, 2) + ' m');
  set('sampleLight', format(100 * relativeLight(d), 1) + '%');
  byId('sampleLine').setAttribute('d', `M${76 + 60*d} ${90-radius(d)}v${2*radius(d)}`);
}
sample.oninput = sampleLight;
sampleLight();
