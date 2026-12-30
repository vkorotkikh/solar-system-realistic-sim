import { Vector3 } from 'three';
import { createDriveMixer } from '../flight/driveMixer';
import type { CatalogShip } from './shipCatalog';
import './thrustBench.css';

// Same signed body axes as MarsFlight.nudge, viewed from the stern.
const axes = {
  'Pitch up': [-1, 0], 'Pitch down': [1, 0], 'Yaw left': [0, 1], 'Yaw right': [0, -1], Hold: [0, 0],
};
type Order = keyof typeof axes;

/** A static comparison of main-bank geometry. Normalize total rating to a
 * common scale and center the mass so it doesn't imply flight data for the
 * two museum models. The main-bank allocator only uses ratios and arm lengths. */
export function benchReadings(ship: CatalogShip, throttle: number, order: Order) {
  const nozzles = ship.flight ? ship.flight.nozzles : ship.inspectionNozzles;
  const layout = { nozzles, thrustN: 1e6, standardGravity: 9.80665 };
  const mixer = createDriveMixer(layout, new Vector3(), layout.thrustN * throttle, false, 1);
  const [x, y] = axes[order];
  const axis = new Vector3(x, y, 0);
  const fractions = mixer && order !== 'Hold'
    ? mixer.allocate(axis.multiplyScalar(.8 * mixer.capacity(axis))).fractions : undefined;
  return nozzles.map(([x, y], i) => ({
    x, y, load: fractions ? Math.min(1, throttle * nozzles.length * fractions[i]) : throttle,
  }));
}

export function createThrustBench(ships: readonly CatalogShip[]) {
  const toggle = document.createElement('button');
  toggle.className = 'button bench-toggle';
  toggle.type = 'button';
  toggle.textContent = 'Test engines';
  const panel = document.createElement('div');
  panel.id = 'thrust-bench';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="bench-face" role="img"></div>
    <div class="bench-controls">
      <div class="bench-row">
        <select aria-label="Test ship"></select>
        <label>Main thrust <output for="bench-power"></output>
          <input id="bench-power" aria-label="Main thrust" type="range" min="0" max="100" value="50" step="5">
        </label>
      </div>
      <div class="bench-orders" role="group" aria-label="Test maneuver"></div>
      <p class="bench-result" role="status"></p>
      <p>Static test from behind. Each number shows engine load. Assumes equal ratings and centered mass. No flight commands are sent.</p>
    </div>`;
  toggle.setAttribute('aria-controls', panel.id);
  toggle.ariaExpanded = 'false';
  const face = panel.querySelector<HTMLElement>('.bench-face')!;
  const select = panel.querySelector('select')!;
  const range = panel.querySelector('input')!;
  const power = panel.querySelector('output')!;
  const orders = panel.querySelector('.bench-orders')!;
  const result = panel.querySelector('.bench-result')!;
  for (const ship of ships) select.add(new Option(ship.name, ship.id));
  if (ships.some(ship => ship.id === 'starship')) select.value = 'starship';
  let order: Order = 'Hold';
  const buttons = (Object.keys(axes) as Order[]).map(name => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button--secondary';
    button.textContent = name;
    button.addEventListener('click', () => { order = name; draw(); });
    orders.append(button);
    return button;
  });

  function draw() {
    const ship = ships[select.selectedIndex];
    const throttle = range.valueAsNumber / 100;
    const bank = benchReadings(ship, throttle, order);
    const span = Math.max(...bank.map(n => Math.hypot(n.x, n.y))) || 1;
    power.value = range.value + '%';
    for (const button of buttons) button.ariaPressed = String(button.textContent === order);
    face.replaceChildren(...bank.map(({ x, y, load }) => {
      const bell = document.createElement('span');
      // Body +X appears left in Aft view, +Y points to the top.
      bell.style.left = (50 - 37 * x / span) + '%';
      bell.style.top = (50 - 37 * y / span) + '%';
      bell.style.setProperty('--load', (100 * load) + '%');
      const value = document.createElement('b');
      value.textContent = Math.round(load * 100) + '%';
      bell.append(value);
      return bell;
    }));
    const label = bank.length === 1 ? '1 engine' : bank.length + ' engines';
    face.setAttribute('aria-label', ship.name + ' from aft, ' + label + '. ' +
      bank.map(({ load }, i) => 'Engine ' + (i + 1) + ' at ' + Math.round(load * 100) + '%').join(', '));
    const state = bank.length === 1 ? 'A single centered engine relies on maneuvering jets.'
      : throttle === 0 ? 'Coasting. No drive torque is available.'
      : throttle === 1 ? 'All engines at maximum. Reduce thrust to steer with the drives.'
      : order === 'Hold' ? 'Balanced thrust. Select a turn to compare engine loads.'
      : 'Using 80% of available turning torque at the same total thrust.';
    result.textContent = label + ' · ' + state;
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.ariaExpanded = String(!panel.hidden);
    if (!panel.hidden) draw();
  });
  select.addEventListener('change', draw);
  range.addEventListener('input', draw);
  return { toggle, panel };
}
