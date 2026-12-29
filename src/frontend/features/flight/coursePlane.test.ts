import { expect, it } from 'vitest';
import { courseGridStep, createCoursePlane } from './coursePlane';
import type { CourseProjection } from './courseProjection';

it('picks readable metric intervals from metre to interplanetary scales', () => {
  for (let exponent = -12; exponent <= 2; exponent += .05) {
    const scale = 10 ** exponent;
    const step = courseGridStep(scale);
    expect(step * scale).toBeGreaterThan(18);
    expect(step * scale).toBeLessThan(48);
    expect([1, 2, 5]).toContain(Number(step.toExponential().split('e')[0]));
  }
});

function element() {
  const attrs: Record<string, string> = {};
  return { attrs, setAttribute(name: string, value: string) { attrs[name] = value; } };
}

it('projects the outside rings to camera tilt and reuses them for local travel', () => {
  const layers: Record<string, string>[] = [];
  const group = {
    ...element(),
    ownerDocument: { createElementNS: element },
    appendChild(layer: ReturnType<typeof element>) {
      layers.push(layer.attrs);
      return layer;
    },
  };
  const front = { ...group, ...element() };
  const draw = createCoursePlane(group as unknown as SVGGElement, front as unknown as SVGGElement);
  const body = { x: 142, y: 85, radius: 48, offscale: false };
  const chart = { body, scale: .003, tilt: .5, path: [{ x: 22, y: 51 }] } as CourseProjection;
  draw(chart);
  expect(group.attrs.transform).toBe('translate(142 85)');
  expect(front.attrs.transform).toBe(group.attrs.transform);
  const [, far, , near] = layers;
  expect(far.d).toContain('M-60 0A60 30 0 0 1 60 0');
  expect(near.d).toContain('M-60 0A60 30 0 0 0 60 0');
  expect(Number(near.opacity)).toBeGreaterThan(Number(far.opacity));

  draw({ ...chart, tilt: 1, body: { ...body, x: 1e12, y: 1e12, offscale: true } });
  expect(group.attrs.transform).toBe('translate(22 51)');
  expect(near.d).toContain('M-30 0A30 30');
  expect(near.opacity).toBe(far.opacity);
  expect(layers).toHaveLength(4);
});
