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
  jump: boolean;
  lift: number;
  lean: number;
  jog: boolean;
  aiming: boolean;
}

export function createOperator(mouse?:{readonly gain:number; readonly invertY:boolean}): {
  press(code:string, active:boolean, pointerId?:number): void;
  down(code:string, pointerId?:number): boolean;
  release(pointerId:number): void;
  stick(right:number, forward:number): void;
  /** Movement in CSS pixels, positive to the right and down. */
  turn(x:number, y:number, touch?:boolean): void;
  /** A suit converts Up to a jump on press and lift on hold. */
  read(dt:number, wearingSuit?:boolean): OperatorInput;
  clear(): void;
};

export function operatorMove(out:Vector3, yaw:number, input:Pick<OperatorInput,'forward'|'right'|'lift'>,
  forward?:Vector3, right?:Vector3): Vector3;
