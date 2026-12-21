// Shipyard coordinates, before the final longitudinal scale. The exterior,
// cutaway and inspector cameras all use the same mounting locations.
export const collarZ = heavy => heavy ? 157 : 187;
export const bowTubes = [-16, -6.5, 6.5, 16];
export const forwardZ = 348;
export const raisedZ = 297;
export const ventralZ = 352;
// The shoulder loft and the equipment inside it share a local ring at 348.
export const shoulderOffset = raisedZ - 348;
