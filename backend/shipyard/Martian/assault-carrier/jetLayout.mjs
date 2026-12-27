import { chine, keel } from './section.mjs';

// Dimensions before the drive jacket is scaled. The casing shrinks in
// the transverse plane only, so the row spacing stays in body metres.
export const aftJet = { axis: 10.5, lip: 5.66, radius: .49, stations: [14.35,16,17.65] };
export const foreJet = { upperT: 12, lip: 1.44, radius: .5, stations: [164.35,166,167.65] };
export const bevelAngle = -Math.atan2(chine.x - keel.x, chine.y - keel.y);
export const bevelCentre = [(keel.x + chine.x)/2, (keel.y + chine.y)/2];
