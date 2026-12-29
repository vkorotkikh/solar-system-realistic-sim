import type { CourseForecast, CourseReference } from './courseTypes';
import { hullMotion, speedLabel } from './pilotTelemetry';
import { flightMotion } from './flightMotion';
import type { MarsFlight } from './marsFlight';

const angle = (radians: number) => (radians * 180 / Math.PI).toFixed(1) + '°';
const speed = (mps: number) => (mps / 1000).toFixed(3);
function text(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

/** Keep the chart, readouts and velocity cue in the same frame. The transfer
 * destination preview does not supply a flight reference. */
export function pilotReference(f: MarsFlight, report: CourseForecast | null): CourseReference {
  const reference = report?.reference;
  if (!reference) return f.pilot?.target ?? f.navBody('Mars')!;
  const body = f.navBody(reference.name);
  if (body) return body;
  const craft = reference.name === 'Kite' ? f.kite : f.dropships[Number(reference.name.split(' ')[1]) - 1];
  return craft ? { ...reference, centre: craft.position, velocity: craft.velocity } : reference;
}

export function createPilotAssist() {
  const row = document.getElementById('flight-assist')!;
  const motion = document.getElementById('pilot-motion')!;
  const vector = document.querySelector<HTMLDetailsElement>('#pilot-vector')!;
  const frame = document.getElementById('pilot-vector-frame')!;
  const momentum = document.getElementById('pilot-momentum')!;
  const axes = ['forward', 'starboard', 'up'] as const;
  const components = axes.map(axis => document.getElementById('pilot-' + axis)!);
  const correction = document.getElementById('pilot-correction')!;
  const matchField = document.getElementById('flight-match-field')!;
  const desired = document.querySelector<HTMLInputElement>('#flight-match-speed')!;
  const level = document.querySelector<HTMLButtonElement>('#flight-level')!;
  const match = document.querySelector<HTMLButtonElement>('#flight-match')!;
  const route = document.querySelector<HTMLButtonElement>('#flight-route')!;

  // Move the actual controls. The drawer and the visor must never have
  // competing destinations, takeover buttons or stale copies of a route.
  const bar = document.getElementById('pilot-shortcuts')!;
  const cancel = document.getElementById('pilot-cancel')!;
  const destination = document.getElementById('flight-target')!;
  const buttons = [destination, document.getElementById('flight-autopilot')!,
    document.getElementById('flight-auto-turn')!, level, match, route,
    document.getElementById('flight-take-control')!];
  const homes = buttons.map(node => {
    const marker = document.createComment(node.id);
    node.before(marker);
    return marker;
  });
  function show(active: boolean) {
    if (active && destination.parentNode !== bar) bar.append(...buttons);
    if (!active && destination.parentNode === bar) {
      buttons.forEach((node, i) => homes[i].after(node));
      destination.hidden = false;
    }
    row.hidden = matchField.hidden = !active;
  }
  function render(f: MarsFlight, report: CourseForecast | null) {
    row.hidden = !!f.impact;
    if (f.impact) return;
    const reference = pilotReference(f, report);
    const { radial, across, velocity, level: impulse, circular } = flightMotion(f, reference);
    if (vector.open) {
      const rates = hullMotion(velocity, f.attitude.orientation);
      text(frame, 'Hull axes · relative to ' + reference.name);
      axes.forEach((axis, i) => {
        const rate = rates[axis];
        text(components[i], Math.abs(rate) < .05 ? '0.0 m/s' : (rate < 0 ? '−' : '+') + speedLabel(Math.abs(rate)));
      });
      text(momentum, (velocity.length() * f.mass).toExponential(3) + ' kg·m/s');
    }
    const local = f.localBody;
    const steering = f.pilot?.active;
    cancel.hidden = !f.route;
    destination.hidden = !!f.route;
    bar.toggleAttribute('data-guided', !!steering || !!f.route);
    const guided = !!steering || !!f.route;
    const blocked = f.driveLocked || !f.propellant;
    level.hidden = guided || !local;
    match.hidden = guided || !f.navBody(reference.name) || reference.name === 'Sun';
    level.disabled = match.disabled = blocked;
    desired.disabled = guided;
    route.hidden = !report?.alternative?.burn || guided || blocked;
    if (local && !level.hidden) {
      text(level, 'Level off · ' + local.name);
      level.title = 'Slow descent and circularize near your current altitude above ' + local.name;
    }
    route.title = 'Coast, turn and execute the suggested timed burn';
    const goalSpeed = desired.value === '' ? velocity.length() : desired.valueAsNumber * 1000;
    if (!match.hidden) match.title = 'Turn and burn to fly along the diamond at ' + speed(goalSpeed)
      + ' km/s relative to ' + reference.name + '. Check the path for hazards.';
    const trend = Math.abs(radial) < .5 ? 'LEVEL' : radial < 0 ? 'DOWN ' + speed(-radial) : 'UP ' + speed(radial);
    text(motion, reference.name.toUpperCase() + ' · ' + trend + ' · ACROSS ' + speed(across) + ' km/s');

    let hint: string;
    if (f.route) {
      const { start, end, gravityG } = f.route;
      hint = f.elapsed < start ? 'Turn ' + angle(f.turnRemaining) + ' · ' + gravityG + 'g in ' + Math.ceil(start - f.elapsed) + 's'
        : f.gravity.toFixed(2) + 'g delivered · cutoff in ' + Math.ceil(end - f.elapsed) + 's';
    } else if (steering && f.pilot?.goal) {
      const goal = f.pilot.goal;
      const v = f.velocity.clone().sub(f.pilot.target.velocity);
      hint = 'Goal vs ' + f.pilot.target.name + ' · ' + (goal.lengthSq() && v.lengthSq()
        ? angle(v.angleTo(goal)) + ' off course' : 'Speed ' + speed(goal.length()) + ' km/s');
    } else if (steering) {
      hint = 'Turn ' + angle(f.turnRemaining) + ' · ' + (f.demand ? 'Burning' : 'Coasting');
    } else {
      const levelCue = local?.name === reference.name && circular && impulse && across >= 1
        && Math.hypot(radial, across - circular) > .02 * circular;
      hint = '◇ Aim ' + angle(f.bow.angleTo(f.aim));
      if (levelCue) hint += ' · Level burn ' + angle(f.bow.angleTo(impulse)) + (f.bow.dot(impulse) < 0 ? ' aft' : '');
      else if (velocity.lengthSq() > .01) hint += ' · Drift ' + angle(velocity.angleTo(f.bow));
      if (desired.value && desired.validity.valid) hint += ' · Match ' + speed(goalSpeed) + ' km/s';
    }
    text(correction, hint);
  }
  return { show, render, desired, match, level, route };
}
