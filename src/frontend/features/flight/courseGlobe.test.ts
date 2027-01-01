import { expect, it, vi } from 'vitest';
import { createCourseGlobe } from './courseGlobe';
import type { CourseProjection } from './courseProjection';

function globe() {
  const grid = vi.fn(), equator = vi.fn();
  const group = { innerHTML: '', querySelectorAll: () => [{ setAttribute: grid }, { setAttribute: equator }] };
  const draw = createCourseGlobe(group as unknown as SVGGElement);
  return {
    markup: group.innerHTML,
    render(tilt: number, radius: number) {
      draw({ tilt, body: { radius } } as CourseProjection);
      return { grid: grid.mock.lastCall![1] as string, equator: equator.mock.lastCall![1], writes: grid.mock.calls.length };
    },
  };
}

it('draws the near equator at the plane tilt, including edge-on and pole-on views', () => {
  const chart = globe();
  for (const tilt of [0, .6, Math.SQRT1_2, 1]) {
    const { grid, equator } = chart.render(tilt, 45);
    expect(equator).toBe(`M1 0A1 ${tilt} 0 0 1 -1 0`);
    expect(grid).toContain('A');
    expect(grid).not.toMatch(/NaN|Infinity/);
  }
});

it('isolates the shading per scope and reuses the grid until detail changes', () => {
  const chart = globe();
  const id = chart.markup.match(/id="([^"]+)"/)![1];
  expect(chart.markup).toContain(`url(#${id})`);
  expect(globe().markup).not.toContain(id);
  const normal = chart.render(.6, 79);
  expect(chart.render(.6, 81)).toEqual(normal);
  expect(chart.render(.6, 175).grid.length).toBeGreaterThan(normal.grid.length);
  expect(chart.render(.6, 3)).toMatchObject({ grid: '', equator: '' });
});
