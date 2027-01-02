import { flankPoint, podSlot, podT } from './section.mjs';
import layout from './layout.json' with { type: 'json' };

const { stations, powerW } = layout.reactors;

// Eye directions and targets in the ship frame (+Z forward). The orthographic
// window fits at least w × h metres and swaps axes for bow-up portrait views.
export const exteriorViews = {
  overview: {
    dir: [-1, -.76, .94], at: [0, -1, 96], w: 210, h: 143, portrait: true,
    title: 'Scirocco',
    note: 'Three Chariot dropships ride along the keel. Select a part to identify it.',
  },
  profile: {
    dir: [-1, 0, 0], at: [0, -2, 100], w: 227, h: 94, portrait: true,
    title: 'Port profile',
    note: 'Six breaching pods run forward from the port railgun.',
  },
  // A small port bias keeps the bow to the right at both orbit poles.
  ventral: {
    dir: [-.00001, -1, 0], at: [0, 0, 100], w: 227, h: 94, portrait: true,
    title: 'Ventral hull',
    note: 'The three skiffs dock with their ramps inboard and their stern lights facing out.',
  },
  dorsal: {
    dir: [-.00001, 1, 0], at: [0, 0, 100], w: 227, h: 94, portrait: true,
    title: 'Dorsal spine',
    note: 'Two point-defense mounts sit forward of the MCRN insignia.',
  },
  port: {
    dir: [-1, -.17, -.48], at: [-28, -4.3, 116], w: 122, h: 82, portrait: true,
    title: 'Port broadside',
    note: 'Hull number 32 marks the sponson. The ship’s name runs below the pods.',
  },
  shoulders: {
    dir: [-.16, .68, 1], at: [0, 19, 76], w: 85, h: 43,
    title: 'Shoulder railguns',
    note: 'The bearings follow the slope of the upper hull. Both barrels point along the spine.',
  },
  railgun: {
    dir: [.46, .61, 1], at: [33, 22, 75], w: 33, h: 29,
    title: 'Starboard railgun',
    note: 'The 37 m gun rides on a 13.4 m bearing. A sight on the turret and a fixed rangefinder on the shoulder cover the forward arc.',
  },
  bow: {
    dir: [0, 0, 1], at: [0, -3, 155], w: 85, h: 85,
    title: 'Bow',
    note: 'Two beacons flank the recessed launchers beneath the armored brow.',
  },
  forecastle: {
    dir: [-1, 1.42, 1.7], at: [-6, 20, 173], w: 70, h: 50,
    title: 'Forecastle',
    note: 'The two dorsal guns sit in line along the crown above the 32 marking.',
  },
  underbow: {
    dir: [.49, -1.05, .53], at: [0, -11, 177], w: 73, h: 56,
    title: 'Underbow',
    note: 'A pair of point-defense guns sits just aft of the bow shutter.',
  },
  sensors: {
    dir: [-.8, -.28, 1], at: [-21.9, 12, 178.5], w: 18, h: 9.6,
    title: 'Port sensors',
    note: 'Two lenses share a housing below a slender forward antenna.',
  },
  stern: {
    dir: [0, 0, -1], at: [0, -2, 38], w: 92, h: 89,
    title: 'Stern',
    note: 'Four main drives form a cross around the central thrust frame.',
  },
  cells: {
    dir: [-.115, -.09, 1], at: [0, 10.4, 185], w: 48, h: 23,
    title: 'Bow launch cells',
    note: 'Five octagonal covers each protect four launch tubes. Five smaller single cells sit above them.',
  },
  // Look across the bores so the two halves left by the port cut read as arcs.
  reactor: {
    dir: [-1, .14, .96], at: [2.3, 0, (stations[0]+stations[1])/2], w: 32, h: 21, portrait: true,
    title: 'Twin fusion reactors',
    note: `Each ring supplies up to ${powerW/1e15} PW. Four outlets on each ring feed the drives, with separate lines to the railguns and ship systems.`,
  },
  bay: {
    dir: [-1, -1.6, -.72], at: [0, -33, 111], w: 80, h: 51,
    title: 'Ventral bay',
    note: 'Three Chariots dock ramp-first. Separate them to inspect the boarding collars and launch arms.',
  },
  pods: {
    dir: [-1, .29, .49], at: [...flankPoint(-1, podT), (podSlot.z0 + podSlot.z1)/2],
    w: 62, h: 30, portrait: true,
    title: 'Port breaching pods',
    note: 'Six Mosquito breaching pods nest in each sloped flank above the chine.',
  },
  night: {
    dir: [.83, .27, -1.53], at: [0, -2, 93], w: 169, h: 111, portrait: true,
    title: 'Night watch',
    note: 'Blue rings mark the drive bells. White lights trace the starboard pod hatches.',
  },
};
