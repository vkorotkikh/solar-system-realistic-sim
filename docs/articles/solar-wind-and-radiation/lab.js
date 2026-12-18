'use strict';

const byId = id => document.getElementById(id);
const clip = byId('clip');
const buttons = document.querySelectorAll('[data-clip]');
for (const button of buttons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const playing = !clip.paused;
    for (const item of buttons) item.setAttribute('aria-pressed', String(button === item));
    clip.removeAttribute('poster');
    clip.src = button.dataset.clip;
    byId('camera').textContent = button === buttons[0]
      ? 'Camera at 2.6 AU · 1 simulated day per second'
      : 'Camera at 0.14 AU · 3 simulated hours per second';
    if (playing) clip.play().catch(() => { /* Leave native play controls available. */ });
  });
}

const worlds = ['earth', 'moon', 'mars'];
const colors = ['#73d8f5', '#f6f3ff', '#ff9868'];
const elapsed = byId('elapsed');
const angle = byId('angle');
const graph = byId('graph');
const superscript = n => String(n).replace(/./g, c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]);
const ceiling = new Intl.NumberFormat('en', {
  notation: 'scientific', minimumFractionDigits: 2, maximumFractionDigits: 2, roundingMode: 'ceil'
});

function scientific(value, upper = false) {
  const [number, exponent] = upper ? ceiling.format(value).split('E') : value.toExponential(2).split('e');
  return number + ' × 10' + superscript(Number(exponent));
}

function draw(tag, attributes, label) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (label) node.textContent = label;
  graph.append(node);
  return node;
}

const y = value => 14 + (-6 - Math.log10(value)) * 22;
let x;
function drawGraph() {
  graph.replaceChildren();
  const right = graph.clientWidth - 20;
  x = seconds => 45 + (right - 45) * seconds / elapsed.max;
  for (let exp = -15; exp <= -6; exp += 3) {
    const row = y(10 ** exp);
    draw('line', { x1: 45, x2: right, y1: row, y2: row, stroke: '#394047' });
    draw('text', { x: 0, y: row + 4 }, '10' + superscript(exp));
  }
  for (let min = 0; min <= 25; min += 5) {
    draw('text', { x: x(min * 60), y: 238, 'text-anchor': 'middle' }, String(min));
  }
  draw('text', { x: x(750), y: 258, 'text-anchor': 'middle' }, 'Minutes');
  worlds.forEach((world, i) => {
    const points = replay.xray.map((sample, n) => x(n * replay.step_s) + ',' + y(sample[world]));
    draw('polyline', {
      points: points.join(' '), fill: 'none', stroke: colors[i],
      'stroke-width': i === 0 ? 4 : 2.5, 'stroke-dasharray': ['none', '3 7', '9 4'][i]
    });
  });
  draw('line', { id: 'cursor', y1: 4, y2: 218, stroke: '#ffb476' });
  worlds.forEach((world, i) => draw('circle', { id: world + 'Point', r: 6 - i, fill: colors[i] }));
  updatePulse();
}

function updatePulse() {
  const seconds = Number(elapsed.value);
  const point = replay.xray[seconds / replay.step_s];
  const clock = Math.floor(seconds / 60) + ' min ' + String(seconds % 60).padStart(2, '0') + ' s';
  byId('clock').textContent = clock;
  elapsed.setAttribute('aria-valuetext', clock);
  for (const attr of ['x1', 'x2']) byId('cursor').setAttribute(attr, x(seconds));
  for (const world of worlds) {
    const dot = byId(world + 'Point');
    dot.setAttribute('cx', x(seconds));
    dot.setAttribute('cy', y(point[world]));
    document.querySelector('.' + world + ' dd').textContent = scientific(point[world]);
  }
}

function updateSurface() {
  const mu = Math.max(0, Math.sin(Number(angle.value) * Math.PI / 180));
  byId('elevation').textContent = angle.value + '°';
  angle.setAttribute('aria-valuetext', angle.value + ' degrees');
  for (const world of worlds) {
    const data = replay.daily_euv[world];
    const cells = byId(world).cells;
    cells[1].textContent = (1000 * data.normal_w_m2).toPrecision(3);
    const ground = 1000 * data.upper_w_m2 * mu;
    cells[2].textContent = mu === 0 ? '0' : data.kind === 'airless'
      ? ground.toPrecision(3) : '≤ ' + scientific(ground, true);
  }
}

byId('pulseDate').textContent = replay.pulse_jd.toFixed(7);
byId('dailyDate').textContent = replay.daily_jd;
elapsed.step = replay.step_s;
elapsed.max = (replay.xray.length - 1) * replay.step_s;
elapsed.addEventListener('input', updatePulse);
angle.addEventListener('input', updateSurface);
new ResizeObserver(drawGraph).observe(graph);
drawGraph();
updateSurface();
