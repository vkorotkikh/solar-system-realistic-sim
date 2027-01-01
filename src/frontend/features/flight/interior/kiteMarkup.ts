const red = '#ff4747', blue = '#3692ff';

/** Screen-space marks belong to a single projection of the model. */
export function createKiteMarkup(host: HTMLElement, canvas: HTMLCanvasElement) {
  const layer = document.createElement('div');
  layer.className = 'kite-markup';
  layer.hidden = true;
  layer.innerHTML = `
    <svg class="kite-ink" aria-hidden="true"></svg>
    <div class="kite-tools" role="group" aria-label="Kite view and annotations">
      <output class="kite-aspect" aria-label="View from"></output>
      <button type="button" aria-label="Draw" aria-pressed="false"
        title="Draw on this view. Moving the camera clears the marks.">
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M3 13 14 2l4 4L7 17l-5 1zM11 5l4 4"/></svg>
        <span>Draw</span>
      </button>
      <button type="button" aria-label="Red" title="Red" aria-pressed="true" style="--ink:${red}"></button>
      <button type="button" aria-label="Blue" title="Blue" aria-pressed="false" style="--ink:${blue}"></button>
      <button type="button" aria-label="Undo" title="Undo last stroke" disabled>
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="m7 3-5 5 5 5M3 8h10a4.5 4.5 0 0 1 0 9H9"/></svg>
        <span>Undo</span>
      </button>
      <button type="button" aria-label="Clear" title="Clear all marks" disabled>
        <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M2 5h16M7 5V2h6v3M5 5l1 13h8l1-13M8.5 9v5m3-5v5"/></svg>
        <span>Clear</span>
      </button>
    </div>`;
  // Keep the viewer's existing controls above the drawing surface.
  host.insertBefore(layer, canvas.nextSibling);
  const ink = layer.querySelector<SVGSVGElement>('.kite-ink')!;
  const aspect = layer.querySelector('output')!;
  const [draw, redPen, bluePen, undo, clear] = layer.querySelectorAll('button');
  let color = red;
  let stroke: { id: number; line: SVGPolylineElement } | undefined;
  let lastView: string | undefined;

  function actions() {
    undo.disabled = clear.disabled = !ink.childElementCount;
  }

  function cancel() {
    if (!stroke) return;
    if (ink.hasPointerCapture(stroke.id)) ink.releasePointerCapture(stroke.id);
    stroke.line.remove();
    stroke = undefined;
  }

  function reset() {
    if (!ink.childElementCount) return;
    cancel();
    ink.replaceChildren();
    actions();
  }

  function drawing(on: boolean) {
    cancel();
    draw.setAttribute('aria-pressed', String(on));
    layer.classList.toggle('is-drawing', on);
  }

  function select(next: string) {
    color = next;
    redPen.setAttribute('aria-pressed', String(color === red));
    bluePen.setAttribute('aria-pressed', String(color === blue));
  }

  draw.onclick = () => drawing(!layer.classList.contains('is-drawing'));
  redPen.onclick = () => select(red);
  bluePen.onclick = () => select(blue);
  undo.onclick = () => {
    cancel();
    ink.lastElementChild?.remove();
    actions();
  };
  clear.onclick = reset;

  // SVG units follow CSS pixels at any device pixel ratio. Retain the
  // individual polylines for undo without keeping copies of the framebuffer.
  function extend(event: PointerEvent) {
    if (stroke?.id !== event.pointerId) return;
    const rect = ink.getBoundingClientRect();
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      const point = ink.createSVGPoint();
      point.x = sample.clientX - rect.left;
      point.y = sample.clientY - rect.top;
      stroke.line.points.appendItem(point);
    }
  }

  ink.onpointerdown = event => {
    if (stroke || event.button !== 0) return;
    ink.setPointerCapture(event.pointerId);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('stroke', color);
    ink.append(line);
    stroke = { id: event.pointerId, line };
    extend(event);
  };
  ink.onpointermove = extend;
  ink.onpointerup = event => {
    if (stroke?.id !== event.pointerId) return;
    extend(event);
    stroke = undefined;
    actions();
  };
  ink.onpointercancel = ink.onlostpointercapture = event => {
    if (event.pointerId === stroke?.id) cancel();
  };
  // A quick stroke can be classified as a fling, swallowing the next tool tap.
  ink.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
  ink.oncontextmenu = event => event.preventDefault();
  ink.onwheel = event => event.preventDefault();

  const resize = new ResizeObserver(reset);
  resize.observe(canvas);
  return {
    update(active: boolean, label: string, viewKey: string) {
      if (!active) {
        if (layer.hidden) return;
        drawing(false);
        reset();
        layer.hidden = true;
        return;
      }
      if (layer.hidden) layer.hidden = false;
      if (lastView !== viewKey) {
        reset();
        lastView = viewKey;
      }
      if (aspect.textContent !== label) aspect.textContent = label;
    },
    dispose() {
      resize.disconnect();
      cancel();
      layer.remove();
    },
  };
}
