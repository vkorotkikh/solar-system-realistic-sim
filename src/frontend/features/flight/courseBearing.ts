import type { Vector3 } from 'three';
import type { CourseProjection } from './courseProjection';

// Vector notation for an end-on bow. The dot is the nose coming toward
// the viewer, the cross is the tail going away. A plain disc has no bearing.
const DISC = 'M-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z';
const NOSE = DISC + 'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0Z';
const TAIL = DISC + 'M-2.5 -2.5L2.5 2.5M-2.5 2.5L2.5 -2.5';

function dart(length: number, depth: number) {
  // Foreshorten the hull but keep a readable point on small displays.
  // Its raised centre ridge projects back toward the fins as the nose rises.
  const span = Math.max(.6, length);
  const tip = (10 * span).toFixed(1), wing = (-7 * span).toFixed(1);
  const ridge = (-3.5 * span - 1.5 * depth).toFixed(1);
  return `M${tip} 0L${wing} -6.5L${ridge} 0L${wing} 6.5Z`;
}

export function createCourseBearing(group: SVGGElement, label: SVGTextElement) {
  const ship = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  ship.setAttribute('fill', '#f1fcff');
  ship.setAttribute('stroke', '#07161f');
  ship.setAttribute('stroke-width', '1.6');
  ship.setAttribute('stroke-linejoin', 'round');
  ship.setAttribute('stroke-linecap', 'round');

  return (p: CourseProjection, bow: Vector3, toBody: Vector3) => {
    // The projection can put two very different directions on the same ray.
    // Measure the bearing in space, leaving a neutral band at rounded 90°.
    const bowLengthSq = bow.lengthSq();
    const scale = bowLengthSq * toBody.lengthSq();
    const valid = scale > 0 && Number.isFinite(scale);
    const degrees = valid ? Math.round(bow.angleTo(toBody) * 180 / Math.PI) : NaN;
    const side = degrees > 90 ? 'AFT' : degrees < 90 ? 'FWD' : 'ABEAM';
    const text = Number.isFinite(degrees) ? side + ' ' + degrees + '°' : '—';
    if (label.textContent !== text) label.textContent = text;

    // Near the viewing axis the projected heading swings wildly during a flip.
    const { x, y } = p.direction(bow);
    const magnitude = Math.sqrt(bowLengthSq);
    const length = Math.hypot(x, y) / magnitude, depth = p.depth(bow) / magnitude;
    const defined = Number.isFinite(length + depth);
    const pointing = defined && length > .25;
    const shape = pointing ? dart(length, depth) : !defined ? DISC : depth > 0 ? NOSE : TAIL;
    const angle = pointing ? Math.atan2(y, x) * 180 / Math.PI : 0;
    const start = p.path[0];
    const transform = `translate(${start.x} ${start.y}) rotate(${angle})`;
    if (ship.getAttribute('d') !== shape) ship.setAttribute('d', shape);
    if (ship.getAttribute('transform') !== transform) ship.setAttribute('transform', transform);
  };
}
