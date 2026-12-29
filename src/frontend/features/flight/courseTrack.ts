import type { CourseProjection, ScopePoint } from './courseProjection';
import type { CourseHazard } from './courseTypes';

const TICK_SECONDS = 120;
type Body = CourseProjection['body'];
type Point = Pick<ScopePoint, 'x' | 'y'>;
const xy = (x: number, y: number) => x.toFixed(1) + ' ' + y.toFixed(1);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// A far-side pass can cross both limbs between samples. Clip the projected
// segment to the disc and then to depths behind its centre.
function behind(a: ScopePoint, b: ScopePoint, body: Body) {
  if (body.offscale || (a.depth >= 0 && b.depth >= 0)) return '';
  const x = body.x - a.x, y = body.y - a.y, dx = b.x - a.x, dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (!lengthSq) return '';
  const centre = (x * dx + y * dy) / lengthSq;
  const chord = body.radius ** 2 * lengthSq - (x * dy - y * dx) ** 2;
  if (chord <= 0) return '';
  const half = Math.sqrt(chord) / lengthSq;
  const from = Math.max(0, centre - half, a.depth > 0 ? a.depth / (a.depth - b.depth) : 0);
  const to = Math.min(1, centre + half, b.depth > 0 ? a.depth / (a.depth - b.depth) : 1);
  if (!(from < to)) return '';
  return 'M' + xy(a.x + from * dx, a.y + from * dy) + 'L' + xy(a.x + to * dx, a.y + to * dy);
}

function trace(points: ScopePoint[], body: Body) {
  let line = '', shade = '', drops = '', lastX = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const { x, y, baseY } = points[i];
    const at = xy(x, y);
    line += (i ? 'L' : 'M') + at;
    if (i) shade += behind(points[i - 1], points[i], body);
    // Keep the feet on the reference plane. Suppress overlapping stems
    // on tracks seen nearly edge-on.
    if (Math.abs(y - baseY) > 5 && Math.abs(x - lastX) >= 24) {
      drops += `M${at}V${baseY.toFixed(1)}m-2 0h4`;
      lastX = x;
    }
  }
  return { line, shade, drops };
}

// Radial projection to the physical surface. On the far side, hide
// the portion of the altitude line that passes behind the visible limb.
export function surfaceFoot(p: ScopePoint, body: Body) {
  const x = p.x - body.x, y = p.y - body.y;
  const range = Math.hypot(x, y, p.depth);
  const scale = Math.min(1, body.radius / (p.depth < 0 ? Math.hypot(x, y) : range));
  return { x: body.x + scale * x, y: body.y + scale * y, range };
}

// Match the full map's six-radius limit. The bow has its own bearing ray.
function clearance(path: ScopePoint[], body: Body, line: string) {
  if (body.offscale || body.radius < 10) return;
  const feet: string[] = [];
  let last: Point | undefined, drops = '';
  for (const p of path) {
    const foot = surfaceFoot(p, body);
    if (foot.range > 6 * body.radius) return;
    feet.push(xy(foot.x, foot.y));
    if (p.time % TICK_SECONDS || (last && distance(last, foot) < 12)) continue;
    if (p.time && distance(p, foot) > 5) drops += 'M' + xy(p.x, p.y) + 'L' + feet.at(-1);
    last = foot;
  }
  return { area: line + 'L' + feet.reverse().join('L') + 'Z', drops };
}

// The sweep can detect contact between samples, including on a segment
// shortened by an impact. Interpolate in time on the same displayed line.
function eventPoint(points: ScopePoint[], time: number) {
  const i = points.findIndex(p => p.time >= time);
  if (i < 0 || time < points[0].time) return;
  if (!i) return points[0];
  const a = points[i - 1], b = points[i];
  const t = (time - a.time) / (b.time - a.time);
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

// Use the local tangent near the ship, independent of its bow and of
// any later reversal under braking. Leave room for the bow and warning.
function direction(points: ScopePoint[], event?: Point) {
  let remaining = 22, initialX = 0, initialY = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], dx = points[i].x - a.x, dy = points[i].y - a.y;
    if (initialX * dx + initialY * dy < 0) return;
    if (!initialX && !initialY) {
      initialX = dx;
      initialY = dy;
    }
    const length = Math.hypot(dx, dy);
    if (length >= remaining) {
      const point = { x: a.x + dx * remaining / length, y: a.y + dy * remaining / length };
      if (distance(point, points[0]) < 18 || (event && distance(point, event) <= 11)) return;
      return { ...point, angle: Math.atan2(dy, dx) * 180 / Math.PI };
    }
    remaining -= length;
  }
  // A slow orbit can project entirely under the bow. Keep its direction
  // on the rim of the glyph without extending the predicted trajectory.
  if (event || remaining > 21) return;
  const angle = Math.atan2(initialY, initialX);
  return {
    x: points[0].x + 14 * Math.cos(angle), y: points[0].y + 14 * Math.sin(angle),
    angle: angle * 180 / Math.PI, small: true,
  };
}

function graduations(path: ScopePoint[], arrow?: Point, event?: Point) {
  let ticks = '';
  const marks = [arrow, event];
  for (let t = TICK_SECONDS; t < path.at(-1)!.time; t += TICK_SECONDS) {
    const point = eventPoint(path, t);
    if (!point || distance(point, path[0]) < 14 || marks.some(mark => mark && distance(point, mark) < 12)) continue;
    ticks += 'M' + xy(point.x, point.y) + 'h0';
    marks.push(point);
  }
  return ticks;
}

export function createCourseTrack(group: SVGGElement) {
  function layer(name: string, stroke: string, width: number) {
    const node = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    node.setAttribute('class', 'course-' + name);
    node.setAttribute('stroke', stroke);
    node.setAttribute('stroke-width', String(width));
    node.setAttribute('stroke-linejoin', 'round');
    node.setAttribute('fill', 'none');
    return node;
  }
  function attr(node: SVGPathElement, key: string, value: string) {
    if (node.getAttribute(key) !== value) node.setAttribute(key, value);
  }

  const band = layer('clearance', 'none', 0);
  band.setAttribute('fill', '#75e5f3');
  band.setAttribute('opacity', '.15');
  const drops = layer('drops', '#8fbed0', 1);
  drops.setAttribute('opacity', '.7');
  const outline = layer('outline', '#05131d', 4.8);
  const track = layer('path', '#69f3e2', 2.2);
  const alternate = layer('escape', '#a2ff92', 3.4);
  alternate.setAttribute('stroke-dasharray', '6 4');
  const times = layer('times', '#e8ffff', 4);
  times.setAttribute('stroke-linecap', 'round');
  const shade = layer('behind', '#071b24', 4.4);
  shade.setAttribute('opacity', '.55');
  const arrow = layer('motion', '#04141b', 1.3);
  arrow.setAttribute('fill', '#70fff1');
  arrow.setAttribute('d', 'M-6 -6L2 0L-6 6V2L-3 0L-6 -2Z');
  const warning = layer('conflict', '#ff7869', 2);

  return ({ path, alternative, body }: CourseProjection, hazard: CourseHazard | undefined) => {
    const baseline = trace(path, body), escape = trace(alternative, body);
    const altitude = clearance(path, body, baseline.line);
    const event = hazard && eventPoint(path, hazard.time);
    const motion = direction(path, event);
    const color = hazard?.kind === 'proximity' ? '#ffce86' : '#ff796b';
    attr(band, 'd', altitude?.area ?? '');
    attr(drops, 'd', (altitude?.drops ?? baseline.drops) + escape.drops);
    attr(outline, 'd', baseline.line + escape.line);
    attr(track, 'stroke', hazard ? color : '#69f3e2');
    attr(track, 'd', baseline.line);
    attr(alternate, 'd', escape.line);
    attr(times, 'd', graduations(path, motion, event));
    attr(shade, 'd', baseline.shade + escape.shade);
    attr(arrow, 'transform', motion
      ? `translate(${motion.x} ${motion.y}) rotate(${motion.angle})` + (motion.small ? ' scale(.65)' : '') : 'scale(0)');

    // A very near encounter would be hidden by the white bow glyph.
    const near = event && distance(path[0], event) < 18;
    const marker = near ? path[0] : event;
    attr(warning, 'transform', marker ? `translate(${marker.x} ${marker.y})` : 'scale(0)');
    attr(warning, 'stroke', color);
    attr(warning, 'fill', near ? 'none' : '#241115');
    attr(warning, 'd', !event ? '' : near
      ? 'M-12 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z'
      : hazard?.kind === 'impact' ? 'M0 -7L7 0L0 7L-7 0ZM-2 -2L2 2M2 -2L-2 2' : 'M0 -6L6 0L0 6L-6 0Z');
  };
}
