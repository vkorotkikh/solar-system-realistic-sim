import type { InspectorResolution } from '../../app/graphicsResolution';
import type { FlightVehicle } from '../flight/vehicles';
import { ships, type CatalogShip, type ShipView } from './shipCatalog';
import { createShipViewer, modelUrl, type ViewerState } from './shipViewer';
import './shipyard.css';
import { createThrustBench } from './thrustBench';

export interface ShipyardOptions {
  /** #viewport-shell. The layer sits in it, below the toolbar. */
  shell: HTMLElement;
  backendOrigin: string;
  signal: AbortSignal;
  resolution: InspectorResolution;
  fly(ship: FlightVehicle): void;
}

const SCALE_STEP_M = 100;
const longestM = Math.max(...ships.map(ship => ship.lengthM));
const metres = (ship: CatalogShip) => `${Math.round(ship.lengthM * 10) / 10} m`;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className: string, text: string, click: () => void) {
  const node = element('button', 'button ' + className, text);
  node.type = 'button';
  // Focus stays on a button that is only waiting, so its result is not lost to the keyboard.
  node.addEventListener('click', () => { if (node.ariaDisabled !== 'true') click(); });
  return node;
}

/** What the Starship tab shows before a flight: every ship on one page, and a look inside each. */
export function createShipyard({ shell, backendOrigin, signal, resolution, fly }: ShipyardOptions) {
  const toolbar = shell.querySelector<HTMLElement>('.viewport-toolbar')!;
  const recovery = shell.querySelector<HTMLElement>('#renderer-unavailable');
  const layer = element('section', 'shipyard');
  layer.id = 'shipyard';
  layer.setAttribute('aria-label', 'Ships');
  layer.hidden = layer.inert = true;
  const announcer = element('p', 'visually-hidden');
  announcer.setAttribute('role', 'status');

  let active = false;
  let inspected: { ship: CatalogShip; view: ShipView } | undefined;
  let requested: FlightVehicle['id'] | undefined;
  let loading = false;
  let covered: HTMLElement[] = [];
  let countdown: number | undefined;

  function launch(ship: FlightVehicle) {
    if (loading) return;
    requested = ship.id;
    fly(ship);
  }

  // --- The roster ---
  const roster = element('div', 'shipyard-roster');
  const general = element('p', 'shipyard-note');
  general.hidden = true;
  roster.append(general);

  const cards = new Map<string, { fly?: HTMLButtonElement; inspect: HTMLButtonElement; note: HTMLElement }>();
  function group(id: string, title: string, about: string, members: readonly CatalogShip[]) {
    const section = element('section');
    const heading = element('h2', '', title);
    heading.id = id;
    section.setAttribute('aria-labelledby', id);
    const header = element('header');
    header.append(heading, element('p', '', about));
    const list = element('ul');
    list.append(...members.map(card));
    section.append(header, list);
    roster.append(section);
    return header;
  }

  function card(ship: CatalogShip) {
    const item = element('li', 'shipyard-card');
    item.dataset.ship = ship.id;
    const picture = element('img');
    picture.src = ship.picture;
    picture.alt = '';
    picture.width = 480;
    picture.height = 180;
    const name = element('div', 'shipyard-name');
    const heading = element('h3', '', ship.name);
    heading.append(' ', element('span', 'type-badge', ship.badge));
    name.append(heading, element('p', '', ship.kind));

    const facts = element('dl');
    for (const [label, value] of ship.facts) {
      const fact = element('div');
      fact.append(element('dt', '', label), element('dd', '', value));
      facts.append(fact);
    }

    const actions = element('div', 'shipyard-actions');
    const inspect = button('button--secondary', 'Look inside', () => open(ship, 'cutaway'));
    inspect.setAttribute('aria-label', 'Look inside ' + ship.name);
    const { flight } = ship;
    const start = flight && button('button--primary', 'Fly', () => launch(flight));
    start?.setAttribute('aria-label', 'Fly ' + ship.name);
    actions.append(start ?? element('span', 'shipyard-grounded', 'Can’t be flown yet'), inspect);

    // One scale for the whole roster, so the bars compare across cards.
    const length = element('p', 'shipyard-length');
    length.style.setProperty('--length', String(ship.lengthM / longestM));
    length.append(element('span', 'shipyard-scale'), element('span', 'shipyard-bar'),
      element('span', 'visually-hidden', 'Length '), element('span', 'shipyard-metres', metres(ship)));

    const note = element('p', 'shipyard-note');
    note.hidden = true;
    item.append(picture, name, facts, actions, length, note);
    cards.set(ship.id, { fly: start, inspect, note });
    return item;
  }

  const flyable = ships.filter(ship => ship.flight), grounded = ships.filter(ship => !ship.flight);
  const first = group('shipyard-fly', 'Ready to fly', 'Each starts in orbit around Mars.', flyable);
  first.append(element('p', 'shipyard-key', `Lengths to scale, one mark every ${SCALE_STEP_M} m`));
  const bench = createThrustBench(ships);
  first.append(bench.toggle);
  first.after(bench.panel);
  group('shipyard-look', 'Look inside only', 'Flight has only been built for the Martian ships. These models need the backend running.', grounded);
  layer.style.setProperty('--scale-step', String(SCALE_STEP_M / longestM));

  // --- The inspector ---
  const inspector = element('div', 'shipyard-inspector');
  inspector.hidden = true;
  const bar = element('header');
  const back = button('button--secondary shipyard-back', 'All ships', () => close());
  back.insertAdjacentHTML('afterbegin', '<svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>');
  const title = element('h2');
  const views = element('div', 'shipyard-views');
  views.setAttribute('role', 'group');
  views.setAttribute('aria-label', 'View');
  const switches = {
    explorer: button('button--ghost', 'Explorer', () => open(inspected!.ship, 'explorer')),
    cutaway: button('button--ghost', 'Cutaway', () => open(inspected!.ship, 'cutaway')),
  };
  views.append(switches.explorer, switches.cutaway);
  const depart = button('button--primary', 'Fly', () => launch(inspected!.ship.flight!));
  const newTab = element('a', 'button button--secondary');
  newTab.target = '_blank';
  newTab.rel = 'noopener';
  newTab.innerHTML = '<span>New tab</span><svg class="button-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M10 6H6v12h12v-4"/></svg>';
  bar.append(back, title, views, depart, newTab);
  const busyNote = element('p', 'shipyard-note');
  busyNote.hidden = true;
  const stage = element('div', 'shipyard-stage');
  const cover = element('div', 'shipyard-cover');
  const coverTitle = element('p', 'shipyard-cover__title'), coverDetail = element('p');
  const coverText = element('div');
  coverText.setAttribute('role', 'status');
  coverText.append(coverTitle, coverDetail);
  const retry = button('button--primary', 'Try again', () => open(inspected!.ship, inspected!.view));
  cover.append(coverText, retry);
  stage.append(cover);
  inspector.append(bar, busyNote, stage);
  layer.append(announcer, roster, inspector);

  const viewer = createShipViewer({
    stage, backendOrigin, pixelRatio: resolution.pixelRatio, onState: showState, onClose: close,
    onNavigate(href, place) {
      if (!inspected) return;
      if (place) inspected = place;
      describe(place?.view);
      newTab.href = href;
    },
    onFly(id) {
      const ship = ships.find(ship => ship.id === id || ship.name.toLowerCase() === id);
      if (ship?.flight) launch(ship.flight);
    },
  });

  function describe(view?: ShipView) {
    const { ship } = inspected!;
    title.textContent = ship.name;
    views.hidden = !ship.pages?.explorer;
    switches.explorer.ariaPressed = String(view === 'explorer');
    switches.cutaway.ariaPressed = String(view === 'cutaway');
    depart.hidden = !ship.flight;
    depart.setAttribute('aria-label', 'Fly ' + ship.name);
    newTab.setAttribute('aria-label', `Open ${ship.name} in a new tab`);
  }

  function open(ship: CatalogShip, view: ShipView) {
    if (!active) return;
    const opening = !inspected;
    inspected = { ship, view: ship.pages && !ship.pages[view] ? 'cutaway' : view };
    describe(inspected.view);
    newTab.href = ship.pages?.[inspected.view] ?? modelUrl(ship, backendOrigin) + ship.model;
    inspector.hidden = false;
    roster.hidden = true;
    if (opening) {
      back.focus();
      resolution.show(viewer.resize);
    }
    viewer.open(ship, inspected.view);
  }

  function close() {
    if (!inspected) return;
    const { ship } = inspected;
    inspected = undefined;
    clearInterval(countdown);
    roster.hidden = false;
    // Take the focus out of the frame before its page goes away.
    if (active) cards.get(ship.id)!.inspect.focus();
    inspector.hidden = true;
    viewer.close();
    resolution.show();
  }

  function showState(state: ViewerState) {
    clearInterval(countdown);
    const { ship } = inspected!;
    cover.hidden = state.phase === 'ready';
    cover.dataset.state = state.phase;
    retry.hidden = state.phase !== 'failed';
    if (state.phase !== 'failed') {
      const loading = state.phase === 'loading';
      coverTitle.textContent = loading ? `Loading ${ship.name}…` : '';
      coverDetail.textContent = loading && !ship.pages ? 'The backend builds the model on the first visit. That can take several seconds.' : '';
      return;
    }
    const { message, detail, retryAt } = state.error;
    coverTitle.textContent = message;
    coverDetail.textContent = detail;
    function wait() {
      const seconds = Math.ceil((retryAt - Date.now()) / 1000);
      retry.ariaDisabled = seconds > 0 ? 'true' : null;
      retry.textContent = seconds > 0 ? `Try again in ${seconds} s` : 'Try again';
      if (seconds <= 0) clearInterval(countdown);
    }
    if (retryAt) countdown = window.setInterval(wait, 1000);
    wait();
  }

  // --- The layer ---
  // The toolbar wraps at some widths and scrolls with the page on short screens.
  const measure = () => layer.style.setProperty('--shipyard-top', `${toolbar.offsetTop + toolbar.offsetHeight + 8}px`);
  const layout = new ResizeObserver(() => { measure(); viewer.resize(); });
  layout.observe(stage);
  layout.observe(toolbar);
  layout.observe(shell);

  // Everything under the layer would still take the focus, unseen.
  function obstruct(on: boolean) {
    for (const node of covered) {
      // A lost renderer keeps its canvas out of reach until the page reloads.
      if (!(node.id === 'space-canvas' && recovery && !recovery.hidden)) node.inert = false;
    }
    covered = on ? [...shell.children].filter((node): node is HTMLElement =>
      node instanceof HTMLElement && node !== toolbar && node !== layer && node !== recovery && !node.inert) : [];
    for (const node of covered) node.inert = true;
  }

  // Runs ahead of the drawer, which also closes on Escape.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || !inspected || shell.inert) return;
    if (event.target !== document.body && !shell.contains(event.target as Node)) return;
    event.preventDefault();
    close();
  }, { signal, capture: true });

  function setActive(next: boolean) {
    if (next === active || (next && signal.aborted)) return;
    active = next;
    if (!next) close();
    layer.hidden = layer.inert = !next;
    obstruct(next);
    if (next) measure();
  }

  /** Say on the ship's card that its flight is loading or could not start. */
  function setBusy(message = '', failed = false) {
    loading = !!message && !failed;
    if (!message) requested = undefined;
    const own = requested && cards.get(requested)?.note;
    for (const { note } of cards.values()) note.hidden = note !== own;
    general.hidden = !message || !!own;
    busyNote.hidden = !message;
    for (const note of [own || general, busyNote]) {
      note.textContent = message;
      note.classList.toggle('is-error', failed);
    }
    announcer.textContent = message;
    for (const start of [depart, ...[...cards.values()].map(({ fly }) => fly)]) {
      if (start) start.ariaDisabled = loading ? 'true' : null;
    }
  }

  shell.append(layer);
  signal.addEventListener('abort', () => {
    setActive(false);
    clearInterval(countdown);
    layout.disconnect();
    viewer.dispose();
    layer.remove();
  }, { once: true });
  return {
    setActive,
    setBusy,
    /** The inspector covers the scene, which has no reason to draw. */
    get inspecting() { return !!inspected; },
  };
}
