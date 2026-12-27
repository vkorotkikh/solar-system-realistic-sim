// Eye directions and targets in the ship frame (+Z forward). The orthographic
// window fits at least w × h metres and swaps axes for bow-up portrait views.
export const exteriorViews = {
  overview: {
    dir: [-1, -.76, .94], at: [0, -1, 96], w: 210, h: 143, portrait: true,
    title: 'Scirocco',
    note: 'Three dropships ride below the troop decks. Select a part to identify it.',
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
    note: 'The three dropships face out from the keel between two armored fairings.',
  },
  dorsal: {
    dir: [-.00001, 1, 0], at: [0, 0, 100], w: 227, h: 94, portrait: true,
    title: 'Dorsal spine',
    note: 'Two point-defense mounts sit forward of the MCRN insignia.',
  },
  port: {
    dir: [-1, -.31, -.59], at: [-28, 1, 116], w: 122, h: 74, portrait: true,
    title: 'Port broadside',
    note: 'Hull number 32 marks the sponson. The ship’s name runs below the pods.',
  },
  shoulders: {
    dir: [-.16, .68, 1], at: [0, 19, 76], w: 85, h: 43,
    title: 'Shoulder railguns',
    note: 'Both railguns tilt outboard on either side of the command spine.',
  },
  bow: {
    dir: [0, 0, 1], at: [0, -2, 155], w: 92, h: 89,
    title: 'Bow',
    note: 'Two beacons flank the recessed launchers beneath the armored brow.',
  },
  forecastle: {
    dir: [-1, .74, .78], at: [-6, 22, 173], w: 64, h: 46,
    title: 'Forecastle',
    note: 'The two dorsal guns sit in line along the crown above the 32 marking.',
  },
  underbow: {
    dir: [.49, -1.05, .53], at: [0, -11, 177], w: 73, h: 56,
    title: 'Underbow',
    note: 'A pair of point-defense guns sits just aft of the bow shutter.',
  },
  sensors: {
    dir: [-.8, -.1, 1], at: [-24, 15, 179], w: 18, h: 12,
    title: 'Port sensors',
    note: 'Two lenses share a housing below a slender forward antenna.',
  },
  stern: {
    dir: [0, 0, -1], at: [0, -2, 38], w: 92, h: 89,
    title: 'Stern',
    note: 'Four main drives form a cross around the central thrust frame.',
  },
  cells: {
    dir: [-.115, -.09, 1], at: [0, 9, 184], w: 44, h: 22,
    title: 'Bow launch cells',
    note: 'Five small rectangular cells sit above five octagonal hatches.',
  },
  reactor: {
    dir: [-1, .22, .32], at: [0, 0, 30], w: 56, h: 38,
    title: 'Reactor cutaway',
    note: 'This model places the reactor in the thrust frame, 30 m forward of the nozzles.',
  },
  bay: {
    dir: [-1, -.91, .19], at: [0, -34, 115], w: 84, h: 53,
    title: 'Ventral hangar',
    note: 'Separate the three dropships to inspect their docking collars.',
  },
  pods: {
    dir: [-1, .22, .16], at: [-30, -2, 116], w: 71, h: 33, portrait: true,
    title: 'Port breaching pods',
    note: 'Each octagonal collar surrounds a split hatch. Six more line the starboard side.',
  },
  night: {
    dir: [.83, -.23, -1.53], at: [0, -2, 93], w: 169, h: 111, portrait: true,
    title: 'Night watch',
    note: 'Blue rings mark the drive bells. White lights trace the starboard pod rack.',
  },
};
