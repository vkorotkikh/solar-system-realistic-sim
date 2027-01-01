import { expect, it } from 'vitest';
import { fleet } from './fleetPicker';
import { carrierDecks, walkStations } from './interior/carrierDeck';
import { frameLaunch, parseLaunch, stationNames } from './launchIntent';
import { arsia, ascraeus, pavonis, scirocco } from './vehicles';

const direct = (query: string) => parseLaunch(new URLSearchParams(query));
const app = new URL('https://sim.test/base/index.html?tab=starship#ships');
const frame = (query: string) => frameLaunch(new URL('./?' + query, app), app);

it('uses only the five flight models, with their ids and display aliases', () => {
  for (const { ship } of fleet) {
    for (const name of [ship.id, ship.name.toLowerCase()]) {
      expect(direct('flight=' + name)?.vehicle).toBe(ship);
      expect(frame('flight=' + name)?.vehicle).toBe(ship);
    }
  }
  expect(direct('flight=acheron&view=map&renderScale=1')).toEqual({ vehicle: ascraeus, view: 'map' });
  expect(direct('flight=pavonis&aboard=walk')).toEqual({ vehicle: pavonis });
  expect(direct('flight=ascraeus&aboard=walk&view=bay')).toEqual({ vehicle: ascraeus });
});

it('matches every live station without putting the interior model in the startup bundle', () => {
  expect(carrierDecks).toHaveLength(20);
  for (const [i, { id }] of carrierDecks.entries()) {
    const deck = i + 1;
    const names = walkStations[id]?.map(stop => stop.name.toLowerCase());
    expect(stationNames[deck]).toEqual(names);
    for (const station of names ?? []) {
      const query = `flight=scirocco&aboard=walk&deck=${deck}&station=${station}`;
      const expected = { vehicle: scirocco, aboard: 'walk', deck, station };
      expect(direct(query)).toEqual(expected);
      expect(frame(query)).toEqual(expected);
    }
  }
});

it('resolves the bay by hull and keeps valid deck, hangar and camera modes', () => {
  for (const view of ['ship', 'aft', 'map', 'bay']) {
    expect(frame('flight=hyperion&view=' + view)).toEqual({ vehicle: arsia, view });
  }
  for (const view of ['bay', 'dropships']) {
    expect(direct('flight=scirocco&view=' + view)).toEqual({ vehicle: scirocco, view: 'dropships' });
  }
  for (const aboard of ['hangar', 'catwalk', 'kite', 'kite-hull']) {
    expect(frame('flight=arsia&aboard=' + aboard)).toEqual({ vehicle: arsia, aboard });
  }
  for (const aboard of ['stack', 'deck', 'walk']) {
    expect(direct('flight=arsia&deck=32&aboard=' + aboard)).toEqual({ vehicle: arsia, deck: 32, aboard });
    expect(frame('flight=scirocco&deck=1&aboard=' + aboard)).toEqual({ vehicle: scirocco, deck: 1, aboard });
  }
});

it('rejects ambiguous, malformed, misplaced and unavailable destinations on both paths', () => {
  for (const query of [
    'tab=starship', 'flight=', 'flight=fleet', 'flight=drover', 'flight=starship', 'flight=unknown',
    'flight=arsia&flight=arsia', 'flight=arsia&view=map&view=aft', 'flight=kite&view=drop', 'flight=kite&aboard=walk',
    'flight=hyperion&view=dropships', 'flight=hyperion&aboard=walk&deck=33',
    'flight=hyperion&aboard=walk&deck=9&station=helm', 'flight=arsia&aboard=catwalk&deck=3',
    ...['view=', 'view=free', 'view=drop', 'deck=2', 'station=helm', 'aboard=hangar',
      'aboard=', 'aboard=walk&view=map', 'aboard=deck&deck=9&station=helm',
      'aboard=walk&deck=9&station=bogus', 'aboard=walk&deck=13&station=helm',
      ...['', '0', '-1', '1.5', '2e1', '0x10', '21', '9&deck=10'].map(deck => 'aboard=walk&deck=' + deck),
    ].map(tail => 'flight=scirocco&' + tail),
  ]) {
    expect(direct(query), query).toBeUndefined();
    expect(frame(query), query).toBeUndefined();
  }
});

it('only accepts links to this simulator under its deployment base', () => {
  for (const target of ['https://other.test/base/', '//sim.test:8080/base/', 'http://sim.test/base/',
    'https://user@sim.test/base/', 'javascript:alert(1)', '/base/other.html', '/', '/other/index.html']) {
    expect(frameLaunch(new URL(target + '?flight=scirocco', app), app), target).toBeUndefined();
  }
  expect(frame('flight=scirocco&burn=5')).toBeUndefined();
  expect(frameLaunch(new URL('index.html?flight=arsia', app), app)).toEqual({ vehicle: arsia });
});
