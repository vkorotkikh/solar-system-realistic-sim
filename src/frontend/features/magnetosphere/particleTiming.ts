import type { BeltSeconds } from './belts';

export type ParticleTiming = 'physical' | 'cinematic' | 'illustrative' | 'reduced';

interface ParticleSeconds extends BeltSeconds {
  wind: number;
  proton: number;
  launch: number;
}

// The launch clock selects incoming test paths. It never drives the
// planet, the magnetic pole, the upstream wind or the magnetopause.
const rates: Record<ParticleTiming, ParticleSeconds> = {
  physical: {
    wind: 1, proton: 1, launch: 1,
    innerBounce: 1, innerDrift: 1, outerBounce: 1, outerDrift: 1,
  },
  cinematic: {
    wind: 3, proton: 0.5, launch: 10,
    innerBounce: 0.5, innerDrift: 0.5, outerBounce: 0.25, outerDrift: 0.25,
  },
  illustrative: {
    wind: 1 / 50, proton: 1 / 14_400, launch: 1,
    innerBounce: 1 / 36_000, innerDrift: 1 / 900, outerBounce: 1 / 36_000, outerDrift: 1 / 900,
  },
  reduced: {
    wind: 0, proton: 0, launch: 1,
    innerBounce: 0, innerDrift: 0, outerBounce: 0, outerDrift: 0,
  },
};

/** Anchor all clocks on mode changes so switching while paused preserves every marker and path. */
export function createParticleClock() {
  let mode: ParticleTiming | undefined;
  let epoch = 0;
  let anchor: ParticleSeconds = {
    wind: 0, proton: 0, launch: 0,
    innerBounce: 0, innerDrift: 0, outerBounce: 0, outerDrift: 0,
  };

  function sample(seconds: number, next: ParticleTiming): ParticleSeconds {
    // Start a cinematic deep link on the same frame as a realistic link.
    const rate = rates[mode ?? (next === 'cinematic' ? 'physical' : next)];
    const elapsed = seconds - epoch;
    const value = {
      wind: anchor.wind + elapsed * rate.wind,
      proton: anchor.proton + elapsed * rate.proton,
      launch: anchor.launch + elapsed * rate.launch,
      innerBounce: anchor.innerBounce + elapsed * rate.innerBounce,
      innerDrift: anchor.innerDrift + elapsed * rate.innerDrift,
      outerBounce: anchor.outerBounce + elapsed * rate.outerBounce,
      outerDrift: anchor.outerDrift + elapsed * rate.outerDrift,
    };
    if (next !== mode) {
      epoch = seconds;
      anchor = value;
      mode = next;
    }
    return value;
  }
  return { sample };
}
