import type { Vector3 } from 'three';

export const operatorBindings: Readonly<{
  interact: 'KeyF';
  crouch: 'KeyX';
  boots: 'KeyB';
  view: 'KeyV';
  jump: 'KeyJ';
  aim: 'MouseAim';
  fire: 'MouseFire';
}>;
export const movementKeys: readonly string[];

export function changeStance(crouch:number, down:boolean, dt:number): number;

export interface OperatorInput {
  turn: number;
  tilt: number;
  forward: number;
  right: number;
  lift: number;
  lean: number;
  jog: boolean;
  aiming: boolean;
}

export function createOperator(): {
  press(code:string, active:boolean, pointerId?:number): void;
  down(code:string, pointerId?:number): boolean;
  release(pointerId:number): void;
  stick(right:number, forward:number): void;
  /** Movement in CSS pixels, positive to the right and down. */
  turn(x:number, y:number, touch?:boolean): void;
  /** Consume angular deltas once per frame. Held inputs persist. */
  read(dt:number): OperatorInput;
  clear(): void;
};

export function operatorMove(out:Vector3, yaw:number, input:Pick<OperatorInput,'forward'|'right'|'lift'>,
  forward?:Vector3, right?:Vector3): Vector3;
