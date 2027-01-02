import layout from './layout.json' with { type: 'json' };

const [repair, filters, power, pumps, recovery] = layout.aftDecks.map(({ z }) => z + layout.deckOffsetM);

function passage(floor) {
  return [
    ['Emergency gear', 10, 2.5, floor + 2.5, 'Each red cabinet holds a first aid kit and two fire extinguishers.'],
    ['Grab rails', -10, 2.49, floor + 1.134, 'The rails opposite the cabinets give crew a handhold on the way to either lift.'],
  ];
}

export default {
  'plan/D21': [
    ['Patch plates', -3.72, 8.9, repair + 2.38, 'Six stacks hold seven hull patches each. The forward repair depot holds a second supply.', 'section/repairs'],
    ['Retaining straps', 3.72, 9.51, repair + 2.44, 'Two orange straps secure each stack of plates during maneuvers.'],
    ['Shoring jacks', -3.1, -8.9, repair + 2.6, 'Two racks hold ten telescoping jacks apiece for bracing damaged compartments.'],
    ['Bearing pads', 4.32, -10.2, repair + 2.6, 'The square pads spread the load where a jack presses against a bulkhead.'],
    ['Repair clamps', 2.1, -2.04, repair + 1.444, 'Screw clamps hold a hull patch steady on each workbench.'],
    ...passage(repair),
  ],
  'plan/D22': [
    ['Water cartridges', -3.1, 8.1, filters + 2.61, 'The freight lift carries replacement cartridges up to water recovery on D08.', 'plan/D08'],
    ['Cartridge clamps', 3.1, 6.6, filters + 2.61, 'The clamps keep the cartridges upright in their racks.'],
    ['Air filters', 3.7, -8.9, filters + 2.6, 'These pleated filters replace the dust filters beside the D08 blowers.', 'section/filters'],
    ['Filter seals', 2.1, -2.12, filters + 1.2, 'Orange straps secure stacks of replacement seals on the workbenches.'],
    ...passage(filters),
  ],
  'plan/D23': [
    ['Transfer breakers', -3.5, 8.9, power + 2.58, 'The breakers let the crew switch ship loads between the two reactor feeds.'],
    ['Hull feeds', 3.65, 12.9, power + 2.16, 'Two cables pass through the dorsal wall to the port and starboard power lines.', 'section/power'],
    ['Feeder disconnects', 3.5, -8.9, power + 2.58, 'The crew can isolate individual circuits here for repairs.'],
    ['Lockout kit', 2.34, -2.24, power + 1.34, 'Crews collect padlocks and tags here to keep circuits isolated during repairs.'],
    ...passage(power),
  ],
  'plan/D24': [
    ['Pump test stand', -3.65, 8.9, pumps + 2.1, 'The crew tests rebuilt pumps here before sending them back to engineering.', 'plan/D20'],
    ['Isolation valve', 4.65, 8.9, pumps + 2.35, 'A handwheel closes the test line so the crew can remove a pump.'],
    ['Spare impellers', 3.65, -8.9, pumps + 1.75, 'Racks across the passage hold replacement impellers for the pump shop.'],
    ['Pump bearings', 2.1, -2.12, pumps + 1.168, 'The workbenches hold replacement bearings for pump rebuilds.'],
    ...passage(pumps),
  ],
  'plan/D25': [
    ['Sealed returns', -3.7, 8.9, recovery + 2.65, 'Closed bins keep used equipment separate from clean stores.'],
    ['Washdown drain', -3.5, -8.9, recovery + 1, 'The sinks collect wash water as crews rinse returned tools.'],
    ['Spray head', 3.9, -8.9, recovery + 2.26, 'Each decontamination sink has its own sprayer.'],
    ['Cleaning supplies', 2.34, -2.12, recovery + 1.362, 'The crew keeps cleaning bottles on the benches between the returns bins and sinks.'],
    ...passage(recovery),
  ],
};
