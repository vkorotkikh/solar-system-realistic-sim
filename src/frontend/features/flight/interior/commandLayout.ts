import { innerRow } from './aisle';
import { landingStart, lowerRoom } from './commandRooms';

// The tactical plot is at X=16.85 in the hall drawings, on the ship's axis.
export const commandOffset = -16.85;
export const hallStart = -5.35, hallEnd = 39.05, hallHalfWidth = 15;
export const commandSpawnX = -23.32; // ship metres, facing +X on the lift B landing

// D16 extends the solid B landing into the hall. Only the clear 8.30 m
// between the landing edge and the transverse crossing is open grating.
export const bridgeStart = landingStart - 8.3;
export const bridgeLandingHalfWidth = 3;
export function commandEntryX(deck: number) {
  return commandSpawnX + (deck === 16 ? bridgeStart - hallStart : 0);
}

export function isCommandDeck(n: number): n is keyof typeof commandLevels {
  return n in commandLevels;
}

export const commandLevels = {
  14: {
    room: 'Intelligence gallery', plate: 'D14  INTEL',
    route: 'Turn left on the balcony to look down into the hall. Continue straight along the bridge for lift A.',
  },
  15: {
    room: 'Gunnery & GNC', plate: 'D15  GUNNERY / GNC',
    route: 'Turn right at the first crossing for GNC. Take the centre bridge and turn right at the next crossing for Gunnery, or continue to the far crossing and turn left for lift A.',
  },
  16: {
    room: 'CIC · Tactical plot', plate: 'D16  CIC',
    route: 'Cross the bridge to the CIC. Return through the same vestibule and take either side walkway to lift A.',
  },
} as const;

// Offset the upper approaches so the bridge below is open to the vault.
export function approachY(deck: number) {
  return deck === 14 ? -8.4 : deck === 15 ? 8.4 : 0;
}

// The receiving room fills the old spawn circle. Start in the clear aisle
// outside each medical sector, facing its doorway.
export function medicalEntry(sector: number) {
  if (sector === 0 || sector === 4) {
    const side = sector === 0 ? 1 : -1;
    return { x: side * (lowerRoom.rear + 1.05), y: 0, yaw: sector === 0 ? 0 : Math.PI };
  }
  const side = sector < 4 ? 1 : -1;
  return {
    x: side * (2 - sector % 4) * innerRow,
    y: side * (lowerRoom.halfWidth + innerRow) / 2,
    yaw: side * Math.PI / 2,
  };
}
