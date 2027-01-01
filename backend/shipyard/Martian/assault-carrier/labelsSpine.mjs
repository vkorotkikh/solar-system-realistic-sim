import { dorsalRun } from './dorsalPlant.mjs';
import { hullScale } from './scale.mjs';

const runX = dorsalRun.x*hullScale;

export default {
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
    ['Boarding tube', 24.447, -4.977, 145.966, 'A narrow sleeve links the pressure hull to the tapered end of the pod lock.'],
    ['Filter stores', -26.269, -9.536, 145.211, 'Two banks of spare filter cassettes sit below each boarding tube.'],
  ],
  'section/ready': [
    ['D13 hatch', 0, -14.31, 144, 'The double doors separate Marine prep from the boarding tube to Chariot 02.'],
    ['Suit lockers', -16.58, -17.93, 143.81, 'Each room has six lockers with a pressure suit, helmet and breathing bottle.'],
    ['Suit checks', 8.67, -19.26, 143.57, 'Two test frames in each room have boot tracks and shoulder couplers.'],
    ['Supply hatch', -4.12, -19.86, 141.73, 'A hoist brings sealed cases from the racks below through this flush hatch.'],
    ['Boarding tube', 0, -19.6, 143.6, 'The tube runs between the two ready rooms to the docking collar.'],
    ['Side hatches', 2.14, -22, 143.4, 'Short stairs lead from each room to a pair of doors beside the tube.'],
    ['Boarding lane', -11, -22, 141.74, 'The arrows point from the lockers toward the transfer stairs.'],
    ['Berth armor', 10, -25.065, 144, 'Four outer plates shield each ready room on the side facing the Chariot.'],
    ['Docking collar', 2, -26.34, 143.8, 'The flared collar joins the boarding tube to Chariot 02.'],
  ],
};
