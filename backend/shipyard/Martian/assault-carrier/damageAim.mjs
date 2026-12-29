import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { angle, flankPoint, keel, railgunSeat } from './section.mjs';
import { crownHeight } from './spine.mjs';

// The drill camera looks down the same ray. Keep its focus on the exposed
// surface even after the first pieces have broken away.
function target(name, partId, focus, direction) {
  const origin = focus.map((value, i) => value - 80 * direction[i]);
  return { name, partId, origin, direction, focus };
}

const metres = point => point.map(value => value * hullScale);
const { t, depth, z } = railgunSeat;
// The ramp sits 2.2 drawing units below the keel. The boat length is
// already in metres and its stern faces away from the berth.
const stern = (keel.y - 2.2) * hullScale - layout.dropshipLengthM;

export const componentPresets = [
  // Cross the trunnion and stern plating clear of the pedestal and bay.
  target('Railgun', 'railgunS',
    metres([...flankPoint(1, t + 5.61, depth + 5.3), z + .86]), [.2, -1, -.57]),
  target('Dropship', 'dropship1',
    [2.5, stern, layout.dropshipStations[0] * hullScale + .1], [1, .85, .2]),
  // Starboard service hatch and the disc inside the C on the dorsal spine.
  target('Armor plate', 'armor-5-3-5',
    metres([...flankPoint(1, 15.7, .5), 113.5]), [-Math.cos(angle), -Math.sin(angle), .35]),
  target('Superstructure', 'spine-1-2-6',
    metres([0, crownHeight, 121.5]), [-.5, -1, .35]),
];
