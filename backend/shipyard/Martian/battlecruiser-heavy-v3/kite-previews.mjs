// Rebuild the orthographic plate directly from the simulator's fitted Kite.
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';
import { join } from 'node:path';

const bundle = buildSync({
  stdin: {
    resolveDir: join(import.meta.dirname, '../../../../src/frontend/features/flight'),
    contents: `
      import * as THREE from 'three';
      import { createCutter, floorZ, levels, liftTopIndex, pitch } from './interior/cutter';
      import { KITE } from './bayDynamics';
      window.kite = { THREE, createCutter, floorZ, levels, liftTopIndex, pitch, KITE };
    `,
  },
  bundle: true, write: false, format: 'iife',
}).outputFiles[0].text;

function drawSheet() {
  const { THREE, createCutter, floorZ, levels, liftTopIndex, pitch, KITE } = window.kite;
  const ship = createCutter();
  const scene = new THREE.Scene();
  scene.add(ship.root);
  const size = new THREE.Box3().setFromObject(ship.root, true).getSize(new THREE.Vector3());
  if (Math.abs(size.x - KITE.beamM) > .001 || Math.abs(size.z - KITE.lengthM) > .001) {
    throw new Error('Check Kite dimensions against the transfer envelope.');
  }

  // The light rig follows the observer so all elevations get the same raking light.
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(2);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  ship.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const rig = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff3e2, 4.1);
  key.position.set(-41, 55, 65);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -35, right: 35, bottom: -35, top: 35, near: 5, far: 160 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = .04;
  const rim = new THREE.DirectionalLight(0xb9d9ff, 3.2);
  rim.position.set(5, 1, -2);
  rig.add(key, rim);
  scene.add(rig, new THREE.AmbientLight(0xe9f1ff, 1.9));

  const plates = [];
  function projection(cx, cy, direction, scale, section = false) {
    const width = Math.ceil(KITE.beamM * scale) + 8;
    const height = (direction[2] ? width : Math.ceil(KITE.lengthM * scale) + 8);
    renderer.setSize(width, height);
    const w = width / scale / 2, h = height / scale / 2;
    const camera = new THREE.OrthographicCamera(-w, w, h, -h, .1, 200);
    camera.up.set(0, direction[2] ? 1 : 0, direction[2] ? 0 : 1);
    camera.position.set(...direction).multiplyScalar(100);
    camera.lookAt(0, 0, 0);
    rig.quaternion.copy(camera.quaternion);
    ship.setCutaway(section);
    renderer.render(scene, camera);
    const image = renderer.domElement.toDataURL();
    plates.push(`<image x="${cx-width/2}" y="${cy-height/2}" width="${width}" height="${height}" href="${image}"/>`);
  }

  // All exterior projections share one pixels-per-metre scale. The cutaway
  // is enlarged to 3:2 with its labels anchored to the actual floor centres.
  const scale = 16, detail = scale * 1.5;
  const ventral = 325, side = 763, dorsal = 1201, ends = 1586;
  const cx = 1770, cy = 1030;
  const mid = 776, top = mid - KITE.lengthM * scale / 2, base = 2 * mid - top;
  const bow = 422, stern = 1048;
  projection(ventral, mid, [0, -1, 0], scale);
  projection(side, mid, [1, 0, 0], scale);
  projection(dorsal, mid, [0, 1, 0], scale);
  projection(bow, ends, [0, 0, 1], scale);
  projection(stern, ends, [0, 0, -1], scale);
  projection(cx, cy, [0, -1, 0], detail, true);
  renderer.dispose();

  const ink = '#182735', muted = '#526878', accent = '#bd4620', hair = '#b6c3cb', orange = '#ff854b';
  const line = (x1, y1, x2, y2, stroke = hair, width = 1.5, dash = '') =>
    `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
  const text = (x, y, label, size, color = ink, anchor = 'start', style = '') =>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" style="font-size:${size}px;${style}">${label}</text>`;
  const mono = 'font-family:monospace;letter-spacing:1.5px;';
  const tag = (x, y, label) => text(x, y, label, 23, muted, 'start', mono);
  const caption = (x, y, letter, label) =>
    text(x, y, `<tspan fill="${accent}" style="${mono}">${letter}</tspan>　${label}`, 28, ink, 'middle', 'font-weight:600');
  const datum = (x, key, value) => text(x, 56, key, 21, '#aebcc9', 'start', mono)
    + text(x, 110, value, 41, 'white', 'start', 'font-weight:500');
  const rule = (x, y, s) => {
    const metres = [0, 5, 10];
    return metres.map(m => text(x + s * m, y - 15, m === 10 ? '10 m' : m, 20, muted, 'middle')).join('')
      + `<path d="M${x} ${y}h${s*10}v10h-${s*10}Z" fill="none" stroke="${muted}" stroke-width="2"/>
         <path d="M${x} ${y}h${s*5}v10h-${s*5}Z" fill="${muted}"/>`;
  };
  const callout = (x, y, label, offset = 0) => {
    const bend = Math.min(x + offset, 2012), baseline = y - offset;
    return line(x, y, bend, baseline, '#fff', 3.5) + line(x, y, bend, baseline, muted)
      + line(bend, baseline, 2084, baseline, muted)
      + `<circle cx="${x}" cy="${y}" r="5" fill="${accent}" stroke="white" stroke-width="1.5"/>`
      + text(2108, baseline + 9, label, 27);
  };
  const deckTop = cy - floorZ(levels.length) * detail;
  const medbay = deckTop + (liftTopIndex + .5) * pitch * detail;
  const upper = deckTop + pitch * detail, lower = upper + pitch * detail;
  const decks = levels.map(([name], i) => {
    const y = cy - detail * (floorZ(levels.length - 1 - i) + pitch / 2);
    const number = String(i + 1).padStart(2, '0');
    return line(cx, y, 2084, y, '#93a5b0') + text(2108, y + 9, number, 25, accent, 'start', mono)
      + text(2168, y + 9, name.replace(' and ', ' &amp; '), 27);
  }).join('');
  const width = KITE.beamM * scale;
  const a = bow - width/2, b = bow + width/2;
  const mass = (KITE.massKg / 1000).toLocaleString('en-US');
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="2500" height="1910">
    <rect width="2500" height="1910" fill="#fcfcfa"/>
    <rect x="1454" width="1046" height="1910" fill="#edf1f3"/>
    <rect width="2500" height="150" fill="#0d1823"/>
    <g transform="translate(54 26) scale(2)" fill="none">
      <circle cx="24" cy="24" r="21" stroke="#a95635"/>
      <path d="M6 34 24 5 42 34 24 23Z" fill="#ff8049"/>
      <path d="M14 37 24 29 34 37 24 34Z" fill="#e8eff5"/>
    </g>
    ${text(180, 104, 'KITE', 82, 'white', 'start', 'font-weight:700;letter-spacing:14px')}
    ${line(456, 38, 456, 112, '#445567', 2)}
    ${text(496, 65, 'HYPERION  /  MARTIAN CORVETTE', 24, orange, 'start', mono)}
    ${text(496, 110, 'General arrangement', 36, 'white')}
    ${datum(1120, 'OVERALL LENGTH', KITE.lengthM + ' m')}
    ${datum(1470, 'BEAM WITH MOUNTS', KITE.beamM + ' m')}
    ${datum(1840, 'MASS', '≈ ' + mass + ' t')}
    ${datum(2180, 'DECK PITCH', pitch + ' m')}

    ${caption(ventral, 215, 'A', 'Ventral')}
    ${caption(side, 215, 'B', 'Starboard')}
    ${caption(dorsal, 215, 'C', 'Dorsal')}
    ${[ventral, side, dorsal].map(x => line(x, top, x, base, hair, 1, '14 6 3 6')).join('')}
    ${[top,base].map(y => line(52,y,1410,y,hair,1,'9 7') + line(52,y,92,y,muted,2)).join('')}
    ${line(72,top,72,base,muted,2)}
    <path d="M72 ${top}l-6 18h12Z M72 ${base}l-6 -18h12Z" fill="${muted}"/>
    <g transform="translate(72 ${mid}) rotate(-90)">
      <rect x="-54" y="-24" width="108" height="48" fill="#fcfcfa"/>
      ${text(0,10,KITE.lengthM + ' m',29,ink,'middle',mono)}
    </g>

    ${line(48,1340,1408,1340)}
    ${caption(bow, 1393, 'D', 'Bow')}
    ${caption(stern, 1393, 'E', 'Stern')}
    ${[bow,stern].map(x => line(x-240,ends,x+240,ends,hair,1,'14 6 3 6')
      + line(x,ends-179,x,ends+179,hair,1,'14 6 3 6')).join('')}
    ${[a,b].map(x => line(x,ends+24,x,1806)).join('')}
    ${line(a,1792,b,1792,muted,2)}
    <path d="M${a} 1792l18 -6v12Z M${b} 1792l-18 -6v12Z" fill="${muted}"/>
    <rect x="${bow-75}" y="1772" width="150" height="40" fill="#fcfcfa"/>
    ${text(bow,1802,KITE.beamM+' m',29,ink,'middle',mono)}

    ${caption(cx,215,'F','Ventral cutaway')}
    ${tag(2108,deckTop-11,levels.length+' PRESSURE DECKS')}
    ${[upper, lower].map(y => line(1516,y,cx,y,hair)).join('')}
    ${line(1530,upper,1530,lower,muted,2)}
    <path d="M1530 ${upper}l-5 14h10Z M1530 ${lower}l-5 -14h10Z" fill="${muted}"/>
    <g transform="translate(1501 ${(upper+lower)/2}) rotate(-90)">
      ${text(0,7,pitch+' m',24,ink,'middle',mono)}
    </g>
    ${decks}
    ${plates.join('')}
    ${callout(cx+46,cy-28.25*detail,'Antenna array')}
    ${callout(cx-26,deckTop+58,'Port ladder · 01–04',222)}
    ${callout(cx+26,medbay,'Starboard lift · 04–10',367)}
    ${callout(cx+51,cy+18.8*detail,'Reactor')}
    ${callout(cx+116,cy+30*detail,'Drive bell')}

    ${line(48,1832,1408,1832)}
    ${line(1498,1832,2452,1832)}
    ${tag(55,1883,'A–E   /   ORTHOGRAPHIC VIEWS')}
    ${rule(1200,1878,scale)}
    ${tag(1502,1883,'F   /   SECTION AT 1.5×')}
    ${rule(2168,1878,detail)}
  </svg>`;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BINARY,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 2500, height: 1910 }, offline: true });
  await page.setContent('<style>body{margin:0;font:500 24px system-ui,sans-serif}svg{display:block}</style>');
  await page.addScriptTag({ content: bundle });
  await page.evaluate(drawSheet);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(import.meta.dirname, 'views/kite.png') });
} finally {
  await browser.close();
}
