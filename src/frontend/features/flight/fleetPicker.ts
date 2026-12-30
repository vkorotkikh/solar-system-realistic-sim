import precursorGuide from '../../../../backend/shipyard/Martian/battlecruiser-precursor/index.html?url';
import { arsia, pavonis, ascraeus, scirocco, kite, type FlightVehicle } from './vehicles';

export const arsiaYard = import.meta.env.DEV
  ? '/backend/shipyard/Martian/battlecruiser-heavy-v3/'
  : import.meta.env.BASE_URL + 'shipyard/arsia/';

const kiteGuide = arsiaYard + 'index.html#kite';
export const carrierYard = import.meta.env.DEV
  ? '/backend/shipyard/Martian/assault-carrier/'
  : import.meta.env.BASE_URL + 'shipyard/scirocco/';
const carrierGuide = carrierYard + 'index.html';
const marsExplorer = import.meta.env.DEV
  ? '/backend/shipyard/Martian/precursor/index.html'
  : import.meta.env.BASE_URL + 'shipyard/precursor/index.html';

export const fleet = [
  { ship: arsia, type: 'battlecruiser · Heavy V3', guide: arsiaYard + 'index.html',
    section: arsiaYard + 'views/shipyard.html#stack' },
  { ship: pavonis, type: 'battlecruiser · Precursor', guide: precursorGuide, section: precursorGuide + '#section' },
  { ship: ascraeus, type: 'battlecruiser · Precursor', guide: precursorGuide + '#ascraeus',
    section: precursorGuide + '#ascraeus/section' },
  { ship: scirocco, type: 'assault ship · troop carrier', guide: carrierGuide, section: carrierGuide + '#section' },
  { ship: kite, type: 'corvette', guide: kiteGuide, section: kiteGuide },
];

export function createFleetPicker(host: HTMLElement, signal: AbortSignal, onPick: (ship: FlightVehicle) => void) {
  const toggle = host.querySelector<HTMLButtonElement>('#flight-fleet-toggle')!;
  const menu = host.querySelector<HTMLElement>('#flight-fleet-menu')!;
  const note = host.querySelector<HTMLElement>('#flight-fleet-note')!;
  const search = host.querySelector('input')!;
  const status = host.querySelector('output')!;
  const empty = host.querySelector<HTMLElement>('#flight-fleet-empty')!;
  const guides = host.querySelector<HTMLElement>('#flight-fleet-guides')!;

  // This concept gallery stays available independently of the flyable ship filter.
  const explorer = document.createElement('a');
  explorer.href = marsExplorer;
  explorer.target = '_blank';
  explorer.rel = 'noopener';
  explorer.textContent = 'Mars precursor explorer ↗';
  explorer.setAttribute('aria-label', 'Mars precursor explorer (opens in a new tab)');
  guides.after(explorer);

  // Retain the launch cards and image URLs that ship in the initial HTML.
  const choices = fleet.map(({ ship, type, section }) => {
    const id = ship.id === 'arsia' ? 'flight-launch' : 'flight-launch-' + ship.id;
    const button = host.querySelector<HTMLButtonElement>('#' + id)!;
    const title = button.querySelector('span span')!;
    button.addEventListener('click', () => onPick(ship), { signal });

    const link = document.createElement('a');
    link.href = section;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = ship.name + ' ↗';
    link.setAttribute('aria-label', `Explore ${ship.name} in section (opens in a new tab)`);
    guides.append(link);
    return { ship, button, title, link, keywords: `${ship.name} ${ship.id} ${type} ${ship.lengthM} m`.toLowerCase() };
  });

  function filter() {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const { button, link, keywords } of choices) {
      button.hidden = !keywords.includes(query);
      link.hidden = button.hidden;
      if (!button.hidden) count++;
    }
    guides.hidden = count === 0;
    empty.hidden = count > 0;
    status.textContent = count ? `${count} ${count === 1 ? 'ship' : 'ships'}` : empty.textContent;
  }

  function expand(open: boolean) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    search.value = '';
    filter();
  }

  function busy(flag: boolean) {
    toggle.disabled = search.disabled = flag;
    for (const { button } of choices) button.disabled = flag || button.ariaCurrent === 'true';
  }

  function show(current?: FlightVehicle) {
    toggle.hidden = note.hidden = !current;
    if (current) search.setAttribute('aria-describedby', note.id);
    else search.removeAttribute('aria-describedby');
    for (const { ship, button, title } of choices) {
      const selected = ship.id === current?.id;
      button.ariaCurrent = selected ? 'true' : null;
      title.textContent = (selected ? 'Flying ' : 'Fly ') + ship.name;
      if (selected) toggle.querySelector('img')!.src = button.querySelector('img')!.src;
    }
    busy(false);
    expand(!current);
  }

  toggle.addEventListener('click', () => {
    expand(menu.hidden);
    if (!menu.hidden) search.focus();
  }, { signal });
  search.addEventListener('input', filter, { signal });
  host.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || menu.hidden) return;
    if (event.key === 'Escape') {
      if (search.value) {
        search.value = '';
        filter();
        search.focus();
      } else if (!toggle.hidden) {
        expand(false);
        toggle.focus();
      } else return;
      event.preventDefault();
      return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const stops = [search, ...choices.map(({ button }) => button).filter(b => !b.hidden && !b.disabled)];
    const index = stops.findIndex(node => node === event.target);
    if (index < 0) return;
    event.preventDefault();
    stops[(index + (event.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
  }, { signal });

  show();
  return {
    show, busy,
    focus(vehicle: FlightVehicle) {
      if (!menu.hidden) choices.find(({ ship }) => ship.id === vehicle.id)?.button.focus();
      else toggle.focus();
    },
  };
}
