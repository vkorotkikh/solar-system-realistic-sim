import { MAJOR_BODY_IDS } from '../../../constants';
import type { PilotMode } from './guidance';
import type { MarsFlight } from './marsFlight';
import { orbitTarget } from './orbitTarget';

const km = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function navigationPanel(
  signal: AbortSignal,
  start: (name: string, mode: PilotMode, low: boolean) => void,
  stop: () => void,
) {
  const arrival = document.getElementById('flight-arrival')!;
  const arrivalLabel = arrival.querySelector('label')!;
  const orbitChoice = document.querySelector<HTMLSelectElement>('#flight-orbit-choice')!;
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
  let planned: { destination: string; orbit: string } | undefined;
  let preview: { name: string; standard: string; low: string } | undefined;

  destination.replaceChildren();
  for (const id of MAJOR_BODY_IDS) {
    if (id === 'sun') continue;
    const name = id[0].toUpperCase() + id.slice(1);
    destination.add(new Option(name, name));
  }
  function reset() {
    destination.value = 'Earth';
    orbitChoice.value = 'low';
    preview = planned = undefined;
  }
  reset();
  turn.addEventListener('click', () => start(destination.value, 'brake', false), { signal });
  autopilot.addEventListener('click', () => start(destination.value, 'orbit', orbitChoice.value === 'low'), { signal });
  takeControl.addEventListener('click', stop, { signal });

  function text(node: Element, value: string) {
    if (node.textContent !== value) node.textContent = value;
  }

  function update(f: MarsFlight) {
    const { pilot } = f;
    const active = !!pilot?.active;
    // A temporary velocity change may need a different local reference.
    // Keep the selected transfer and its altitude ready for the next command.
    const localCommand = pilot?.mode === 'level' || pilot?.mode === 'vector';
    const temporary = active && localCommand;
    if (temporary && !planned) planned = { destination: destination.value, orbit: orbitChoice.value };
    if (active && destination.value !== pilot.target.name) destination.value = pilot.target.name;
    if (!active && planned) destination.value = planned.destination;
    const selected = destination.value === pilot?.target.name ? pilot : null;
    const body = selected?.target ?? f.navBody(destination.value);
    if (body && preview?.name !== body.name) {
      const standard = orbitTarget(body);
      const low = orbitTarget(body, true);
      const label = (orbit: typeof standard) => orbit.label + (orbit.low ? '' : ' orbit') + ' · '
        + km.format((orbit.radius - body.radius) / 1000) + ' km';
      preview = { name: body.name, standard: label(standard), low: low.low ? label(low) : '' };
      text(arrivalLabel, body.name + ' arrival');
      text(orbitChoice.options[0], preview.low || 'Low orbit unavailable');
      text(orbitChoice.options[1], preview.standard);
      orbitChoice.options[0].disabled = !preview.low;
      orbitChoice.value = preview.low ? 'low' : 'standard';
    }
    if (planned && !temporary) {
      if (!active) orbitChoice.value = planned.orbit;
      planned = undefined;
    }
    const resume = selected && !active && !selected.complete ? selected.mode : null;
    const blocked = f.impact ? 'Reset orbit to fly again' : !f.propellant ? 'CO₂ depleted'
      : f.departingDrop !== null ? 'Drives locked until the dropship clears the bay'
      : f.bay.requiresCoast ? 'Drives locked · ' + f.bay.status : !body ? 'Destination unavailable' : '';

    const locked = active || !!f.route;
    if (active && pilot.mode === 'orbit') orbitChoice.value = pilot.low ? 'low' : 'standard';
    arrival.hidden = !preview?.low || !!f.route || (active && pilot.mode !== 'orbit');
    orbitChoice.disabled = locked;
    if (locked !== destination.disabled || takeControl.hidden === active) {
      const focused = document.activeElement;
      destination.disabled = turn.hidden = autopilot.hidden = locked;
      takeControl.hidden = !active;
      if (focused === turn || focused === autopilot) takeControl.focus({ preventScroll: true });
      if (focused === takeControl) (pilot?.mode === 'brake' ? turn : autopilot).focus({ preventScroll: true });
    }
    if (turn.disabled !== !!blocked) turn.disabled = autopilot.disabled = !!blocked;
    text(turnLabel, resume === 'brake' ? 'Resume auto turn' : 'Auto turn');
    text(autopilotLabel, resume === 'orbit' && !!selected?.low === (orbitChoice.value === 'low') ? 'Resume autopilot' : 'Autopilot');
    const vector = active && pilot.mode === 'vector';
    const result = localCommand ? pilot : selected;
    text(phase, active ? pilot.label + ' · ' + pilot.phase
      : f.route ? 'Flying avoidance route' : result?.complete ? result.phase : 'Manual control');
    // Keep the changing angle outside the live region that announces phase changes.
    const degrees = active ? Math.round(f.turnRemaining * 180 / Math.PI) : 0;
    text(angle, degrees ? ' · ' + degrees + '° to go' : '');
    const approach = orbitChoice.value === 'low' ? preview?.low : preview?.standard;
    const title = 'Fly to ' + destination.value + ' · ' + (approach ?? 'No orbit available');
    if (autopilot.title !== title) autopilot.title = title;
    const goal = vector ? pilot.goal : undefined;
    text(orbit, f.route ? 'Timed avoidance burn' : goal ? 'Goal ' + (goal.length() / 1000).toFixed(3) + ' km/s'
      : active && pilot.mode === 'level' ? 'Local orbit · ' + pilot.target.name
      : active && pilot.mode === 'brake' ? 'Relative braking' : body && approach ? approach : '—');
    text(range, f.route ? 'Cutoff in ' + Math.ceil(f.route.end - f.elapsed) + ' s' : goal && pilot ? 'Δv left ' + Math.round(f.velocity.clone().sub(pilot.target.velocity).distanceTo(goal)) + ' m/s' : body ? 'Range ' + km.format(f.position.distanceTo(body.centre) / 1000) + ' km' : '—');
    const notice = blocked || result?.warning || '';
    if (warning.hidden !== !notice) warning.hidden = !notice;
    text(warning, notice);
    const showOrbit = pilot?.mode === 'orbit';
    if (mapKey.hidden === showOrbit) mapKey.hidden = !showOrbit;
  }

  return { update, reset };
}
