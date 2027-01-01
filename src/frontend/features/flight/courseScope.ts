import type { MarsFlight } from './marsFlight';
import type { CourseForecast } from './courseTypes';
import { projectCourse, type CourseProjection } from './courseProjection';
import { createCourseGlobe } from './courseGlobe';
import { courseGridStep, createCoursePlane } from './coursePlane';
import { createCourseTrack, surfaceFoot } from './courseTrack';
import { createCourseBearing } from './courseBearing';
import markup from './courseScope.svg?raw';
import './courseScope.css';

function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value;
}
function attr(node: Element, key: string, value: string) {
  if (node.getAttribute(key) !== value) node.setAttribute(key, value);
}

function rangeRate(closing: number, compact = false) {
  const speed = Math.abs(closing);
  if (!Number.isFinite(speed)) return 'RADIAL —';
  if (speed < .05) return 'RADIAL 0 m/s';
  const unit = speed >= 1e6 ? 1e6 : speed >= 1000 ? 1000 : 1;
  const value = speed / unit;
  const label = closing > 0 ? (compact ? 'IN' : 'CLOSING') : (compact ? 'OUT' : 'RECEDING');
  return label + ' ' + value.toFixed(value < 10 ? 1 : 0)
    + (unit === 1 ? ' m/s' : unit === 1000 ? ' km/s' : ' Mm/s');
}

function distanceLabel(metres: number) {
  if (metres >= 1e9) return Math.round(metres / 1e9) + ' Gm';
  if (metres >= 1e6) return Math.round(metres / 1e6) + ' Mm';
  if (metres >= 1000) return Math.round(metres / 1000) + ' km';
  if (metres >= 1) return Math.round(metres) + ' m';
  return Number((metres * 100).toPrecision(3)) + ' cm';
}

/** A body-relative chart. The bow moves independently of the prediction, even during a full flip. */
export function createCourseScope(host: HTMLElement) {
  host.innerHTML = markup;
  const scope = host.querySelector('svg')!;
  const part = <T extends SVGElement = SVGElement>(name: string) => scope.querySelector<T>('.course-' + name)!;
  const data = part('data'), empty = part('empty');
  const name = part('name'), mode = part('mode'), rate = part('rate'), bearing = part<SVGTextElement>('bearing');
  const globe = part<SVGGElement>('globe'), target = part('body'), ray = part('ray'), edge = part('edge');
  const pin = part('pin'), ruler = part('ruler'), distance = part('distance'), bar = part('bar');
  const drawPlane = createCoursePlane(part<SVGGElement>('grid'), part<SVGGElement>('foreground'));
  const drawGlobe = createCourseGlobe(globe);
  const drawTrack = createCourseTrack(part<SVGGElement>('track'));
  const drawBow = createCourseBearing(part<SVGGElement>('bow'), bearing);
  let previous: CourseForecast | null = null;
  let chart: CourseProjection | null = null;

  function drawReference(p: CourseProjection) {
    const { body, path: [ship] } = p;
    drawPlane(p);
    attr(target, 'display', body.offscale ? 'none' : 'inline');
    attr(edge, 'display', body.offscale ? 'inline' : 'none');
    let { x, y } = body;
    if (body.offscale) {
      // Clip the bearing before handing potentially astronomical values to SVG.
      const dx = x - ship.x, dy = y - ship.y;
      const tx = dx ? ((dx > 0 ? 235 : 13) - ship.x) / dx : Infinity;
      const ty = dy ? ((dy > 0 ? 118 : 34) - ship.y) / dy : Infinity;
      const t = Math.min(tx, ty);
      x = ship.x + t * dx;
      y = ship.y + t * dy;
      attr(edge, 'transform', `translate(${x} ${y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`);
    } else {
      attr(target, 'transform', `translate(${x} ${y})`);
      attr(pin, 'display', body.radius < 6 ? 'inline' : 'none');
      attr(globe, 'transform', `scale(${body.radius})`);
      drawGlobe(p);
      ({ x, y } = surfaceFoot(ship, body));
    }
    attr(ray, 'd', `M${ship.x} ${ship.y}L${x} ${y}`);

    const step = courseGridStep(p.scale);
    ruler.toggleAttribute('data-local', body.offscale);
    write(distance, (body.offscale ? 'LOCAL ' : '') + distanceLabel(step));
    attr(bar, 'd', 'M0 -3V0H' + step * p.scale + 'v-3');
    // Keep the scale clear of the hull and predicted course.
    const left = ![...p.path, ...p.alternative].some(point => point.x < 98 && point.y > 92);
    attr(ruler, 'transform', left ? 'translate(12 120)' : 'translate(155 120)');
  }

  function describe(label: string) {
    attr(scope, 'aria-label', label);
    attr(host, 'aria-description', label);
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
      }
    }
    attr(data, 'display', chart ? 'inline' : 'none');
    attr(empty, 'display', chart ? 'none' : 'inline');
    if (!chart || !report) {
      const message = f.impact ? 'IMPACT' : 'NO FORECAST';
      write(empty, message);
      describe(message);
      return;
    }

    // Keep range rate and line of sight at the chart epoch. The live bow
    // can rotate between samples, especially while braking.
    drawBow(chart, f.bow, chart.inward);
    const compact = Number.parseFloat(host.style.width) < 185;
    scope.toggleAttribute('data-compact', compact);
    const modeLabel = report.mode.toUpperCase();
    const interval = modeLabel + ' ' + Math.ceil(span - age) + 's';
    write(mode, compact ? modeLabel : interval);
    write(rate, rangeRate(chart.closing, compact));
    describe(`Track relative to ${report.reference.name}, ${bearing.textContent}, ${rangeRate(chart.closing)}, ${interval}, grid ${distance.textContent}`);
  }

  return { render, dispose() { host.removeAttribute('aria-description'); host.replaceChildren(); } };
}
