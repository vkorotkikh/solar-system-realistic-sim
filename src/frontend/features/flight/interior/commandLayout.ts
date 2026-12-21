// The command hall drawings measure X from the lobby approach. Translate the
// whole 30.8 m square to the centre of the 44 m pressure vessel in ship axes.
export const commandOffset = -8.7;

export function isCommandDeck(n: number): n is keyof typeof commandLevels {
  return n in commandLevels;
}

// Sector A opens into one shared hall. The shorter codes fit the hatch plates.
export const commandLevels = {
  14: {
    room: 'Intelligence gallery', plate: '14A  INTEL',
    route: 'From sector A, follow the bridge to the balcony. Turn left to look down into the hall.',
  },
  15: {
    room: 'Gunnery & GNC', plate: '15A  GUNNERY / GNC',
    route: 'From sector A, turn right at the first crossing for Gunnery or the second for Guidance, Navigation and Control (GNC).',
  },
  16: {
    room: 'CIC · Tactical plot', plate: '16A  CIC',
    route: 'From sector A, walk straight into the CIC or follow either catwalk to the rear hatch.',
  },
} as const;

// In the shared lift lobby, keep the selected destination until the crew
// passes through a doorway. Right and left banks face opposite directions.
export function commandSector(worldX: number, y: number, selected: number) {
  const x = worldX - commandOffset;
  if (x >= 6.34) return Math.abs(y) < 11.65 ? 0 : y > 0 ? 1 : 7;
  if (x <= 2.25) return Math.max(2, Math.min(6, 4 - Math.round(y / 6.1)));
  return selected;
}

// Keep the centre of the hall open from the bridge to the vault.
export function approachY(deck: number) {
  return deck === 14 ? -8.4 : deck === 15 ? 8.4 : 0;
}
