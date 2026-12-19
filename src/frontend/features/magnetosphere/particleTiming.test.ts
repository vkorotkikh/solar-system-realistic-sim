import { describe, expect, it } from 'vitest';
import { createParticleClock } from './particleTiming';

const epoch = 836_975_374.536;

describe('signed local particle clocks', () => {
  it.each([1, 20, 3600, -20, 0.25])('applies %s simulation seconds exactly once', dt => {
    const clock = createParticleClock();
    const start = clock.sample(epoch, 'physical');
    expect(Object.values(start)).toEqual([epoch, epoch, epoch, epoch]);
    for (const t of Object.values(clock.sample(epoch + dt, 'physical'))) expect(t - epoch).toBe(dt);
    expect(clock.sample(epoch, 'physical')).toEqual(start);
  });

  it('reproduces the old viewing rates only on request, with continuous switches and reverse playback', () => {
    const clock = createParticleClock();
    const start = clock.sample(epoch, 'physical');
    expect(clock.sample(epoch, 'illustrative')).toEqual(start);
    const hour = clock.sample(epoch + 3600, 'illustrative');
    expect(hour).toEqual({ wind: epoch + 72, proton: epoch + 0.25, bounce: epoch + 0.1, drift: epoch + 4 });
    expect(clock.sample(epoch, 'illustrative')).toEqual(start);
    expect(clock.sample(epoch + 3600, 'physical')).toEqual(hour);
    const back = clock.sample(epoch + 3580, 'physical');
    for (const key of Object.keys(hour) as (keyof typeof hour)[]) expect(back[key]).toBe(hour[key] - 20);
  });

  it('holds phases during reduced motion, even across a seek or a reversal', () => {
    const clock = createParticleClock();
    const still = clock.sample(epoch, 'reduced');
    expect(Object.values(still)).toEqual([0, 0, 0, 0]);
    expect(clock.sample(-epoch, 'physical')).toEqual(still);
    expect(Object.values(clock.sample(-epoch + 1, 'reduced'))).toEqual([1, 1, 1, 1]);
    expect(Object.values(clock.sample(epoch, 'reduced'))).toEqual([1, 1, 1, 1]);
  });
});
