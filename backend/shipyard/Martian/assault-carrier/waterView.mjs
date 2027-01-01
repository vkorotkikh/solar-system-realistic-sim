import { Plane, Vector3 } from 'three';
import { banks, potable } from './freshwaterLayout.mjs';
import { litres } from './inspections.mjs';

const stations = banks.map(bank => bank.stationM);
const aft = Math.min(...stations), fore = Math.max(...stations);
export const waterView = {
  dir:[0,1,0], at:[0,banks[0].y,(aft+fore)/2], w:fore-aft+20, h:64,
  portrait:true, water:true, labels:'section/water',
  title:'Fresh water · Four reserves',
  note:`16 cylinders hold about ${litres(banks.length)} L. Select a bank to inspect its valves and connection to the drinking water main.`,
};

// The viewer rotates dorsal (+Y) onto world −X. Peel off the shoulder
// armor and stop just below the two mains, leaving both rows of tanks.
export const waterPlanes = [
  new Plane(new Vector3(1,0,0),21.16),
  new Plane(new Vector3(-1,0,0),.22-potable.y),
];
