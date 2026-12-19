import { describe, expect, it } from 'vitest';
import { createParticleClock } from './particleTiming';

const epoch = 836_975_374.536;
function uniform(seconds: number) {
  return {
    wind: seconds, proton: seconds, launch: seconds,
    innerBounce: seconds, innerDrift: seconds, outerBounce: seconds, outerDrift: seconds,
  };
}

describe('signed local particle clocks', () => {
  it.each([1, 20, 3600, -20, 0.25])('applies %s simulation seconds exactly once', dt => {
    const clock = createParticleClock();
    const start = clock.sample(epoch, 'physical');
    expect(start).toEqual(uniform(epoch));
    expect(clock.sample(epoch + dt, 'physical')).toEqual(uniform(epoch + dt));
    expect(clock.sample(epoch, 'physical')).toEqual(start);
  });

  it.each([1, 20, 3600, -20, 0.25])('scales each cinematic layer independently at %s s/s', dt => {
    const clock = createParticleClock();
    // Both deep links open on the same trajectories at a given date.
    const start = clock.sample(epoch, 'cinematic');
    expect(start).toEqual(uniform(epoch));
    const end = clock.sample(epoch + dt, 'cinematic');
    expect(end).toEqual({
      wind: epoch + 3 * dt, proton: epoch + dt / 2, launch: epoch + 10 * dt,
      innerBounce: epoch + dt / 2, innerDrift: epoch + dt / 2,
      outerBounce: epoch + dt / 4, outerDrift: epoch + dt / 4,
    });
    expect(clock.sample(epoch, 'cinematic')).toEqual(start);
    expect(clock.sample(epoch, 'physical')).toEqual(start);
    expect(clock.sample(epoch + dt, 'physical')).toEqual(uniform(epoch + dt));
  });

  it('keeps a paused frame unchanged across all modes and resumes at the selected rates', () => {
    const clock = createParticleClock();
    const start = clock.sample(epoch, 'physical');
    expect(clock.sample(epoch, 'illustrative')).toEqual(start);
    const hour = clock.sample(epoch + 3600, 'illustrative');
    expect(hour).toEqual({
      wind: epoch + 72, proton: epoch + 0.25, launch: epoch + 3600,
      innerBounce: epoch + 0.1, innerDrift: epoch + 4, outerBounce: epoch + 0.1, outerDrift: epoch + 4,
    });
    expect(clock.sample(epoch + 3600, 'cinematic')).toEqual(hour);
    const film = clock.sample(epoch + 3604, 'cinematic');
    expect(film.launch - hour.launch).toBe(40);
    expect(clock.sample(epoch + 3604, 'physical')).toEqual(film);
    const back = clock.sample(epoch + 3584, 'physical');
    for (const key of Object.keys(film) as (keyof typeof film)[]) expect(back[key]).toBe(film[key] - 20);
  });

  it('holds marker motion and returns launch cadence to 1× for reduced motion', () => {
    const clock = createParticleClock();
    const still = clock.sample(epoch, 'reduced');
    expect(still).toEqual({ ...uniform(0), launch: epoch });
    expect(clock.sample(-epoch, 'cinematic')).toEqual({ ...still, launch: -epoch });
    const film = clock.sample(-epoch + 4, 'reduced');
    expect(film.proton).toBe(2);
    expect(film.launch).toBe(-epoch + 40);
    expect(clock.sample(-epoch + 9, 'reduced')).toEqual({ ...film, launch: film.launch + 5 });
  });
});
