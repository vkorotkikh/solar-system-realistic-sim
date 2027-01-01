import { cabinLayout } from './embarkedCabin.mjs';
import { carrierDecks } from './deckTour.mjs';
import { marineHall as hall, marineHallDecks } from './marineHallLayout.mjs';
import { dorsalRun } from './dorsalPlant.mjs';
import { hullScale } from './scale.mjs';

const runX = dorsalRun.x*hullScale;

// The halls share the carrier floor, including the full width of each
// pressure threshold. The close-up cuts are 1.5 m above that floor.
const stations = [
  ['Stretcher drills', -9.6, -23.34, 1.0795, 'Teams practice loading stretchers to port and securing cargo to starboard.'],
  ['Goliath service', 9.85, -22.661, .4465, 'Boot stops hold the suit steady while two hinged arms lift the power pack.'],
  ['Rappel walls', -9.162, -24.303, 1.124, 'Four belay lines hang from the high ceiling beside the climbing walls.'],
];
const sections = {};
export const hallPlans = {};
for (const [i,z] of marineHallDecks.entries()) {
  const { id, stationM:floor } = carrierDecks.find(deck => deck.z === z);
  const boat = 'Chariot 0'+(i+1);
  const route = ['section/ready1', 'section/ready', 'section/ready3'][i];
  const [name,x,y,height,note] = stations[i];
  const station = [name, x, y, floor+height, note];
  const lane = [1.45, -21.4, floor+.009, 'Follow the chevrons straight across the hall from '+id+' to the level ramp of '+boat+'.'];
  hallPlans[id] = [station, [boat, ...lane, route]];
  const boarding = 'section/board'+(i+1);
  const {dockY,hingeY,rampDoorY,aftDoorY,aisleY} = cabinLayout;
  sections[boarding] = [
    [id+' threshold',0,hall.innerY,floor+.01,'The pressure door separates the boarding hall from the main deck.', 'plan/'+id],
    ['Embarkation hall', ...lane,route],
    ['Level ramp',0,(dockY+hingeY)/2,floor+.024,'The ramp rests on the apron while the craft is docked.'],
    ['Airlock',0,(aftDoorY+rampDoorY)/2,floor+.01,'Two pressure doors stand 3.5 m apart. Both close for launch.'],
    [boat+' cabin',0,aisleY,floor+.01,'Twelve folding seats and four suit clamps line the aisle. The ladder at the back leads to the pilots.', 'boat'],
  ];
  sections[route] = [
    [id+' hatch', hall.gateHalf+hall.gateJamb/2, -14.568, floor+1.48, 'A 3.6 m opening connects the pressure deck to the Marine hall.', 'plan/'+id],
    ['Suit lockers', -16.58, -17.925, floor+.63, 'Six lockers on each side hold pressure suits, helmets and breathing bottles.'],
    ['Suit checks', 9.82, -15.98, floor+1.09, 'Boot tracks line up each suit with the shoulder couplers on one of four test frames.'],
    ['Supply hatch', -4.12, -19.86, floor+.004, 'Hoists lift sealed cases from two tiers of racks to the flush hatches on either side of the lane.'],
    ['Boarding lane', ...lane],
    station,
    ['Berth armor', 14.06, -24.654, floor+1, 'Reinforced plates shield the two wings of the hall on either side of the ramp.'],
    ['Ready benches', -4.87, -28.296, floor+.489, 'Two rows of six folding seats let the squad strap in beside the ramp.'],
    [boat+' ramp', 2.44, hall.dockY+.526, floor+1.204, 'The ramp meets the end of the hall at deck level and leads through the airlock into the Marine cabin.', boarding],
  ];
}

export default {
  ...sections,
  'section/spine': [
    ['Magazine taps', -runX, 27.494, 187.872, 'Short branches connect both magazines to the port and starboard cable runs.'],
    ['Hoist rails', 1.1, 32.609, 187.8, 'Twin rails lead to the armored hoist above the bow launchers.'],
    ['Light rounds', -2.233, 31.415, 186.075, 'Each light round measures 3.45 m long and 0.74 m across.'],
    ['Reload racks', 2.44, 28.643, 185.116, 'Each bay holds six rounds in two stacks, with 30 rounds aft of the hoist and 18 forward.'],
    ['Transfer lane', 1.131, 28.948, 185.076, 'Rounds slide sideways off the shelves into the clear lane between the orange posts.'],
    ['Dorsal truss', -4.656, 29.159, 179.683, 'Diagonal braces tie the base of the spine to the roof armor.'],
    ['Cable covers', runX, (dorsalRun.y+dorsalRun.height/2)*hullScale, 188, 'Removable orange covers protect the two cable runs on the hull liner.', 'section/cables'],
  ],
  'section/flanks': [
    ['Hull girders', 37.007, -8.709, 146.856, 'Diagonal braces transfer loads from the pressure hull saddles to the outer armor and keel.'],
    ['Cable trays', -22.28, 10.617, 144.333, 'Two tiers of cables sit behind the sloping armor liners.'],
    ['Service pipes', 28.371, 5.849, 134.988, 'The paired feed and return lines run outside the Marine quarters.'],
    ['Inspection passage', -25.1, 1.68, 141.23, 'A 1.9 m passage runs between the lift casing and the pod locks on each side.'],
    ['Port lift', -23.055, 1.505, 146, 'The port shaft has a 2 m doorway on every deck.'],
    ['Main lift', 0, 0, 145.2, 'The orange car sits one deck below these quarters at D13 Marine prep.'],
    ['Freight lift', 23.145, -2.135, 146, 'The starboard shaft has 3 m doors for pallets from D19 stores.'],
    ['Mosquito lock', -33.432, -1.857, 143.051, 'The broad end of each angled lock meets a breaching pod on the hull.'],
    ['Pod sleeve', 24.447, -4.977, 145.966, 'A narrow sleeve links the pressure hull to the tapered end of the pod lock.'],
    ['Filter stores', -26.269, -9.536, 145.211, 'Two banks of spare filter cassettes sit below each Mosquito sleeve.'],
  ],
};
