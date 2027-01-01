import { expect, it } from 'vitest';
import { earthReadout } from './earthWorkspace';

it('labels eye position, ellipsoid height, sample spacing and clearance independently', () => {
  expect(earthReadout({
    earthCamera: 'free', earthLatitudeDeg: '-12.25', earthLongitudeDeg: '179.99999',
    earthHeightKm: '5.21', earthFloorKm: '0.1', earthSpacingKm: '0.46', earthClearanceKm: '0.12',
  })).toEqual({
    mode: 'Free flight', location: '12.2500° S · 180.0000° E',
    altitude: '5.21 km', floor: '100.0 m', spacing: '460.0 m', clearance: '120.0 m',
  });
  expect(earthReadout({ earthLatitudeDeg: '0', earthLongitudeDeg: '0' }).location).toBe('0.0000° N · 0.0000° E');
  expect(earthReadout({ earthSpacingKm: 'Infinity' }).spacing).toBe('—');
  expect(earthReadout({}).location).toBe('—');
});
