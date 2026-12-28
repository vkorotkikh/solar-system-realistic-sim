import hyperion from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { fleet } from './fleetPicker';
import type { FlightVehicle } from './vehicles';

// Keep the geometry, poses and WebGL code behind the lazy boarding import.
// A parity test checks the public names against every deck's walkStations.
const stations = {
  5: ['cinema', 'games'],
  7: ['trauma', 'imaging', 'ward'],
  8: ['air', 'water', 'controls'],
  9: ['command', 'watch', 'operations', 'capsule', 'flight', 'helm', 'director', 'boarding', 'prep'],
  10: ['run', 'strength', 'drills'],
  11: ['quarters', 'bunks'],
  12: ['quarters', 'bunks'],
  13: ['armor', 'goliath'],
  20: ['control', 'readouts', 'projectors', 'seats', 'catwalk', 'backup', 'machinery'],
} as const;
type Station = typeof stations[keyof typeof stations][number];
export const stationNames: Readonly<Partial<Record<number, readonly Station[]>>> = stations;

export type Boarding =
  | { aboard: 'walk'; deck: number; station: Station }
  | { aboard: 'stack' | 'deck' | 'walk'; deck?: number; station?: never }
  | { aboard: 'hangar' | 'catwalk' | 'kite' | 'kite-hull'; deck?: never; station?: never };

export type LaunchIntent = { vehicle: FlightVehicle } & (
  | { view?: 'ship' | 'aft' | 'map' | 'bay' | 'dropships'; aboard?: never }
  | (Boarding & { view?: never })
);

export const launchFields = ['flight', 'view', 'aboard', 'deck', 'station'];

/** Direct links can also carry independent simulator settings. Only these five
 * fields belong to flight, and no launch field can have two meanings. */
export function parseLaunch(query: URLSearchParams): LaunchIntent | undefined {
  if (launchFields.some(key => query.getAll(key).length > 1)) return;
  const id = query.get('flight');
  const vehicle = fleet.find(({ ship }) => ship.id === id || ship.name.toLowerCase() === id)?.ship;
  if (!vehicle) return;

  const view = query.get('view'), aboard = query.get('aboard');
  const raw = query.get('deck'), station = query.get('station');
  const carrier = vehicle.id === 'scirocco';
  // Older fleet links request a walk or bay even on ships without interiors.
  // Keep their plain Mars start, never substitute another ship's facilities.
  if ((vehicle.id === 'pavonis' || vehicle.id === 'ascraeus') && aboard === 'walk' && (view === null || view === 'bay')
    && raw === null && station === null) return { vehicle };

  if (aboard === null) {
    if (raw !== null || station !== null) return;
    if (view === null) return { vehicle };
    if (view === 'ship' || view === 'aft' || view === 'map') return { vehicle, view };
    if (carrier && (view === 'bay' || view === 'dropships')) return { vehicle, view: 'dropships' };
    if (vehicle.hasHangar && view === 'bay') return { vehicle, view };
    return;
  }

  if (view !== null || (!carrier && !vehicle.hasHangar)) return;
  if (aboard === 'hangar' || aboard === 'catwalk' || aboard === 'kite' || aboard === 'kite-hull') {
    return vehicle.hasHangar && raw === null && station === null ? { vehicle, aboard } : undefined;
  }
  if (aboard !== 'walk' && aboard !== 'stack' && aboard !== 'deck') return;
  const deck = raw === null ? undefined : Number(raw);
  if (deck !== undefined && (!Number.isInteger(deck) || String(deck) !== raw
    || deck < 1 || deck > (carrier ? 20 : hyperion.decks.length))) return;
  if (station === null) return { vehicle, aboard, deck };
  if (carrier && aboard === 'walk' && deck) {
    const stop = stationNames[deck]?.find(name => name === station);
    if (stop) return { vehicle, aboard, deck, station: stop };
  }
}

/** A frame can only ask to open the local simulator, never an arbitrary
 * same-origin page or a second set of application settings. */
export function frameLaunch(target: URL, app: URL): LaunchIntent | undefined {
  const root = new URL('./', app);
  if (target.origin !== app.origin || target.protocol !== app.protocol || target.username || target.password
    || (target.pathname !== root.pathname && target.pathname !== root.pathname + 'index.html')) return;
  for (const key of target.searchParams.keys()) if (!launchFields.includes(key)) return;
  return parseLaunch(target.searchParams);
}
