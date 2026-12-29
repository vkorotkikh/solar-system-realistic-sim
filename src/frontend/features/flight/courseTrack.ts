import type { CourseProjection, ScopePoint } from './courseProjection';
import type { CourseHazard } from './courseTypes';

function trace(points: ScopePoint[]) {
  let line = '', drops = '', lastX = -Infinity;
  for (const { x, y, baseY } of points) {
    const xy = x.toFixed(1) + ' ' + y.toFixed(1);
    line += (line ? 'L' : 'M') + xy;
    // Drop out-of-plane samples onto the reference plane. Suppress
    // overlapping stems on tracks seen nearly edge-on.
    if (Math.abs(y - baseY) > 5 && Math.abs(x - lastX) >= 24) {
      drops += `M${xy}V${baseY.toFixed(1)}m-2 0h4`;
      lastX = x;
    }
  }
  return { line, drops };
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
function direction(points: ScopePoint[], event?: { x: number; y: number }) {
  let remaining = 22, initialX = 0, initialY = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], dx = points[i].x - a.x, dy = points[i].y - a.y;
    if (initialX * dx + initialY * dy < 0) break;
    if (!initialX && !initialY) {
      initialX = dx;
      initialY = dy;
    }
    const length = Math.hypot(dx, dy);
    if (length >= remaining) {
      const x = a.x + dx * remaining / length, y = a.y + dy * remaining / length;
      if (Math.hypot(x - points[0].x, y - points[0].y) < 17 ||
        (event && Math.hypot(x - event.x, y - event.y) <= 10)) break;
      return `translate(${x} ${y}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI})`;
    }
    remaining -= length;
  }
  return 'scale(0)';
}

export function createCourseTrack(group: SVGGElement) {
  function layer(stroke: string, width: number) {
    const node = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    node.setAttribute('stroke', stroke);
    node.setAttribute('stroke-width', String(width));
    node.setAttribute('stroke-linejoin', 'round');
    node.setAttribute('fill', 'none');
    return node;
  }
  function attr(node: SVGPathElement, key: string, value: string) {
    if (node.getAttribute(key) !== value) node.setAttribute(key, value);
  }

  const drops = layer('#6a9fad', 1);
  drops.setAttribute('opacity', '.65');
  const track = layer('#69f3e2', 1.9);
  const alternate = layer('#a2ff92', 3.4);
  alternate.setAttribute('stroke-dasharray', '6 4');
  const arrow = layer('#69f3e2', 2);
  arrow.setAttribute('d', 'M-5 -4L0 0L-5 4');
  const warning = layer('#ff7869', 2);

  return ({ path, alternative }: CourseProjection, hazard: CourseHazard | undefined) => {
    const baseline = trace(path), escape = trace(hazard ? alternative : []);
    const event = hazard && eventPoint(path, hazard.time);
    attr(drops, 'd', baseline.drops + escape.drops);
    attr(track, 'stroke', hazard ? '#ff796b' : '#69f3e2');
    attr(track, 'd', baseline.line);
    attr(alternate, 'd', escape.line);
    attr(arrow, 'transform', direction(path, event));

    // A very near encounter would be hidden by the white bow glyph.
    const start = path[0];
    const near = event && Math.hypot(start.x - event.x, start.y - event.y) < 11;
    attr(warning, 'fill', near ? 'none' : '#290f13');
    attr(warning, 'd', !event ? '' : near
      ? `M${start.x - 12} ${start.y}a12 12 0 1 0 24 0a12 12 0 1 0 -24 0Z`
      : `M${event.x} ${event.y - 5}l5 5-5 5-5-5Z`);
  };
}
