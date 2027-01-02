import { MathUtils, Vector3 } from 'three';
import { createObstacleLean } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/lean.mjs';
import {
  changeStance, operatorMove, type OperatorInput,
} from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import { crouchDrop } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
import type { Crew } from './crew';

type Movement = Parameters<typeof operatorMove>[2] & Partial<Pick<OperatorInput,'jump'|'jog'|'aiming'>>;

/** Crew integrates a standing cylinder, including on the Watch stairs. Move
 * the eyes and upper body within that stance without moving either boot. */
export class CarrierStance {
  readonly eye = new Vector3();
  private readonly right = new Vector3();
  private readonly motion = new Vector3();
  readonly lean;
  crouched = false;
  crouch = 0;

  constructor(private readonly crew: Crew) {
    this.lean = createObstacleLean(crew.obstacles);
    this.reset();
  }

  reset() {
    this.crouched = false;
    this.crouch = 0;
    this.lean.reset();
    this.eye.copy(this.crew.position);
  }

  movement(yaw:number, input:Movement) {
    const move = operatorMove(this.motion,yaw,input);
    const { grounded, suit } = this.crew;
    if (suit) {
      if (input.jump || move.z > 0) this.crouched = false;
      if (input.jump) suit.requestJump();
      const run = grounded && !!input.jog && input.forward > 0 && !input.jump && !input.aiming && !move.z && !this.crouch;
      suit.stride(run,this.crouched);
    }
    if (grounded && this.crouch) {
      // Slow a crouched walk to about 0.9 m/s. Keep vertical lift independent.
      const lift = move.z;
      move.setZ(0).clampLength(0,1).multiplyScalar(1 - .65*this.crouch).setZ(lift);
    }
    return move;
  }

  update(yaw:number, lean:number, dt:number) {
    const { grounded, position, suit } = this.crew;
    dt = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    const down = grounded && this.crouched;
    this.crouch = changeStance(this.crouch,down,dt);
    if (down && suit?.slide) this.crouch = Math.max(this.crouch,suit.slide);
    this.eye.copy(position);
    this.eye.z -= this.crouch*(suit ? crouchDrop : .52);
    this.right.set(Math.sin(yaw),-Math.cos(yaw),0);
    this.lean.update(this.eye,this.right,grounded ? lean : 0,dt);
  }
}
