import {
  BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Plane, Vector3,
} from 'three';
import layout from './layout.json' with { type: 'json' };

// Number the walking surfaces from bow to stern. The forward cap at 172 m
// is the avionics ceiling. The in-flight lift uses this directory too.
const levels = [
  { name: 'Avionics', stations: [165], note: 'Twelve equipment columns sit above flight control.' },
  { name: 'Bridge', stations: [158], note: 'Two situation tables serve 36 flight consoles.' },
  { name: 'Crew quarters', stations: layout.crewDecks, note: `${layout.berthsPerDeck} berths in double bunks flank the central lift.` },
  { name: 'Mess', stations: [142, 146], note: 'Four dining areas each have eight tables.' },
  { name: 'Stores', stations: [86, 90, 134, 138], note: 'Two rows of cargo racks fill each of four bays.' },
  { name: 'Ready rooms', stations: [126, 130], note: 'Briefing benches face the screens along the outer walls.' },
  { name: 'Troop decks', stations: layout.troopDecks, note: `${layout.berthsPerDeck} couches serve four squads around the central passage.` },
].flatMap(({ name, stations, note }) => stations.map(z => ({ name, z, note })))
  .sort((a, b) => b.z - a.z);

export const carrierDecks = levels.map((level, index) => ({
  ...level,
  id: 'D' + String(index + 1).padStart(2, '0'),
  height: (levels[index - 1]?.z ?? 172) - level.z,
}));

const floorThickness = .24;
const rooms = ['Pressure decks and lift', 'Flight control and avionics', 'Crew quarters',
  'Troop decks', 'Ready rooms', 'Stores and mess'];

// The same port-side cut and selected floor are used in the yard and on board.
export function deckSection(decks, assembly) {
  const walls = decks.getObjectByName('Pressure decks and lift · Interior · plate');
  const hidden = [];
  const port = -14.75, starboard = 20.05;
  const side = new Plane(new Vector3(1, 0, 0), -port + .01);
  const band = new Mesh(new BoxGeometry(starboard - port, 30, 1),
    new MeshBasicMaterial({ color:0xff844a, transparent:true, opacity:.28, depthWrite:false }));
  const edge = new LineSegments(new EdgesGeometry(band.geometry), new LineBasicMaterial({ color:0xffb88b }));
  band.add(edge);
  band.visible = false;
  band.position.x = (port + starboard) / 2;
  assembly.add(band);

  function hide() {
    for (const part of hidden) part.visible = true;
    hidden.length = 0;
    band.visible = false;
  }
  function show(stack) {
    hide();
    for (const group of decks.children) {
      if (group.visible && !rooms.some(room => group.name.startsWith(room))) hidden.push(group);
    }
    if (stack && walls?.visible) hidden.push(walls);
    for (const part of hidden) part.visible = false;
    band.visible = stack;
  }
  function highlight({z,height}) {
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

export function createDeckTour({ assembly, decks, controls, renderer, aim }) {
  controls.innerHTML = `
    <style>
      #schedule{min-width:0;max-width:100%;flex:0 1 220px}
      #floor{accent-color:var(--accent);flex:0 1 260px;min-width:80px}
      #level{color:var(--accent);font-variant-numeric:tabular-nums;white-space:nowrap}
      @media(max-width:740px){#floor{display:none}#level{font-size:12px}}
      @media(max-width:520px){#level{display:none}}
    </style>
    <button id="prev" title="One deck toward the bow">↑ Bow</button>
    <select id="schedule" aria-label="Deck directory"></select>
    <button id="next" title="One deck toward the stern">Aft ↓</button>
    <input id="floor" type="range" min="1" max="${carrierDecks.length}" aria-label="Deck number">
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

  function select(index, preserve = true) {
    const deck = carrierDecks[index];
    if (!deck || !mode) return;
    current = index;
    const { id, name, z, height, note } = deck;
    const title = id + ' · ' + name;
    prev.disabled = index === 0;
    next.disabled = index === carrierDecks.length - 1;
    floor.value = index + 1;
    floor.setAttribute('aria-valuetext', title);
    schedule.value = id;
    level.textContent = `${z} m from stern · ${height} m deck spacing`;
    section.highlight(deck);
    // Keep the selected floor, remove the full slab above it. The ready
    // room screens finish just 1 cm below that slab.
    lower.constant = floorThickness - z + .001;
    upper.constant = z + height - floorThickness - .001;
    const frame = mode === 'stack'
      ? { dir:[-1,.28,.22], at:[section.x,0,129], w:104, h:50, portrait:true }
      : { dir:[-.075,.12,1], at:[0,0,z + height/2], w:45, h:35 };
    aim({ ...frame, title, note }, preserve);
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
    select(requested < 0 ? current : requested, false);
  }

  function hide() {
    mode = undefined;
    section.hide();
    renderer.clippingPlanes = [];
  }

  function pick(hit) {
    if (mode !== 'stack' || !hit) return;
    const z = decks.worldToLocal(hit.point.clone()).z;
    select(carrierDecks.findIndex(deck => z >= deck.z - floorThickness - .001));
  }

  return { show, hide, pick };
}
