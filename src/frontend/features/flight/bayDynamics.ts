import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';

export type BayAction = 'vent' | 'open' | 'deploy' | 'recover' | 'launch' | 'close' | 'pressurize';
const { hangar, corvette } = ship;
export const KITE = {
  ...corvette, radiusM: corvette.beamM / 2, centreZ: hangar.centreZM,
} as const;

// Only the enclosed hull displaces air. Neglect small external fittings.
const EMPTY_M3 = hangar.widthM * hangar.depthM * hangar.heightM;
const OCCUPIED_M3 = EMPTY_M3 - KITE.displacementM3;
const APERTURE_M2 = hangar.openingWidthM * hangar.openingHeightM;
const SERVICE_PA = 101_325;
const OPEN_LIMIT_PA = 10; // Differential force per leaf is pressure × half the aperture area.
const AIR_RT = 287.05 * 293.15; // Isothermal air, J/kg. Assume intercooled compressors.
const TANK_M3 = 3000;
const TANK_BASE_PA = 400_000; // Regulator headroom even at the end of a refill.
const PUMP_M3_S = 7500; // Combined inlet displacement at chamber pressure.
const VENT_S_PER_M3 = Math.log(SERVICE_PA / OPEN_LIMIT_PA) / PUMP_M3_S;
export const VENT_S = OCCUPIED_M3 * VENT_S_PER_M3;
const REFILL_KG_S = 1000;
const DOOR_S = 12;

const CLAMP_S = 16; // Retract the boarding bridge and clamps before the turn.
// Opposed jets rotate Kite in place, reversing torque halfway through the
// turn. A 40 s quarter-turn requires 1.43 MN·m about the corvette's X axis.
const VENTRAL_RAD = Math.PI / 2;
const TURN_S = 40;
const PITCH_ACCEL = 4 * VENTRAL_RAD / TURN_S ** 2;
const BURN_S = 30;
const RCS_ACCEL = 250_000 / KITE.massKg;
// Coast to 87 m under nominal conditions. Require physical clearance even
// if relative drift delays the stern crossing Hyperion's outer ventral skin.
const CLEARANCE_M = 48 + Math.hypot(KITE.lengthM / 2, KITE.radiusM) + 1;
const DURATION_S = {
  open: DOOR_S, close: DOOR_S,
  deploy: CLAMP_S + TURN_S, recover: TURN_S + CLAMP_S, launch: BURN_S + 14,
};

function smooth(u: number) {
  return u * u * (3 - 2 * u);
}

/** Ventral transfer in Hyperion's body frame. Both y and speed are negative outbound. */
export class BayDynamics {
  doors = 0;
  release = 0;
  launched = false;
  pitch = 0; // Radians about +X. Positive pitch takes the +Z bow toward -Y.
  pitchRate = 0;
  pitchAcceleration = 0;
  y = 0;
  speed = 0;
  acceleration = 0;
  pressurePa = SERVICE_PA;
  private recoveredKg = 0;
  private action: BayAction | null = null;
  private elapsed = 0;
  private startPa = SERVICE_PA;
  private startRecoveredKg = 0;

  constructor(private readonly enabled = true) {}

  get operation() { return this.action; }
  private get freeM3() { return this.launched ? EMPTY_M3 : OCCUPIED_M3; }
  get ventSeconds() { return this.freeM3 * VENT_S_PER_M3; }
  get tankPressurePa() { return TANK_BASE_PA + this.recoveredKg * AIR_RT / TANK_M3; }
  get locked() { return this.enabled && !this.launched && this.release === 0 && this.action !== 'deploy'; }
  get attached() { return this.enabled && (this.release < 1 || (this.action === 'recover' && this.pitch === 0)); }
  get requiresCoast() { return this.action !== null || this.doors > 0; }

  /** Split flight integration at changes to carried mass, thrust and clearance. */
  get secondsToEvent() {
    const event = this.action === 'deploy' ? CLAMP_S : this.action === 'recover' ? TURN_S
      : this.action === 'launch' ? (this.elapsed < BURN_S ? BURN_S : DURATION_S.launch) : Infinity;
    return event > this.elapsed ? event - this.elapsed : Infinity;
  }

  get status(): string {
    if (!this.enabled) return 'No hangar';
    switch (this.action) {
      case 'vent': return 'Recovering air';
      case 'pressurize': return 'Pressurizing';
      case 'open': return 'Opening doors';
      case 'close': return 'Closing doors';
      case 'deploy': return this.release < 1 ? 'Releasing clamps' : 'Turning Kite';
      case 'recover': return this.pitch > 0 ? 'Returning Kite upright' : 'Securing clamps';
      case 'launch': return 'Kite departing';
    }
    if (!this.launched && !this.locked) return 'Kite aligned';
    if (this.doors) return this.launched ? 'Kite launched' : 'Doors open';
    return this.pressurePa <= OPEN_LIMIT_PA ? 'Evacuated' : 'Pressurized';
  }

  private interlock(action: BayAction, safe: boolean): string | null {
    if (!this.enabled) return 'This ship has no rear hangar.';
    if (this.action) return 'Wait for the current bay operation to finish.';
    if (!safe) return 'Cut thrust and steady the ship first.';
    if (this.launched && (action === 'deploy' || action === 'recover' || action === 'launch')) {
      return 'Kite has already launched.';
    }
    switch (action) {
      case 'vent':
        return this.pressurePa === SERVICE_PA ? null : 'The bay is already evacuated.';
      case 'open':
        if (this.pressurePa > OPEN_LIMIT_PA) return 'Recover the bay air before opening.';
        return this.doors === 0 ? null : 'The doors are already open.';
      case 'deploy':
        if (this.doors !== 1) return 'Open both doors before deploying Kite.';
        return this.locked ? null : 'Kite is already deployed.';
      case 'recover':
        return this.pitch === VENTRAL_RAD ? null : 'Kite is already upright.';
      case 'launch':
        if (this.doors !== 1 || this.pressurePa > OPEN_LIMIT_PA) return 'Evacuate the bay and open both doors first.';
        return this.pitch === VENTRAL_RAD ? null : 'Align Kite with the opening first.';
      case 'close':
        if (!this.launched && !this.locked) return 'Recover and secure Kite or launch it before closing.';
        return this.doors === 1 ? null : 'The doors are already closed.';
      case 'pressurize':
        if (this.doors !== 0) return 'Close both doors before pressurizing.';
        return this.pressurePa < SERVICE_PA ? null : 'The bay is already pressurized.';
    }
  }

  can(action: BayAction, safe: boolean) {
    return this.interlock(action, safe) === null;
  }

  command(action: BayAction, safe: boolean): string | null {
    const reason = this.interlock(action, safe);
    if (reason) return reason;
    if (action === 'launch') {
      this.launched = true;
      this.acceleration = -RCS_ACCEL;
    }
    this.action = action;
    this.elapsed = 0;
    this.startPa = this.pressurePa;
    this.startRecoveredKg = this.recoveredKg;
    return null;
  }

  private turn(outbound: boolean, t: number) {
    // Recovery reverses the trajectory. Clamps engage only after the turn.
    const phase = outbound ? t : DURATION_S.recover - t;
    this.release = smooth(Math.min(1, phase / CLAMP_S));
    const angleTime = Math.max(0, phase - CLAMP_S);
    const ramp = Math.min(angleTime, TURN_S - angleTime);
    const angle = .5 * PITCH_ACCEL * ramp ** 2;
    const firstHalf = angleTime < TURN_S / 2;
    this.pitch = firstHalf ? angle : VENTRAL_RAD - angle;
    this.pitchRate = ramp === 0 ? 0 : (outbound ? 1 : -1) * PITCH_ACCEL * ramp;
    this.pitchAcceleration = ramp === 0 ? 0 : firstHalf ? PITCH_ACCEL : -PITCH_ACCEL;
  }

  /** Analytic command profiles in simulated seconds. In flight, use the
   * independently propagated model centre for the door interlock. */
  step(dt: number, departure?: { y: number; speed: number }) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Bay time must be finite and nonnegative.');
    if (!this.action || !dt) return;
    const kgPerPa = this.freeM3 / AIR_RT;
    const duration = this.action === 'vent' ? this.ventSeconds
      : this.action === 'pressurize' ? (SERVICE_PA - this.startPa) * kgPerPa / REFILL_KG_S
      : DURATION_S[this.action];
    // A sum of fractional timesteps can miss a clamp or burn cutoff by a few ulps.
    const event = this.secondsToEvent;
    const elapsed = this.elapsed + (Math.abs(dt - event) < 1e-9 ? event : dt);
    const done = elapsed >= duration - 1e-9;
    this.elapsed = done ? duration : elapsed;
    switch (this.action) {
      case 'vent':
        // dP/dt = -S P / V for constant pumping speed S.
        this.pressurePa = done ? OPEN_LIMIT_PA
          : SERVICE_PA * Math.exp(-PUMP_M3_S * this.elapsed / this.freeM3);
        this.recoveredKg = (SERVICE_PA - this.pressurePa) * kgPerPa;
        break;
      case 'open':
      case 'close': {
        const u = this.elapsed / DOOR_S;
        this.doors = this.action === 'open' ? smooth(u) : smooth(1 - u);
        if (this.action === 'open') {
          // Residual air escapes into vacuum. Integrate the growing aperture with
          // an effective choked velocity of 200 m/s. Treat the final residual as vacuum.
          const areaTime = APERTURE_M2 * DOOR_S * u ** 3 * (1 - u / 2);
          this.pressurePa = done ? 0 : this.startPa * Math.exp(-200 * areaTime / this.freeM3);
        }
        break;
      }
      case 'deploy':
      case 'recover':
        this.turn(this.action === 'deploy', this.elapsed);
        break;
      case 'launch': {
        const burn = Math.min(this.elapsed, BURN_S);
        this.acceleration = burn < BURN_S ? -RCS_ACCEL : 0;
        this.speed = departure?.speed ?? -RCS_ACCEL * burn;
        this.y = departure?.y ?? this.speed * (this.elapsed - burn / 2);
        if (this.y > -CLEARANCE_M || this.speed >= 0) return;
        break;
      }
      case 'pressurize': {
        // Return the actual stored charge first. Ship air replaces the vented
        // residual and fills the space vacated by Kite after launch.
        const suppliedKg = REFILL_KG_S * this.elapsed;
        this.recoveredKg = done ? 0 : Math.max(0, this.startRecoveredKg - suppliedKg);
        this.pressurePa = done ? SERVICE_PA : this.startPa + suppliedKg / kgPerPa;
        break;
      }
    }
    if (done) this.action = null;
  }
}
