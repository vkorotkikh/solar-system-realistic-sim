// Mark the current projection without taking pointer events from OrbitControls
// or the linked callouts until the pen is active.
export function shipMarkup({canvas,toolbar,redraw,drawLabels}) {
  const ink = document.createElement('canvas');
  ink.id = 'ink';
  ink.ariaLabel = 'Draw on this view';
  ink.style.cssText = 'position:absolute;inset:0;z-index:3;cursor:crosshair;touch-action:none';
  const ctx = ink.getContext('2d');
  const marks = [];
  let drawing = false, pointer, repaint;

  toolbar.style.display = 'flex';
  toolbar.style.gap = '2px';
  function button(label,title = label) {
    const b = document.createElement('button');
    b.textContent = b.ariaLabel = label;
    b.title = title;
    b.style.cssText = 'padding:3px clamp(3px,.45vw,8px);font-size:12px;min-height:28px';
    toolbar.append(b);
    return b;
  }
  const pen = button('Draw','Toggle drawing on the current view');
  const colors = [button('Red'),button('Blue')];
  const undo = button('Undo','Undo the last stroke');
  const clear = button('Clear','Clear all strokes');
  const save = button('Save PNG','Download this view with labels and strokes');
  let color;
  for (const [i,b] of colors.entries()) {
    b.dataset.ink = i ? '#3984ff' : '#ff3349';
    b.textContent = '●';
    b.style.cssText = 'padding:0;width:26px;font:20px/1 system-ui;color:'+b.dataset.ink;
    b.onclick = () => {
      color = b.dataset.ink;
      for (const other of colors) other.ariaPressed = String(other === b);
    };
  }
  colors[0].click();

  function paint() {
    cancelAnimationFrame(repaint);
    repaint = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    ctx.setTransform(ink.width/w,0,0,ink.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth = 3.5;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const {points,color} of marks) {
      ctx.beginPath();
      if (points.length === 1) {
        const [x,y] = points[0];
        ctx.arc(x*w,y*h,ctx.lineWidth/2,0,Math.PI*2);
        ctx.fillStyle = color;
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        for (const [x,y] of points) ctx.lineTo(x*w,y*h);
        ctx.stroke();
      }
    }
    undo.disabled = clear.disabled = pointer !== undefined || !marks.length;
  }
  new ResizeObserver(() => {
    if (!ink.isConnected) return;
    const ratio = Math.min(devicePixelRatio,2);
    ink.width = ink.clientWidth*ratio;
    ink.height = ink.clientHeight*ratio;
    paint();
  }).observe(ink);

  function toggle(enabled) {
    drawing = enabled;
    pen.ariaPressed = String(enabled);
    for (const b of [...colors,undo,clear]) b.hidden = !enabled;
    ink.style.pointerEvents = enabled ? 'auto' : 'none';
    if (enabled) canvas.after(ink);
    else if (!marks.length) ink.remove();
  }
  function reset() {
    pointer = undefined;
    marks.length = 0;
    toggle(false);
    paint();
  }
  pen.onclick = () => toggle(!drawing);
  undo.onclick = () => { marks.pop(); paint(); };
  clear.onclick = () => { marks.length = 0; paint(); };
  reset();

  ink.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || pointer !== undefined) return;
    event.preventDefault();
    ink.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    marks.push({color,points:[]});
    addPoint(event);
  };
  function addPoint(event) {
    if (event.pointerId !== pointer) return;
    const rect = ink.getBoundingClientRect();
    const x = (event.clientX-rect.left)/rect.width, y = (event.clientY-rect.top)/rect.height;
    const points = marks.at(-1).points, last = points.at(-1);
    if (last && last[0] === x && last[1] === y) return;
    points.push([x,y]);
    if (!repaint) repaint = requestAnimationFrame(paint);
  }
  ink.onpointermove = addPoint;
  ink.onpointerup = ink.onpointercancel = ink.onlostpointercapture = event => {
    if (event.pointerId !== pointer) return;
    if (event.type === 'pointerup') addPoint(event);
    else marks.pop();
    pointer = undefined;
    paint();
  };

  save.onclick = () => {
    // A WebGL drawing buffer is only guaranteed until the frame is presented.
    redraw();
    const output = document.createElement('canvas');
    output.width = canvas.width;
    output.height = canvas.height;
    const c = output.getContext('2d');
    const night = canvas.parentElement.classList.contains('night');
    c.scale(output.width,output.height);
    const bg = c.createRadialGradient(.5,.48,0,.5,.48,.72);
    bg.addColorStop(0,night ? '#101e31' : '#23313d');
    if (!night) bg.addColorStop(.42,'#141f2c');
    bg.addColorStop(.85,night ? '#03070d' : '#080e16');
    c.fillStyle = bg;
    c.fillRect(0,0,1,1);
    c.drawImage(canvas,0,0,1,1);
    c.save();
    c.scale(1/canvas.clientWidth,1/canvas.clientHeight);
    drawLabels(c);
    c.restore();
    if (marks.length) c.drawImage(ink,0,0,1,1);
    const view = location.hash.slice(1).replace(/[^\w-]+/g,'-') || 'overview';
    output.toBlob(blob => {
      save.textContent = blob ? 'Save PNG' : 'Retry PNG';
      if (!blob) return;
      const link = document.createElement('a');
      link.download = 'scirocco-'+view+'.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    });
  };
  return {reset};
}
