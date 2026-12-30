import { MathUtils } from 'three';

// Fractions of the rifle animation shared by both views and the range clock.
export const rifleReload = Object.freeze({release:.22,swap:.42,insert:.5,dropEnd:.68,seat:.72,chamber:.8});

// During a reload the carriage hits the rear stop, dwells briefly, then
// springs home faster than it went out. A shot uses the range's decaying
// recoil impulse so the action closes before the next round at 10 Hz.
export function boltTravel(reload,kick) {
  const {seat,chamber} = rifleReload;
  if (reload>0) {
    return MathUtils.smoothstep(reload,seat,.766)-MathUtils.smoothstep(reload,.772,chamber);
  }
  return Number.isFinite(kick) ? MathUtils.smoothstep(kick,.24,.78) : 0;
}

// One time sample drives the stock cant, forearm reach and visor transition.
export function handlingAt(reload) {
  return MathUtils.smoothstep(reload,0,rifleReload.release)-MathUtils.smoothstep(reload,rifleReload.chamber,1);
}
