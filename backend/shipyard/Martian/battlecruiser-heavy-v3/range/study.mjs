import { accuracy, effectiveRange, practiceTracks, railLimits } from './accuracy.mjs';

const $ = id => document.getElementById(id);
const canvas = $('plot'), distance = $('distance'), ctx = canvas.getContext('2d');
const colours = ['#82dedb', '#ff995f', '#bfacff'];
const rows = practiceTracks.map(({name, index}) => {
  const row = $('estimates').insertRow();
  const heading = document.createElement('th');
  heading.scope = 'row';
  heading.textContent = name;
  heading.style.color = colours[index];
  row.append(heading);
  return {probability: row.insertCell(), radius: row.insertCell(), range: row.insertCell()};
});
const left = 43, right = 27;

function update() {
  const speed = Number($('speed').value), scatter = Number($('scatter').value);
  const limit = speed * railLimits.lifetime / 1000;
  distance.max = limit;
  const km = Number(distance.value);
  const flight = d => d * 1000 / speed;
  $('flight').value = km + ' km · ' + flight(km).toFixed(2) + ' s in flight';

  const scale = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const x = d => left + d / limit * (w - left - right);
  const y = p => 12 + (1 - p) * (h - 42);
  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  ctx.font = '11px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#adc0d2';
  function line(x1, y1, x2, y2, colour) {
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.textAlign = 'right';
  for (const p of [0, .2, .4, .6, .8, 1]) {
    const gate = p === railLimits.minChance;
    ctx.setLineDash(gate ? [5, 5] : []);
    line(x(0), y(p), x(limit), y(p), gate ? '#aebbd1' : '#273a49');
    ctx.fillText(100 * p + '%', left - 7, y(p));
  }
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  for (let i = 0; i <= 5; i++) {
    const d = i * limit / 5;
    ctx.fillText(d + (i === 5 ? ' km' : ''), x(d), h - 12);
  }
  line(x(km), y(1), x(km), y(0), '#d1dae6');
  practiceTracks.forEach((track, i) => {
    const {chance, spreadM} = accuracy(flight(km), track, speed, scatter);
    const row = rows[i];
    row.probability.textContent = chance > .999 ? '>99.9%' : (100 * chance).toFixed(1) + '%';
    row.radius.textContent = spreadM.toFixed(2) + ' m';
    row.range.textContent = (effectiveRange(track, speed, scatter) / 1000).toFixed(1) + ' km';
    ctx.lineWidth = 2.25;
    ctx.strokeStyle = ctx.fillStyle = colours[i];
    ctx.beginPath();
    for (let d = 0; d <= limit; d += .5) {
      ctx.lineTo(x(d), y(accuracy(flight(d), track, speed, scatter).chance));
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(km), y(chance), 4.5, 0, 2 * Math.PI);
    ctx.fill();
  });
}

function inspect(e) {
  const frac = (e.offsetX - left) / (canvas.clientWidth - left - right);
  distance.value = Math.round(frac * Number(distance.max));
  update();
}
canvas.onpointerdown = inspect;
canvas.onpointermove = e => { if (e.buttons & 1) inspect(e); };
for (const input of document.querySelectorAll('select, input')) input.oninput = update;
new ResizeObserver(update).observe(canvas);
update();
