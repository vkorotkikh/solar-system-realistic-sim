import { describe, expect, it } from 'vitest';
import { windMotionLabel } from './solarWindVisibility';

describe('solar wind apparent motion', () => {
  it.each([
    [2.6, 1, '<0.001'], [2.6, 20, '≈0.017'], [2.6, 3600, '≈3'],
    [0.14, 1, '≈0.016'], [0.14, -20, '≈0.31'], [0.14, 3600, '≈56'],
  ])('converts 400 km/s at %d AU at %d s/s to CSS px/s', (depth, rate, expected) => {
    expect(windMotionLabel(400, depth, 900, 58, rate, false)).toContain(expected + ' px/s');
  });
  it('omits apparent speed when paused, unavailable or behind the camera', () => {
    expect(windMotionLabel(null, 0.14, 900, 58, 20, false)).toBe('');
    expect(windMotionLabel(400, -1, 900, 58, 20, false)).toBe('400 km/s Parker mean');
    expect(windMotionLabel(400, 1, 900, 58, 0, false)).toContain('Clock stopped');
    expect(windMotionLabel(400, 1, 900, 58, 20, true)).toContain('Reduced motion');
  });
});
