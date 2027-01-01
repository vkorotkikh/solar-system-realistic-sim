import type { CourseForecast } from './courseTypes';
import type { MarsFlight } from './marsFlight';

/** Sample at a few Hz during normal flight. A high warp can put a full
 * maneuver between renders, so elapsed simulation time also expires a fix. */
export function courseMonitor(predict: (flight: MarsFlight) => CourseForecast | null) {
  let owner: MarsFlight | undefined;
  let forecast: CourseForecast | null = null;
  let sampled = 0, nextSample = 0, command = '';
  let epoch = 0, fuel = 0, temperature = 0;
  function invalidate() { owner = undefined; forecast = null; }

  function read(f: MarsFlight, now: number) {
    if (f.impact) {
      invalidate();
      return null;
    }
    // Automatic throttle corrections can occur every tick. Resample immediately
    // on ignition, cutoff or a new command, even if the clock is paused.
    const throttle = f.pilot?.active ? Math.sign(f.demand) : f.demand;
    const queued = f.heading === 'manual' && !f.pilot?.active ? f.manualAttitude.toArray().join() : '';
    const key = [f.heading, queued, f.pilot?.target.name, f.pilot?.mode, f.pilot?.active, f.route?.start, throttle, f.cruiseG, f.driveLocked,
      f.driveAssist, f.brakeDoors === 1, f.propellant > 0, f.departingDrop, !!f.kite].join('|');
    const age = f.elapsed - sampled;
    // Refilling, changing the epoch and drive faults can all occur while paused.
    const changed = owner !== f || command !== key || age < 0 || (age === 0 &&
      (fuel !== f.propellant || temperature !== f.thermal.temperature || epoch !== f.julianDate));
    const due = age > 0 && (age >= 12 || now >= nextSample ||
      (forecast?.hazard && (age >= 2 || age >= forecast.hazard.time)));
    if (changed || due) {
      const start = performance.now();
      forecast = predict(f);
      // A velocity reversal can consume most of a 200 ms refresh interval.
      // Aim for 20% of wall time on clear held burns, up to 1 s between
      // samples. Keep the full trajectory resolution and normal alert cadence.
      const adaptive = forecast?.mode === 'hold' && !forecast.guided && !forecast.hazard;
      nextSample = now + (adaptive ? Math.min(1000, Math.max(200, 5 * (performance.now() - start))) : 200);
      owner = f;
      command = key;
      sampled = f.elapsed;
      epoch = f.julianDate;
      fuel = f.propellant;
      temperature = f.thermal.temperature;
    }
    return forecast;
  }
  return { read, invalidate };
}

export function courseWarning(report: CourseForecast, age: number) {
  const { hazard, alternative } = report;
  const advice = alternative ? 'Escape  ·  ' + alternative.action
    : report.guided ? 'Guidance active · Current command only'
    : report.mode === 'route' ? 'Route at risk · Check course'
    : report.unavailable ?? 'No clear alternative found';
  // Only announce a change in the available action, never a ticking countdown.
  const announcement = alternative ? (alternative.direction ? 'Escape burn suggested' : 'Cut thrust and coast suggested')
    : report.guided ? 'Guidance active' : advice;
  if (report.coastImpact && (!hazard || (report.mode === 'coast' && hazard.kind === 'proximity'
      && hazard.body.name === report.coastImpact))) {
    const title = report.coastImpact + ' · Impact risk if coasting';
    const action = report.mode === 'coast' ? advice
      : report.mode === 'route' ? 'Route in progress · Cutting early risks impact' : 'Current burn changes the path';
    return { title, action, announcement: report.mode === 'coast' ? title + '. ' + announcement + '.' : title };
  }
  if (!hazard) return null;
  const motion = report.mode === 'route' ? 'on route' : report.mode === 'hold' ? 'if thrust held' : 'if coasting';
  const risk = hazard.kind === 'impact' ? 'Impact' : 'Close pass';
  const headline = hazard.body.name + ' · ' + risk + ' ' + motion;
  const seconds = Math.max(0, Math.ceil(hazard.time - age));
  const gap = hazard.clearance;
  const clearance = gap < 1 ? '<1 m' : gap < 1000 ? Math.round(gap) + ' m' : (gap / 1000).toFixed(1) + ' km';
  const detail = hazard.kind === 'proximity' ? ' · ' + clearance : '';
  return {
    title: headline + ' · ' + seconds + ' s' + detail,
    action: advice,
    announcement: headline + '. ' + announcement + '.',
  };
}
