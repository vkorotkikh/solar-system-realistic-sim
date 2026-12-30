import { MathUtils, Vector3 } from 'three';
import { createObstacleLean } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/lean.mjs';
import { changeStance, operatorMove } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/operator.mjs';
import { crouchDrop } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
import type { Crew } from './crew';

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

  movement(yaw:number, input:Parameters<typeof operatorMove>[2]) {
    const move = operatorMove(this.motion,yaw,input);
    if (this.crew.grounded && this.crouch) {
      // Slow a crouched walk to about 0.9 m/s. Keep vertical lift independent.
      const lift = move.z;
      move.setZ(0).clampLength(0,1).multiplyScalar(1 - .65*this.crouch).setZ(lift);
    }
    return move;
  }

  update(yaw:number, lean:number, dt:number) {
    const { grounded, position, suit } = this.crew;
    dt = Number.isFinite(dt) ? MathUtils.clamp(dt,0,.1) : 0;
    this.crouch = changeStance(this.crouch,grounded && this.crouched,dt);
    this.eye.copy(position);
    this.eye.z -= this.crouch*(suit ? crouchDrop : .52);
    this.right.set(Math.sin(yaw),-Math.cos(yaw),0);
    this.lean.update(this.eye,this.right,grounded ? lean : 0,dt);
  }
}
