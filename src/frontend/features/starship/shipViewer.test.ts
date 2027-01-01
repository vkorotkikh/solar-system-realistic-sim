import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ships } from './shipCatalog';
import { createShipViewer, type ViewerState } from './shipViewer';

// The browser suite covers real frames and WebGL. This drives the timing and
// the message rules, which need stale windows and a minute that passes at once.
class FrameStub extends EventTarget {
  title = '';
  src = '';
  clientWidth = 800;
  clientHeight = 600;
  attributes = new Map<string, string>();
  connected = false;
  contentDocument = null;
  contentWindow = { postMessage: vi.fn() };
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  remove() { this.connected = false; }
}

const page = '<head><meta name="shipyard-protocol" content="1"></head><body>';
const starship = ships.find(ship => ship.id === 'starship')!, drover = ships.find(ship => ship.id === 'drover')!;
let frames: FrameStub[], browser: EventTarget, requests: { url: string; signal: AbortSignal }[], answer: () => Promise<Response>;

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  requests = [];
  answer = async () => new Response(page);
  browser = Object.assign(new EventTarget(), {
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
  });
  vi.stubGlobal('window', browser);
  vi.stubGlobal('location', { origin: 'https://app.test' });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '#000' }));
  vi.stubGlobal('document', { documentElement: {}, createElement: () => {
    const frame = new FrameStub();
    frames.push(frame);
    return frame;
  } });
  vi.stubGlobal('fetch', async (url: string, { signal }: { signal: AbortSignal }) => {
    if (url.includes('/fonts/')) return new Response('', { status: 404 });
    requests.push({ url, signal });
    return answer();
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function mount(pixelRatio = (_w: number, _h: number) => 1.5) {
  const states: ViewerState[] = [];
  const onClose = vi.fn();
  const viewer = createShipViewer({
    stage: { append: (frame: FrameStub) => { frame.connected = true; } } as unknown as HTMLElement,
    pixelRatio, backendOrigin: 'http://backend.test', onState: state => states.push(state), onClose, onNavigate: vi.fn(), onFly: vi.fn(),
  });
  return { viewer, states, onClose, phase: () => states.at(-1)?.phase, error: () => {
    const state = states.at(-1);
    return state?.phase === 'failed' ? state.error.message : undefined;
  } };
}
const settle = () => vi.advanceTimersByTimeAsync(0);
function send(frame: FrameStub | null, data: unknown) {
  browser.dispatchEvent(Object.assign(new Event('message'), { data, origin: 'null', source: frame?.contentWindow ?? null }));
}
const visibility = (frame: FrameStub) => frame.contentWindow.postMessage.mock.calls.map(([message]) => message.visible);

it('shows a sandboxed frame once it is ready, stops it on close and reuses it', async () => {
  const { viewer, phase } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  expect(requests.map(({ url }) => url)).toEqual(['http://backend.test/shipyard/drover']);
  const [frame] = frames;
  expect(frame.attributes.get('sandbox')).toBe('allow-scripts');
  expect(frame.src).toMatch(/^blob:.*#crew-cutaway$/);
  expect(phase()).toBe('loading');
  send(frame, { type: 'shipyard:ready' });
  expect(phase()).toBe('ready');
  viewer.close();
  viewer.open(drover, 'cutaway');
  expect(visibility(frame)).toEqual([true, false, true]);
  expect(frames).toHaveLength(1);
  expect(requests).toHaveLength(1);
});

it.each([starship, drover])('sends the current density to $name on resize and cached reopen', async ship => {
  let density = 1.5;
  const policy = vi.fn(() => density);
  const { viewer } = mount(policy);
  viewer.open(ship, 'cutaway');
  await settle();
  const [frame] = frames;
  send(frame, { type: 'shipyard:ready' });
  expect(policy).toHaveBeenCalledWith(800, 600);
  const sent = () => frame.contentWindow.postMessage.mock.lastCall?.[0];
  expect(sent()).toEqual({ type: 'shipyard:visible', visible: true, pixelRatio: 1.5 });
  frame.clientWidth = 900;
  density = 1;
  viewer.resize();
  expect(policy).toHaveBeenLastCalledWith(900, 600);
  expect(sent().pixelRatio).toBe(1);
  viewer.close();
  viewer.resize();
  expect(sent().visible).toBe(false);
  density = 0.5;
  viewer.open(ship, 'cutaway');
  expect(sent().pixelRatio).toBe(0.5);
  expect(frames).toHaveLength(1);
});

it.each(ships.filter(ship => ship.flight))('resizes the embedded $name renderer without navigating or redrawing twice', ship => {
  let density = 1.5;
  const { viewer } = mount(() => density);
  viewer.open(ship, 'cutaway');
  const [frame] = frames;
  const canvas = Object.assign(new EventTarget(), { clientWidth: 800, clientHeight: 600, width: 800, height: 600 });
  const page = Object.assign(new EventTarget(), { querySelector: () => canvas, querySelectorAll: () => [] });
  let current = 1;
  const render = vi.fn();
  const renderer = {
    domElement: canvas, getPixelRatio: () => current,
    setDrawingBufferSize: vi.fn((width: number, height: number, ratio: number) => {
      current = ratio;
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);
    }),
  };
  const href = new URL(frame.src, 'https://app.test/').href;
  const view = Object.assign(new EventTarget(), { location: { href }, shipViewer: { renderer, render } });
  Object.assign(frame, { contentWindow: view, contentDocument: page });
  frame.dispatchEvent(new Event('load'));
  viewer.resize();
  expect(render).toHaveBeenCalledOnce();
  expect(renderer.setDrawingBufferSize).toHaveBeenCalledWith(800, 600, 1.5);
  density = 2;
  viewer.resize();
  expect([canvas.width, canvas.height]).toEqual([1600, 1200]);
  canvas.clientWidth = 600;
  view.dispatchEvent(new Event('resize'));
  expect([canvas.width, canvas.height]).toEqual([1200, 1200]);
  expect(render).toHaveBeenCalledTimes(3);
  expect(view.location.href).toBe(href);
  viewer.close();
  expect(frame.connected).toBe(false);
});

it('keeps a frame that finishes loading after the visitor left stopped', async () => {
  const { viewer, states } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  viewer.close();
  const seen = states.length;
  send(frames[0], { type: 'shipyard:ready' });
  expect(visibility(frames[0])).toEqual([false]);
  expect(states).toHaveLength(seen);
});

it('replaces the frame and ignores everything the old one still says', async () => {
  const { viewer, phase, onClose } = mount();
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  viewer.open(drover, 'cutaway');
  await settle();
  send(frames[0], { type: 'shipyard:ready' });
  viewer.close();
  viewer.open(starship, 'cutaway');
  expect(frames[0].connected).toBe(false);
  expect(revoke).toHaveBeenCalledOnce();
  await settle();
  for (const source of [frames[0], null]) {
    send(source, { type: 'shipyard:ready' });
    send(source, { type: 'shipyard:failed', reason: 'stale' });
    send(source, { type: 'shipyard:close' });
  }
  expect(phase()).toBe('loading');
  send(frames[1], null);
  send(frames[1], { type: 'shipyard:close' }); // Not before it is ready.
  expect(onClose).not.toHaveBeenCalled();
  send(frames[1], { type: 'shipyard:ready' });
  expect(phase()).toBe('ready');
  send(frames[1], { type: 'shipyard:close' });
  expect(onClose).toHaveBeenCalledOnce();
});

it('drops an abandoned response when another ship was chosen', async () => {
  let release!: (response: Response) => void;
  answer = () => new Promise(resolve => { release = resolve; });
  const { viewer } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  const first = release;
  viewer.close();
  viewer.open(starship, 'cutaway');
  expect(requests[0].signal.aborted).toBe(true);
  first(new Response(page));
  await settle();
  expect(frames).toHaveLength(0);
});

it('gives the request and the viewer one minute between them', async () => {
  answer = async () => {
    await new Promise(resolve => { setTimeout(resolve, 40_000); });
    return new Response(page);
  };
  const { viewer, phase, error } = mount();
  viewer.open(drover, 'cutaway');
  await vi.advanceTimersByTimeAsync(40_000);
  expect(frames).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(19_999);
  expect(phase()).toBe('loading');
  await vi.advanceTimersByTimeAsync(1);
  expect(error()).toBe('Drover Heavy did not open within 60 seconds');
  expect(frames[0].connected).toBe(false);
  send(frames[0], { type: 'shipyard:ready' });
  expect(phase()).toBe('failed');
});

it('retries a viewer failure from the checked page and a bad page from the backend', async () => {
  const { viewer, phase, error } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  send(frames[0], { type: 'shipyard:ready' });
  send(frames[0], { type: 'shipyard:failed', reason: 'WebGL context lost' });
  expect(error()).toContain('graphics connection');
  expect(frames[0].connected).toBe(false);
  viewer.open(drover, 'cutaway');
  await settle();
  expect(phase()).toBe('loading');
  expect(frames).toHaveLength(2);
  expect(requests).toHaveLength(1);

  answer = async () => new Response('<body>');
  viewer.open(starship, 'cutaway');
  await settle();
  expect(error()).toContain('can’t be shown');
  answer = async () => new Response(page);
  viewer.open(starship, 'cutaway');
  await settle();
  expect(phase()).toBe('loading');
  expect(requests).toHaveLength(3);
});

it('holds both backend ships until a rate limit has passed', async () => {
  answer = async () => new Response('{}', { status: 429, headers: { 'Retry-After': '20' } });
  const { viewer, phase, error } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  expect(error()).toContain('Too many');
  viewer.close();
  answer = async () => new Response(page);
  viewer.open(starship, 'cutaway');
  await settle();
  expect(error()).toContain('Too many');
  expect(requests).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(20_000);
  viewer.open(starship, 'cutaway');
  await settle();
  expect(phase()).toBe('loading');
  expect(requests).toHaveLength(2);
});

it('disposal aborts the request, removes the frame and stops listening', async () => {
  const { viewer, states } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  viewer.dispose();
  expect(requests[0].signal.aborted).toBe(true);
  expect(frames[0].connected).toBe(false);
  const seen = states.length;
  send(frames[0], { type: 'shipyard:ready' });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(states).toHaveLength(seen);
});

it('opens one of our own pages after a model without reading the sandboxed frame', async () => {
  const { viewer, phase } = mount();
  viewer.open(drover, 'cutaway');
  await settle();
  send(frames[0], { type: 'shipyard:ready' });
  viewer.close();
  viewer.open(ships[0], 'cutaway');
  expect(frames[0].connected).toBe(false);
  expect(frames[1].src).toBe(ships[0].pages!.cutaway);
  expect(frames[1].attributes.has('sandbox')).toBe(false);
  expect(phase()).toBe('loading');
});
