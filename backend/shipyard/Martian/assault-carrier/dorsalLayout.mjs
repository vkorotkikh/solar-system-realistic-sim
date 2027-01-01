// Deck metres. Each pair of rooms shares one penetration through the
// splinter deck and armor, with a pressure floor separating the levels.
export const dorsalRoom = { hatch:1.5, wallY:14.57, shoulder:26.25, half:3.36, end:32.3, wall:.24 };
export const dorsalPairs = [[90,94], [106,110]];
export const dorsalLevels = dorsalPairs.flat();
export const hasDorsal = z => dorsalLevels.includes(z);

export const dorsalOpenings = dorsalPairs.map(([first,last]) => ({
  halfWidth:dorsalRoom.hatch+dorsalRoom.wall,
  aft:first-dorsalRoom.wall, fore:last+4,
}));
