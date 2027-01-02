import { carrierDecks, commandDeck } from './deckTour.mjs';
import { avionicsPanels, flightOrigin, flightSeats } from './operations.mjs';
import { capsuleScreens, capsuleSeats } from './capsuleConsoles.mjs';
import { hallPlans } from './labelsSpine.mjs';
import { watchPlatform } from './watchFloor.mjs';

const avionics = carrierDecks[0].stationM;
const { receiver, tracking, diagnostics } = avionicsPanels;
const bridge = commandDeck.stationM;

// The gallery hides the operations and drive seats directly below it.
// The port shoulder also obscures its desk in section, so mark both wing seats.
function consoleLabel(role, title, description) {
  const wing = capsuleSeats.find(s => s.role === role && s.yaw);
  if (wing) return [title,wing.x+.04*Math.sign(wing.x),wing.y-.11,bridge+wing.z+.89,description];
  const { x,y,z } = capsuleScreens.find(s => s.role === role && s.kind !== 'main');
  return [title,x,y,bridge+z,description];
}

const plot = consoleLabel('plot','Command table','The central plot shows the ship’s path relative to Mars.');

function flightDesk(index, title, description) {
  const { x,y } = flightSeats[index];
  return [title,x,y+.985,bridge+1.042,description];
}

export default {
  'plan/D01': [
    ['Receivers',-receiver.x+1.6,receiver.y+.82,avionics+2.74,'These racks filter signals from the bow sensors.'],
    ['Tracking computers',tracking.x-1.6,tracking.y-.82,avionics+2.74,'Processors combine successive returns into contact positions and velocities for the CIC.'],
    ['Diagnostics',diagnostics.x,diagnostics.y-.24,avionics+1.04,'Each bank has a test bench below its diagnostic display.'],
    ['Spare modules',-2.6,receiver.y,avionics+1.06,'Drawers beneath the worktops hold replacement modules for the receiver and tracking racks.'],
    ['Power converters',-diagnostics.x-1.3,tracking.y-.82,avionics+2.74,'The outer cabinets house converters and their disconnect switches.'],
    ['Heat exchangers',-diagnostics.x-1.65,10.84,avionics+3.97,'The two banks have separate cooling loops with removable heat exchangers.'],
    ['Cable tray',-receiver.x,1.5,avionics+3.882,'The overhead tray links the receiver and tracking racks across the aisle.'],
    ['Feedthroughs',diagnostics.x,-10.84,avionics+6.664,'These housings carry the feeds through the pressure boundary.'],
  ],
  'plan/D09': [
    [...plot,'section/bridge'],
    [...flightDesk(0,'Flight control','The pilot, navigator and flight director sit just across the port passage from the CIC.'),'section/flight'],
    ['Communications',10.4,9.72,bridge+2.95,'The radio desk displays the call sign, clock and flight status.'],
    ['Damage control',17.12,6.4,bridge+2.95,'The response team checks hull damage and deck pressure here.'],
    ['Data racks',14.1,1.1,bridge+3.35,'The racks switch communications between local stations and the ship’s network.'],
    ['Local air',12.8,-11.5,bridge+3.2,'Three compressed air vessels, blowers and replaceable filters back up the air supply on D08–D10.'],
    ['Local water',-12.8,-11.5,bridge+3.2,'Three local tanks supply D08–D10. Their feed crosses above the boarding passage from the starboard main beside W03.','section/water3'],
    ['Watch lockers',-.964,1.83,bridge+2.829,'The watch keeps charged handsets and emergency kits opposite the route to Chariot 03.'],
    ['Boarding passage',-2.18,-10,bridge+3.6,'The passage between the reserve rooms connects the command deck to the Marine hall.'],
    ...hallPlans.D09,
  ],
  'section/bridge': [
    consoleLabel('helm','Watch pilot','The pilot monitors attitude from the gallery above operations.'),
    consoleLabel('nav','Navigator','The navigator tracks the orbit from the seat above drive control.'),
    consoleLabel('bay','Drop control','The port console tracks all three Chariots and their berths.'),
    consoleLabel('systems','Steering jets','The starboard console shows jet power, CO₂ use and turn rates.'),
    plot,
    ['Watch stairs',0,(watchPlatform.start+watchPlatform.top)/2,bridge+watchPlatform.height/2,
      'Twelve steps lead to the watch gallery 2.65 m above the main floor.'],
    ['Flight passage',-5.14,6.2,bridge+2.986,'The port hatch leads straight to flight control.'],
    ['Starboard passage',4.9,6.2,bridge+2.986,'Turn here for the passage between the two lifts.'],
  ],
  'section/flight': [
    flightDesk(0,'Pilot','The pilot’s stick and split throttle sit on the armrests.'),
    flightDesk(1,'Flight navigator','The navigator follows the orbit on the right console.'),
    flightDesk(2,'Flight director','The director compares commanded and delivered acceleration.'),
    ['Navigation chart',flightOrigin.x,flightOrigin.y+13.257,bridge+3.65,'All three stations face this shared orbital display.'],
    ['CIC passage',-5.14,6.2,bridge+2.986,'This short enclosed passage links the two command rooms.'],
    ['Exit hatch',-9.23,-.735,bridge+3.84,'The hatch behind the navigator opens onto the route to the port lift.'],
    ['Armored CIC',-2.95,9,bridge+5.33,'The command capsule houses the watch gallery above four operations consoles.'],
  ],
};
