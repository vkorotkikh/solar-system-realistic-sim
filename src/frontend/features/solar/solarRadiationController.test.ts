import { afterEach, expect, it, vi } from 'vitest';
import { fetchSolarRadiation, type RadiationSnapshot } from './solarRadiationClient';
import { createSolarRadiationController } from './solarRadiationController';
import { mountSolarRadiationPanel } from './solarRadiationPanel';

vi.mock('./solarRadiationClient', () => ({ fetchSolarRadiation: vi.fn() }));
vi.mock('./solarRadiationPanel', () => ({ mountSolarRadiationPanel: vi.fn() }));

const JD = 2_451_545;
const origin = 'https://simulation.example';
const read = vi.mocked(fetchSolarRadiation);
const advance = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
// Only the request identity matters here. The client suite covers the wire schema.
const snapshot = (epoch: number, mu: number) => ({ epoch_jd_tdb: epoch, mu } as RadiationSnapshot);

function mount(open = true) {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const controls = { inert: false, hidden: false, contains: () => true };
  const workspace = { ...controls };
  const disclosure = Object.assign(new EventTarget(), {
    open, ownerDocument: doc,
    closest: () => [workspace, controls].find(node => node.hidden || node.inert) ?? null,
  });
  const disconnect = vi.fn();
  type Target = { contains(): boolean };
  let changed!: (target: Target, attribute: 'hidden' | 'inert') => void;
  vi.stubGlobal('MutationObserver', class {
    constructor(private callback: (changes: { target: Target }[]) => void) {}
    observe(root: Target, options: MutationObserverInit) {
      changed = (target, attribute) => {
        if (root !== target && !options.subtree) return;
        if (options.attributeFilter && !options.attributeFilter.includes(attribute)) return;
        this.callback([{ target }]);
      };
    }
    disconnect = disconnect;
  });
  const panel = { pending: vi.fn(), show: vi.fn(), unavailable: vi.fn(), dispose: vi.fn() };
  vi.mocked(mountSolarRadiationPanel).mockReturnValue(panel);
  read.mockImplementation(async (_, epoch, mu) => snapshot(epoch, mu));
  const getEpoch = vi.fn(() => JD);
  const controller = createSolarRadiationController(
    disclosure as unknown as HTMLDetailsElement, {} as HTMLElement, controls as unknown as HTMLElement, origin, getEpoch,
  );
  const angle = vi.mocked(mountSolarRadiationPanel).mock.calls[0][1];
  return { controller, panel, getEpoch, angle, disclosure, doc, controls, workspace, changed, disconnect };
}

function stallUntilAbort() {
  read.mockImplementationOnce((_, _epoch, _mu, signal) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('loads only when readable and cancels a hidden request without showing an error', async () => {
  const { panel, disclosure, doc, controls, changed, angle } = mount(false);
  await advance(10_000);
  expect(read).not.toHaveBeenCalled();
  stallUntilAbort();
  disclosure.open = true;
  disclosure.dispatchEvent(new Event('toggle'));
  expect(panel.pending).toHaveBeenCalledOnce();
  await advance();
  expect(read).toHaveBeenCalledExactlyOnceWith(origin, JD, 1, expect.any(AbortSignal));
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  expect(read.mock.calls[0][3].aborted).toBe(true);
  controls.inert = true;
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await advance(20_000);
  expect(read).toHaveBeenCalledOnce();
  expect(panel.unavailable).not.toHaveBeenCalled();
  controls.inert = false;
  changed(controls, 'inert');
  await advance();
  expect(panel.show).toHaveBeenCalledExactlyOnceWith(snapshot(JD, 1));
  angle(0.2);
  disclosure.open = false;
  disclosure.dispatchEvent(new Event('toggle'));
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['hidden', 'inert'] as const)('stops polling when the workspace becomes %s and refreshes on return', async attribute => {
  const { workspace, changed, getEpoch, panel } = mount();
  stallUntilAbort();
  await advance();
  const signal = read.mock.calls[0][3];
  changed({ contains: () => false }, attribute); // Sibling controls can change independently.
  expect(signal.aborted).toBe(false);
  workspace[attribute] = true;
  changed(workspace, attribute);
  expect(signal.aborted).toBe(true);
  getEpoch.mockReturnValue(JD + 1);
  await advance(20_000);
  expect(read).toHaveBeenCalledOnce();
  expect(panel.unavailable).not.toHaveBeenCalled();
  workspace[attribute] = false;
  changed(workspace, attribute);
  await advance();
  expect(panel.show).toHaveBeenCalledExactlyOnceWith(snapshot(JD + 1, 1));
});

it('aborts at the deadline and waits ten seconds to retry even while paused', async () => {
  const { panel } = mount();
  stallUntilAbort();
  await advance(5499);
  expect(read.mock.calls[0][3].aborted).toBe(false);
  await advance(1);
  expect(read.mock.calls[0][3].aborted).toBe(true);
  expect(panel.unavailable).toHaveBeenCalledOnce();
  await advance(9999);
  expect(read).toHaveBeenCalledOnce();
  await advance(1);
  expect(panel.show).toHaveBeenCalledExactlyOnceWith(snapshot(JD, 1));
});

it('debounces angle changes and ignores a superseded reply even if transport ignores abort', async () => {
  const { panel, angle } = mount();
  let release!: (value: RadiationSnapshot) => void;
  read.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
  await advance();
  angle(0.8);
  expect(read.mock.calls[0][3].aborted).toBe(true);
  await advance(100);
  angle(-0.2);
  await advance(219);
  expect(read).toHaveBeenCalledOnce();
  await advance(1);
  release(snapshot(JD, 1));
  await advance();
  expect(panel.show).toHaveBeenCalledExactlyOnceWith(snapshot(JD, -0.2));
  expect(panel.unavailable).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(1);
});

it('skips unchanged epochs and resumes when the clock moves backwards', async () => {
  const { getEpoch, panel } = mount();
  await advance(20_000);
  expect(read).toHaveBeenCalledOnce();
  getEpoch.mockReturnValue(JD - 1);
  await advance(500);
  expect(panel.show).toHaveBeenLastCalledWith(snapshot(JD - 1, 1));
});

it('disposes the panel, observer and active request without leaving a retry', async () => {
  const { controller, panel, disclosure, doc, disconnect } = mount();
  stallUntilAbort();
  await advance();
  controller.dispose();
  expect(read.mock.calls[0][3].aborted).toBe(true);
  expect(disconnect).toHaveBeenCalledOnce();
  expect(panel.dispose).toHaveBeenCalledOnce();
  disclosure.dispatchEvent(new Event('toggle'));
  doc.dispatchEvent(new Event('visibilitychange'));
  await advance();
  expect(vi.getTimerCount()).toBe(0);
  expect(panel.show).not.toHaveBeenCalled();
  expect(panel.unavailable).not.toHaveBeenCalled();
});
