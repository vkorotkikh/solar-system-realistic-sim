import layout from './layout.json' with { type:'json' };
import { hullScale } from './scale.mjs';

const baffle = (layout.tankAftM + layout.tankLengthM/2)*hullScale;
const cooling = baffle + layout.tankLengthM*hullScale/8;
const header = cooling - 1.9;
const floor = layout.lifeSupportDeck + layout.deckOffsetM;

export default {
  'plan/D08': [
    ['Air treatment', -8.68, 10.34, floor+3.57, 'The teal banks remove CO₂ and the plates behind them recover heat from cabin air.', 'section/filters'],
    ['Control booths', 4.14, 6.075, floor+2.158, 'Enter either glass booth from the blower aisle. The diagnostic panel faces the sampling bench.'],
    ['Sampling bench', -4.298, 2.742, floor+1.496, 'A blue pipe feeds the water analyzer beside four sample bottles in the port booth.'],
    ['Cross passage', -7.85, 0, floor, 'The passage joins both lifts. Five pressure doors lead to air treatment and five to water recovery.'],
    ['Fire stations', 1.85, 1.797, floor+1.5665, 'Each of the four posts at the crossing carries two fire extinguishers.'],
    ['Service aisle', 0, -7.51, floor, 'Turn here for either water recovery room or continue to the spill kit at the end of the aisle.'],
    ['Test supplies', 1.715, -5.515, floor+2.06, 'The cabinet with blue trim holds test strips, sample vials and gaskets in two sizes. Respirators hang in the next cabinet.'],
    ['Water recovery', 8.67, -10.34, floor+3.57, 'Six membrane tubes filter recovered water before it reaches the tanks and oxygen generators.'],
    ['Backup blowers', 11.49, 4.84, floor+2.56, 'Two fans on each side draw air through removable filters. D09 carries extra air and water for D08–D10.', 'plan/D09'],
    ['Greywater tanks', 5.87, -5.09, floor+2.34, 'The orange lines carry greywater from the horizontal tanks to the distillers.'],
    ['Heat exchanger', -4.21, -13.51, floor+2.695, 'The plate stacks behind the distillers recover heat from returning water.'],
    ['Oxygen generators', -14.04, -9.67, floor+3.21, 'The electrolyzers split filtered water into oxygen and hydrogen with separate outlets.'],
    ['Water pumps', -14.55, -5.06, floor+2.61, 'Pairs of pumps draw from the eight drinking water tanks along the wall.'],
    ['Switchboard', 18.96, -11.37, floor+3.41, 'The outboard cabinets house the circuit breakers for the pumps and fans.'],
  ],
  'section/filters': [
    ['Air heat exchanger', -10, 14.01, floor+2.365, 'Plates beneath the supply duct recover heat from returning air.'],
    ['Supply duct', 4.6, 13.74, floor+3.35, 'The teal duct carries treated air to the supply riser. Twelve decks also have local filters and reserves.'],
    ['Return blower', 3.78, 9.204, floor+1.66, 'The large fan draws cabin air from the low return duct.'],
    ['Dust filters', -5.39, 9.295, floor+1.68, 'Ten pleated cartridges beside each blower trap dust. The crew keeps replacements on D22.', 'plan/D22'],
    ['CO₂ scrubbers', 9.81, 9.5, floor+1.71, 'The two large vessels alternate as their molecular sieves capture CO₂.'],
    ['Trace filters', -14, 9.94, floor+1.35, 'Four slim cartridges on each side remove residual contaminants.'],
    ['Process panel', -4.14, 6.114, floor+1.61, 'In the port booth, the upper diagram traces cabin air through the filters. The lower diagram follows water to the oxygen cell.'],
    ['Emergency gas', 18.27, 4.056, floor+2.938, 'A common pipe connects each rack of eight cylinders to its own regulator.'],
    ['Bypass duct', 12.28, 5.79, floor+3.17, 'This teal duct connects the two backup blowers to the main air line.'],
  ],
  'section/air': [
    ['Outer plates', -11.02, 20.79, 152.55, 'A narrow gap separates the outer plates from the inner splinter deck.'],
    ['Bay bulkhead', 0, 18.35, 146.31, 'Transverse walls divide the ventilation space into eight bays.'],
    ['Supply damper', -4.6, 18.35, 153.56, 'The two inner dampers regulate the clean air supply.'],
    ['Return damper', 10.8, 18.35, 153.56, 'The outer ducts return cabin air to the D08 filters.'],
    ['Heat exchangers', -12.33, 18.36, 152.8, 'Each octagonal housing holds an exchanger behind the damper.'],
    ['Deck risers', 5.22, 15.72, 151.4, 'Paired rectangular risers connect the ducts to the occupied decks.'],
    ['Water main', -7.217, 15.175, 153.335, 'The port and starboard mains each connect two reserve banks to the treatment plant on D08.', 'section/water'],
  ],
  'section/cooling': [
    ['CO₂ tank', -14.24, -18.6, baffle, 'The curved baffle sits inside the port propellant tank just above the cooling bank.', 'section/tanks'],
    ['Supply header', -9.6, -21.09, header+.23, 'The orange pipe distributes coolant to three exchangers in this bank.'],
    ['Circulation pump', -1.22, -22.26, header+.62, 'Each of the eight banks has its own pump. The two aft pumps face the service aisle.'],
    ['Service aisle', 1.07, -22.26, header, 'A 2.14 m passage separates the port and starboard banks under the CO₂ tanks.'],
    ['Plate exchangers', 12.2, -22.62, cooling+.205, 'Each bank holds three removable plate stacks for a total of 24 across the ship.'],
    // Sight the return through the gap between the two outer plate stacks.
    ['Coolant return', 15.85, -23.43, header+.23, 'The blue return pipe connects the exchangers to the outer keel line.'],
    ['Keel lines', -26.5, -22.26, header+.455, 'The pipes link these banks to two pairs beside the boarding halls and one pair by the forward stores.'],
  ],
};
