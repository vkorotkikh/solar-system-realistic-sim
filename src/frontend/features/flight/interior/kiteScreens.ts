export type Instrument = 'helm' | 'nav' | 'comms' | 'vitals' | 'reactor' | 'cargo' | 'life' | 'defence';

const grid = '#214058', dim = '#87aec4', white = '#edfaff';
const ice = '#65e0ff', amber = '#ff974d', mint = '#65ffc2', gold = '#ffd480';
const tau = Math.PI * 2;
const titles: Record<Instrument, [string, string, string]> = {
  helm: ['ATTITUDE', 'BORESIGHT ALIGNMENT', ice],
  nav: ['ASTROGATION', 'MARS   /   REFERENCE ORBIT', ice],
  comms: ['SIGNALS', 'RECEIVER BANDPASS', amber],
  vitals: ['BIOMETRICS', 'CALIBRATION TRACE', mint],
  reactor: ['CONFINEMENT', 'MAGNETIC FIELD MAP', amber],
  cargo: ['FREIGHT', 'D10   /   LOAD PLAN', gold],
  life: ['ATMOSPHERE', 'CABIN SETPOINTS', mint],
  defence: ['POINT DEFENCE', 'MOUNTS   /   DEPLOYMENT MAP', amber],
};

// Static reference plates for the cabin atlas. The flight instruments at the
// pilot seat are drawn separately from the current simulation state.
export function paintInstrument(ctx: CanvasRenderingContext2D, kind: Instrument) {
  const [title, caption, accent] = titles[kind];
  function bar(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function text(s: string, x: number, y: number, size = 13, color = white, align: CanvasTextAlign = 'left') {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px monospace';
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  }
  function line(color: string, width: number, ...xy: number[]) {
    ctx.beginPath();
    ctx.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function ring(x: number, y: number, r: number, color: string, width = 1, start = 0, end = tau) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function ticks(x: number, y: number, radius: number, count: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < count; i++) {
      bar(-1, -radius, 2, i % 5 ? 4 : 10, i % 5 ? dim : color);
      ctx.rotate(tau / count);
    }
    ctx.restore();
  }
  function readout(y: number, label: string, value: string, color = white) {
    line(grid, 2, 332, y + 38, 332, y - 2, 340, y - 10, 488, y - 10);
    bar(346, y - 11, 24, 3, color);
    text(label, 348, y + 7, 13, dim);
    text(value, 348, y + 39, 29, color);
  }
  function meter(x: number, y: number, n: number, color: string) {
    for (let i = 0; i < 16; i++) bar(x + 9 * i, y, 6, 11, i < n ? color : grid);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 512, 320);
  ctx.clip();
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const light = ctx.createRadialGradient(202, 140, 0, 202, 140, 320);
  light.addColorStop(0, '#112b41');
  light.addColorStop(1, '#040d19');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 512, 320);
  for (let x = 21; x < 505; x += 16) {
    for (let y = 52; y < 282; y += 16) bar(x, y, 2, 2, grid);
  }
  for (const x of [6, 501]) {
    for (let i = 0; i < 19; i++) bar(x, 62 + 11 * i, 5, 7, i % 6 ? grid : dim);
  }
  bar(15, 12, 7, 20, accent);
  text(title, 32, 30, 22);
  line(dim, 2, 14, 46, 210, 46, 224, 32, 350, 32, 365, 17, 398, 17);
  line(accent, 4, 217, 46, 246, 46, 254, 38, 321, 38);
  for (let i = 0; i < 4; i++) bar(374 + 7 * i, 23, 4, 8, accent);
  text('K I T E', 496, 31, 19, white, 'right');
  text(caption, 18, 306, 15, accent);
  line(dim, 2, 15, 282, 279, 282, 294, 297, 475, 297, 497, 275);
  for (let i = 0; i < 26; i++) bar(302 + i * 7, 280, 2, i % 5 ? 5 : 10, i % 5 ? dim : white);

  if (kind === 'helm') {
    for (const s of [-1, 1]) {
      const x = 254 + s * 182;
      for (let i = -10; i <= 10; i++) {
        const y = 164 + i * 10;
        bar(x, y, -s * (i % 5 ? 9 : 20), 2, i ? dim : amber);
        if (!(i % 5)) text(String(-i * 2), x + s * 23, y + 5, 15, white, 'center');
      }
      line(amber, 3, x + s * 7, 172, x, 165, x + s * 7, 158);
    }
    ticks(254, 164, 108, 90, white);
    ring(254, 164, 93, dim);
    ring(254, 164, 86, ice, 4, 3.83, 5.59);
    for (const s of [-1, 1]) {
      const a = s < 0 ? Math.PI : 0;
      ring(254, 164, 122, dim, 2, a - .57, a + .57);
      ring(254, 164, 129, ice, 4, a - .38, a - .26);
      ring(254, 164, 129, ice, 4, a + .26, a + .38);
    }
    ctx.save();
    ctx.translate(254, 164);
    ctx.rotate(-.19);
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      const y = i * 19, w = i % 2 ? 32 : 55;
      for (const s of [-1, 1]) line(ice, 2, s * 10, y, s * w, y, s * w, y - Math.sign(i) * 5);
    }
    for (const s of [-1, 1]) bar(38 * s, -1, 96 * s, 2, white);
    ctx.restore();
    line(amber, 4, 185, 164, 227, 164, 238, 176, 254, 161, 270, 176, 281, 164, 323, 164);
    ring(254, 164, 36, white, 2, .8, 2.34);
    line(white, 2, 245, 49, 254, 60, 263, 49);
    text('EL', 86, 66, 13, ice);
    text('AZ', 403, 66, 13, ice);
  } else if (kind === 'nav') {
    ctx.save();
    ctx.translate(170, 161);
    ctx.rotate(-.33);
    ticks(0, 0, 107, 90, white);
    ring(0, 0, 77, amber, 3);
    const limb = ctx.createRadialGradient(-53, -46, 0, 0, 0, 81);
    limb.addColorStop(0, '#bb6040');
    limb.addColorStop(.55, '#633437');
    limb.addColorStop(1, '#1a1826');
    ctx.fillStyle = limb;
    ctx.fill();
    for (let i = 1; i < 9; i++) {
      const a = Math.PI * i / 9;
      ctx.strokeStyle = '#ed845d99';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const start = i < 5 ? -Math.PI / 2 : Math.PI / 2;
      ctx.ellipse(0, 0, 77 * Math.abs(Math.cos(a)), 77, 0, start, start + Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 77 * Math.cos(a), 77 * Math.sin(a), 7 * Math.sin(a), 0, 0, tau);
      ctx.stroke();
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, s < 0 ? 100 : 145, 37, s * .37, 0, tau);
      ctx.strokeStyle = s < 0 ? ice : dim;
      ctx.lineWidth = s < 0 ? 3 : 1.5;
      ctx.stroke();
    }
    ctx.restore();
    line(white, 2, 246, 97, 267, 97, 290, 74, 322, 74);
    ring(246, 97, 6, white, 3);
    text('REF', 292, 67, 13, ice);
    // Nominal circular orbit 1,000 km above Mars.
    readout(64, 'ALTITUDE   km', '1 000', amber);
    readout(136, 'PERIOD   min', '147.2');
    readout(208, 'SPEED   km/s', '3.124', ice);
  } else if (kind === 'comms') {
    for (let i = 0; i < 116; i++) {
      const x = 24 + i * 4;
      const crest = Math.exp(-((i - 48) ** 2) / 78) + .5 * Math.exp(-((i - 89) ** 2) / 24);
      const h = 7 + 107 * crest + 14 * Math.abs(Math.sin(i * 1.89) * Math.cos(i * .68));
      bar(x, 193 - h, 3, h, i > 40 && i < 56 ? amber : ice);
      for (let j = 0; j < 9; j++) {
        const power = Math.abs(Math.sin(i * 21 + j * 13)) * (1 + 4 * crest);
        bar(x, 208 + j * 5, 4, 4, power > 3 ? amber : power > 1.2 ? ice : power > .85 ? dim : grid);
      }
    }
    line(white, 2, 179, 187, 179, 72, 189, 62, 243, 62, 253, 72, 253, 187);
    text('X BAND  /  GHz', 24, 77, 17);
    text('CH 04', 478, 77, 17, amber, 'right');
    for (let i = 0; i < 5; i++) text((8 + i * .1).toFixed(2), 24 + 108 * i, 272, 13);
  } else if (kind === 'vitals') {
    const traces = [
      ['ECG    bpm', '72', mint], ['SpO2     %', '98', ice], ['RESP   rpm', '14', gold],
    ];
    traces.forEach(([unit, value, color], i) => {
      const y = 90 + i * 74;
      readout(y - 24, unit, value, color);
      for (let j = -1; j <= 1; j++) bar(20, y + 18 * j, 305, 1, grid);
      const samples: number[] = [];
      const peak = (t: number, r: number) => Math.exp(-((t / r) ** 2));
      for (let x = 0; x <= 304; x += 2) {
        const t = x % 76;
        const pulse = i === 0 ? 5 * peak(t - 10, 4) - 7 * peak(t - 21, 2) + 33 * peak(t - 24, 2)
          - 13 * peak(t - 28, 2) + 9 * peak(t - 47, 8)
          : i === 1 ? 36 * peak(t - 22, 12) + 15 * peak(t - 46, 13) - 13 : 19 * Math.cos(x * .016);
        samples.push(20 + x, y - pulse);
      }
      line(color, 3, ...samples);
    });
  } else if (kind === 'reactor') {
    ticks(166, 164, 107, 80, amber);
    for (let i = 0; i < 12; i++) {
      const a = tau * i / 12;
      ring(166, 164, 86, i % 3 ? ice : white, 12, a + .04, a + .47);
      ring(166, 164, 63, amber, 4, a, a + .32);
      ctx.beginPath();
      ctx.ellipse(166, 164, 74, 34, a / 2, 0, tau);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ff994b9c';
      ctx.stroke();
    }
    ring(166, 164, 28, amber, 4);
    ring(166, 164, 13, gold, 15);
    readout(61, 'COIL ARRAY', '12 / 12', ice);
    meter(347, 111, 16, ice);
    readout(155, 'FLUX LIMIT', '86 %', amber);
    meter(347, 205, 14, amber);
    text('FIELD   /   AXIAL', 347, 259, 14);
  } else if (kind === 'cargo') {
    // Axonometric restraint grid, with the selected pallet raised out of its bay.
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        const focused = row === 1 && col === 2;
        const x = 144 + (col - row) * 40, y = 90 + (col + row) * 25 - (focused ? 24 : 0);
        const color = focused ? gold : ice;
        line(color, 2, x, y - 14, x + 35, y + 2, x, y + 18, x - 35, y + 2, x, y - 14);
        ctx.fillStyle = focused ? '#955829' : '#215071';
        ctx.fill();
        for (const s of [-1, 1]) {
          line(color, 2, x, y + 18, x + s * 35, y + 2, x + s * 35, y + 28, x, y + 44, x, y + 18);
          ctx.fillStyle = focused ? '#633622' : s < 0 ? '#133552' : '#081320';
          ctx.fill();
        }
        bar(x - 27, y + 15, 9, 5, color);
      }
    }
    readout(63, 'PALLET', 'B 03', gold);
    readout(140, 'TIE POINTS', '04 / 04');
    readout(217, 'HANDLING', 'RAIL', ice);
  } else if (kind === 'life') {
    const gauges = [['O2   %', '20.9', ice], ['RH   %', '44', mint], ['AIR   °C', '21', gold]];
    gauges.forEach(([label, value, color], i) => {
      const x = 98 + 158 * i;
      ticks(x, 135, 68, 50, color);
      ring(x, 135, 55, grid, 6);
      ring(x, 135, 55, color, 6, 2.23, 6.2 + .35 * i);
      text(value, x, 141, 31, white, 'center');
      text(label, x, 164, 13, color, 'center');
      meter(x - 70, 227, [11, 8, 13][i], color);
      text(['MIX', 'HUMIDITY', 'THERMAL'][i], x, 260, 14, white, 'center');
    });
  } else {
    // Three opposed pairs and the clearance arcs about the ship's long axis.
    for (let i = 0; i < 3; i++) {
      const y = 101 + i * 63;
      for (const s of [-1, 1]) {
        const x = 162 + s * 36, a = s < 0 ? Math.PI : 0;
        ring(x, y, 47, dim, 2, a - .77, a + .77);
        ring(x, y, 84, amber, 3, a - .48, a + .48);
        line(dim, 1, x + 80 * s, y - 42, x, y, x + 80 * s, y + 42);
        ring(x, y, 9, ice, 4);
        text('0' + (2 * i + (s < 0 ? 1 : 2)), x + s * 28, y + 5, 15, white, 'center');
      }
    }
    line(white, 2, 162, 56, 180, 89, 186, 194, 180, 251, 162, 270, 144, 251, 138, 194, 144, 89, 162, 56);
    for (let i = 0; i < 10; i++) bar(149, 114 + 10 * i, 26, 5, i % 3 ? dim : ice);
    readout(64, 'MOUNTS', '06', amber);
    readout(139, 'FEED CASSETTES', '06');
    readout(214, 'MAGAZINE', 'D08', ice);
  }
  ctx.restore();
}
