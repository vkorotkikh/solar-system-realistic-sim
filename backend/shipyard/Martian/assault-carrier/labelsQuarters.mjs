import { carrierDecks } from './deckTour.mjs';
import layout from './layout.json' with { type: 'json' };

const labels = {};
for (const { id, z, stationM: floor } of carrierDecks) {
  const watch = layout.watchDecks.includes(z);
  if (!watch && !layout.crewDecks.includes(z)) continue;

  // Both cabin types share a footprint. The upper harness moves up with the third bunk.
  const rooms = [
    [watch ? 'Triple cabins' : 'Twin cabins', -15.42, 11.07, floor + (watch ? 2.88 : 2.14),
      `The 24 cabins have ${watch ? 72 : 48} bunks with privacy curtains and four-point burn harnesses.`],
    ['Air and water', -1.93, 10.99, floor + 2.93, 'Each cabinet holds drinking water, two oxygen bottles and four CO₂ filters.'],
    ['Private washroom', 8.54, 12.73, floor + .16, 'Each 2 × 2 m washroom has a shower, basin and vacuum toilet.'],
    ['Laundry', 19.05, 5.72, floor + 2.8, 'Folding counters flank four sealed laundry drums on each side of the deck.'],
    ['Cabin passage', -12.7, -8.1, floor + .07, 'Benches with boot drawers face linen lockers across the passage between cabins.'],
    ['Cabin desk', 10.38, -13.31, floor + 1.01, 'A belted chair faces the desk and display beside the washroom.'],
  ];
  labels['plan/' + id] = [
    ...rooms,
    ['Pantry', -2.13, 4.844, floor + 1.5, 'Flasks clip under the hot and cold water taps beside the main lift.'],
  ];
  if (id === 'D17') {
    labels['plan/D17'].push(['Chariot 01', 0, -13.35, floor + .42, 'Three steps lead up to the boarding tube for Chariot 01.']);
  }
  if (id === 'D03') {
    labels['section/crew'] = [
      ...rooms,
      ['Port lift', -21.8, 1.26, floor + 3.04, 'The crew lift car is parked at D03 outside the port pressure wall.'],
      ['Main lift', 0, 1.96, floor + 3.27, 'Doors on both sides of the 4 × 4 m shaft open onto the cabin corridors.'],
      ['Freight lift', 23.91, 0, floor + 3.5, 'A three-metre doorway connects the starboard shaft to the cross passage.'],
    ];
  }
}

export default labels;
