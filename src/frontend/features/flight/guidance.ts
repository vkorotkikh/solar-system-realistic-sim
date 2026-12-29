import type { Vector3 } from 'three';
import { matchCourse } from './matchCourse';
import { autoTurn } from './autoTurn';
import { capture } from './capture';
import { approachRadius, orbitTarget } from './orbitTarget';
import { transfer } from './transfer';

/** All bodies and the vehicle share one non-rotating frame, SI units. */
export interface NavBody {
  name: string;
  centre: Vector3;
  velocity: Vector3;
  radius: number;
  mu: number;
}

export interface OrbitTarget {
  radius: number;
  normal: Vector3;
  label: string;
  low?: boolean;
}

/** Capabilities and measurements supplied by the vehicle at each control step. */
export interface GuidanceInput {
  position: Vector3;
  velocity: Vector3;
  bow: Vector3;
  omega: number;
  gravity: Vector3;
  maxAccel: number; // Sustainable drive acceleration at the current mass.
  cruiseAccel: number; // Requested net cruise acceleration. Safety manoeuvres can exceed it.
  remainingDv?: number;
  turnSeconds: number;
  elapsed: number;
  bodies: NavBody[];
  target: NavBody;
  orbit: OrbitTarget;
}

export interface Command {
  direction: Vector3;
  acceleration: number;
  phase: string;
  complete?: boolean;
  warning?: string;
}

const modeLabels = { orbit: 'Autopilot', brake: 'Auto turn', level: 'Level off', vector: 'Match course' };
export type PilotMode = keyof typeof modeLabels;

/** A flight director issues only steering and throttle orders. The host
 * vehicle executes them with its own actuators and physical limits. */
export class FlightDirector {
  readonly orbit: OrbitTarget;
  readonly low: boolean;
  active = true;
  complete = false;
  phase = 'Planning';
  warning?: string;
  private approachAltitude?: number;
  private brakingAt?: number;

  constructor(public target: NavBody, readonly mode: PilotMode, readonly goal?: Vector3, low = false) {
    this.orbit = orbitTarget(target, mode === 'orbit' && low);
    this.low = !!this.orbit.low;
  }

  get label() { return modeLabels[this.mode]; }

  stop(phase = 'Manual control', complete = false, warning?: string) {
    this.active = false;
    this.complete = complete;
    this.phase = phase;
    this.warning = warning;
  }

  private guideTransfer(state: GuidanceInput) {
    // As propellant is consumed a thrust-limited ship gains acceleration. Keep
    // the braking leg stable while still replanning on a new cruise setting.
    const order = transfer(state, this.brakingAt === state.cruiseAccel);
    this.brakingAt = order.braking ? state.cruiseAccel : undefined;
    return order;
  }

  update(vehicle: Omit<GuidanceInput, 'target' | 'orbit'>): Command | null {
    if (!this.active) return null;
    const { target, orbit } = this;
    const state = { ...vehicle, target, orbit };
    // Once the approach begins, keep controlling the orbit through the
    // transition instead of alternating between two different control laws.
    if (this.approachAltitude === undefined) {
      const range = vehicle.position.distanceTo(target.centre);
      if (range <= approachRadius(orbit)
          && vehicle.velocity.distanceTo(target.velocity) < Math.max(22e3, 1.6 * Math.sqrt(target.mu / orbit.radius))) {
        this.approachAltitude = range - target.radius;
      }
    }
    const order = this.goal ? matchCourse(state, this.goal)
      : this.mode === 'brake' || this.mode === 'level' ? autoTurn(state, this.mode === 'level')
      : this.approachAltitude === undefined ? this.guideTransfer(state) : capture(state, this.approachAltitude);
    if (order.complete) {
      this.stop(order.phase, true, order.warning);
      return null;
    }
    const size = order.direction.length();
    if (!Number.isFinite(size) || !Number.isFinite(order.acceleration) || size < 1e-10 || order.acceleration < 0) {
      this.stop('Coasting', false, 'Invalid guidance command');
      return null;
    }
    this.phase = order.phase;
    this.warning = order.warning;
    const direction = order.direction.clone().divideScalar(size);
    const aligned = vehicle.bow.dot(direction) >= Math.cos(.06);
    if (!aligned && this.phase === 'Accelerating') this.phase = 'Aligning';
    return { ...order, direction, acceleration: aligned ? Math.min(order.acceleration, vehicle.maxAccel) : 0 };
  }
}
