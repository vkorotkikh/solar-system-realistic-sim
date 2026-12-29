import { box, cylinder, dish, pointed, sharingMass, sphere, truss } from '../partBuilders';
import type { Assembly, Part, SpacecraftModel } from '../spacecraftModel';
import { panel, panelWing, progress, ring, salyutCore, soyuz, tksHull, trackingWing } from './common';

/**
 * Mir as it stood from April 1996, when its last module arrived, to its end in
 * March 2001: the core, Kvant-1 behind it, four large modules round the
 * forward docking ball, the Shuttle docking module, a Soyuz and a Progress.
 *
 * Body frame: the core lies along X with its docking ball at the origin and
 * Kvant-1 toward -X. Kvant-2 points along +Y, Spektr along -Y, Kristall along
 * +Z and Priroda along -Z. The published drawings put the forward end at -X
 * and Kristall at -Z; this frame is that one turned half a turn about Y.
 *
 * Published figures (module lengths, diameters, masses and launch dates, array
 * spans and areas, the Sofora girder, the gyrodynes) are from the pages in
 * `MIR_SOURCES`, read 2026-12-26. Tapers, where a wing or an antenna sits, and
 * the sizes of the wings whose area alone is published are representative.
 */

export const MIR_SOURCES = [
  'https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mhh/mirheritage.pdf',
  'https://www.nasa.gov/history/SP-4225/mir/mir.htm',
  'https://en.wikipedia.org/wiki/Mir',
  'https://en.wikipedia.org/wiki/Mir_Core_Module',
  'https://en.wikipedia.org/wiki/Kvant-1',
  'https://en.wikipedia.org/wiki/Kvant-2',
  'https://en.wikipedia.org/wiki/Kristall',
  'https://en.wikipedia.org/wiki/Spektr',
  'https://en.wikipedia.org/wiki/Priroda',
  'https://en.wikipedia.org/wiki/Mir_Docking_Module'
] as const;

/** From the centre of the docking ball to the face of each of its ports, m. */
const PORT = 1.3;
/** Radius of the four large modules: 4.35 m across (published). */
const MODULE_R = 2.175;

/** Six gyrodynes ride on the outside of Kvant-2 in a ring of housings (published); the housings' size is representative. */
function gyrodyneRing(xM: number): Part[] {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 6;
    return sphere('gyrodyne', 'bare-metal', [xM, Math.cos(angle) * (MODULE_R + 0.15), Math.sin(angle) * (MODULE_R + 0.15)], 0.45, { massKg: 165 });
  });
}

function coreAndKvant(): Assembly[] {
  const mainWing = panelWing('core array', 13.4, 2.84, 5, 1.0);
  const upperWing = panelWing('core upper array', 10.6, 2.1, 4, 0.8);
  const cooperativeWing = panelWing('cooperative array', 18.0, 2.7, 6, 1.2);
  const kvantStart = PORT - 13.1;
  return [
    // The core: 13.13 m by 4.15 m and 20,400 kg, two arrays spanning 29.73 m and a third added in 1987 (published).
    pointed('Mir core', [PORT, 0, 0], '-x', sharingMass([
      ...salyutCore('Mir core', { sidePorts: ['+y', '-y', '+z', '-z'] }),
      // Two cargo cranes lie folded along the hull.
      cylinder('Strela crane', 'bare-metal', 'x', [6.5, 1.3, -1.75], 6.0, 0.08),
      cylinder('Strela crane', 'bare-metal', 'x', [6.5, -1.3, -1.75], 6.0, 0.08),
      cylinder('core antenna boom', 'bare-metal', 'z', [10.4, 0, 2.9], 1.7, 0.06),
      dish('core relay antenna', 'z', 1, [10.4, 0, 3.83], 0.7)
    ], 20_400 - 2 * 320 - 180), [
      trackingWing('core starboard array', [5.0, -1.4, 0], '-y', sharingMass(mainWing, 320)),
      trackingWing('core port array', [5.0, 1.4, 0], '+y', sharingMass(mainWing, 320)),
      trackingWing('core upper array', [5.0, 0, -1.4], '-z', sharingMass(upperWing, 180))
    ]),
    // Kvant-1 on the aft port: 5.8 m by 4.15 m and 11,000 kg (published). Six gyrodynes are inside it.
    pointed('Kvant-1', [kvantStart, 0, 0], '-x', sharingMass([
      ring('Kvant-1 port', 0, 0.75, 0.2),
      cylinder('Kvant-1 collar', 'blanket-grey', 'x', [0.6, 0, 0], 0.8, 1.0, { endRadiusM: 2.075 }),
      cylinder('Kvant-1', 'white-paint', 'x', [2.9, 0, 0], 3.8, 2.075),
      cylinder('Kvant-1 tail', 'blanket-grey', 'x', [5.2, 0, 0], 0.8, 2.075, { endRadiusM: 1.0 }),
      ring('Kvant-1 aft port', 5.6, 0.75, 0.2),
      box('Kvant-1 telescope housing', 'gold-foil', [2.9, 0, 2.3], [1.6, 1.4, 0.6], { densityFactor: 0.3 })
    ], 11_000 - 2 * 420), [
      // Kristall's arrays were moved here, then replaced: the cooperative array, 18 m by 2.7 m (published), and a Russian one.
      trackingWing('cooperative array', [2.4, -2.0, 0], '-y', sharingMass(cooperativeWing, 420)),
      trackingWing('Kvant-1 array', [2.4, 2.0, 0], '+y', sharingMass(cooperativeWing, 420)),
      // The Sofora girder: 14.5 m (published), leaning aft, a thruster block on its tip to roll the station.
      pointed('Sofora girder', [3.6, 0, -2.0], '-z', [
        truss('Sofora girder', 'x', [7.25, 0, 0], 14.5, [0.9, 0.9], 1.45),
        box('roll thruster block', 'white-paint', [15.6, 0, 0], [2.2, 1.2, 1.2], { massKg: 700 }),
        cylinder('roll thruster', 'dark', 'y', [15.6, 0.75, 0], 0.3, 0.12, { endRadiusM: 0.2, openEnded: true, hollow: true }),
        cylinder('roll thruster', 'dark', 'y', [15.6, -0.75, 0], 0.3, 0.2, { endRadiusM: 0.12, openEnded: true, hollow: true })
      ], [], [{ axis: 'y', deg: 12 }]),
      // The Rapana girder, 5 m (published), beside it.
      pointed('Rapana girder', [1.6, 0, -2.0], '-z', [truss('Rapana girder', 'x', [2.5, 0, 0], 5.0, [0.6, 0.6], 1.0)])
    ]),
    pointed('Soyuz-TM', [PORT, 0, 0], '+x', soyuz('Soyuz-TM', 7_070)),
    pointed('Progress-M', [kvantStart - 5.8, 0, 0], '-x', progress('Progress-M', 7_130))
  ];
}

function sideModules(): Assembly[] {
  const kvant2Wing = panelWing('Kvant-2 array', 9.8, 2.7, 4, 1.0);
  const spektrLongWing = panelWing('Spektr array', 9.5, 3.9, 4, 1.0);
  const spektrShortWing = panelWing('Spektr tail array', 7.2, 3.9, 3, 0.8);
  return [
    // Kvant-2: 13.73 m by 4.35 m and 19,565 kg, arrays spanning 24 m with 53.2 m² (published).
    pointed('Kvant-2', [0, PORT, 0], '+y', sharingMass([
      ...tksHull('Kvant-2', 13.73, MODULE_R, { noseM: 2.0 }),
      cylinder('Kvant-2 airlock hatch', 'ring', 'z', [11.8, 0, -MODULE_R], 0.3, 0.55),
      box('Kvant-2 instrument platform', 'gold-foil', [8.6, 0, MODULE_R + 0.35], [1.4, 1.2, 0.7], { densityFactor: 0.3 })
    ], 19_565 - 6 * 165 - 2 * 260), [
      { label: 'Kvant-2 gyrodynes', originM: [0, 0, 0], parts: gyrodyneRing(5.0) },
      trackingWing('Kvant-2 upper array', [6.2, 0, -2.0], '-z', sharingMass(kvant2Wing, 260)),
      trackingWing('Kvant-2 lower array', [6.2, 0, 2.0], '+z', sharingMass(kvant2Wing, 260))
    ]),
    // Spektr opposite: 14.4 m long and 19,640 kg with four arrays of 132 m² in all (published).
    pointed('Spektr', [0, -PORT, 0], '-y', sharingMass([
      ...tksHull('Spektr', 12.4, MODULE_R, { noseM: 2.0 }),
      cylinder('Spektr tail section', 'blanket-grey', 'x', [13.3, 0, 0], 1.8, 0.9, { endRadiusM: 0.6 }),
      box('Spektr instrument arm', 'bare-metal', [13.3, 0, 0.9], [0.3, 0.3, 1.6], { densityFactor: 0.4 })
    ], 19_640 - 2 * 370 - 2 * 280), [
      trackingWing('Spektr upper array', [5.4, 0, -2.0], '-z', sharingMass(spektrLongWing, 370)),
      trackingWing('Spektr lower array', [5.4, 0, 2.0], '+z', sharingMass(spektrLongWing, 370)),
      // The second pair stands at the tail, a quarter turn round the hull from the first.
      trackingWing('Spektr tail array', [11.2, 2.0, 0], '+y', sharingMass(spektrShortWing, 280)),
      trackingWing('Spektr tail array', [11.2, -2.0, 0], '-y', sharingMass(spektrShortWing, 280))
    ]),
    // Kristall: 13.73 m by 4.35 m and 19,640 kg (published). One array stayed, partly folded.
    pointed('Kristall', [0, 0, PORT], '+z', sharingMass([
      ...tksHull('Kristall', 11.5, MODULE_R, { noseM: 2.0 }),
      sphere('Kristall docking node', 'white-paint', [12.55, 0, 0], 1.1),
      ring('Kristall outer port', 13.53, 0.75, 0.2),
      cylinder('Kristall side port', 'ring', 'y', [12.55, 1.15, 0], 0.3, 0.75),
      panel('Kristall folded array', [6.0, 3.4, 0], 2.6, 2.6),
      box('Kristall furnace housing', 'gold-foil', [4.6, 0, MODULE_R + 0.3], [1.5, 1.2, 0.6], { densityFactor: 0.3 })
    ], 19_640)),
    // The docking module the Shuttle brought: 4.7 m by 2.2 m, about 4,090 kg (published), with spare arrays on its side.
    pointed('docking module', [0, 0, PORT + 13.73], '+z', sharingMass([
      ring('docking module port', 0, 0.75, 0.2),
      cylinder('docking module', 'orange-foam', 'x', [2.35, 0, 0], 4.3, 1.1),
      ring('docking module outer port', 4.5, 0.75, 0.2),
      box('stowed array container', 'white-paint', [2.35, 1.3, 0], [3.4, 0.5, 0.9], { densityFactor: 0.3 }),
      box('stowed array container', 'white-paint', [2.35, -1.3, 0], [3.4, 0.5, 0.9], { densityFactor: 0.3 })
    ], 4_090)),
    // Priroda: about 12 m by 4.35 m and 19,700 kg, no arrays, a radar antenna of 2.8 m by 6 m (published).
    pointed('Priroda', [0, 0, -PORT], '-z', sharingMass([
      ...tksHull('Priroda', 12.0, MODULE_R, { noseM: 2.0 }),
      box('radar antenna', 'bare-metal', [6.5, -MODULE_R - 0.75, 0], [6.0, 0.12, 2.8], { densityFactor: 0.3 }),
      box('radar antenna strut', 'bare-metal', [6.5, -MODULE_R - 0.35, 0], [0.15, 0.7, 0.15]),
      dish('Priroda radiometer', 'y', 1, [9.5, MODULE_R + 0.1, 0], 0.6, 0.2),
      box('Priroda spectrometer', 'gold-foil', [3.8, MODULE_R + 0.3, 0], [1.2, 0.6, 1.0], { densityFactor: 0.3 })
    ], 19_700))
  ];
}

export function mir(): SpacecraftModel {
  return {
    id: 'mir',
    name: 'Mir',
    kind: 'station',
    massKg: 129_700,
    massBasis: 'on orbit with a Soyuz and a Progress docked',
    sources: MIR_SOURCES,
    assumptions: 'Published: 19 by 31 by 27.5 m and 129,700 kg; the length, diameter, mass and array area of each module; '
      + 'the 14.5 m Sofora girder; six gyrodynes in Kvant-1 and six on Kvant-2. Representative: tapers and section '
      + 'lengths, wing widths where only an area is published, where each wing and antenna sits, and all four '
      + 'Spektr wings whole, as before the collision of June 1997. Mir flew held against the stars for most of '
      + 'its life, which is how it is flown here.',
    attitude: 'inertial',
    cd: 2.2,
    cr: 1.3,
    parts: [],
    joints: [],
    assemblies: [...coreAndKvant(), ...sideModules()]
  };
}
