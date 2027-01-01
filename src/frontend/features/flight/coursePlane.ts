import type { CourseProjection } from './courseProjection';

/** Metres between range rings, targeting a 30-unit major-axis interval. */
export function courseGridStep(scale: number) {
  const target = 30 / scale;
  const decade = 10 ** Math.floor(Math.log10(target));
  const n = target / decade;
  return decade * (n < Math.sqrt(2) ? 1 : n < Math.sqrt(10) ? 2 : n < Math.sqrt(50) ? 5 : 10);
}

export function createCoursePlane(background: SVGGElement, foreground: SVGGElement) {
  function layer(group: SVGGElement) {
    const node = group.appendChild(group.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path'));
    node.setAttribute('stroke', '#70bace');
    node.setAttribute('stroke-width', '.85');
    node.setAttribute('fill', 'none');
    return node;
  }
  // Project the near half in front of the globe, the far half behind it.
  const farSpokes = layer(background), far = layer(background);
  const nearSpokes = layer(foreground), near = layer(foreground);
  farSpokes.setAttribute('opacity', '.15');
  nearSpokes.setAttribute('opacity', '.22');

  return ({ body, path, scale, tilt }: CourseProjection) => {
    const { x, y } = body.offscale ? path[0] : body;
    const radius = body.offscale ? 0 : body.radius;
    const origin = `translate(${x} ${y})`;
    background.setAttribute('transform', origin);
    foreground.setAttribute('transform', origin);

    // Enclose the clipped scope in plane coordinates. Limit the extent
    // when seen edge-on so the rings collapse to a line, not a solid band.
    const reach = Math.hypot(Math.abs(x - 124) + 119, (Math.abs(y - 76) + 50) / Math.max(.3, tilt));
    const step = courseGridStep(scale) * scale;
    let back = '', front = '', backRays = '', frontRays = '';
    for (let i = Math.floor(radius / step) + 1; i * step <= reach; i++) {
      const r = i * step;
      const arc = `M-${r} 0A${r} ${r * tilt} 0 0 `;
      back += arc + `1 ${r} 0`;
      front += arc + `0 ${r} 0`;
    }

    // Keep the centre free for the hull marker or a small target.
    const inner = Math.max(24, radius);
    const count = radius > 120 ? 24 : 12;
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count;
      const dx = Math.cos(angle), dy = Math.sin(angle) * tilt;
      const ray = `M${inner * dx} ${inner * dy}L${reach * dx} ${reach * dy}`;
      if (dy < 0) backRays += ray;
      else frontRays += ray;
    }
    farSpokes.setAttribute('d', backRays);
    nearSpokes.setAttribute('d', frontRays);
    far.setAttribute('d', back);
    near.setAttribute('d', front);
    const shade = .13 * Math.sqrt(1 - tilt ** 2);
    far.setAttribute('opacity', String(.32 - shade));
    near.setAttribute('opacity', String(.32 + shade));
  };
}
