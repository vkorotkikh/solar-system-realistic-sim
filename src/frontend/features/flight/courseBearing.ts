import type { Vector3 } from 'three';
import type { CourseProjection } from './courseProjection';

export function createCourseBearing(group: SVGGElement, label: SVGTextElement) {
  const ship = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  ship.setAttribute('fill', '#f1fcff');
  ship.setAttribute('stroke', '#07161f');
  ship.setAttribute('stroke-width', '1.5');
  ship.setAttribute('stroke-linejoin', 'round');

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

    // Near the viewing axis a projected bow has no reliable orientation.
    const { x, y } = p.direction(bow);
    const length = Math.hypot(x, y);
    const pointing = Number.isFinite(length) && length > .04 * Math.sqrt(bowLengthSq);
    const shape = pointing ? 'M9 0L-7 -6L-4 0L-7 6Z' : 'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0';
    const angle = pointing ? Math.atan2(y, x) * 180 / Math.PI : 0;
    const start = p.path[0];
    const transform = `translate(${start.x} ${start.y}) rotate(${angle})`;
    if (ship.getAttribute('d') !== shape) ship.setAttribute('d', shape);
    if (ship.getAttribute('transform') !== transform) ship.setAttribute('transform', transform);
  };
}
