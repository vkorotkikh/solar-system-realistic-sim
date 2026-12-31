import {
  BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Plane, Vector3,
} from 'three';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';

const reconDeckOccupants = layout.marines - (layout.troopDecks.length - 1) * layout.berthsPerDeck;

// Number the walking surfaces from bow to stern. The forward cap at 172 m
// is the avionics ceiling. The in-flight lift uses this directory too.
const levels = [
  { name: 'Avionics', stations: [165], note: 'Receivers filter signals from the bow sensors. Tracking computers combine successive returns into contact positions and velocities for the D09 CIC. Each bank has its own diagnostics panel.' },
  { name: 'Briefing', stations: [layout.briefingDeck], note: 'Two briefing rooms face tactical displays. Pilots and loadmasters train together in the paired simulators.' },
  { name: 'Crew quarters', stations: layout.crewDecks, note: 'Each of the 24 twin cabins has a desk, lockers and a private washroom. Four-point harnesses secure both sleepers during burns.' },
  { name: 'R&R lounge', stations: [layout.loungeDeck], note: 'Off-duty spaces include a cinema, games, quiet reading and six private call booths.' },
  { name: 'Chow hall', stations: [layout.messDeck], note: `Two serving lines feed 240 people per sitting. Three sittings serve all ${layout.crew + layout.marines} aboard.` },
  { name: 'Infirmary', stations: [layout.infirmaryDeck], note: 'Stretcher lanes link triage to two scanners, two operating rooms and a 16-bed ward with four isolation bays.' },
  { name: 'Life support', stations: [layout.lifeSupportDeck], note: 'The primary plant recovers water and filters air. Twelve other decks carry local CO₂ scrubbers, oxygen bottles and water reserves.' },
  { name: 'Bridge / CIC', stations: [layout.bridgeDeck], note: 'The raised watch overlooks the operations table inside the armored CIC. An enclosed passage leads to flight control to port. Chariot 03 has a separate transfer corridor from the lift.' },
  { name: 'Training', stations: [126], note: 'Six treadmills have harness clips for free fall. Six flywheel presses face two drill courts. Boarding drills use a separate training bay on the ventral side of the ship.' },
  { name: 'Marine quarters', stations: layout.troopDecks.slice(1), note: `${layout.berthsPerDeck} regular Marines share four-person cabins. Each bunk has a harness for high-G burns. Squad tables and lockers occupy the space between cabins.` },
  { name: 'Force Recon', stations: [layout.troopDecks[0]], note: `${reconDeckOccupants - layout.forceRecon} regular Marines and ${layout.forceRecon} Recon share this deck, with ${layout.berthsPerDeck - reconDeckOccupants} spare berths. The Goliath shop is to starboard. Both Marine prep lanes lead to Chariot 02. Take the lift to D09 for Chariot 03 or D17 for Chariot 01.` },
  { name: 'Watch quarters', stations: layout.watchDecks, note: 'Each watch deck has 72 bunks in triple cabins, with privacy curtains and four-point harnesses. The boarding tube to Chariot 01 is on D17.' },
  { name: 'Stores', stations: [90], note: 'Cold lockers line the port side. The machine shop is to starboard, across the lift. Twin cranes serve 48 pallets and the freight lift.' },
  { name: 'Engineering', stations: [86], note: 'Six stations monitor the drives, four main CO₂ tanks and four nacelle buffers. One fusion reactor sits 74 m aft. The catwalks lead to the four main pumps and their emergency handwheels.' },
].flatMap(({ name, stations, note }) => stations.map(z => ({ name, z, note })))
  .sort((a, b) => b.z - a.z);

export const carrierDecks = levels.map((level, index) => ({
  ...level,
  stationM: level.z + layout.deckOffsetM,
  id: 'D' + String(index + 1).padStart(2, '0'),
  height: (levels[index - 1]?.z ?? 172) - level.z,
}));

export const commandDeck = carrierDecks[carrierDecks.findIndex(deck => deck.z === layout.bridgeDeck)];
// The two outer cars board through opposite sides of the pressure shell.
export const flankLifts = [
  { name:'Port', side:-1, width:2 },
  { name:'Freight', side:1, width:3 },
];
const stackCenter = (layout.tankAftM * hullScale + carrierDecks[0].stationM + carrierDecks[0].height) / 2;
const floorThickness = .24;
// D20 has open inspection wells down to the tank heads.
export const deckCut = deck => deck.id === 'D20' ? -82.9 : floorThickness - deck.z + .001;
const tankRooms = ['CO₂ tanks and power trunk', 'Deuterium · reactor fuel'];
const rooms = ['Pressure decks and lift', 'Command capsule and avionics', 'Flight control', 'Marine prep and boarding', 'Crew quarters',
  'Marine quarters', 'Training and briefing', 'Recreation and mess', 'Medical, services and engineering'];

// The same port-side cut and selected floor are used in the yard and on board.
export function deckSection(decks, assembly) {
  const walls = decks.getObjectByName('Pressure decks and lift · Interior · plate');
  const hidden = [];
  const floors = decks.children.filter(group => group.userData.fittings).flatMap(group => group.children);
  const canopies = floors.flatMap(floor => floor.children.filter(child => child.userData.canopy));
  const port = -14.75, starboard = 24.05;
  const side = new Plane(new Vector3(1, 0, 0), -port + .01);
  const band = new Mesh(new BoxGeometry(starboard - port, 30, 1),
    new MeshBasicMaterial({ color:0xff844a, transparent:true, opacity:.28, depthWrite:false }));
  const edge = new LineSegments(new EdgesGeometry(band.geometry), new LineBasicMaterial({ color:0xffb88b }));
  band.add(edge);
  band.visible = false;
  band.position.x = (port + starboard) / 2;
  assembly.add(band);

  function hide() {
    for (const canopy of canopies) canopy.visible = true;
    for (const part of hidden) part.visible = true;
    hidden.length = 0;
    for (const floor of floors) floor.visible = true;
    band.visible = false;
  }
  function show(stack) {
    hide();
    for (const group of decks.children) {
      if (tankRooms.includes(group.name) || group.name === 'Engineering machinery well') continue;
      if (group.visible && !rooms.some(room => group.name.startsWith(room))) hidden.push(group);
    }
    if (stack && walls?.visible) hidden.push(walls);
    for (const part of hidden) part.visible = false;
    band.visible = stack;
  }
  function highlight({id,z,height}, walk = false) {
    for (const canopy of canopies) canopy.visible = walk || band.visible;
    for (const floor of floors) floor.visible = band.visible || floor.userData.deck === id;
    band.position.z = z + height / 2 - floorThickness;
    band.scale.z = height;
  }
  function dispose() {
    hide();
    assembly.remove(band);
    for (const part of [band,edge]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
  return { side, x:band.position.x, show, hide, highlight, dispose };
}

export function createDeckTour({ assembly, decks, controls, renderer, aim, showStructure }) {
  controls.innerHTML = `
    <style>
      #schedule{min-width:0;max-width:100%;flex:0 1 220px;color:var(--ink);font-variant-numeric:tabular-nums}
      #floor{accent-color:var(--accent);flex:0 1 260px;min-width:80px;cursor:pointer}
      #level{color:var(--accent);font-variant-numeric:tabular-nums;white-space:nowrap;font-size:13px}
      @media(max-width:740px){#floor{display:none}#level{font-size:12px}}
      @media(max-width:520px){#level{display:none}}
    </style>
    <button id="prev" title="One deck toward the bow">↑ Bow</button>
    <select id="schedule" aria-label="Deck directory"></select>
    <button id="next" title="One deck toward the stern">Aft ↓</button>
    <input id="floor" type="range" min="1" max="${carrierDecks.length}" list="deck-marks" aria-label="Deck number">
    <datalist id="deck-marks">${carrierDecks.map((_,i) => `<option value="${i+1}"></option>`).join('')}</datalist>
    <span id="level"></span>`;
  const prev = controls.querySelector('#prev');
  const next = controls.querySelector('#next');
  const schedule = controls.querySelector('#schedule');
  const floor = controls.querySelector('#floor');
  const level = controls.querySelector('#level');
  for (const deck of carrierDecks) schedule.add(new Option(deck.id + ' · ' + deck.name, deck.id));

  const section = deckSection(decks, assembly);
  const lower = new Plane(new Vector3(0, 0, 1));
  const upper = new Plane(new Vector3(0, 0, -1));
  let mode, current = carrierDecks.findIndex(deck => layout.troopDecks.includes(deck.z));

  function select(index, initial = false) {
    const deck = carrierDecks[index];
    if (!deck || !mode) return;
    const preserve = !initial && (mode === 'stack' || (deck === commandDeck) === (carrierDecks[current] === commandDeck));
    current = index;
    const { id, name, height, note } = deck;
    const title = id + ' · ' + name;
    // A deck change should survive Reset and reload without adding a history
    // entry for every slider step. Keep bare #plan and #stack on first entry.
    const route = `#${mode}/${id}`;
    if (!initial && location.hash !== route) history.replaceState(history.state, '', route);
    prev.disabled = index === 0;
    next.disabled = index === carrierDecks.length - 1;
    floor.value = index + 1;
    floor.setAttribute('aria-valuetext', title);
    schedule.value = id;
    level.textContent = `${deck.stationM} m from stern · ${height} m deck spacing`;
    section.highlight(deck);
    showStructure();
    // Keep the selected floor and remove the full slab above it.
    lower.constant = deckCut(deck) - layout.deckOffsetM;
    upper.constant = deck.stationM + height - floorThickness - .001;
    const frame = mode === 'stack'
      ? { dir:[-1,.28,.22], at:[section.x,0,stackCenter], w:141, h:54, portrait:true }
      : deck === commandDeck
      ? { dir:[-.15,-.46,1], at:[0,8,deck.stationM + 2.3], w:13.3, h:13.5 }
      : { dir:[-.075,.12,1], at:[0,0,deck.stationM + height/2], w:51, h:35 };
    aim({ ...frame, title, note, labels:mode==='plan' ? 'plan/'+id : 'stack' }, preserve);
  }
  prev.onclick = () => select(current - 1);
  next.onclick = () => select(current + 1);
  floor.oninput = () => select(floor.valueAsNumber - 1);
  schedule.onchange = () => select(schedule.selectedIndex);

  function show(name, floorId) {
    if (mode) hide();
    if (name !== 'stack' && name !== 'plan') return;
    mode = name;
    const stack = mode === 'stack';
    section.show(stack);
    renderer.clippingPlanes = stack ? [section.side] : [lower, upper];
    const requested = carrierDecks.findIndex(deck => deck.id === floorId);
    select(requested < 0 ? current : requested, true);
  }

  function hide() {
    mode = undefined;
    section.hide();
    renderer.clippingPlanes = [];
  }

  function pick(hit) {
    if (mode !== 'stack' || !hit) return;
    const z = decks.worldToLocal(hit.point.clone()).z;
    const index = carrierDecks.findIndex(deck => z >= deck.z - floorThickness - .001);
    // Selecting the tank farm takes you to engineering control above it.
    select(index < 0 ? carrierDecks.length - 1 : index);
  }

  return { show, hide, pick };
}
