import layout from './layout.json' with { type: 'json' };

// One stop per active Chariot, in berth order from stern to bow.
// Floors share the carrier slab datum. The parked ramp meets dockY.
export const marineHallDecks = [layout.watchDecks[1], layout.troopDecks[0], layout.bridgeDeck];

// Clear dimensions in deck metres. The pressure wall carries the inboard
// gate. The wider apron passes through the keel to the ramp gasket.
export const marineHall = {
  half:17.8, innerY:-14.89, outerY:-25, gateHalf:1.8, gateHead:3.1, gateJamb:.22,
  apronHalf:7.8, dockY:-29.15, dockHalf:2.25, dockHead:2.61, wall:.2,
  slab:.24, apronTop:3.76,
};
