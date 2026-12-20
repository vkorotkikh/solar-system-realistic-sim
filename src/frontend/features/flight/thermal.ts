import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';

// Fictional open-cycle plant. Most conversion loss leaves with the plume.
// The two fractions are parts of drive input retained in separate coolant loops.
const AUXILIARY_W = 10e6;
const JET_W_PER_N = 0.5 * ship.exhaustMps;
const DRIVE_W_PER_N = JET_W_PER_N / ship.jetEfficiency;
const POWER_LIMIT_N = (ship.reactorPowerW - AUXILIARY_W) / DRIVE_W_PER_N;
const RATED_N = Math.min(ship.thrustN, POWER_LIMIT_N);
const RADIATION_W_PER_K4 = 0.9 * 5.670374419e-8 * ship.radiatorAreaM2;
const SPACE_K = 3;
const MAX_K = 1250;
const CAPACITY_J_PER_K = 3e9;
const IDLE_K = (AUXILIARY_W / RADIATION_W_PER_K4 + SPACE_K ** 4) ** 0.25;

function checkInputs(thrustN: number, dt: number) {
  if (!Number.isFinite(thrustN) || !Number.isFinite(dt) || thrustN < 0 || dt < 0) {
    throw new RangeError('Drive thrust and elapsed seconds must be finite and nonnegative.');
  }
}

class CoolantLoop {
  temperature = IDLE_K;
  readonly capacity: number;
  readonly auxiliary: number;
  readonly heatPerNewton: number;
  readonly sustainable: number;
  heatInput: number;
  radiatedPower: number;

  constructor(private readonly share: number, retained: number) {
    this.capacity = share * CAPACITY_J_PER_K;
    this.auxiliary = AUXILIARY_W * share;
    this.heatPerNewton = retained * DRIVE_W_PER_N;
    this.sustainable = (this.radiation(MAX_K) - this.auxiliary) / this.heatPerNewton;
    this.heatInput = this.radiatedPower = this.auxiliary;
  }

  radiation(kelvin = this.temperature) {
    return this.share * RADIATION_W_PER_K4 * (kelvin ** 4 - SPACE_K ** 4);
  }

  ceiling(dt: number) {
    if (this.temperature > MAX_K) return 0;
    if (!dt || this.sustainable >= RATED_N) return RATED_N;
    // For a plant with less cooling than rated power, budget storage to the
    // redline plus current radiation. A steady burn approaches MAX_K from below.
    const storage = this.capacity * (MAX_K - this.temperature) / dt;
    return Math.max(this.sustainable, (storage + this.radiation(this.temperature) - this.auxiliary) / this.heatPerNewton);
  }

  step(thrustN: number, dt: number) {
    this.heatInput = this.auxiliary + thrustN * this.heatPerNewton;
    // Midpoint integration of C dT/dt = absorbed minus radiated power.
    // The shortest radiative time constant below the redline exceeds 310 s.
    let radiatedJ = 0;
    for (let remaining = dt; remaining > 0;) {
      const h = Math.min(remaining, 5);
      const net = this.heatInput - this.radiation(this.temperature);
      const out = this.radiation(this.temperature + net * h / (2 * this.capacity));
      const next = this.temperature + (this.heatInput - out) * h / this.capacity;
      if (next === this.temperature) {
        radiatedJ += out * remaining;
        break;
      }
      this.temperature = next;
      radiatedJ += out * h;
      remaining -= h;
    }
    this.radiatedPower = dt ? radiatedJ / dt : this.radiation(this.temperature);
  }
}

/** Two isolated coolant circuits divide both radiator area and storage 40/60. */
export class DriveThermal {
  readonly reactor = new CoolantLoop(.4, .9e-9);
  readonly nozzle = new CoolantLoop(.6, 1.4e-9);
  limited = false;
  jetPower = 0;
  reactorPower = AUXILIARY_W;

  get sustainableN() { return Math.min(RATED_N, this.reactor.sustainable, this.nozzle.sustainable); }
  get heatInput() { return this.reactor.heatInput + this.nozzle.heatInput; }
  get radiatedPower() { return this.reactor.radiatedPower + this.nozzle.radiatedPower; }
  get temperature() { return Math.max(this.nozzle.temperature, this.reactor.temperature); }

  /** Instantaneous panel readings also respond to a new command while paused. */
  instruments(thrustN: number) {
    const drivePower = thrustN * DRIVE_W_PER_N;
    return {
      generation: AUXILIARY_W + drivePower,
      jet: thrustN * JET_W_PER_N,
      absorbed: AUXILIARY_W + thrustN * (this.reactor.heatPerNewton + this.nozzle.heatPerNewton),
      radiated: this.reactor.radiation() + this.nozzle.radiation(),
    };
  }

  limit(requestedThrustN: number, dt: number) {
    checkInputs(requestedThrustN, dt);
    const rated = Math.min(requestedThrustN, RATED_N);
    const allowed = Math.min(rated, this.nozzle.ceiling(dt), this.reactor.ceiling(dt));
    this.limited = allowed < rated;
    return allowed;
  }

  /** Use mean delivered force over the actual powered interval, including partial burns. */
  step(thrustN: number, dt: number) {
    checkInputs(thrustN, dt);
    this.jetPower = thrustN * JET_W_PER_N;
    this.reactorPower = AUXILIARY_W + thrustN * DRIVE_W_PER_N;
    this.reactor.step(thrustN, dt);
    this.nozzle.step(thrustN, dt);
  }
}
