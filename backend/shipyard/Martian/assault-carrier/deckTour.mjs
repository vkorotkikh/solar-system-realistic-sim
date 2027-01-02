import {
  BoxGeometry, EdgesGeometry, ExtrudeGeometry, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, Plane, Shape, Vector2, Vector3,
} from 'three';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { marineHall, marineHallDecks } from './marineHallLayout.mjs';
import { dorsalRoom, hasDorsal } from './dorsalLayout.mjs';

const reconDeckOccupants = layout.marines - (layout.troopDecks.length - 1) * layout.berthsPerDeck;
const aftNotes = [
  'The dorsal racks hold hull patches. Shoring jacks on the opposite side brace damaged compartments. A separate roof isolates the stores from the machinery under D20.',
  'Water cartridges occupy the dorsal racks and spare air filters fill the ventral racks. The freight lift delivers both to the life support plant on D08.',
  'Transfer breakers switch between the two reactor feeds. Disconnects across the passage let the crew isolate individual feeders for repair.',
  'The dorsal test stands let the crew check pumps before returning them to service. Spare impellers are stowed across the passage.',
  'Sealed bins hold returned equipment. Crews wash down tools at the decontamination sinks before sending them back through the freight lift.',
];

// Number the walking surfaces from bow to stern. The forward cap at 172 m
// is the avionics ceiling. The in-flight lifts use this directory too.
const levels = [
  { name: 'Avionics', stations: [165], note: 'Receivers filter signals from the bow sensors. Tracking computers combine successive returns into contact positions and velocities for the D09 CIC. Each bank has its own diagnostics panel.' },
  { name: 'Briefing', stations: [layout.briefingDeck], note: 'Two briefing rooms face tactical displays. Pilots and loadmasters train together in the paired simulators.' },
  { name: 'Crew quarters', stations: layout.crewDecks, note: 'Each of the 24 twin cabins has a desk, lockers and a private washroom. Four-point harnesses secure both sleepers during burns.' },
  { name: 'R&R lounge', stations: [layout.loungeDeck], note: 'Off-duty spaces include a cinema, games, quiet reading and six private call booths.' },
  { name: 'Chow hall', stations: [layout.messDeck], note: `Two serving lines feed 240 people per sitting. Three sittings serve all ${layout.crew + layout.marines} aboard.` },
  { name: 'Infirmary', stations: [layout.infirmaryDeck], note: 'Four waiting rooms face triage and pathology. Turn toward intensive care for 30 beds or toward sterile supply for surgery, imaging and six recovery beds.' },
  { name: 'Life support', stations: [layout.lifeSupportDeck], note: 'The passage between lifts separates the air treatment rooms from water recovery. Two glass control booths overlook the blower aisles. D09 holds reserves and D22 stores spare filters.' },
  { name: 'Bridge / CIC', stations: [layout.bridgeDeck], note: 'Flight control sits to port of the armored CIC. Communications and damage control occupy the starboard side. Air and water reserves for D08–D10 flank the route to Chariot 03’s embarkation hall.' },
  { name: 'Training', stations: [126], note: 'Six treadmills have harness clips for free fall. Six flywheel presses face two drill courts. Boarding drills use a separate training bay on the ventral side of the ship.' },
  { name: 'Marine quarters', stations: layout.troopDecks.slice(1), note: `${layout.berthsPerDeck} regular Marines share four-person cabins. Each bunk has a harness for high-G burns. Squad tables and lockers occupy the space between cabins.` },
  { name: 'Force Recon', stations: [layout.troopDecks[0]], note: `${reconDeckOccupants - layout.forceRecon} regular Marines and ${layout.forceRecon} Recon share this deck, with ${layout.berthsPerDeck - reconDeckOccupants} spare berths. The Goliath shop is to starboard. Marine prep opens directly into Chariot 02. Take either lift to D09 for Chariot 03 or D17 for Chariot 01.` },
  { name: 'Watch quarters', stations: layout.watchDecks, note: 'Each watch deck has 72 bunks in triple cabins, with privacy curtains and four-point harnesses. Board Chariot 01 through the D17 training hall.' },
  { name: 'Stores / aid station', stations: [90], note: 'A six-bed aid station beside the port cold lockers backs up D07. Twin cranes serve 48 pallets and the freight lift by the machine shop.' },
  { name: 'Engineering', stations: [86], note: 'Six stations monitor the drives, four main CO₂ tanks and four nacelle buffers. Catwalks overlook the pumps and the switchgear for the two fusion reactors.' },
  ...layout.aftDecks.map(({ name, z }, i) => ({ name, stations: [z], note: aftNotes[i] })),
].flatMap(({ name, stations, note }) => stations.map(z => ({ name, z, note })))
  .sort((a, b) => b.z - a.z);

export const isAftDeck = deck => deck.z < layout.aftRoom.roof;
const pitch = index => (levels[index - 1]?.z ?? 172) - levels[index].z;

export const carrierDecks = levels.map((level, index) => ({
  ...level,
  note:hasDorsal(level.z) ? level.note + ' The dorsal passage leads to 18 sealed cases and a cable repair bench.' : level.note,
  stationM: level.z + layout.deckOffsetM,
  id: 'D' + String(index + 1).padStart(2, '0'),
  // D21 ends at its own roof, short of the next walking surface on D20.
  height: isAftDeck(level) ? Math.min(pitch(index), +(layout.aftRoom.roof - level.z).toFixed(2)) : pitch(index),
}));

export const commandDeck = carrierDecks[carrierDecks.findIndex(deck => deck.z === layout.bridgeDeck)];
// The two cars board through opposite sides of the pressure shell.
export const flankLifts = [
  { name:'Port', side:-1, width:2 },
  { name:'Freight', side:1, width:3 },
];
export const stackCenter = (layout.tankAftM * hullScale + carrierDecks[0].stationM + carrierDecks[0].height) / 2;
const floorThickness = .24;
// D20 has open inspection wells down to the tank heads.
export const deckCut = deck => deck.id === 'D20' ? -82.9 : floorThickness - deck.z + .001;
const plant = ['CO₂ main tanks', 'Deuterium · reactor fuel', 'Engineering machinery well'];
const dorsalRoof = 'Pressure decks and lift · Interior · Dorsal roof';
const engineering = carrierDecks.findIndex(deck => deck.id === 'D20');

// The tanks and their feed lines run alongside D21–D25. Picking the equipment still leads to
// engineering, while picking a floor or its fittings selects that deck.
export function stackIndex(z, object) {
  if (plant.includes(object?.parent?.name)) return engineering;
  // Hoists and lockers can sit above or below the adjoining deck slab.
  if (object?.parent?.name === 'Chariot ready rooms') {
    // Pick in the 5 cm gap between the skid top (+8.16) and
    // the next hoist base (+8.21 relative to the same floor).
    const floor = marineHallDecks.find(level => z < level+8.185) ?? marineHallDecks.at(-1);
    return carrierDecks.findIndex(deck => deck.z === floor);
  }
  // An annex roof belongs to the room underneath it, unlike a shared slab.
  if (object?.name === dorsalRoof) z -= floorThickness+.01;
  const index = carrierDecks.findIndex(deck => z >= deck.z - floorThickness - .001);
  if (index < 0 || (isAftDeck(carrierDecks[index]) && z > layout.aftRoom.roof)) return engineering;
  return index;
}

// The same port-side cut and selected floor are used in the yard and on board.
export function deckSection(decks, assembly) {
  const walls = decks.getObjectByName('Pressure decks and lift · Interior · plate');
  const hidden = [];
  const floors = decks.children.filter(group => group.userData.fittings).flatMap(group => group.children);
  const canopies = floors.flatMap(floor => floor.children.filter(child => child.userData.canopy));
  const hall = decks.getObjectByName('Chariot ready rooms');
  if (hall) canopies.push(...hall.children.filter(part => /Hall (overhead|lighting)$/.test(part.name)));
  const cap = decks.getObjectByName(dorsalRoof);
  if (cap) canopies.push(cap);
  // Keep the full crossing in the cut. The port tanks and equipment
  // banks farther out would otherwise conceal the aft passages.
  const port = -2.05, starboard = 24.05;
  const side = new Plane(new Vector3(1, 0, 0), -port + .01);
  // Highlight only the retained arms of the aft decks. The tanks in the
  // corners outside the pressure walls belong to the engineering plant.
  const center = (port + starboard) / 2;
  const { armX, armY, spanY } = layout.aftRoom;
  const arms = new Shape([
    [port,-spanY], [armX,-spanY], [armX,-armY], [starboard,-armY],
    [starboard,armY], [armX,armY], [armX,spanY], [port,spanY],
  ].map(([x,y]) => new Vector2(x,y)));
  const { hatch, half, wallY, shoulder, end } = dorsalRoom;
  const spine = new Shape([
    [port,-15], [starboard,-15], [starboard,wallY], [hatch,wallY],
    [hatch,shoulder], [half,shoulder], [half,end], [port,end],
    [port,shoulder], [-hatch,shoulder], [-hatch,wallY], [port,wallY],
  ].map(([x,y]) => new Vector2(x,y)));
  const {half:width, outerY, innerY, dockY, apronHalf} = marineHall;
  const embarkation = new Shape([
    [port,dockY], [apronHalf,dockY], [apronHalf,outerY], [width,outerY],
    [width,innerY], [starboard,innerY], [starboard,15], [port,15],
  ].map(([x,y]) => new Vector2(x,y)));
  const [main, aft, dorsal, embark] = [
    new BoxGeometry(starboard - port, 30, 1).translate(center,0,.5),
    new ExtrudeGeometry(arms, {depth:1, bevelEnabled:false}),
    new ExtrudeGeometry(spine, {depth:1, bevelEnabled:false}),
    new ExtrudeGeometry(embarkation, {depth:1, bevelEnabled:false}),
  ].map(face => ({ face, outline:new EdgesGeometry(face) }));
  const band = new Mesh(main.face,
    new MeshBasicMaterial({ color:0xff844a, transparent:true, opacity:.28, depthWrite:false }));
  const edge = new LineSegments(main.outline, new LineBasicMaterial({ color:0xffb88b }));
  band.add(edge);
  band.visible = false;
  assembly.add(band);

  function hide() {
    if (hall) hall.visible = true;
    for (const canopy of canopies) canopy.visible = true;
    for (const part of hidden) part.visible = true;
    hidden.length = 0;
    for (const floor of floors) floor.visible = true;
    band.visible = false;
  }
  function show(stack) {
    hide();
    for (const group of decks.children) {
      if (group === hall || group.userData.fittings || group.name === 'Pressure decks and lift' || plant.includes(group.name)) continue;
      if (group.visible) hidden.push(group);
    }
    if (stack && walls?.visible) hidden.push(walls);
    for (const part of hidden) part.visible = false;
    band.visible = stack;
  }
  function highlight(deck, walk = false) {
    for (const canopy of canopies) canopy.visible = walk || band.visible;
    for (const floor of floors) floor.visible = band.visible || floor.userData.deck === deck.id;
    const boarding = marineHallDecks.includes(deck.z);
    if (hall) hall.visible = band.visible || boarding;
    const shape = boarding ? embark : isAftDeck(deck) ? aft : hasDorsal(deck.z) ? dorsal : main;
    band.geometry = shape.face;
    edge.geometry = shape.outline;
    band.position.z = deck.z - floorThickness;
    band.scale.z = deck.height;
  }
  function dispose() {
    hide();
    assembly.remove(band);
    for (const {face,outline} of [main,aft,dorsal,embark]) {
      face.dispose();
      outline.dispose();
    }
    band.material.dispose();
    edge.material.dispose();
  }
  return { side, x:center, show, hide, highlight, dispose };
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
    level.textContent = `${deck.stationM} m from stern · ${pitch(index)} m deck spacing`;
    section.highlight(deck);
    showStructure();
    // Keep the selected floor and remove the full slab above it.
    lower.constant = deckCut(deck) - layout.deckOffsetM;
    upper.constant = deck.stationM + height - floorThickness - .001;
    // The tank cradles reach farther toward the keel than the dorsal armor.
    const tanks = index >= engineering;
    const dorsal = hasDorsal(deck.z);
    const boarding = marineHallDecks.includes(deck.z);
    const frame = mode === 'stack'
      ? { dir:[-1,.28,.22], at:[section.x,-4,stackCenter], w:148, h:64, portrait:true }
      : { dir:[-.075,.12,1], at:[0,boarding ? -7.25 : tanks ? -2 : dorsal ? 9 : 0,deck.stationM + height/2],
          w:tanks ? 61 : 51, h:boarding ? 50 : tanks ? 50 : dorsal ? 53 : 35 };
    aim({ ...frame, title, note, labels:mode==='plan' ? 'plan/'+id : 'stack' }, !initial);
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
    select(stackIndex(z, hit.object));
  }

  return { show, hide, pick };
}
