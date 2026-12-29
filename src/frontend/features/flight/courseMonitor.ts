import type { CourseForecast } from './courseTypes';
import type { MarsFlight } from './marsFlight';

/** Sample at a few Hz during normal flight. A high warp can put a full
 * maneuver between renders, so elapsed simulation time also expires a fix. */
export function courseMonitor(predict: (flight: MarsFlight) => CourseForecast | null) {
  let owner: MarsFlight | undefined;
  let forecast: CourseForecast | null = null;
  let sampled = 0, last = 0, command = '';
  function invalidate() { owner = undefined; forecast = null; }

  function read(f: MarsFlight, now: number) {
    if (f.impact) {
      invalidate();
      return null;
    }
    // Automatic throttle corrections can occur every tick. Resample immediately
    // on ignition, cutoff or a new command, even if the clock is paused.
    const throttle = f.pilot?.active ? Math.sign(f.demand) : f.demand;
    const queued = f.heading === 'manual' && !f.pilot?.active && f.turnRemaining > .0001;
    const key = [f.heading, queued, f.pilot?.target.name, f.pilot?.active, throttle, f.cruiseG, f.driveLocked,
      f.brakeDoors === 1, f.propellant > 0, f.departingDrop, !!f.kite].join('|');
    const age = f.elapsed - sampled;
    const changed = owner !== f || command !== key || age < 0;
    const due = age > 0 && (age >= 12 || now - last >= 200 ||
      (forecast?.hazard && (age >= 2 || age >= forecast.hazard.time)));
    if (changed || due) {
      forecast = predict(f);
      owner = f;
      command = key;
      sampled = f.elapsed;
      last = now;
    }
    return forecast;
  }
  return { read, invalidate };
}

export function courseWarning(report: CourseForecast, age: number) {
  const { hazard, alternative } = report;
  if (!hazard) return null;
  const motion = report.mode === 'hold' ? 'if thrust held' : 'if coasting';
  const risk = hazard.kind === 'impact' ? 'Impact' : 'Close pass';
  const headline = hazard.body.name + ' · ' + risk + ' ' + motion;
  const seconds = Math.max(0, Math.ceil(hazard.time - age));
  const gap = hazard.clearance;
  const clearance = gap < 1 ? '<1 m' : gap < 1000 ? Math.round(gap) + ' m' : (gap / 1000).toFixed(1) + ' km';
  const detail = hazard.kind === 'proximity' ? ' · ' + clearance : '';
  return {
    title: headline + ' · ' + seconds + ' s' + detail,
    action: alternative ? 'Suggested  ·  ' + alternative.action : 'No clear alternative found',
    announcement: headline + (alternative ? (alternative.direction ? '. Manual course change suggested.' : '. Cut thrust and coast suggested.') : '. No clear alternative found.'),
  };
}
