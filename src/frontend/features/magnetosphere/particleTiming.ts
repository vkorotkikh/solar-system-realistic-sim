export type ParticleTiming = 'physical' | 'illustrative' | 'reduced';

interface ParticleSeconds {
  wind: number;
  proton: number;
  bounce: number;
  drift: number;
}

// Seconds of tracer motion per simulated second. Launches, Earth rotation,
// ephemerides and boundary conditions always use the simulation epoch.
const rates: Record<ParticleTiming, ParticleSeconds> = {
  physical: { wind: 1, proton: 1, bounce: 1, drift: 1 },
  illustrative: { wind: 1 / 50, proton: 1 / 14_400, bounce: 1 / 36_000, drift: 1 / 900 },
  reduced: { wind: 0, proton: 0, bounce: 0, drift: 0 },
};

/**
 * Use the signed epoch directly until the user changes modes. At each
 * switch, pin all phases at the current instant and change their slopes.
 * This avoids accumulating frame deltas and keeps a paused image still.
 */
export function createParticleClock() {
  let mode: ParticleTiming | undefined;
  let epoch = 0;
  let anchor: ParticleSeconds = { wind: 0, proton: 0, bounce: 0, drift: 0 };

  function sample(seconds: number, next: ParticleTiming): ParticleSeconds {
    const rate = rates[mode ?? next];
    const elapsed = seconds - epoch;
    const value = {
      wind: anchor.wind + elapsed * rate.wind,
      proton: anchor.proton + elapsed * rate.proton,
      bounce: anchor.bounce + elapsed * rate.bounce,
      drift: anchor.drift + elapsed * rate.drift,
    };
    if (next !== mode) {
      if (mode !== undefined) {
        epoch = seconds;
        anchor = value;
      }
      mode = next;
    }
    return value;
  }
  return { sample };
}
