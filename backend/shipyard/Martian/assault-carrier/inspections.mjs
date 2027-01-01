import { marineHallDecks } from './marineHallLayout.mjs';
import { carrierDecks } from './deckTour.mjs';
import { banks, bankLitres } from './freshwater.mjs';

export const powerView = {
  dir:[-1,1,.36], at:[0,0,61], w:110, h:100, portrait:true, labels:'section/power',
  title:'Power distribution',
  note:'Trace the orange and blue circuits from the two fusion rings to the four drives, railgun mounts and shipboard switchgear.',
};

export const tankStation = 92.5;
export const inspectionCuts = {
  reserve: [117.5, 'Emergency power', 'Four independent cabinets protect essential loads on D01, D08, D13 and D20. This bank backs up the main pump controls.', -18.75, 16.25, 10.5, 12],
  spare: [185.5, 'Reserve Chariot', 'This fourth lander rides inside the forward fairing. Removal requires a yard crane and opening the lower shell.', 0, -39, 27, 17],
  buffers: [32, 'Nacelle buffers', 'Each drive case carries one CO₂ buffer. Together they hold one seventh of the propellant.', 0, 0, 84, 84],
  cooling: [93, 'Keel cooling', 'Each pump serves three plate heat exchangers. The keel pipes connect this pair to three more pairs toward the bow.', 0, -22.5, 60, 14],
  cables: [136, 'Dorsal cable runs', 'Two slim, protected trays follow the inner hull. Four deck extensions occupy the space between them.', 0, 28.5, 25, 15],
  ready1: [127.5, 'D17 · Chariot 01', 'Follow the drill lane from the watch deck. The training hall opens directly onto the aft lander.', 0,-21.5,43,19],
  ready3: [159.5, 'D09 · Chariot 03', 'A separate embarkation hall leads to the forward lander. The breaching trainer remains just forward of this berth.', 0,-21.5,43,19],
  ready: [143.5, 'D13 · Chariot 02', 'Force Recon checks armor in the prep hall and boards the middle lander at deck height.', 0,-21.5,43,19],
  flanks: [147, 'Flank galleries', 'Outboard liners shield inspection passages, filter stores and cable runs on both sides of the pressure hull.', 0, 0, 82, 35],
  air: [154.5, 'Air distribution', 'Protected supply and return ducts run above the occupied decks. Cross walls separate the ventilation bays.', 0, 18.5, 35, 9],
  spine: [188, 'Spine magazine', 'Two armored sections carry 48 light rounds. A protected hoist feeds the staging racks above the main launchers.', 0, 29.7, 15, 11],
  repairs: [197.5, 'Damage control', 'Twelve patch skids and 24 telescoping shores sit between the training bay and the forward workshop.', 0, -20, 48, 15],
  stores: [210.5, 'Forward replenishment', 'Forty-eight cargo cases ride below the magazines. A rail hoist serves the workshop and inspection drones.', 0, -20, 50, 15],
  ammo: [215, 'Reload magazines', 'Three racks hold 60 main reloads. Ten smaller rounds wait above the breeches, separate from the spine reserve.', 0, 2, 60, 39],
  tubes: [236.5, 'Bow launchers', 'Each octagonal cover serves four main rounds. The five smaller launchers each carry one light round.', 0, 14.5, 48, 17],
};
// One metre above each deck, below the pod and cabin overheads.
for (const [i,z] of marineHallDecks.entries()) {
  const {id,stationM} = carrierDecks.find(deck => deck.z===z);
  inspectionCuts['board'+(i+1)] = [stationM+1, id+' to Chariot 0'+(i+1),
    'Follow the chevrons through the hall and over the level ramp. Both airlock doors are open. The folded seats leave the center aisle clear.',
    0,-26,36,55];
}
export const litres = count => (Math.round(count*bankLitres/1000)*1000).toLocaleString('en-US');
for (const [i,{side,stationM,x,y,deck,name}] of banks.entries()) {
  inspectionCuts['water'+(i+1)] = [stationM, 'W0'+(i+1)+' · '+deck+' '+name,
    (side<0?'Port':'Starboard')+' · '+stationM+' m from stern · Four cylinders hold about '+litres(1)+' L. Each bank has its own shutoff.',
    x-side*.75,y,15,11];
}
