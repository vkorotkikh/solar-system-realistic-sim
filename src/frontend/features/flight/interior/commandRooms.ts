// Outside dimensions in hall metres. The heavy armour surrounds the shared hall.
export const roomLength = 9.9, roomHalfWidth = 4.6, roomSkin = .035;
export const roomFront = 11.9, roomRear = roomFront + roomLength;
export const podOffset = 5.95;

// The upper rooms share the hall width, with separate forward crossings.
export const pods = [
  { name: 'GUNNERY', front: 20.3, back: 20.3 + roomLength, y: -podOffset },
  { name: 'GNC', front: 17.9, back: 17.9 + roomLength, y: podOffset },
] as const;

export const vestibuleFront = 9.5, landingStart = 7.1, returnStart = 36.65;

// D17 uses ship coordinates. The twin hatches face the opening below the bridge.
export const lowerRoom = {
  front: -4.95, rear: 4.95, halfWidth: 2.5, skin: .1, ceiling: 2.84,
  doorY: 1.42, doorWidth: 1.6, doorHeight: 2.18, wellStart: -12.6,
} as const;
