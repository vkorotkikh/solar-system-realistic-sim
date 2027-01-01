import type { WebGLRenderer } from 'three';
import { locate, type CatalogShip, type ShipView } from './shipCatalog';
import { embedModelPage, fetchModelPage, hostStyle, ShipError, timedOut, viewerFailed } from './modelPage';

const DEADLINE_S = 60;
const PANELS_FIT = 1280;

type Phase = 'loading' | 'ready' | 'failed';
export type ViewerState = { phase: 'loading' | 'ready' } | { phase: 'failed'; error: ShipError };

export interface ShipViewerOptions {
  stage: HTMLElement;
  backendOrigin: string;
  pixelRatio(width: number, height: number): number;
  onState(state: ViewerState): void;
  /** A page of ours opened, or the visitor moved around inside it. Its range and
   * calculator pages are no particular view of a ship. */
  onNavigate(href: string, place: ReturnType<typeof locate>): void;
  onFly(id: string): void;
  onClose(): void;
}

interface Session {
  ship: CatalogShip;
  phase: Phase;
  request: AbortController;
  timer?: number;
  frame?: HTMLIFrameElement;
  blobUrl?: string;
  error?: ShipError;
}

// The part of the Navigation API used here. TypeScript 5.9 has no types for it.
interface NavigateEvent extends Event {
  navigationType: string;
  downloadRequest: string | null;
  destination: { url: string };
}

const title = (ship: CatalogShip) => ship.name + ' in 3D';

export function modelUrl(ship: CatalogShip, backendOrigin: string) {
  return `${backendOrigin}/shipyard/${ship.id}`;
}

/** One ship page at a time, in one frame. Each load is its own session, so a
 * late response, timer or message from an earlier one can never act on the next. */
export function createShipViewer({ stage, backendOrigin, pixelRatio, onState, onNavigate, onFly, onClose }: ShipViewerOptions) {
  // Validated and ready to embed. Kept as blobs, since a page is 20 to 30 MB of text.
  const models = new Map<string, Blob>();
  let limited: ShipError | undefined;
  let session: Session | undefined;
  let showing = false;

  function report() {
    if (!showing || !session) return;
    onState(session.phase === 'failed' ? { phase: 'failed', error: session.error! } : { phase: session.phase });
  }

  function begin(ship: CatalogShip) {
    drop();
    const next: Session = { ship, phase: 'loading', request: new AbortController() };
    next.timer = window.setTimeout(() => fail(next, timedOut(ship, DEADLINE_S)), DEADLINE_S * 1000);
    session = next;
    report();
    return next;
  }

  function release(old: Session) {
    old.request.abort();
    clearTimeout(old.timer);
    if (old.frame) {
      // Browsers cap the live contexts of a tab, and the oldest one is the solar
      // system. Hand a page's context back now instead of at garbage collection.
      for (const canvas of old.frame.contentDocument?.querySelectorAll('canvas') ?? []) {
        canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      }
      old.frame.remove();
      old.frame = undefined;
    }
    if (old.blobUrl) URL.revokeObjectURL(old.blobUrl);
    old.blobUrl = undefined;
  }

  function drop() {
    if (!session) return;
    release(session);
    session = undefined;
  }

  function fail(from: Session, error: ShipError) {
    if (from !== session || from.phase === 'failed') return;
    from.phase = 'failed';
    from.error = error;
    release(from);
    report();
  }

  function ready(from: Session) {
    clearTimeout(from.timer);
    from.phase = 'ready';
    report();
  }

  function mount(from: Session, src: string) {
    const frame = document.createElement('iframe');
    frame.title = title(from.ship);
    frame.src = src; // Before insertion, so that opening a ship adds no history entry.
    from.frame = frame;
    return frame;
  }

  // Our own pages are same-origin. Reach in for Escape, links back to the app and lost graphics.
  function openPage(ship: CatalogShip, view: ShipView) {
    const href = (ship.pages![view] ?? ship.pages!.cutaway)!;
    const current = session?.ship.pages && session.phase === 'ready' ? session.frame?.contentWindow : undefined;
    if (current) {
      const from = new URL(current.location.href), to = new URL(href, location.href);
      if (from.pathname === to.pathname) {
        session!.ship = ship;
        // An explorer without a fragment still has to leave the cutaway that is showing.
        current.location.replace(to.hash ? to.href : to.href + '#');
        return;
      }
    }
    const next = begin(ship);
    const frame = mount(next, href);
    frame.addEventListener('load', () => {
      const page = frame.contentDocument;
      if (next !== session || next.phase === 'failed') return;
      if (next.phase === 'loading') {
        const canvas = page?.querySelector('canvas');
        if (!canvas) {
          fail(next, new ShipError(`${ship.name} did not open`, 'Its page is missing or could not load. Check the connection, then try again.'));
          return;
        }
        canvas.addEventListener('webglcontextlost', () => fail(next, viewerFailed('WebGL context lost')));
        // Hyperion's cutaway opens with two panels over the ship. Its own button brings them back.
        if (stage.clientWidth < PANELS_FIT) page!.querySelector<HTMLButtonElement>('#bare[aria-pressed=false]')?.click();
        ready(next);
      }
      if (!page) return;
      frame.contentWindow!.addEventListener('resize', resize, { capture: true });
      resize();
      page.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.repeat && !event.defaultPrevented) onClose();
      });
      page.addEventListener('click', event => {
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
        const id = link && new URL(link.href).searchParams.get('flight');
        // “Fly Scirocco” would otherwise start a second simulator inside the frame.
        if (!id || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        onFly(id);
      });
      // Each view a page shows would add a step to the tab's history, and Back
      // would replay them after the ship is closed. Replace the entry instead.
      const { navigation } = frame.contentWindow as Window & { navigation?: EventTarget };
      navigation?.addEventListener('navigate', event => {
        const { navigationType, cancelable, downloadRequest, destination } = event as NavigateEvent;
        if (navigationType !== 'push' || !cancelable || downloadRequest !== null) return;
        event.preventDefault();
        frame.contentWindow!.location.replace(destination.url);
      });
      function located() {
        if (next !== session) return;
        const { href } = frame.contentWindow!.location;
        const place = locate(href);
        if (place) {
          next.ship = place.ship;
          frame.title = title(place.ship);
        }
        onNavigate(href, place);
      }
      frame.contentWindow!.addEventListener('hashchange', located);
      located();
    });
    stage.append(frame);
  }

  async function openModel(ship: CatalogShip) {
    if (session?.ship === ship && session.phase !== 'failed') {
      setVisible();
      report();
      return;
    }
    const next = begin(ship);
    const { signal } = next.request;
    try {
      let page = models.get(ship.id);
      if (!page) {
        // Both ships share the backend's allowance.
        if (limited && limited.retryAt > Date.now()) throw limited;
        const [text, style] = await Promise.all([
          fetchModelPage(modelUrl(ship, backendOrigin), ship, signal), hostStyle(signal),
        ]);
        if (next !== session) return;
        page = embedModelPage(text, style);
        models.set(ship.id, page);
      }
      next.blobUrl = URL.createObjectURL(page);
      const frame = mount(next, next.blobUrl + ship.model);
      // The backend's sandbox header does not travel with the blob.
      frame.setAttribute('sandbox', 'allow-scripts');
      stage.append(frame);
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ShipError && error.retryAt) limited = error;
      fail(next, error instanceof ShipError ? error
        : new ShipError(`${ship.name} did not open`, error instanceof Error ? error.message.slice(0, 200) : 'Try again.'));
    }
  }

  function setVisible() {
    if (session?.phase !== 'ready' || session.ship.pages) return;
    const frame = session.frame!;
    const ratio = showing && frame.clientWidth && frame.clientHeight
      ? pixelRatio(frame.clientWidth, frame.clientHeight) : undefined;
    frame.contentWindow?.postMessage({ type: 'shipyard:visible', visible: showing, pixelRatio: ratio }, '*');
  }

  // Local explorer pages expose their own renderer. Keep their camera, selected deck and controls intact.
  // The two sandboxed model pages instead receive a number through the existing visibility protocol.
  function resize() {
    if (!showing || session?.phase !== 'ready') return;
    if (!session.ship.pages) return setVisible();
    const frame = session.frame!;
    if (!frame.contentDocument) return;
    const view = frame.contentWindow as Window & {
      shipViewer?: { renderer: WebGLRenderer; render?(): void };
    };
    const viewer = view.shipViewer;
    if (!viewer) return;
    const { renderer } = viewer;
    const canvas = renderer.domElement;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = pixelRatio(w, h);
    if (renderer.getPixelRatio() === ratio &&
        canvas.width === Math.floor(w * ratio) && canvas.height === Math.floor(h * ratio)) return;
    renderer.setDrawingBufferSize(w, h, ratio);
    viewer.render?.();
  }

  // Every sandboxed page reports the origin "null". Only the window identifies the sender.
  function receive(event: MessageEvent) {
    const from = session;
    if (!from || from.ship.pages || !event.source || event.source !== from.frame?.contentWindow) return;
    const message = event.data as { type?: unknown; reason?: unknown } | null;
    if (message?.type === 'shipyard:ready' && from.phase === 'loading') {
      ready(from);
      setVisible();
    } else if (message?.type === 'shipyard:failed') {
      fail(from, viewerFailed(message.reason));
    } else if (message?.type === 'shipyard:close' && from.phase === 'ready' && showing) {
      onClose();
    }
  }
  window.addEventListener('message', receive);

  return {
    resize,
    open(ship: CatalogShip, view: ShipView) {
      showing = true;
      if (ship.pages) openPage(ship, view);
      else void openModel(ship);
    },
    /** Stop drawing. A model page keeps its built scene for the next visit. The
     * others have no way to pause from outside, so they are taken down. */
    close() {
      showing = false;
      if (session?.ship.pages) drop();
      else setVisible();
    },
    dispose() {
      showing = false;
      window.removeEventListener('message', receive);
      drop();
      models.clear();
    },
  };
}
