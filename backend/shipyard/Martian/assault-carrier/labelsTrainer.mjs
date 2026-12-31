import { bay } from './boardingBay.mjs';
import { aftDoor, landingRamp as ramp, rampDoor } from './dropshipHull.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const pit = layout.deckOffsetM + bay.station;
const entry = pit + bay.pitch;
const berth = layout.dropshipStations[2] * hullScale;

export default {
  trainer: [
    ['Gangway', 16, bay.offsetY, entry, 'The drill starts on this walkway at the level of D07.'],
    ['Mosquito 01', 6.84, bay.offsetY + 2.09, entry + 1.25, 'The retired boarding pod has four folding seats on each side.'],
    ['Breach plate', 3.15, bay.offsetY, entry + 1.68, 'The pod meets a replaceable red plate in the target hull.'],
    ['Hull watch', -5.7, bay.offsetY, entry + 1.56, 'The first target deck splits the squad around a central partition.'],
    ['Target lift', -19.2, bay.offsetY + 2.21, entry + 2.08, 'The numbered shaft links all three floors of the mock ship.'],
    ['Sickbay', -11.85, bay.offsetY + 4.76, entry + 5.78, 'Red crosses mark the second exercise floor alongside D06.'],
    ['Command', -4.21, bay.offsetY, entry + 9.15, 'The command table on the final target deck sits level with D05.'],
    ['Pod hoist', 8.75, bay.offsetY + 1.34, entry + 10.05, 'The overhead hoist lifts the pod off its two saddles.'],
    ['Service pit', -12.12, bay.offsetY + 3.67, pit + 1.74, 'Diagonal braces support the mock hull above the pit at D08.'],
  ],
  'trainer/hull': [
    ['Hull patches', 8.8*hullScale, -13.3*hullScale, 144.36*hullScale, 'Twelve skids of repair plates sit forward of the trainer on two levels.'],
    ['Keel frame', -12.45*hullScale, bay.offsetY, 138*hullScale, 'This crossbeam clears the roof of the four-storey training bay.'],
    ['Boarding trainer', -10, bay.offsetY, entry + 5.5, 'The three mock decks occupy the ventral bay beside D07 through D05.'],
    ['D07 side lock', 23.68, -17.5, entry + 1.4, 'The passage turns back toward the infirmary and ends at a sealed hatch.'],
    ['Service pit', 4.77, bay.offsetY + 2.95, pit + 1.31, 'The space beneath the pod and gangway aligns with D08 life support.'],
    ['Chariot 03 tube', 0, bay.offsetY, berth + 1.27, 'The sloping boarding sleeve leads from D09 toward the forward dropship.'],
    ['Ready rooms', -8.43, -19.48, berth + .18, 'Two six-person rooms flank the tube with suit checks and kit lockers.'],
    ['Reserve stores', 9.89, -17.24, berth - 5.6, 'Two tiers of sealed cases feed the hoists under the ready rooms.'],
    ['Charging skids', -8.73, -18.01, layout.dropshipStations[1]*hullScale + 3.99, 'The cylinders and cabinets service the locks between Chariots 02 and 03.'],
  ],
  boat: [
    ['Pressure hatch', 0, .16, 4.24, 'Two leaves drop clear of the seal and slide under the flight deck.'],
    ['Flight deck', 0, 1.55, 7.375, 'Two pilots sit side by side above the Marine cabin.'],
    ['Armor clamps', 0, -.36, 13.67, 'Four racks secure Goliath suits in pairs beside the aisle.'],
    ['Airlock', 0, -1.27, (aftDoor+rampDoor)/2, 'The pressure doors stand 3.5 m apart with a clear width of 2.94 m.'],
    ['Ladder', 0, -2.299, 3.942, 'Nine rungs lead from the cabin floor to the cockpit hatch.'],
    ['Mission stowage', 0, -1.275, 4.06, 'Six cases beside the ladder hold supplies including ammunition and medical gear.'],
    ['Folding seats', 0, -1.85, 8.38, 'Each of the twelve seats has a strapped kit pack underneath.'],
    ['Forward ramp', 0, ramp.y-ramp.drop/2, ramp.z+ramp.run/2, 'The extended ramp reaches 4.25 m forward from the airlock sill.'],
  ],
};
