// Rebuild the orthographic plate directly from the simulator's fitted Kite.
import { chromium } from '@playwright/test';
import { buildSync } from 'esbuild';
import { join } from 'node:path';

const bundle = buildSync({
  stdin: {
    resolveDir: join(import.meta.dirname, '../../../../src/frontend/features/flight'),
    contents: `
      import * as THREE from 'three';
      import { createCutter, lightKiteDeck, floorZ, levels, pitch } from './interior/cutter';
      import { KITE } from './bayDynamics';
      import { AIRLOCK, CARGO_LOCK, PAD_Z } from './interior/kiteSection';
      import { bowPort, sternPort } from './interior/kiteHull';
      window.kite = {
        THREE, createCutter, lightKiteDeck, floorZ, levels, pitch, KITE, AIRLOCK, CARGO_LOCK, PAD_Z, bowPort, sternPort,
      };
    `,
  },
  bundle: true, write: false, format: 'iife',
}).outputFiles[0].text;

function drawSheet() {
  const {
    THREE, createCutter, lightKiteDeck, floorZ, levels, pitch, KITE, AIRLOCK, CARGO_LOCK, PAD_Z, bowPort, sternPort,
  } = window.kite;
  const ship = createCutter();
  const scene = new THREE.Scene();
  scene.add(ship.root);
  const bounds = new THREE.Box3().setFromObject(ship.root, true);
  const size = bounds.getSize(new THREE.Vector3());
  const depth = Math.max(bounds.max.y, -bounds.min.y);
  if (Math.abs(size.x - KITE.beamM) > .001 || Math.abs(size.z - KITE.lengthM) > .001 || depth > KITE.radiusM + .001) {
    throw new Error('Check Kite dimensions against the transfer envelope.');
  }

  // The light rig follows the observer so all elevations get the same raking light.
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(2);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  ship.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const rig = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff4df, 4.65);
  key.position.set(-60, 48, 56);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -35, right: 35, bottom: -35, top: 35, near: 5, far: 160 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = .04;
  const rim = new THREE.DirectionalLight(0xc2dfff, 3.55);
  rim.position.set(5, .6, -1);
  const bounce = new THREE.DirectionalLight(0xcfe1ff);
  bounce.position.set(0, -5, 4);
  rig.add(key, rim, bounce);
  const fill = new THREE.AmbientLight(0xe6efff);

  const cabins = new THREE.Group();
  levels.forEach((_, i) => lightKiteDeck(cabins, i));
  scene.add(rig, fill, cabins);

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
    cabins.visible = section;
    fill.intensity = section ? 2.1 : 1.3;
    bounce.intensity = section || direction[2] === -1 ? 1.1 : .4;
    renderer.render(scene, camera);
    const image = renderer.domElement.toDataURL();
    plates.push(`<image x="${cx-width/2}" y="${cy-height/2}" width="${width}" height="${height}" href="${image}"/>`);
  }

  // All exterior projections share one pixels-per-metre scale. The cutaway
  // is enlarged to 3:2 with its labels anchored to the actual floor centres.
  const scale = 16, detail = scale * 1.5;
  const cx = 378, cy = 1020;
  const ventral = 1370, side = 1810, dorsal = 2250;
  const mid = 770, top = mid - KITE.lengthM * scale / 2, base = 2 * mid - top;
  const bow = ventral, stern = dorsal, ends = 1580;
  projection(cx, cy, [0, -1, 0], detail, true);
  projection(ventral, mid, [0, -1, 0], scale);
  projection(side, mid, [1, 0, 0], scale);
  projection(dorsal, mid, [0, 1, 0], scale);
  projection(bow, ends, [0, 0, 1], scale);
  projection(stern, ends, [0, 0, -1], scale);
  renderer.dispose();

  const paper = '#f8f9f7', ink = '#152330', muted = '#475d6c', hair = '#adbdc4', accent = '#b13e1a';
  const white = '#eff5fa', light = '#b2c5d1', guide = '#698193', orange = '#ff995f';
  const line = (x1, y1, x2, y2, stroke = hair, width = 1.5, dash = '') =>
    `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
  const text = (x, y, label, size, color = ink, anchor = 'start', style = '') =>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}" style="font-size:${size}px;${style}">${label}</text>`;
  const mono = 'font-family:monospace;letter-spacing:1.5px;';
  const caption = (x, y, letter, label, dark = false) =>
    text(x, y, `<tspan fill="${dark ? orange : accent}" style="${mono}">${letter}</tspan>　${label}`,
      28, dark ? white : ink, 'middle', 'font-weight:600');
  const datum = (x, key, value) => text(x, 56, key, 21, light, 'start', mono)
    + text(x, 110, value, 41, white, 'start', 'font-weight:500');
  const rule = (x, y, s, color) => [0, 5, 10].map(m =>
    text(x + s * m, y - 15, m === 10 ? '10 m' : m, 20, color, 'middle')).join('')
    + `<path d="M${x} ${y}h${s*10}v10h-${s*10}Z" fill="none" stroke="${color}" stroke-width="2"/>
       <path d="M${x} ${y}h${s*5}v10h-${s*5}Z" fill="${color}"/>`;

  // A dimension line spans the projected hull, with text clear of the arrows.
  function dimension(x, y, pixels, label, vertical = false, dark = false) {
    const half = pixels / 2, color = dark ? light : muted;
    return `<g transform="translate(${x} ${y}) rotate(${vertical ? -90 : 0})">
      ${line(-half, 0, half, 0, color, 2)}
      <path d="M${-half} 0l16 -5v10Z M${half} 0l-16 -5v10Z" fill="${color}"/>
      ${dark ? text(0, -21, label, 23, light, 'middle', mono)
        : `<rect x="-78" y="-22" width="156" height="44" fill="${paper}"/>`
          + text(0, 10, label, 29, ink, 'middle', mono)}
    </g>`;
  }

  // Draw circulation beside the section so no leader crosses a cabin.
  const row = i => cy - detail * (floorZ(levels.length - 1 - i) + pitch / 2);
  const upper = cy - detail * floorZ(levels.length - 1), lower = upper + pitch * detail;
  const number = i => String(i + 1).padStart(2, '0');
  const decks = levels.map(([name], i) => {
    const y = row(i);
    return line(cx, y, 680, y, guide) + text(696, y + 9, 'D' + number(i), 25, orange, 'start', mono)
      + text(756, y + 9, name.replace(' and ', ' &amp; '), 25, white);
  }).join('');
  function access(first, last, label) {
    const a = row(first), b = row(last);
    return `<path d="M76 ${a}H58V${b}H76" fill="none" stroke="${orange}" stroke-width="2"/>
      <g transform="translate(38 ${(a+b)/2}) rotate(-90)">
        ${text(0, 0, label + ' D' + number(first) + '–D' + number(last), 19, light, 'middle', mono)}
      </g>`;
  }
  function callout(x, z, label) {
    const px = cx + detail * x, py = cy - detail * z;
    return line(px, py, 680, py, light)
      + `<circle cx="${px}" cy="${py}" r="5" fill="${orange}" stroke="${ink}" stroke-width="2"/>`
      + text(696, py + 9, label, 26, light);
  }

  // In-plane coordinates in metres. The vertical axis is +Z in elevations
  // and +Y in the bow view. Register the three elevations on the middle gun.
  const midGunZ = 2.16;
  const gunAxis = mid - midGunZ * scale;
  const fittings = [
    ['Forward jets', ventral, -bowPort.x, bowPort.z, -166],
    ['Railgun', ventral, 2.18, 13.8, 165],
    ['Point defence', ventral, KITE.radiusM - .65, midGunZ, 246],
    ['Clamp pad', side, 0, PAD_Z[1], 165],
    // Raise this leader to clear the aft gun in profile.
    ['D10 service lock', side, 0, CARGO_LOCK.z, -221, mid, 76],
    ['D03 airlock', dorsal, -AIRLOCK.x, AIRLOCK.floor + 1.2, 159],
    ['Aft jets', dorsal, -sternPort.x, sternPort.z, -161],
    ['Launch tube', bow, -7.44, 2.12, -211, ends],
  ];
  const spot = (x, y, i) =>
    `<circle cx="${x}" cy="${y}" r="18" fill="${accent}"/>` + text(x, y + 8, i + 1, 23, white, 'middle', mono);
  const markers = fittings.map(([, view, h, v, offset, centre = mid, rise = 0], i) => {
    const x = view + h * scale, y = centre - v * scale;
    const tip = view + offset, labelY = y - rise;
    return line(x, y, tip, labelY, paper, 4) + line(x, y, tip, labelY, accent)
      + `<circle cx="${x}" cy="${y}" r="4" fill="${accent}" stroke="white"/>` + spot(tip, labelY, i);
  }).join('');
  const legend = fittings.map(([label], i) =>
    spot(1658, 1448 + i * 48, i) + text(1698, 1457 + i * 48, label, 26)).join('');

  const a = bow - KITE.beamM * scale / 2, b = 2 * bow - a;
  const dorsalTip = ends - bounds.max.y * scale, ventralTip = ends - bounds.min.y * scale;
  const mass = (KITE.massKg / 1000).toLocaleString('en-US');
  document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="2500" height="1910">
    <defs>
      <radialGradient id="graphite" cx=".35" cy=".54" r=".64">
        <stop stop-color="#314556"/>
        <stop offset="1" stop-color="#101e2a"/>
      </radialGradient>
      <pattern id="grid" x="${cx}" y="${cy}" width="${5*detail}" height="${5*detail}" patternUnits="userSpaceOnUse">
        <path d="M0 ${5*detail}V0H${5*detail}" stroke="#b3cfdd" stroke-opacity=".12" stroke-width="2" fill="none"/>
      </pattern>
    </defs>
    <rect width="2500" height="1910" fill="${paper}"/>
    <rect width="1080" height="1910" fill="url(#graphite)"/>
    <rect width="1080" height="1910" fill="url(#grid)"/>
    <rect width="2500" height="150" fill="#0d1823"/>
    <g transform="translate(54 26) scale(2)" fill="none">
      <circle cx="24" cy="24" r="21" stroke="#a95635"/>
      <path d="M6 34 24 5 42 34 24 23Z" fill="#ff8049"/>
      <path d="M14 37 24 29 34 37 24 34Z" fill="#e8eff5"/>
    </g>
    ${text(166, 104, 'KITE', 82, 'white', 'start', 'font-weight:700;letter-spacing:14px')}
    ${line(456, 38, 456, 112, '#445567', 2)}
    ${text(496, 65, 'HYPERION  /  MARTIAN CORVETTE', 24, orange, 'start', mono)}
    ${text(496, 110, 'General arrangement', 36, 'white')}
    ${datum(1120, 'OVERALL LENGTH', KITE.lengthM + ' m')}
    ${datum(1470, 'BEAM WITH MOUNTS', KITE.beamM + ' m')}
    ${datum(1840, 'MASS', '≈ ' + mass + ' t')}
    ${datum(2180, 'DECK PITCH', pitch + ' m')}

    ${caption(cx, 215, 'A', 'Ventral cutaway', true)}
    ${text(696, 215, levels.length+' PRESSURE DECKS', 22, light, 'start', mono)}
    ${access(0, 1, 'INCLINED LADDER')}
    ${access(1, levels.length - 1, 'VENTRAL STAIRS')}
    ${[upper, lower].map(y => line(131, y, cx, y, guide)).join('')}
    ${dimension(140, (upper+lower)/2, lower-upper, pitch+' m', true, true)}
    ${decks}

    ${caption(ventral, 215, 'B', 'Ventral')}
    ${caption(side, 215, 'C', 'Starboard profile')}
    ${caption(dorsal, 215, 'D', 'Dorsal')}
    ${[ventral, side, dorsal].map(x => line(x, top, x, base, hair, 1, '14 6 3 6')).join('')}
    ${line(ventral, gunAxis, dorsal, gunAxis, hair, 1, '14 6 3 6')}
    ${[top,base].map(y => line(1120,y,2452,y,hair,1,'9 7') + line(1120,y,1160,y,muted,2)).join('')}
    ${dimension(1140, mid, base-top, KITE.lengthM+' m', true)}

    ${line(1120,1330,2452,1330)}
    ${caption(bow, 1387, 'E', 'Bow')}
    ${caption(stern, 1387, 'F', 'Stern')}
    ${[bow,stern].map(x => line(x-217,ends,x+217,ends,hair,1,'14 6 3 6')
      + line(x,ends-179,x,ends+179,hair,1,'14 6 3 6')).join('')}
    ${[a,b].map(x => line(x,ends+24,x,1806)).join('')}
    ${dimension(bow, 1792, b-a, KITE.beamM+' m')}
    ${[dorsalTip,ventralTip].map(y => line(1974, y, stern-28, y)).join('')}
    ${dimension(1988, (dorsalTip+ventralTip)/2, size.y*scale, size.y.toFixed(2)+' m', true)}

    ${plates.join('')}
    ${callout(2.275, 28.25, 'Antenna array')}
    ${callout(0, 25.9, 'Optical sensors')}
    ${callout(1.3, 20.72, 'Avionics')}
    ${callout(2.1, -18.8, 'Reactor')}
    ${callout(4.1, -25.3, 'Thrust frame')}
    ${callout(4.88, -30, 'Drive bell')}
    ${markers}
    ${text(1640, 1390, 'HULL FITTINGS', 22, muted, 'start', mono)}
    ${legend}

    ${line(48,1832,1032,1832,guide)}
    ${line(1120,1832,2452,1832)}
    ${text(48,1883,'A   /   SECTION AT 1.5×   ·   5 m GRID',23,light,'start',mono)}
    ${rule(748,1878,detail,light)}
    ${text(1120,1883,'B–F   /   ORTHOGRAPHIC VIEWS',23,muted,'start',mono)}
    ${rule(2242,1878,scale,muted)}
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
