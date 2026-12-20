// Inventory per mount, including the chamber. See range-design.md for the volume estimate.
export const rackSize = 12;
const reserveRacks = 80;
export const setbackM = 1.5; // Carriage travel at muzzle exit.

// Animation times in virtual seconds.
const phases = {
  replenishing:  { seconds: 4,   next: 'feeding' },
  charging:      { seconds: 2,   next: 'firing' },
  firing:        { seconds: .05, next: 'cooling' },
  cooling:       { seconds: 1,   next: 'feeding' },
  feeding:       { seconds: 1.5, next: 'chambering' },
  chambering:    { seconds: .75, next: 'ready' },
};

export const chargeSeconds = phases.charging.seconds;
export const firingSeconds = phases.firing.seconds;
export const exitSeconds = chargeSeconds + firingSeconds;
export const cycleSeconds = exitSeconds + phases.cooling.seconds + phases.feeding.seconds + phases.chambering.seconds;

export class Magazine {
  #elapsed = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.phase = 'ready';
    this.fired = 0;
    this.remaining = rackSize; // Includes the chamber.
    this.reserve = reserveRacks * rackSize;
    this.#elapsed = 0;
  }

  get capacity() { return rackSize; }
  get loaded() { return this.phase === 'ready'; }
  get chambered() { return this.loaded || this.phase === 'charging'; }

  get progress() {
    const phase = phases[this.phase];
    return phase ? this.#elapsed / phase.seconds : Number(this.loaded);
  }

  get elapsed() { return this.#elapsed; }

  get flash() {
    return this.phase === 'firing' ? (1 - this.progress) ** 2 : 0;
  }

  get recoil() {
    const t = this.progress;
    // Quick setback followed by a smooth return before the sled moves.
    if (this.phase === 'firing') return setbackM * t * t * (3 - 2 * t);
    if (this.phase === 'cooling') return setbackM * (1 - t) ** 2 * (1 + 2 * t);
    return 0;
  }

  fire() {
    if (!this.loaded) return false;
    this.phase = 'charging';
    return true;
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.#elapsed += dt;
    // Carry leftover time across phases, tolerating roundoff at frame boundaries.
    while (phases[this.phase]) {
      const { seconds, next } = phases[this.phase];
      if (this.#elapsed + 1e-9 < seconds) return;
      this.#elapsed = Math.max(0, this.#elapsed - seconds);
      if (next === 'firing') {
        // The round stays in the locked chamber throughout the charge.
        this.fired++;
        this.remaining--;
      } else if (this.phase === 'replenishing') {
        // The cassette belongs to the reserve until it seats in the turret.
        this.reserve -= rackSize;
        this.remaining = rackSize;
      }
      this.phase = next;
      if (next === 'feeding' && !this.remaining) {
        this.phase = this.reserve >= rackSize ? 'replenishing' : 'empty';
      }
    }
    this.#elapsed = 0;
  }
}
