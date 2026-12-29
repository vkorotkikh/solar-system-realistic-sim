import { MathUtils } from 'three';

// Fractions of the rifle animation shared by both views and the range clock.
export const rifleReload = Object.freeze({release:.22,swap:.42,insert:.5,seat:.72,chamber:.8});

// One time sample drives the stock cant, forearm reach and visor transition.
export function handlingAt(reload) {
  return MathUtils.smoothstep(reload,0,rifleReload.release)-MathUtils.smoothstep(reload,rifleReload.chamber,1);
}
