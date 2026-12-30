import type { Vector3 } from 'three';

export function drawRadar(canvas:HTMLCanvasElement, frame:{
  eye:Vector3;
  yaw:number;
  allies?:ReadonlyArray<{position:Vector3; health:number}>;
  panels:ReadonlyArray<{x:number; y:number; hx:number; hy:number; angle:number; minZ?:number; maxZ?:number}>;
}): void;
