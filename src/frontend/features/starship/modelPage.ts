import type { CatalogShip } from './shipCatalog';

// The host's half of shipyard viewer protocol 1 (docs/plans/shipyard-viewer.md):
// fetch a ship page from the backend, check it and prepare it for a sandboxed frame.

const PROTOCOL = '<meta name="shipyard-protocol" content="1">';
const BODY = '<body>';
const MAX_REASON = 200;
const DEFAULT_WAIT_S = 60; // The backend's quota window, for a 429 that names no interval.

/** A failure the person can read and act on. A rate limit also says when to come back. */
export class ShipError extends Error {
  constructor(message: string, readonly detail: string, readonly retryAt = 0) { super(message); }
}

const START = 'Start it with npm run dev:full, then try again.';

function noBackend(ship: CatalogShip) {
  return new ShipError(`${ship.name} needs the simulation backend`,
    `The backend builds this ship’s model, and none is connected to this page. ${START} The Martian ships open without it.`);
}

function malformed() {
  return new ShipError('The backend sent a page that can’t be shown here',
    'It is not a ship page this version understands. Update and restart the backend, then try again.');
}

export function timedOut(ship: CatalogShip, seconds: number) {
  return new ShipError(`${ship.name} did not open within ${seconds} seconds`,
    'The computer or the connection may be busy. Try again, or open the ship in a new tab.');
}

/** A page's own account of what went wrong. It is untrusted text. */
export function viewerFailed(reason: unknown) {
  const text = typeof reason === 'string' ? reason.slice(0, MAX_REASON) : '';
  if (text === 'WebGL context lost') {
    return new ShipError('The graphics connection to this ship was lost', 'Try again to rebuild the view.');
  }
  return new ShipError('The 3D viewer could not start', text || 'The page gave no reason.');
}

function retryAfter(value: string | null) {
  const seconds = value === null || !value.trim() ? NaN
    : /^\d+$/.test(value.trim()) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : DEFAULT_WAIT_S;
}

async function refused(response: Response, ship: CatalogShip, unset: boolean) {
  const { status } = response;
  if (status === 429) {
    const waitS = retryAfter(response.headers.get('Retry-After'));
    return new ShipError('Too many ship pages were opened in the last minute', 'The backend limits them.', Date.now() + waitS * 1000);
  }
  if (status === 401) {
    return new ShipError('The backend asks for a sign-in',
      'This page has no way to sign in. A backend on your own computer needs no key. Start one with npm run dev:full, then try again.');
  }
  if (status === 403) {
    return new ShipError('The backend refused this page', `Allow ${location.origin} on the backend, then try again.`);
  }
  if (status === 404) {
    const answer = await response.json().catch(() => null) as { detail?: { code?: unknown } } | null;
    if (unset && answer?.detail?.code !== 'shipyard_unknown_ship') return noBackend(ship);
    return new ShipError(`This backend has no model of ${ship.name}`, 'It may be older than this page. Update and restart it, then try again.');
  }
  if (status >= 500) {
    return new ShipError(`The backend could not build ${ship.name}`, 'Its log has the reason. Try again once it is fixed.');
  }
  return new ShipError(`The backend answered with an error (${status})`, 'Try again, or open the ship in a new tab.');
}

/** Fetch one ship page and return its text once it is known to be one. */
export async function fetchModelPage(url: string, ship: CatalogShip, signal: AbortSignal) {
  const { origin } = new URL(url);
  // An unset VITE_BACKEND_ORIGIN resolves to this page's own origin, which
  // serves the ship only behind a reverse proxy.
  const unset = origin === location.origin;
  let response: Response, text: string;
  try {
    response = await fetch(url, { signal });
    if (!response.ok) throw await refused(response, ship, unset);
    text = await response.text();
  } catch (error) {
    if (signal.aborted || error instanceof ShipError) throw error;
    if (unset) throw noBackend(ship);
    if (!navigator.onLine) {
      throw new ShipError('You are offline', `${ship.name} comes from the backend at ${origin}. Reconnect, then try again.`);
    }
    throw new ShipError(`No answer from the backend at ${origin}`,
      `It builds the model of ${ship.name}. ${START} If it is running, it may not allow requests from ${location.origin}.`);
  }
  const head = text.indexOf('</head>');
  const protocol = text.indexOf(PROTOCOL);
  const body = text.indexOf(BODY);
  if (protocol < 0 || protocol > head || body < head || text.indexOf(BODY, body + 1) >= 0) {
    throw unset && protocol < 0 ? noBackend(ship) : malformed();
  }
  return text;
}

/** Opt the page into the protocol and give it the app's colours and fonts. */
export function embedModelPage(text: string, style: string) {
  const head = text.indexOf('</head>');
  const body = text.indexOf(BODY);
  return new Blob([
    text.slice(0, head), `<style>${style}</style>`, text.slice(head, body), '<body data-embed>', text.slice(body + BODY.length),
  ], { type: 'text/html;charset=utf-8' });
}

const FONTS = [
  ['Chakra Petch', '500', 'chakra-petch-500-latin'],
  ['Chakra Petch', '600', 'chakra-petch-600-latin'],
  ['Oxanium', '500 700', 'oxanium-latin'],
];
const FONT_TIMEOUT_MS = 5_000;
// The page's two panels need 680 px. Beside the control panel that hides most of the ship.
const PANELS = '@media (min-width:901px) and (max-width:1279px){body[data-embed] #left{width:240px}body[data-embed] #right{width:270px}}';

/** The sandboxed page has no origin, so the app's fonts travel inside it.
 * A font that fails leaves the page's own fallback in place. */
export async function hostStyle(signal: AbortSignal) {
  const theme = getComputedStyle(document.documentElement);
  const colours = ['bg', 'panel', 'line', 'text'].map(name => `--app-${name}:${theme.getPropertyValue('--color-' + name).trim()}`);
  const faces = await Promise.all(FONTS.map(async ([family, weight, file]) => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}fonts/${file}.woff2`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(FONT_TIMEOUT_MS)]),
      });
      if (!response.ok) return '';
      const bytes = new Uint8Array(await response.arrayBuffer());
      const data = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
      return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
    } catch {
      return '';
    }
  }));
  return `:root{${colours.join(';')}}${PANELS}${faces.join('')}`;
}
