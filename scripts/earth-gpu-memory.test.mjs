import { describe, expect, it } from 'vitest';
import { addReading, identifyDevice, sameBoard } from './earth-gpu-memory.mjs';

const model = 'Example Graphics A';
const renderer = 'ANGLE (Microsoft Corporation, D3D12 (' + model + '), OpenGL 4.6)';
const uuid = i => 'GPU-12345678-1234-1234-1234-12345678900' + i;
const reading = (i, bus, used, name = model) =>
  [i, uuid(i), '00000000:' + bus + ':00.0', name, used, 32000 - used, 32768].join(', ');
function inventory() {
  const cards = {};
  addReading(cards, 'Unable to determine the device handle for test device: Unknown Error');
  for (const [i, bus] of ['aa', 'bb', 'cc'].entries()) {
    const name = i === 2 ? 'Example Graphics B' : model;
    addReading(cards, reading(i, bus, 10, name), 1000);
    addReading(cards, reading(i, bus, i === 0 ? 27000 : 19000, name), 2000);
  }
  return cards;
}
const snapshot = (localBytes, pid = 77, pci = 'bb:00.0') => ({ pid, adapters: [
  { pci: 'aa:00.0', luid: '00000000:00000001', localStatus: '0xc000000d' },
  { pci, luid: '00000000:00000005', localBytes },
] });
const checks = [snapshot(2 ** 34), snapshot(1024)];
const identify = (cards, observations = checks) => identifyDevice(cards, renderer, observations, 2100);

describe('Earth device memory', () => {
  it('selects by PCI when model names repeat, independently of memory usage and adapter order', () => {
    const cards = inventory();
    expect(Object.keys(cards)).toHaveLength(3);
    expect(identify(cards)).toMatchObject({ method: 'wsl-dxcore', processLocalBytes: [2 ** 34, 1024],
      device: { index: 1, uuid: uuid(1), pci: 'bb:00.0', peakMiB: 19000, minFreeMiB: 13000, samples: 2 } });
  });
  it('does not infer an identity from a single reading or changing PID, adapter or activity', () => {
    for (const last of [snapshot(0), snapshot(1, 99), snapshot(3, 77, 'dd:00.0'), snapshot(5, 77, 'cc:00.0')]) {
      expect(identify(inventory(), [checks[0], last]).device).toBeUndefined();
    }
    expect(identify(inventory(), [checks[0]]).device).toBeUndefined();
    const second = snapshot(1);
    second.adapters[0] = { pci: 'aa:00.0', luid: 'other', localBytes: 5 };
    expect(identify(inventory(), [checks[0], second]).device).toBeUndefined();
  });
  it('rejects unsupported query errors and renderer disagreement even across repeated samples', () => {
    const other = snapshot(100, 77, 'cc:00.0');
    const unknown = snapshot(1);
    unknown.adapters[0].localStatus = '0xc0000022';
    for (const item of [other, unknown, { error: 'unavailable' }])
      expect(identify(inventory(), [item, item]).device).toBeUndefined();
  });
  it('rejects stale, ambiguous, missing and conflicting telemetry', () => {
    const cards = inventory();
    expect(identifyDevice(cards, renderer, checks, 9900).device).toBeUndefined();
    addReading(cards, reading(2, 'bb', 1024), 2500);
    expect(identify(cards).device).toBeUndefined();
    for (const line of ['1, name, N/A', reading(1, 'bb', -1), reading(1, 'bb', 'N/A'), reading(1, 'bb', ''),
      reading(1, 'bb', 32000).replace('32000, 0,', '32000, 31000,')]) {
      const empty = {};
      addReading(empty, line);
      expect(empty).toEqual({});
    }
  });
  it('requires coverage from startup and detects a different board across fresh browsers', () => {
    const cards = {};
    addReading(cards, reading(1, 'bb', 40), 8000);
    addReading(cards, reading(1, 'bb', 45), 9000);
    expect(identifyDevice(cards, renderer, checks, 9100, 0).device).toBeUndefined();
    const row = { attribution: identifyDevice(cards, renderer, checks, 9100, 7600) };
    expect(row.attribution.device).toBeDefined();
    const other = { attribution: { device: inventory()[0] } };
    expect(sameBoard([row, row])).toBe(true);
    expect(sameBoard([row, other])).toBe(false);
    const clash = inventory();
    addReading(clash, reading(6, 'bb', 140).replace('00000000:', '00000001:'), 2000);
    expect(identify(clash).device).toBeUndefined();
  });
  it('keeps the single-card fallback off WSL and rejects duplicates, incomplete data and model prefixes', () => {
    const cards = inventory();
    expect(identify(cards, []).device).toBeUndefined();
    const one = { 1: cards[1] };
    expect(identify(one, []).device).toBe(cards[1]);
    expect(identifyDevice(one, model + '/PCIe/SSE2', [], 2100).device).toBe(cards[1]);
    expect(identifyDevice(one, renderer.replace(model, model + ' Plus'), [], 2100).device).toBeUndefined();
    expect(identify(one, [{ error: 'WSL query failed' }]).device).toBeUndefined();
  });
});
