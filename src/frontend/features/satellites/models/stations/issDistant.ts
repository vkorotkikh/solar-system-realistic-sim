import { PANEL_DENSITY, PANEL_THICKNESS_M, box, cylinder } from '../partBuilders';
import type { ArrayJoint, Part, SpacecraftModel } from '../spacecraftModel';

/**
 * The International Space Station from afar: a few dozen plain solids in the
 * right places. It stands in for the full model while the station is small
 * on screen, where a lattice or a pleat would be finer than a pixel. Nothing
 * is weighed or measured from it: the physics takes the full model.
 */
export function internationalSpaceStationFromAfar(): SpacecraftModel {
  const trussX = 7;
  const trussZ = -4.9;
  const wing = (y: number, zSign: 1 | -1): Part => box('solar array wing', 'solar-cell',
    [trussX, y, trussZ + zSign * (4.6 + 15.9)], [PANEL_THICKNESS_M, 11.6, 31.8], { densityFactor: PANEL_DENSITY });
  const arrays = (label: string, side: 1 | -1): ArrayJoint => ({
    label, axis: 'y', cellNormal: 'x', pivotM: [trussX, side * 41.0, trussZ],
    parts: [wing(side * 33.5, 1), wing(side * 33.5, -1), wing(side * 48.7, 1), wing(side * 48.7, -1)]
  });
  return {
    id: 'iss-distant',
    name: 'International Space Station (from afar)',
    kind: 'station',
    massKg: 419_725,
    massBasis: 'stand-in for drawing only',
    sources: [],
    assumptions: 'A stand-in drawn while the station is small on screen; the full model is what is weighed and measured.',
    attitude: 'nadir',
    feathersInShadow: true,
    cd: 2.2,
    cr: 1.3,
    parts: [
      box('main truss', 'truss', [trussX, 0, trussZ], [4.0, 97.4, 4.6], { densityFactor: 0.15 }),
      cylinder('Harmony', 'silver-foil', 'x', [14.6, 0, 0], 6.7, 2.15),
      cylinder('Destiny', 'silver-foil', 'x', [7.0, 0, 0], 8.5, 2.15),
      cylinder('Unity', 'silver-foil', 'x', [0, 0, 0], 5.5, 2.15),
      cylinder('Zarya', 'white-paint', 'x', [-11.1, 0, 0], 13.0, 2.05),
      cylinder('Zvezda', 'white-paint', 'x', [-24.15, 0, 0], 13.1, 2.07),
      cylinder('craft at the aft port', 'blanket-grey', 'x', [-34.4, 0, 0], 7.4, 1.2),
      cylinder('craft at the zenith port', 'white-paint', 'z', [14.6, 0, -9.4], 8.1, 1.9),
      cylinder('craft at the nadir port', 'silver-foil', 'z', [0, 0, 6.4], 7.9, 1.55),
      cylinder('Columbus', 'silver-foil', 'y', [14.6, 5.85, 0], 6.9, 2.25),
      cylinder('Kibo laboratory', 'white-paint', 'y', [14.6, -8.0, 0], 11.2, 2.2),
      box('Kibo exposed facility', 'bare-metal', [14.6, -17.0, 0.3], [5.0, 5.6, 1.0], { densityFactor: 0.3 }),
      cylinder('Tranquility', 'silver-foil', 'y', [0, -5.75, 0], 6.7, 2.15),
      cylinder('Quest', 'silver-foil', 'y', [0, 5.15, 0], 5.5, 2.0),
      cylinder('Nauka', 'white-paint', 'z', [-18.85, 0, 7.86], 13.1, 2.1),
      cylinder('Rassvet', 'white-paint', 'z', [-5.9, 0, 4.3], 6.0, 1.2),
      cylinder('Poisk', 'white-paint', 'z', [-18.85, 0, -3.3], 4.0, 1.3),
      box('Zvezda solar arrays', 'solar-cell', [-21.65, 0, 0], [2.84, 29.7, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY }),
      box('starboard radiators', 'radiator', [trussX - 14.3, 13.55, trussZ + 0.4], [23.3, 10.6, 0.08], { densityFactor: PANEL_DENSITY }),
      box('port radiators', 'radiator', [trussX - 14.3, -13.55, trussZ + 0.4], [23.3, 10.6, 0.08], { densityFactor: PANEL_DENSITY })
    ],
    joints: [arrays('starboard arrays', 1), arrays('port arrays', -1)]
  };
}
