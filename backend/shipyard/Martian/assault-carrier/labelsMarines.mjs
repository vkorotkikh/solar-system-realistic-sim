import { carrierDecks, commandDeck } from './deckTour.mjs';
import { dorsalRun } from './dorsalPlant.mjs';
import { hallPlans } from './labelsSpine.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';

const [gym, upper, lower, recon] = carrierDecks.slice(9, 13).map(deck => deck.stationM);
const middleBoat = layout.dropshipStations[1] * hullScale;
const rescuePacks = floor => ['Rescue packs', -2.43, 2.61, floor + 2.78, 'Straps secure the rescue packs at the end of the squad lockers beside the cross passage.'];

function quarters(floor) {
  return [
    ['Marine cabins', -12.57, 13.65, floor + 2.14, 'Each squad shares three cabins with four bunks apiece.'],
    ['Air and water', 1.75, 11, floor + 3.47, 'Each cabinet has drinking water, two oxygen bottles and four CO₂ filters.'],
    ['Squad tables', -6.92, 5.97, floor + 1, 'Heel bars brace six Marines at each table in free fall.'],
    ['Equipment lockers', 13.54, 2.68, floor + 2.78, 'Two banks of four lockers flank each squad workbench.'],
    rescuePacks(floor),
    ['Washrooms', -18.11, -10.9, floor + .16, 'A shower, basin and vacuum toilet share each 2 × 2 m washroom.'],
    ['Squad workbench', -9.54, -2.96, floor + 1, 'Six strapped cases sit below the three roster panels.'],
    ['Burn harnesses', 10.24, -13.65, floor + 2.14, 'Four straps meet at the orange release buckle on each bunk.'],
  ];
}

const armor = ['Goliath shop', 9.09, 7.99, recon + 3.36, 'Two facing rows hold six Goliath suits each for Force Recon.'];
const kits = ['Pressure kits', -9.9, -6.35, recon + .48, 'Each lane has six lockers with pressure suits, helmets and air bottles.'];
const bench = ['Seal test bench', 10.7, -2.348, recon + 2.264, 'The starboard rig checks helmet seals. Rams at the port bench test the grip of magnetic boots.'];

export default {
  'plan/D10': [
    ['Drill courts', -10.4, 8, gym + .15, 'The rings mark two padded courts, each 10.5 metres square.'],
    ['Mat racks', 2.12, 1.866, gym + 1.114, 'Each rack holds six rolled mats behind two retaining bars. Orange latches release the bars.'],
    ['Punching bags', 3.68, 8, gym + 2.34, 'Floor and overhead anchors hold the six bags in place during a coast.'],
    ['Strike pads', 11.97, 14.1, gym + 2.88, 'Lamps above the seven pads on each wall signal the next target.'],
    ['Harness racks', -19.16, -5.48, gym + 2.61, 'Three running harnesses hang on each side of the gym.'],
    ['Treadmills', 10.5, -5.6, gym + .3, 'Runners clip their harnesses to the rails beside each belt in free fall.'],
    ['Flywheel presses', -10.5, -11.17, gym + .81, 'Two cable reels provide resistance at each of the six benches.'],
    ['Gear lockers', 12.75, -14.17, gym + 2.74, 'Six vented lockers fill each gap behind the presses.'],
  ],
  'plan/D11': quarters(upper),
  'plan/D12': quarters(lower),
  'plan/D13': [
    ['Regular Marines', -10.27, 13.65, recon + 2.14, 'Twelve regular Marines share the three cabins on the port side.'],
    ['Recon cabins', 12.6, 13.65, recon + 2.14, 'Twelve Force Recon Marines bunk behind the armor shop.'],
    ['Squad tables', -6.92, 5.97, recon + 1, 'Two six-seat tables face the squad lockers and workbench.'],
    rescuePacks(recon),
    armor, kits, bench,
    ['Goliath checks', 13.56, -4.85, recon + 3.32, 'Two service frames stand at the end of each prep lane.'],
    ['Spare berths', -10.27, -13.65, recon + 2.14, 'The six cabins beside the prep lanes provide 24 spare berths.'],
    ...hallPlans.D13,
  ],
  'section/troops': [
    ['Cable covers', dorsalRun.x * hullScale, (dorsalRun.y + dorsalRun.height/2) * hullScale, upper + 3.08,
      'Two covered runs follow the base of the truss and feed both light magazines.', 'section/cables'],
    ['Air ducts', -10.8, 18.35, upper + 3.49, 'The inner ducts supply air and the outer pair carry return air.'],
    ['Marine cabins', 12.6, 13.65, upper + 2.14, 'Twelve four-person cabins house 48 Marines on D11.'],
    ['Squad tables', -11.35, -5.97, upper + 1, 'Each pair of tables seats the twelve Marines in one squad.'],
    ['Cable drums', -28.38, 1.81, upper + 2.03, 'The orange reels carry spare cable between the boarding pod locks.'],
    ['Filter stores', 30.61, -9.42, upper + 3.23, 'Two rows of spare filter cassettes sit beneath the pod sleeves.'],
    ['Chariot 03 stores', 9.89, -17.24, commandDeck.stationM - 5.26, 'Two rail hoists serve the cargo racks beneath the forward boarding hall.', 'section/ready3'],
    ['Chariot 02', 0, -39, middleBoat + 4.83, 'Marines board the middle dropship two decks aft on D13.'],
  ],
  'section/recon': [
    ['Marine quarters', -12.6, 13.65, recon + 2.14, 'The port cabins house twelve regular Marines opposite Force Recon.'],
    armor,
    ['Boarding pod lock', -33.5, -1.67, recon + 1.04, 'The angled collar connects a breaching pod to its narrower transfer sleeve.'],
    ['Marine prep', 9.37, -7.09, recon + 3.29, 'Two lanes hold twelve pressure kits and four Goliath service frames.'],
    bench,
    ['Goliath service', 9.6, -23.817, recon + 2.6205, 'Marines make final armor checks beside the boarding lane.'],
    ['Boarding hall', 1.45, -21.4, recon + .009, 'The marked lane runs level from Marine prep to the ramp of Chariot 02.', 'section/ready'],
    ['Chariot 02', 0, -39, middleBoat + .03, 'The dropship carries twelve folding seats and four Goliath clamps.'],
  ],
  'section/prep': [
    ['Prep gates', -6.02, -4.85, recon + 2.9, 'Both gates open toward the central boarding aisle.'],
    kits,
    ['Service frames', 13.42, -5.14, recon + 2.77, 'Marines back into these frames for pressure and power checks.'],
    ['Safety rail', 8, -2.61, recon + 1.11, 'Marines clip onto the short rail in free fall.'],
    bench,
    ['Supply cylinders', -13.39, -6.44, recon + 2.57, 'A pair of cylinders supplies the service frames in each lane.'],
    ['Boarding route', .135, -7.15, recon + .03, 'The white chevrons turn from both lanes toward the boarding hatch.'],
    ['Reserve cabins', 10.27, -13.2, recon + 2.96, 'Two tiers of bunks line the far wall of each spare cabin.'],
    ['Boarding hatch', 1.91, -14.57, recon + 1.52, 'The open hatch leads straight into the boarding hall for Chariot 02.', 'section/ready'],
  ],
};
