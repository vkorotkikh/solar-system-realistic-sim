import { expect, it } from 'vitest';
import { kiteAspect } from './kiteAspect';

it('names the side the observer sees in the ship frame', () => {
  expect(kiteAspect(1, 0, 0)).toBe('Starboard');
  expect(kiteAspect(-1, 0, 0)).toBe('Port');
  expect(kiteAspect(0, 1, 0)).toBe('Dorsal');
  expect(kiteAspect(0, -1, 0)).toBe('Ventral');
  expect(kiteAspect(0, 0, 1)).toBe('Bow');
  expect(kiteAspect(0, 0, -1)).toBe('Stern');
  expect(kiteAspect(0, 0, 0)).toBe('—');
});

it('keeps the same aspect across zoom levels and close diagonal crossings', () => {
  expect(kiteAspect(-1.01, 1, -.02)).toBe('Port · Dorsal');
  expect(kiteAspect(-100, 101, 2)).toBe('Port · Dorsal');
  expect(kiteAspect(.85, -1, .34)).toBe('Starboard · Ventral');
  expect(kiteAspect(.68, -1, -.88)).toBe('Starboard · Ventral · Stern');
});

it('adds a second face when the view is nearer the diagonal', () => {
  expect(kiteAspect(0, 1, .41)).toBe('Dorsal');
  expect(kiteAspect(0, 1, .42)).toBe('Dorsal · Bow');
  expect(kiteAspect(0, .41, 1)).toBe('Bow');
});
