import { Euler, Quaternion, Vector3 } from 'three';
import { hipZ } from './step.mjs';

// Work across each row from the support arm. Offset the upper pair toward
// that shoulder to leave the stock clear when firing down over the vest.
export const rifleSlots = [
  [ .085,-.248,1.416,.14, .23],
  [ .011,-.260,1.416,.14, .03],
  [-.064,-.250,1.416,.14,-.18],
  [-.132,-.230,1.416,.14,-.35],
  [ .102,-.273,1.628,  0, .32],
  [ .028,-.290,1.628,  0, .08],
].map(([x,y,z,tilt,cant]) => ({
  position:new Vector3(x,y,z-hipZ),
  quaternion:new Quaternion().setFromEuler(new Euler(tilt,0,cant,'ZXY')),
}));
export const rifleSpareCount = rifleSlots.length;
