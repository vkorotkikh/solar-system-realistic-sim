// The article reads a fixed synthetic response. All graphics work offline.
const byId = id => document.getElementById(id);
const frameCoverage = {
  launch: '13.94% → 0.00%',
  moving: '18.50% → 0.43%',
  mature: '27.63% → 3.58%'
};
const directory = new URL('.', byId('old').src);
for (const button of document.querySelectorAll('[data-frame]')) {
  button.addEventListener('click', () => {
    const key = button.dataset.frame;
    for (const item of document.querySelectorAll('[data-frame]')) item.setAttribute('aria-pressed', item === button);
    byId('old').src = new URL('main-' + key + '.png', directory);
    byId('new').src = new URL('revised-' + key + '.png', directory);
    byId('coverage').value = 'Frame brightened  ' + frameCoverage[key];
  });
}

// Project each 3D path into an equatorial viewing plane. Hide the portion of
// each far-side line inside the photospheric silhouette.
function drawField() {
  const degrees = Number(byId('angle').value);
  byId('deg').value = degrees + '°';
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const ctx = byId('field').getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 480, 480);
  ctx.clearRect(-480, -480, 960, 960);
  const scale = 178;
  function circle(radius) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * scale, 0, 2 * Math.PI);
  }
  ctx.strokeStyle = '#3c424d';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 10]);
  circle(sunSample.sourceSurface);
  ctx.stroke();
  ctx.setLineDash([]);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, scale);
  glow.addColorStop(0, '#643c27');
  glow.addColorStop(.93, '#472719');
  glow.addColorStop(1, '#281c1b');
  circle(1);
  ctx.fillStyle = glow;
  ctx.fill();
  ctx.strokeStyle = '#ffc893';
  ctx.stroke();
  ctx.lineCap = 'round';
  for (const [open, path] of sunSample.paths) {
    ctx.beginPath();
    let penDown = false;
    for (const [x,y,z] of path) {
      const horizontal = -s * x + c * y;
      const depth = c * x + s * y;
      if (depth < 0 && horizontal ** 2 + z ** 2 < 1) {
        penDown = false;
        continue;
      }
      if (penDown) ctx.lineTo(horizontal * scale, -z * scale);
      else ctx.moveTo(horizontal * scale, -z * scale);
      penDown = true;
    }
    ctx.strokeStyle = open ? '#86d5ede6' : '#ffb67dbb';
    ctx.lineWidth = open ? 2.7 : 2.2;
    ctx.stroke();
  }
}

// Same polynomial coefficients and Horner order as sunVisuals.ts.
const channels = [
  ['red', '#ff9a87', [.59943, -1.89979, 2.45040, -1.79238, 1.30590, .33644]],
  ['green', '#a8e5ad', [.26384, -.96618, 1.47085, -1.30352, 1.27428, .26073]],
  ['blue', '#8fc5ff', [.42864, -1.45969, 2.00232, -1.52275, 1.38544, .16604]]
];
const intensity = (coefficients, mu) => coefficients.reduce((sum, k) => sum * mu + k, 0);
function drawCurve() {
  const mu = byId('mu').value / 100;
  byId('muValue').value = mu.toFixed(2);
  const x = m => 46 + m * 376;
  const y = v => 231 - 204 * v;
  const graph = byId('limb');
  graph.replaceChildren();
  function mark(tag, attrs, text) {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key,value]) => shape.setAttribute(key, value));
    if (text) shape.textContent = text;
    graph.append(shape);
  }
  for (const v of [0, .25, .5, .75, 1]) {
    mark('line', {x1:x(0),x2:x(1),y1:y(v),y2:y(v),stroke:'#414752'});
    mark('text', {x:x(0)-8,y:y(v)+4,'text-anchor':'end'}, (v*100)+'%');
  }
  mark('text',{x:x(0), y:258}, 'Limb · 0');
  mark('text',{x:x(1), y:258, 'text-anchor':'end'}, 'Center · 1');
  mark('line',{x1:x(mu),x2:x(mu),y1:y(1),y2:y(0),stroke:'#d7d9df','stroke-dasharray':'3 4'});
  for (const [name, color, coeff] of channels) {
    const points = Array.from({length:101}, (_, i) => x(i/100)+','+y(intensity(coeff,i/100)));
    mark('polyline',{points:points.join(' '),fill:'none',stroke:color,'stroke-width':2.5});
    const value = intensity(coeff, mu);
    mark('circle',{cx:x(mu),cy:y(value),r:4.4,fill:color,stroke:'#111'});
    byId(name).textContent = name[0].toUpperCase() + ' ' + (value*100).toFixed(1) + '%';
  }
}
function density() {
  const n = byId('density').value / 100;
  const weight = .8 / (1 + (1.5 / n) ** 2);
  byId('nValue').value = n.toFixed(2);
  byId('emission').value = 'E = ' + weight.toFixed(3);
  byId('light').setAttribute('opacity', weight);
  byId('densityBar').style.width = weight * 100 + '%';
}
for (const [id, draw] of [['angle',drawField], ['mu',drawCurve], ['density',density]]) {
  byId(id).addEventListener('input',draw);
  draw();
}
function progress() {
  const distance = document.documentElement.scrollHeight - window.innerHeight;
  byId('progress').style.transform = 'scaleX(' + Math.min(1, window.scrollY / Math.max(1, distance)) + ')';
}
window.addEventListener('scroll', progress, {passive:true});
window.addEventListener('resize', progress);
progress();
