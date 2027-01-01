import { Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createCourseBearing } from './courseBearing';
import type { CourseProjection } from './courseProjection';

afterEach(() => { vi.unstubAllGlobals(); });

function scope() {
  const chart: CourseProjection = {
    path: [{ x: 31, y: 72, depth: 0, time: 0, baseY: 72 }], alternative: [],
    body: { x: 96, y: 72, radius: 15, offscale: false },
    inward: new Vector3(1, 0, 0), closing: 3, scale: 1, tilt: 1,
    direction: ({ x, y }) => ({ x, y }), depth: v => v.z,
  };
  const attributes = new Map<string, string>();
  const ship = { setAttribute: attributes.set.bind(attributes), getAttribute: attributes.get.bind(attributes) };
  vi.stubGlobal('document', { createElementNS: () => ship });
  const group = { appendChild: (node: Node) => node } as SVGGElement;
  const label = { textContent: '' } as SVGTextElement;
  const draw = createCourseBearing(group, label);
  return (bow: Vector3, target = chart.inward) => {
    draw(chart, bow, target);
    return { label: label.textContent, d: attributes.get('d')!, transform: attributes.get('transform')! };
  };
}

it('foreshortens the bow at the same fix while measuring the bearing in space', () => {
  const draw = scope();
  const level = draw(new Vector3(1, 0, 0));
  const raised = draw(new Vector3(3, 0, 4));
  expect(level.label).toBe('FWD 0°');
  expect(raised.label).toBe('FWD 53°');
  expect(raised.transform).toBe(level.transform);
  expect(Number.parseFloat(raised.d.slice(1))).toBeLessThan(Number.parseFloat(level.d.slice(1)));
  expect(draw(new Vector3(6, 0, 8))).toEqual(raised);
  expect(draw(new Vector3(3, 0, -4)).d).not.toBe(raised.d);
  expect(draw(new Vector3(-1, 0, 0))).toMatchObject({
    label: 'AFT 180°', transform: 'translate(31 72) rotate(180)',
  });
});

it('keeps end-on headings distinct and steady across tiny projected reversals', () => {
  const draw = scope();
  const nose = draw(new Vector3(0, 0, 1));
  const tail = draw(new Vector3(0, 0, -1));
  expect(nose.label).toBe('ABEAM 90°');
  expect(nose.d).not.toBe(tail.d);
  expect(draw(new Vector3(0, -1e-8, 1))).toEqual(nose);
  expect(draw(new Vector3(0, 1e-8, -1))).toEqual(tail);
  const unknown = draw(new Vector3());
  expect(unknown.label).toBe('—');
  expect([nose.d, tail.d]).not.toContain(unknown.d);
  expect(draw(new Vector3(NaN, 0, 0))).toEqual(unknown);
  expect(draw(new Vector3(0, 1, 0), new Vector3())).toMatchObject({
    label: '—', transform: 'translate(31 72) rotate(90)',
  });
});
