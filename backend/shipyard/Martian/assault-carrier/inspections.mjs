import { banks, bankLitres } from './freshwater.mjs';

export const powerView = {
  dir:[-1,1,.36], at:[0,0,61], w:110, h:100, portrait:true, labels:'section/power',
  title:'Power distribution',
  note:'Trace the orange and blue circuits from the two fusion rings to the four drives, railgun mounts and shipboard switchgear.',
};

export const inspectionCuts = {
  reserve: [117.5, 'Emergency power', 'Four independent cabinets protect essential loads on D01, D08, D13 and D20. This bank backs up the main pump controls.', -18.75, 16.25, 10.5, 12],
  spare: [185.5, 'Reserve Chariot', 'This fourth lander rides inside the forward fairing. Removal requires a yard crane and opening the lower shell.', 0, -39, 27, 17],
  buffers: [32, 'Nacelle buffers', 'Each drive case carries one CO₂ buffer. Together they hold one seventh of the propellant.', 0, 0, 84, 84],
  cooling: [99.5, 'Keel cooling', 'Each pump serves three plate heat exchangers. The keel pipes connect this pair to three more pairs toward the bow.', 0, -22.5, 60, 14],
  cables: [136, 'Dorsal cable runs', 'Two slim, protected trays follow the inner hull. Four deck extensions now use the space between the freshwater banks.', 0, 28.5, 25, 15],
  ready1: [128, 'Chariot 01 transfer', 'The tube from D17 meets the aft craft between two ready rooms.', 0, -20.25, 40, 15],
  ready3: [160, 'Chariot 03 transfer', 'The passage from D09 slopes to the forward lander, just aft of the training bay.', 0, -20.25, 40, 15],
  ready: [144, 'Chariot ready rooms', 'Two six-person kit rooms open onto the transfer sleeve for Chariot 02. Stairs meet the boarding sill.', 0, -20.25, 40, 15],
  flanks: [147, 'Flank galleries', 'Outboard liners shield inspection passages, filter stores and cable runs on both sides of the pressure hull.', 0, 0, 82, 35],
  air: [154.5, 'Air distribution', 'Protected supply and return ducts run above the occupied decks. Cross walls separate the ventilation bays.', 0, 18.5, 35, 9],
  spine: [188, 'Spine magazine', 'Two armored sections carry 48 light rounds. A protected hoist feeds the staging racks above the main launchers.', 0, 29.7, 15, 11],
  repairs: [197.5, 'Damage control', 'Twelve patch skids and 24 telescoping shores sit between the training bay and the forward workshop.', 0, -20, 48, 15],
  stores: [210.5, 'Forward replenishment', 'Forty-eight cargo cases ride below the magazines. A rail hoist serves the workshop and inspection drones.', 0, -20, 50, 15],
  ammo: [215, 'Reload magazines', 'Three racks hold 60 main reloads. Ten smaller rounds wait above the breeches, separate from the spine reserve.', 0, 2, 60, 39],
  tubes: [236.5, 'Bow launchers', 'Each octagonal cover serves four main rounds. The five smaller launchers each carry one light round.', 0, 14.5, 48, 17],
};
export const litres = count => (Math.round(count*bankLitres/1000)*1000).toLocaleString('en-US');
for (const [i,{side,stationM}] of banks.entries()) {
  inspectionCuts['water'+(i+1)] = [stationM, 'Fresh water · W0'+(i+1),
    (side<0?'Port':'Starboard')+' · '+stationM+' m from stern · Four cylinders hold about '+litres(1)+' L. Each bank has its own shutoff.',
    side*9.2,29.5,15,11];
}
