import type { GeomagneticField } from './control/actuators';
import { AttitudeSimulation } from './control/attitudeSimulation';
import { controlHardwareFor } from './control/controlHardware';
import { rotateByQuaternion } from './control/quaternion';
import type { SpacecraftModel } from './models/spacecraftModel';
import { DAY_SECONDS } from './physics/constants';
import type { ReadonlyVec3, Vec3 } from './physics/vec';
import { setPoseAttitude, type SpacecraftPose } from './spacecraftPose';

/** One spacecraft whose attitude is flown by its own hardware. */
interface Steered {
  simulation: AttitudeSimulation;
  /** The instant the simulation stands at, Julian date. */
  jd: number;
  /** Velocity from thrusters not yet handed to the orbit, m/s, equatorial J2000. */
  owedDeltaV: Vec3;
  /** True while something outside keeps pushing it, so its small pushes are saved up as a burn's are. */
  pushed: boolean;
  /** Set each time the craft is flown; the pool drops what has not been flown for longest. */
  touched: number;
}

/** A deployment in progress: from `from` at `startJd` to fully out `seconds` of simulated time later. */
interface Deploying {
  startJd: number;
  from: number;
  seconds: number;
}

/** Velocity change handed to the orbit in one piece, m/s: smaller pushes are saved up until a burn ends. */
const DELTA_V_PIECE_MS = 0.01;
const scratch: Vec3 = [0, 0, 0];

/**
 * Flies the attitude of the spacecraft that are drawn as models, each with
 * its own momentum store and thrusters (control/attitudeSimulation.ts), and
 * keeps how far each has deployed. A craft not flown here stays on its
 * steering law.
 *
 * A simulation follows the clock from one frame to the next. When the clock
 * jumps further than its steps can follow, or runs backwards, the craft is
 * put back on its steering law and carries on from there.
 */
export class SatelliteSteering {
  /** The Earth's field for magnetic torquers, when a field model is to hand. Without one their unloading is assumed. */
  field: GeomagneticField | null = null;
  private readonly steered = new Map<string, Steered>();
  private readonly deployed = new Map<string, number>();
  private readonly deploying = new Map<string, Deploying>();
  private clock = 0;

  constructor(private readonly maxCraft = 24) {}

  /** How far a craft's arrays and masts are out, 0 folded to 1 deployed, at `jd`. */
  deployment(id: string, jd: number): number {
    const run = this.deploying.get(id);
    if (run) {
      const share = run.from + ((1 - run.from) * (jd - run.startJd) * DAY_SECONDS) / run.seconds;
      if (share >= 1) {
        this.deploying.delete(id);
        this.deployed.delete(id);
        return 1;
      }
      // The clock has gone back before the start: folded as it was then.
      return Math.max(run.from, share);
    }
    return this.deployed.get(id) ?? 1;
  }

  /** Hold a craft's arrays and masts at `share` out, ending any deployment in progress. */
  setDeployment(id: string, share: number): void {
    this.deploying.delete(id);
    const held = Math.min(1, Math.max(0, share));
    if (held >= 1) this.deployed.delete(id);
    else this.deployed.set(id, held);
  }

  /** Run the craft's arrays and masts out from where they are, over `seconds` of simulated time from `jd`. */
  deploy(id: string, jd: number, seconds: number): void {
    const from = this.deployment(id, jd);
    this.deployed.set(id, from);
    if (from < 1) this.deploying.set(id, { startJd: jd, from, seconds: Math.max(1, seconds * (1 - from)) });
  }

  isDeploying(id: string): boolean {
    return this.deploying.has(id);
  }

  /** The craft being flown. */
  flownIds(): IterableIterator<string> {
    return this.steered.keys();
  }

  /** The simulation flying a craft, if it is being flown. */
  simulationOf(id: string): AttitudeSimulation | null {
    return this.steered.get(id)?.simulation ?? null;
  }

  /**
   * Fly craft `id` to the instant of `pose`, which holds its place, the Sun
   * and its steering law's axes, and face the pose the way the simulation
   * says. Returns the simulation, or null when this frame is drawn on the
   * steering law because the clock moved too far to follow.
   */
  fly(id: string, model: SpacecraftModel, seed: number, pose: SpacecraftPose, jd: number): AttitudeSimulation | null {
    let craft = this.steered.get(id);
    if (craft && craft.simulation.model !== model) craft = undefined;
    const context = { jd, rKm: pose.rKm, vKmS: pose.vKmS, sunKm: pose.sunKm, driveStates: pose.driveStates, field: this.field };
    this.clock += 1;
    if (!craft) {
      craft = { simulation: new AttitudeSimulation(model, controlHardwareFor(model), seed), jd, owedDeltaV: [0, 0, 0], pushed: false, touched: this.clock };
      craft.simulation.start(context);
      this.steered.set(id, craft);
      this.trim();
    } else {
      craft.touched = this.clock;
      const seconds = (jd - craft.jd) * DAY_SECONDS;
      craft.jd = jd;
      if (seconds < 0) craft.simulation.start(context);
      else if (seconds > 0 && !craft.simulation.advance(context, seconds)) return null;
      else if (seconds === 0 && craft.simulation.coarse) return null;
    }
    craft.simulation.takeDeltaV(scratch);
    for (let k = 0; k < 3; k += 1) craft.owedDeltaV[k] += scratch[k];
    setPoseAttitude(pose, model, craft.simulation.state.q, this.deployment(id, jd));
    return craft.simulation;
  }

  /**
   * The velocity a craft's thrusters have given it since this was last asked,
   * m/s, equatorial J2000, or null when there is too little to act on yet.
   * Small pushes are saved up until they come to a centimetre a second or the
   * thrusters have stopped, so the orbit is not rebuilt every frame of a burn.
   */
  takeDeltaV(id: string, out: Vec3): Vec3 | null {
    const craft = this.steered.get(id);
    if (!craft) return null;
    const owed = craft.owedDeltaV;
    const size = Math.hypot(owed[0], owed[1], owed[2]);
    const firing = craft.simulation.reboosting || craft.simulation.mode === 'unloading' || craft.pushed;
    craft.pushed = false;
    if (size === 0 || (size < DELTA_V_PIECE_MS && firing)) return null;
    out[0] = owed[0];
    out[1] = owed[1];
    out[2] = owed[2];
    owed.fill(0);
    return out;
  }

  /**
   * A push from outside the craft's own hardware, such as a particle's hit or
   * air leaving through a hole: what it adds to the velocity, m/s, and to the
   * turning rate, rad/s, both in body axes. `goesOn` says more of it follows
   * in the next frame. False when the craft is not being flown.
   */
  push(id: string, velocityMS: ReadonlyVec3, rateRadS: ReadonlyVec3, goesOn = false): boolean {
    const craft = this.steered.get(id);
    if (!craft || craft.simulation.coarse) return false;
    craft.simulation.disturb(rateRadS);
    rotateByQuaternion(scratch, craft.simulation.state.q, velocityMS);
    for (let k = 0; k < 3; k += 1) craft.owedDeltaV[k] += scratch[k];
    craft.pushed = goesOn;
    return true;
  }

  /**
   * A knock sized to the craft: an angular velocity about `axis` (body) that
   * carries two fifths of what its momentum store holds, or half a degree a
   * second where it has no store.
   */
  knock(id: string, axis: ReadonlyVec3 = [0, 1, 0]): boolean {
    const simulation = this.simulationOf(id);
    if (!simulation) return false;
    const rate = simulation.store ? (0.4 * simulation.store.capacityNms) / simulation.inertiaAbout(axis) : (0.5 * Math.PI) / 180;
    simulation.disturb([axis[0] * rate, axis[1] * rate, axis[2] * rate]);
    return true;
  }

  /** Stop flying every craft but those in `keep`, forgetting their states. Deployment is kept. */
  release(keep: ReadonlySet<string>): void {
    for (const id of this.steered.keys()) if (!keep.has(id)) this.steered.delete(id);
  }

  clear(): void {
    this.steered.clear();
    this.deployed.clear();
    this.deploying.clear();
  }

  private trim(): void {
    while (this.steered.size > this.maxCraft) {
      let oldest = '';
      let touched = Infinity;
      for (const [id, craft] of this.steered) {
        if (craft.touched < touched) {
          touched = craft.touched;
          oldest = id;
        }
      }
      this.steered.delete(oldest);
    }
  }
}
