import { banks, bankLitres } from './freshwater.mjs';

const capacity = (Math.round(bankLitres / 1000) * 1000).toLocaleString('en-US');

// Each transverse cut looks aft through the center of a mirrored bank.
export default Object.fromEntries(banks.map(({side, stationM}, i) => [
  'section/water' + (i + 1), [
    ['Freshwater bank ' + (i + 1), side*7.63, 31.12, stationM-.995,
      `Four teal cylinders at ${stationM} m hold about ${capacity} L of drinking water.`],
    ['Tank cradle', side*9.2, 32.78, stationM-.15, 'The frame holds the four cylinders against the side of the spine, clear of the two covered cable runs.'],
    ['Steel bands', side*10.93, 32.26, stationM-.06, 'Three steel bands secure each 9 m barrel to the cradle.'],
    ['Cylinder valves', side*10.77, 29.53, stationM-.036, 'The paired valves isolate the cylinder branches from the shared pipe.'],
    ['Pressure gauge', side*9.2, 29.53, stationM-.009, 'The central dial shows pressure in the shared manifold.'],
    ['Tank baffle', side*11.71, 27.82, stationM-.75, 'The turquoise ring inside each tank limits sloshing during maneuvers.'],
    ['Water manifold', side*9.2, 27.86, stationM-.3, 'The teal pipe collects drinking water from all four cylinders.'],
    ['Bank shutoff', side*7.743, 25.112, stationM-.023,
      `The motorized valve isolates the whole bank from the ${side < 0 ? 'port' : 'starboard'} drinking water main.`],
  ],
]));
