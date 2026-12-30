import { fleet } from '../flight/fleetPicker';
import { DROPSHIP_STATIONS, kite, type FlightVehicle } from '../flight/vehicles';
import arsiaCard from '../flight/arsia.webp';
import pavonisCard from '../flight/pavonis.webp';
import ascraeusCard from '../flight/ascraeus.webp';
import sciroccoCard from '../flight/scirocco.webp';
import kiteCard from '../flight/kite.webp';
import starshipCard from './starship.webp';
import droverCard from './drover.webp';
// backend/tests/test_shipyard_gallery.py holds these to the Python models.
import figures from './modelFigures.json';
import { inspectionNozzles } from './inspectionNozzles';

export type ShipView = 'explorer' | 'cutaway';

export type CatalogShip = {
  id: string;
  name: string;
  kind: string;
  badge: 'Fiction' | 'Real' | 'Concept';
  picture: string;
  lengthM: number;
  facts: [label: string, value: string][];
  /** Our own static pages. */
  pages?: { [view in ShipView]?: string };
  /** For a ship without them, the backend's page for its id opens at this view. */
  model?: string;
} & (
  | { flight: FlightVehicle }
  | { flight?: undefined; inspectionNozzles: number[][] }
);

const count = new Intl.NumberFormat('en');
const cards = { arsia: arsiaCard, pavonis: pavonisCard, ascraeus: ascraeusCard, scirocco: sciroccoCard, kite: kiteCard };

function cargo(ship: FlightVehicle) {
  if (ship.hasHangar) return kite.name + ' corvette';
  if (ship.marines) return `${ship.marines} marines, ${DROPSHIP_STATIONS.length} dropships`;
  return undefined;
}

const martian: CatalogShip[] = fleet.map(({ ship, type, guide, section }) => {
  const carries = cargo(ship);
  return {
    id: ship.id, name: ship.name, kind: type, badge: 'Fiction', picture: cards[ship.id], lengthM: ship.lengthM,
    facts: [
      ['Crew', count.format(ship.crew.complement)],
      ['Peak acceleration', ship.maxGravityG + ' g'],
      ...(carries ? [['Carries', carries] as [string, string]] : []),
    ],
    flight: ship,
    // Kite is one page: its explorer opens on the only cutaway there is.
    pages: guide === section ? { cutaway: section } : { explorer: guide, cutaway: section },
  };
});

const { starship, drover } = figures;
export const ships: readonly CatalogShip[] = [
  ...martian,
  {
    id: 'starship', name: 'Starship Block 3', kind: 'SpaceX upper stage', badge: 'Real',
    picture: starshipCard, lengthM: starship.lengthM,
    facts: [['Crew', 'None'], ['Engines', starship.engines + ' Raptors']],
    inspectionNozzles: inspectionNozzles.starship, model: '#' + starship.cutaway,
  },
  {
    id: 'drover', name: 'Drover Heavy', kind: 'nuclear thermal transport', badge: 'Concept',
    picture: droverCard, lengthM: drover.lengthM,
    facts: [
      ['Crew', count.format(drover.crew)], ['Engines', drover.engines + ' nuclear'],
      ['Carries', drover.starships + ' Starships as quarters'],
    ],
    inspectionNozzles: inspectionNozzles.drover, model: '#' + drover.cutaway,
  },
];

/** The ship and view that an explorer address shows. Pages switch both through their fragment,
 * for example from Pavonis to Acheron or from the exterior to a slice. */
export function locate(href: string): { ship: CatalogShip; view: ShipView } | undefined {
  const url = new URL(href);
  const fragment = url.hash.replace(/^#acheron\b/, '#ascraeus');
  let found: { ship: CatalogShip; view: ShipView } | undefined;
  let best = -2;
  for (const ship of ships) {
    for (const [view, page] of Object.entries(ship.pages ?? {})) {
      const target = new URL(page, href);
      // The longest matching fragment wins. Any other fragment still belongs to the page.
      const match = fragment.startsWith(target.hash) ? target.hash.length : -1;
      if (target.pathname !== url.pathname || match <= best) continue;
      best = match;
      found = { ship, view: view as ShipView };
    }
  }
  return found;
}
