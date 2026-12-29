import { chine, keel } from './section.mjs';

// Opposed triples on the lateral flats, just aft of the diagonal thrust
// frame. Dimensions are in hull drawing units, outside the scaled jacket.
export const aftJet = { station: 8, lip: .39, radius: .52, offsets: [-1.5, 0, 1.5] };
export const foreJet = { upperT: 12, lip: 1.44, radius: .5, stations: [164.35,166,167.65] };
export const bevelAngle = -Math.atan2(chine.x - keel.x, chine.y - keel.y);
export const bevelCentre = [(keel.x + chine.x)/2, (keel.y + chine.y)/2];
