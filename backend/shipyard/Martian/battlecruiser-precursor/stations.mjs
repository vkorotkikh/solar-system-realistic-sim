export const lengthM = 455;
// Stations use the original 463-unit loft. Shorten only the longitudinal
// axis so tank offsets, drive radii and the z=0 nozzle plane stay fixed.
export const axialScale = lengthM / 463;

// Shipyard coordinates, before the final longitudinal scale. The exterior,
// cutaway and inspector cameras all use the same mounting locations.
export const collarZ = heavy => heavy ? 157 : 187;
// Acheron launches torpedoes from two packs of four tubes.
export const bowTubes = { columns: [-14.25, -8.25, 8.25, 14.25], rows: [-2.95, 2.95] };
export const forwardZ = 348 + 6 / axialScale;
export const raisedZ = 297 - 6 / axialScale;
export const raisedY = 46;
export const plateauHalf = 18 + 5 / axialScale;
export const ventralZ = 352;
export const ventralY = -32;

// Racks of spare torpedoes buried in each of Acheron's wings.
export const bay = { aft: 198, fore: 283, columns: [37.25, 43.25], row: 2.75 };

// Acheron's third pair of engines sits outboard, between the other two.
export const flankDriveX = 58;

// The armored front of Pavonis's wings, from the bulkhead to the nose. Two
// launch bays open through the upper face. The store fills the rest: missiles
// lie along the ship, four deep, in three banks.
export const launch = {
  aft: 233, brow: 294, nose: 307.7, floor: 6.2, bays: [[31.6, 43.2], [46.2, 57.8]], z: [240, 262],
  store: { rows: [-10.8, -7.7, -4.6, -1.5], x0: 31.8, pitch: 3.6, banks: [[242, 8], [257, 8], [272, 5]] },
};

// Pavonis's two turrets stand over and under the command decks.
export const smallTurrets = { y: 29.1, z: 304, scale: .6 };

// Pavonis's wing frame keeps its full width aft to the engine collars, then
// turns in beside them. Outline of the outer edge as [station, half width].
export const wingEdge = [[118, 60], [126, 70], [274, 70], [308, 34.5]];

// Right behind the armored front, a closed transfer hull crosses each wing from
// the keel to a docking collar on the beam. Bulk cargo moves through it.
export const dock = { aft: 210.4, fore: 232.6, inner: 28.4, wall: 70, lip: 76, half: 12.4, tunnel: 7 };

// The keel's cargo locks. Pavonis's open into the transfer hulls.
export const lockZ = heavy => heavy ? 209.6 : (dock.aft + dock.fore)/2;
export const lockY = heavy => heavy ? 10.9 : 7.4;
