export const lengthM = 455;
// Stations use the original 463-unit loft. Shorten only the longitudinal
// axis so tank offsets, drive radii and the z=0 nozzle plane stay fixed.
export const axialScale = lengthM / 463;

// Shipyard coordinates, before the final longitudinal scale. The exterior,
// cutaway and inspector cameras all use the same mounting locations.
export const collarZ = heavy => heavy ? 157 : 187;
export const bowTubes = [-16, -6.5, 6.5, 16];
export const forwardZ = 348 + 6 / axialScale;
export const raisedZ = 297 - 6 / axialScale;
export const raisedY = 46;
export const plateauHalf = 18 + 5 / axialScale;
export const ventralZ = 352;

// The four forward-facing sockets on each wing and their buried magazines.
export const bay = { aft: 198, throat: 276, rim: 283, columns: [37.25, 43.25], row: 2.75 };
