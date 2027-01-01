import layout from './layout.json' with { type:'json' };

const floor = layout.lifeSupportDeck + layout.deckOffsetM;

export default {
  'plan/D08': [
    ['Air treatment', -8.68, 10.34, floor+3.57, 'The teal banks remove CO₂ and the plates behind them recover heat from cabin air.', 'section/filters'],
    ['Sampling bench', -4.3, 2.74, floor+1.5, 'A blue pipe feeds the water analyzer beside the sample bottles.'],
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
    ['Supply duct', 4.6, 13.74, floor+3.35, 'The high teal duct carries treated air back to the supply riser.'],
    ['Return blower', 3.78, 9.23, floor+1.66, 'The large fan draws cabin air from the low return duct.'],
    ['Dust filters', -5.39, 9.29, floor+1.57, 'Ten pleated cartridges beside each blower trap dust. The crew keeps replacements on D22.', 'plan/D22'],
    ['CO₂ scrubbers', 9.81, 9.5, floor+1.71, 'The two large vessels alternate as their molecular sieves capture CO₂.'],
    ['Trace filters', -14, 9.94, floor+1.35, 'Four slim cartridges on each side remove residual contaminants.'],
    ['Process panel', -4.14, 6.11, floor+1.61, 'The upper diagram shows the air circuit and the lower one shows water recovery.'],
    ['Emergency gas', 17.76, 5.18, floor+2.99, 'Each rack of eight cylinders has its own regulator.'],
    ['Bypass duct', 12.28, 5.79, floor+3.17, 'This teal duct connects the two backup blowers to the main air line.'],
  ],
  'section/air': [
    ['Outer plates', -11.02, 20.79, 152.55, 'A narrow gap separates the outer plates from the inner splinter deck.'],
    ['Bay bulkhead', 0, 18.35, 146.31, 'Transverse walls divide the ventilation space into eight bays.'],
    ['Supply damper', -4.6, 18.35, 153.56, 'The two inner dampers regulate the clean air supply.'],
    ['Return damper', 10.8, 18.35, 153.56, 'The outer ducts return cabin air to the D08 filters.'],
    ['Heat exchangers', -12.33, 18.36, 152.8, 'Each octagonal housing holds an exchanger behind the damper.'],
    ['Deck risers', 5.22, 15.72, 151.4, 'Paired rectangular risers connect the ducts to the occupied decks.'],
    ['Water main', -7.22, 15.18, 153.41, 'The blue pipe beside each return riser carries drinking water from D08.'],
  ],
  'section/cooling': [
    ['CO₂ tank', -14.24, -18.6, 95.4, 'The curved baffle sits inside the port propellant tank just above the cooling bank.', 'section/tanks'],
    ['Supply header', -9.6, -21.09, 97.705, 'The orange pipe distributes coolant to three exchangers in this bank.'],
    ['Circulation pump', -1.22, -22.26, 98.095, 'Each of the eight banks has its own pump. The two aft pumps face the service aisle.'],
    ['Service aisle', 0, -22.26, 98.23, 'A 2.14 m passage separates the port and starboard banks under the CO₂ tanks.'],
    ['Plate exchangers', 12.2, -22.62, 99.49, 'Each bank holds three removable plate stacks for a total of 24 across the ship.'],
    ['Coolant return', 24.7, -23.43, 97.705, 'The blue return pipe connects the exchangers to the outer keel line.'],
    ['Keel lines', -26.5, -22.26, 97.93, 'The pipes link these banks to two pairs beside the transfer chambers and one pair by the forward stores.'],
  ],
};
