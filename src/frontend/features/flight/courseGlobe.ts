import type { CourseProjection } from './courseProjection';

/** Visible hemisphere of a unit sphere, with the orbit plane as its equator. */
function graticule(tilt: number, divisions: number) {
  if (!divisions) return '';
  const pole = Math.sqrt(1 - tilt * tilt);
  let d = 'M0 -1V1';
  for (let i = 1 - divisions; i < divisions; i++) {
    const angle = i * Math.PI / (2 * divisions);
    const sin = Math.sin(angle), cos = Math.cos(angle);

    // A meridian projects to half an ellipse. Its major axis is the
    // diameter joining the two points where it crosses the visible limb.
    const axis = Math.atan2(sin, tilt * cos);
    const x = Math.cos(axis), y = Math.sin(axis);
    d += `M${-x} ${-y}A1 ${pole * cos} ${axis * 180 / Math.PI} 0 1 ${x} ${y}`;

    // The same angle gives a parallel at height sin. Near the visible
    // pole it is a complete ring, elsewhere the limb cuts it at y = -sin/pole.
    if (!i || sin <= -pole) continue;
    const arc = `A${cos} ${tilt * cos} 0`;
    if (sin >= pole) {
      const cy = -pole * sin;
      d += `M${cos} ${cy}${arc} 0 1 ${-cos} ${cy}${arc} 0 1 ${cos} ${cy}`;
    } else {
      const ly = -sin / pole, lx = Math.sqrt(1 - ly * ly);
      d += `M${lx} ${ly}${arc} ${i > 0 ? 1 : 0} 1 ${-lx} ${ly}`;
    }
  }
  return d;
}

export function createCourseGlobe(group: SVGGElement) {
  // SVG paint references are document-wide, even for nested charts.
  const light = 'course-light-' + crypto.getRandomValues(new Uint32Array(2)).join('-');
  group.innerHTML = `
    <defs>
      <radialGradient id="${light}" fx=".22" fy=".26">
        <stop stop-color="#326c7e"/>
        <stop offset=".46" stop-color="#173d50"/>
        <stop offset=".84" stop-color="#0a1c28"/>
        <stop offset=".96" stop-color="#103746"/>
        <stop offset="1" stop-color="#489eb6"/>
      </radialGradient>
    </defs>
    <circle r="1" fill="none" stroke="#69daf6" opacity=".16" stroke-width="4" vector-effect="non-scaling-stroke"/>
    <circle r="1" fill="url(#${light})" stroke="#8edfee" stroke-width="1.1" vector-effect="non-scaling-stroke"/>
    <path fill="none" stroke="#a1e9fa" opacity=".37" stroke-width=".8" vector-effect="non-scaling-stroke"/>
    <path fill="none" stroke="#8edfee" opacity=".72" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  const [grid, equator] = group.querySelectorAll('path');
  let lastTilt = -1, lastDivisions = -1;
  return ({ tilt, body: { radius } }: CourseProjection) => {
    // Subdivide at high magnification so a cropped limb still has curved grid lines.
    const divisions = radius < 10 ? 0 : radius < 36 ? 2 : radius < 96 ? 4 : 8;
    if (tilt === lastTilt && divisions === lastDivisions) return;
    grid.setAttribute('d', graticule(tilt, divisions));
    equator.setAttribute('d', divisions ? `M1 0A1 ${tilt} 0 0 1 -1 0` : '');
    lastTilt = tilt;
    lastDivisions = divisions;
  };
}
