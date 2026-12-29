import { MAJOR_BODY_IDS } from '../../../constants';
import type { PilotMode } from './guidance';
import type { MarsFlight } from './marsFlight';
import { orbitTarget } from './orbitTarget';

const km = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function navigationPanel(
  signal: AbortSignal,
  start: (name: string, mode: PilotMode) => void,
  stop: () => void,
) {
  const destination = document.querySelector<HTMLSelectElement>('#flight-target')!;
  const turn = document.querySelector<HTMLButtonElement>('#flight-auto-turn')!;
  const autopilot = document.querySelector<HTMLButtonElement>('#flight-autopilot')!;
  const takeControl = document.querySelector<HTMLButtonElement>('#flight-take-control')!;
  const turnLabel = turn.querySelector('span')!;
  const autopilotLabel = autopilot.querySelector('span')!;
  const phase = document.getElementById('flight-nav-phase')!;
  const angle = document.getElementById('flight-nav-turn')!;
  const orbit = document.getElementById('flight-nav-orbit')!;
  const range = document.getElementById('flight-nav-range')!;
  const warning = document.getElementById('flight-nav-warning')!;
  const mapKey = document.getElementById('flight-target-key')!;
  let preview: { name: string; label: string } | undefined;

  destination.replaceChildren();
  for (const id of MAJOR_BODY_IDS) {
    if (id === 'sun') continue;
    const name = id[0].toUpperCase() + id.slice(1);
    destination.add(new Option(name, name));
  }
  function reset() { destination.value = 'Earth'; }
  reset();
  turn.addEventListener('click', () => start(destination.value, 'brake'), { signal });
  autopilot.addEventListener('click', () => start(destination.value, 'orbit'), { signal });
  takeControl.addEventListener('click', stop, { signal });

  function text(node: Element, value: string) {
    if (node.textContent !== value) node.textContent = value;
  }

  function update(f: MarsFlight) {
    const { pilot } = f;
    const active = !!pilot?.active;
    if (active && destination.value !== pilot.target.name) destination.value = pilot.target.name;
    const selected = destination.value === pilot?.target.name ? pilot : null;
    const body = selected?.target ?? f.navBody(destination.value);
    const resume = selected && !active && !selected.complete ? selected.mode : null;
    const blocked = f.impact ? 'Reset orbit to fly again' : !f.propellant ? 'CO₂ depleted'
      : f.departingDrop !== null ? 'Drives locked until the dropship clears the bay'
      : f.bay.requiresCoast ? 'Drives locked · ' + f.bay.status : !body ? 'Destination unavailable' : '';

    if (active !== destination.disabled) {
      const focused = document.activeElement;
      destination.disabled = turn.hidden = autopilot.hidden = active;
      takeControl.hidden = !active;
      if (focused === turn || focused === autopilot) takeControl.focus({ preventScroll: true });
      if (focused === takeControl) (pilot?.mode === 'brake' ? turn : autopilot).focus({ preventScroll: true });
    }
    if (turn.disabled !== !!blocked) turn.disabled = autopilot.disabled = !!blocked;
    text(turnLabel, resume === 'brake' ? 'Resume auto turn' : 'Auto turn');
    text(autopilotLabel, resume === 'orbit' ? 'Resume autopilot' : 'Autopilot');
    const vector = active && pilot.mode === 'vector';
    const label = vector ? 'Match course' : pilot?.mode === 'brake' ? 'Auto turn' : 'Autopilot';
    text(phase, active ? label + ' · ' + pilot.phase
      : f.route ? 'Flying avoidance route' : selected?.complete ? selected.phase : 'Manual control');
    // Keep the changing angle outside the live region that announces phase changes.
    const degrees = active ? Math.round(f.turnRemaining * 180 / Math.PI) : 0;
    text(angle, degrees ? ' · ' + degrees + '° to go' : '');
    if (body && preview?.name !== body.name) {
      preview = { name: body.name, label: (selected?.orbit ?? orbitTarget(body)).label };
    }
    const goal = vector ? pilot.goal : undefined;
    text(orbit, goal ? 'Goal ' + (goal.length() / 1000).toFixed(3) + ' km/s'
      : active && pilot.mode === 'brake' ? 'Relative braking' : body && preview ? preview.label + ' orbit' : '—');
    text(range, goal && pilot ? 'Δv left ' + Math.round(f.velocity.clone().sub(pilot.target.velocity).distanceTo(goal)) + ' m/s' : body ? 'Range ' + km.format(f.position.distanceTo(body.centre) / 1000) + ' km' : '—');
    const notice = blocked || selected?.warning || '';
    if (warning.hidden !== !notice) warning.hidden = !notice;
    text(warning, notice);
    const showOrbit = pilot?.mode === 'orbit';
    if (mapKey.hidden === showOrbit) mapKey.hidden = !showOrbit;
  }

  return { update, reset };
}
