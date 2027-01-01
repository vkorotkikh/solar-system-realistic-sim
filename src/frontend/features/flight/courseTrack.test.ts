import { afterEach, expect, it, vi } from 'vitest';
import type { CourseProjection, ScopePoint } from './courseProjection';
import { createCourseTrack } from './courseTrack';
import type { CourseHazard } from './courseTypes';

afterEach(() => vi.unstubAllGlobals());

function scope() {
  const paths: Record<string, string>[] = [];
  vi.stubGlobal('document', { createElementNS() {
    const attrs: Record<string, string> = {};
    paths.push(attrs);
    return {
      getAttribute: (key: string) => attrs[key],
      setAttribute: (key: string, value: string) => { attrs[key] = value; },
    };
  } });
  const draw = createCourseTrack({ appendChild: node => node } as SVGGElement);
  const body = { x: 100, y: 70, radius: 20, offscale: false };
  const part = (name: string) => paths.find(node => node.class === 'course-' + name)!;
  const render = (path: ScopePoint[], alternative: ScopePoint[] = [], hazard?: Pick<CourseHazard, 'time' | 'kind'>) =>
    draw({ path, alternative, body } as CourseProjection, hazard as CourseHazard | undefined);
  return { render, part, body, paths };
}

const point = (time: number, x: number, depth = 30, y = 70) => ({ time, x, y, depth, baseY: y });

it('dims just the far arc between limb crossings even when both samples miss the disc', () => {
  const { render, part, body } = scope();
  const far = [point(0, 20, -30), point(600, 180, -30)];
  const front = [point(0, 20), point(600, 180)];
  render(far);
  expect(part('behind').d).toBe('M80.0 70.0L120.0 70.0');
  render(front);
  expect(part('behind').d).toBe('');
  render(front, far);
  expect(part('behind').d).toBe('M80.0 70.0L120.0 70.0');
  body.offscale = true;
  render(far);
  expect(part('behind').d).toBe('');
});

it('marks elapsed time and suppresses the motion cue for a near reversal or standstill', () => {
  const { render, part } = scope();
  render([point(0, 20), point(120, 70), point(360, 130)]);
  expect(part('motion').transform).toMatch(/^translate\(42 70\) rotate\(0\)/);
  expect(part('times').d).toContain('70.0 70.0');
  expect(part('times').d).toContain('100.0 70.0');
  render([point(0, 80), point(10, 81), point(100, 40)]);
  expect(part('motion').transform).toBe('scale(0)');
  expect(part('times').d).toBe('');
  render([point(0, 20), point(600, 26)]);
  expect(part('motion').transform).toContain('translate(34 70) rotate(0) scale(');
  expect(part('path').d).toBe('M20.0 70.0L26.0 70.0');
  render([point(0, 20), point(600, 20)]);
  expect(part('motion').transform).toBe('scale(0)');
  expect(part('times').d).toBe('');
});

it('locates contact between samples and clears the unique dashed escape and warning on recovery', () => {
  const { render, paths, part } = scope();
  const path = [point(0, 20), point(600, 170)];
  render(path, [point(0, 20), point(600, 160, 30, 40)], { time: 240, kind: 'impact' });
  const escape = paths.filter(node => 'stroke-dasharray' in node);
  expect(escape).toHaveLength(1);
  expect(escape[0].d).toMatch(/^M.+L/);
  expect(part('conflict').transform).toBe('translate(80 70)');
  expect(part('times').d).not.toContain('80.0 70.0');
  const impact = part('conflict').d;
  render(path, [], { time: 240, kind: 'proximity' });
  expect(part('conflict').d).not.toBe(impact);
  render(path, [], { time: 30, kind: 'impact' });
  expect(part('conflict').transform).toBe('translate(20 70)');
  expect(part('conflict').fill).toBe('none');
  render(path);
  expect(escape[0].d).toBe('');
  expect(part('conflict').d).toBe('');
});

it('projects altitude onto the near surface, clips far feet at the limb and limits the band to local flight', () => {
  const { render, part, body } = scope();
  const path = [point(0, 130, 40), point(120, 100, 40, 100), point(240, 70, -40)];
  render(path);
  expect(part('clearance').d).toMatch(/L80.0 70.0L100.0 82.0L112.0 70.0Z$/);
  expect(part('drops').d).toContain('M100.0 100.0L100.0 82.0');
  render([point(0, 130, 0), point(120, 140, 0)]);
  expect(part('drops').d).toBe('');
  render([...path, point(360, 221, 0)]);
  expect(part('clearance').d).toBe('');
  body.offscale = true;
  render(path);
  expect(part('clearance').d).toBe('');
  body.offscale = false;
  body.radius = 5;
  render([point(0, 105, 10), point(120, 110, 10)]);
  expect(part('clearance').d).toBe('');
});
