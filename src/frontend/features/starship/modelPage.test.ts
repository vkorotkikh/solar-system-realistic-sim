import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { embedModelPage, fetchModelPage, ShipError, viewerFailed } from './modelPage';
import { ships } from './shipCatalog';

const drover = ships.find(ship => ship.id === 'drover')!;
const page = '<html><head><meta name="shipyard-protocol" content="1"><title>Drover</title></head><body><canvas></canvas></body></html>';
const backend = 'http://127.0.0.1:8042';
const respond = (body: string, init?: ResponseInit) => vi.stubGlobal('fetch', async () => new Response(body, init));
const load = (origin = backend) => fetchModelPage(origin + '/shipyard/drover', drover, new AbortController().signal);
async function failure(origin?: string): Promise<ShipError> {
  return load(origin).then(() => { throw new Error('Expected a failure'); }, error => error);
}

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://app.test' });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('ship pages from the backend', () => {
  it('accepts one protocol 1 page and opts it into embedding once', async () => {
    respond(page);
    const text = await load();
    expect(text).toBe(page);
    const embedded = embedModelPage(text, ':root{--app-bg:#000}');
    expect(embedded.type).toBe('text/html;charset=utf-8');
    expect(await embedded.text()).toBe(page
      .replace('</head>', '<style>:root{--app-bg:#000}</style></head>').replace('<body>', '<body data-embed>'));
  });

  it.each([
    ['no protocol tag', page.replace(/<meta[^>]*>/, '')],
    ['another protocol', page.replace('content="1"', 'content="2"')],
    ['the tag outside the head', page.replace(/<meta[^>]*>/, '').replace('<canvas>', '<meta name="shipyard-protocol" content="1"><canvas>')],
    ['no bare body', page.replace('<body>', '<body data-embed>')],
    ['two bodies', page.replace('<canvas>', '<body><canvas>')],
    ['an empty answer', ''],
  ])('rejects %s', async (_case, body) => {
    respond(body);
    expect((await failure()).message).toBe('The backend sent a page that can’t be shown here');
  });

  it.each([
    [401, 'sign-in'], [403, 'refused'], [404, 'no model of Drover Heavy'], [500, 'could not build'], [503, 'could not build'], [418, '418'],
  ])('explains HTTP %i', async (status, words) => {
    respond('{"detail":{"code":"x","message":"internal"}}', { status });
    const error = await failure();
    expect(error).toBeInstanceOf(ShipError);
    expect(error.message).toContain(words);
    expect(error.detail).not.toContain('internal');
    expect(error.retryAt).toBe(0);
  });

  it.each([
    ['17', 17], ['0', 1], [null, 60], ['soon', 60], ['Thu, 01 Jan 2026 00:00:30 GMT', 30],
  ])('waits out a 429 with Retry-After %s', async (header, seconds) => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    respond('{}', { status: 429, headers: header === null ? {} : { 'Retry-After': header } });
    expect((await failure()).retryAt).toBe(Date.now() + seconds * 1000);
  });

  it('tells no backend, an unreachable one and a lost connection apart', async () => {
    const own = 'https://app.test';
    // An unset origin is this page's own. A static host answers 404, Vite sends the app itself.
    respond('Not found', { status: 404 });
    expect((await failure(own)).message).toBe('Drover Heavy needs the simulation backend');
    respond('<html><head></head><body></body></html>');
    expect((await failure(own)).message).toBe('Drover Heavy needs the simulation backend');
    respond('{"detail":{"code":"shipyard_unknown_ship"}}', { status: 404 });
    expect((await failure(own)).message).toBe('This backend has no model of Drover Heavy');

    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    expect((await failure(own)).message).toBe('Drover Heavy needs the simulation backend');
    const error = await failure();
    expect(error.message).toBe('No answer from the backend at ' + backend);
    expect(error.detail).toContain('npm run dev:full');
    expect(error.detail).toContain('https://app.test');
    vi.stubGlobal('navigator', { onLine: false });
    expect((await failure()).message).toBe('You are offline');
  });

  it('bounds the reason a page gives for its failure', () => {
    expect(viewerFailed('x'.repeat(5_000)).detail).toHaveLength(200);
    expect(viewerFailed({ html: '<img>' }).detail).toBe('The page gave no reason.');
    expect(viewerFailed('WebGL context lost').message).toContain('graphics connection');
  });
});
