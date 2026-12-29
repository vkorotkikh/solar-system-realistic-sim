import type { MarsFlight } from './marsFlight';
import type { CourseForecast } from './courseTypes';
import { COURSE_FORESHORTENING, projectCourse, type CourseProjection } from './courseProjection';
import { createCourseTrack } from './courseTrack';
import { createCourseBearing } from './courseBearing';
import markup from './courseScope.svg?raw';
import './courseScope.css';

function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value;
}
function attr(node: Element, key: string, value: string) {
  if (node.getAttribute(key) !== value) node.setAttribute(key, value);
}

function rangeRate(closing: number) {
  const speed = Math.abs(closing);
  if (!Number.isFinite(speed)) return 'RADIAL —';
  if (speed < .05) return 'RADIAL 0 m/s';
  const unit = speed >= 1e6 ? 1e6 : speed >= 1000 ? 1000 : 1;
  const value = speed / unit;
  return (closing > 0 ? 'CLOSING ' : 'RECEDING ') + value.toFixed(value < 10 ? 1 : 0)
    + (unit === 1 ? ' m/s' : unit === 1000 ? ' km/s' : ' Mm/s');
}

/** A body-relative chart. The bow moves independently of the prediction, even during a full flip. */
export function createCourseScope(host: HTMLElement) {
  host.innerHTML = markup;
  const scope = host.querySelector('svg')!;
  const part = <T extends SVGElement = SVGElement>(name: string) => scope.querySelector<T>('.course-' + name)!;
  const data = part('data'), empty = part('empty');
  const name = part('name'), mode = part('mode'), rate = part('rate'), bearing = part<SVGTextElement>('bearing');
  const grid = part('grid'), globe = part('globe'), target = part('body'), ray = part('ray'), edge = part('edge');
  const drawTrack = createCourseTrack(part<SVGGElement>('track'));
  const drawBow = createCourseBearing(part<SVGGElement>('bow'), bearing);
  let previous: CourseForecast | null = null;
  let chart: CourseProjection | null = null;

  function drawReference({ body, path: [ship] }: CourseProjection) {
    const origin = body.offscale ? ship : body;
    attr(grid, 'transform', `translate(${origin.x} ${origin.y}) scale(1 ${COURSE_FORESHORTENING})`);
    attr(target, 'display', body.offscale ? 'none' : 'inline');
    attr(edge, 'display', body.offscale ? 'inline' : 'none');
    let { x, y } = body;
    if (body.offscale) {
      // Clip the bearing before handing potentially astronomical values to SVG.
      const dx = x - ship.x, dy = y - ship.y;
      const t = Math.min((235 - ship.x) / dx, (118 - ship.y) / dy);
      x = ship.x + t * dx;
      y = ship.y + t * dy;
      attr(edge, 'transform', `translate(${x} ${y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`);
    } else {
      attr(target, 'transform', `translate(${x} ${y})`);
      attr(globe, 'transform', `scale(${body.radius})`);
    }
    attr(ray, 'd', `M${ship.x} ${ship.y}L${x} ${y}`);
  }

  function render(f: MarsFlight, forecast: CourseForecast | null) {
    const age = forecast ? f.elapsed - forecast.elapsed : NaN;
    const span = forecast?.path.at(-1)?.time ?? 0;
    const report = !f.impact && age >= 0 && age < span ? forecast : null;
    if (previous !== report) {
      previous = report;
      chart = report && projectCourse(report, f.velocity);
      if (chart && report) {
        drawReference(chart);
        drawTrack(chart, report.hazard);
        write(name, report.reference.name.toUpperCase());
        write(rate, rangeRate(chart.closing));
      }
    }
    attr(data, 'display', chart ? 'inline' : 'none');
    attr(empty, 'display', chart ? 'none' : 'inline');
    if (!chart || !report) {
      const message = f.impact ? 'IMPACT' : 'NO FORECAST';
      write(empty, message);
      attr(scope, 'aria-label', message);
      return;
    }

    // Keep range rate and line of sight at the chart epoch. The live bow
    // can rotate between samples, especially while braking.
    drawBow(chart, f.bow, chart.inward);
    write(mode, report.mode.toUpperCase() + ' ' + Math.ceil(span - age) + 's');
    attr(scope, 'aria-label', `Track relative to ${report.reference.name}, ${bearing.textContent}, ${rate.textContent}, ${mode.textContent}`);
  }

  return { render, dispose() { host.replaceChildren(); } };
}
