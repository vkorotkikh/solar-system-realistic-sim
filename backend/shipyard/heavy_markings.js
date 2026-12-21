// Surface ink only. The host solid supplies all structure, collision geometry, mass
// and picking. Draw the stencils once locally, including the illustrative instruments.
function landerMarkings(ctx) {
  const { THREE, D, parts, clip, camera, renderer, stats } = ctx;
  const { seats, payload_kg, rover_kg, lift_kn, medical_kg } = D.detail;
  const mass = kg => kg.toLocaleString('en').replaceAll(',', ' ') + ' kg';
  const ink = '#132435', white = '#f2f3ea', teal = '#00766f', amber = '#f9ac33', red = '#b83322';
  const atlas = document.createElement('canvas'), g = atlas.getContext('2d'), tiles = [];
  function tile(w, h, paint) {
    const t = { w, h, paint };
    tiles.push(t);
    return t;
  }
  function box(colour, x, y, w, h) {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  }
  function text(value, x, y, w, h, colour = ink) {
    g.save();
    g.font = 'bold 96px Arial, sans-serif';
    const m = g.measureText(value);
    g.translate(x, y);
    g.scale(w / m.width, h / m.actualBoundingBoxAscent);
    g.fillStyle = colour;
    g.fillText(value, 0, m.actualBoundingBoxAscent);
    g.restore();
  }
  // Common cutting dies for large call signs and the DROVER stencil. The small
  // bridges through enclosed counters keep each pattern in one sheet.
  const dies = {
    D: 'M0 0H42Q72 0 72 30V70Q72 100 42 100H0ZM19 17V83H40Q53 83 53 70V30Q53 17 40 17Z',
    R: 'M0 0H48Q72 0 72 24V38Q72 55 55 60L72 100H51L35 62H19V100H0ZM19 17V45H43Q53 45 53 35V27Q53 17 43 17Z',
    O: 'M26 0H46Q72 0 72 26V74Q72 100 46 100H26Q0 100 0 74V26Q0 0 26 0ZM28 17Q19 17 19 27V73Q19 83 28 83H44Q53 83 53 73V27Q53 17 44 17Z',
    V: 'M0 0H20L36 76L52 0H72L48 100H24Z',
    E: 'M0 0H72V17H19V41H64V58H19V83H72V100H0Z',
    F: 'M0 0H72V17H19V43H64V60H19V100H0Z',
    1: 'M5 19L31 0H49V83H70V100H6V83H29V24L5 40Z',
    2: 'M0 32V24Q0 0 25 0H47Q72 0 72 24V35Q72 46 58 55L25 77Q21 80 21 83H72V100H0V87Q0 72 12 64L47 40Q53 36 53 30V26Q53 17 44 17H28Q19 17 19 26V32Z',
    6: 'M72 27H53Q53 17 44 17H29Q19 17 19 28V42Q25 37 35 37H47Q72 37 72 61V75Q72 100 47 100H25Q0 100 0 75V25Q0 0 25 0H47Q72 0 72 27ZM19 63V74Q19 83 28 83H44Q53 83 53 74V63Q53 54 44 54H28Q19 54 19 63Z',
  };
  dies[0] = dies.O;
  function stencil(value, x, y, w, h) {
    if ([...value].some(c => !dies[c])) return text(value, x, y, w, h);
    g.save();
    g.translate(x, y);
    g.scale(w / (86 * value.length - 14), h / 100);
    g.fillStyle = ink;
    for (const c of value) {
      g.fill(new Path2D(dies[c]), 'evenodd');
      if ('DRO06'.includes(c)) g.clearRect(33, c === '6' ? 35 : 0, 6, c === 'R' ? 62 : 100);
      g.translate(86, 0);
    }
    g.restore();
  }
  function stripes(w, h) {
    box(amber, 0, 0, w, h);
    g.fillStyle = ink;
    for (let x = -h; x <= w; x += 1.6*h) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x+h, 0); g.lineTo(x+1.8*h, 0); g.lineTo(x+.8*h, h);
      g.fill();
    }
  }
  function arrow(x, y, s, colour) {
    g.save();
    g.translate(x, y); g.scale(s, Math.abs(s));
    box(colour, -54, -9, 72, 18);
    g.beginPath(); g.moveTo(14, -24); g.lineTo(54, 0); g.lineTo(14, 24); g.fill();
    g.restore();
  }
  const callSign = (code, title, load, accent) => tile(360, 352, () => {
    box(accent, 0, 0, 288, 17); box(accent, 300, 0, 60, 17);
    stencil(code, 0, 44, 360, 166);
    text(title, 0, 236, 360, 43);
    box(ink, 0, 298, 360, 3);
    text(load, 0, 321, 360, 26);
  });
  const crew = callSign('D' + seats, 'CREW RETURN', seats + ' SEATS', teal);
  const freight = callSign(payload_kg === 20000 ? 'F20' : 'F01', 'FREIGHT', 'NET  ' + mass(payload_kg), amber);
  const name = tile(464, 140, () => {
    stencil('DROVER', 0, 0, 464, 98);
    box(teal, 0, 118, 396, 22); box(amber, 410, 118, 54, 22);
  });
  const target = tile(176, 176, () => {
    // Survey target, opposite quadrants and axes.
    g.translate(88, 88);
    g.fillStyle = white;
    g.beginPath(); g.arc(0, 0, 78, 0, 2*Math.PI); g.fill();
    g.strokeStyle = ink; g.lineWidth = 5; g.stroke();
    for (let i = 0; i < 2; i++) {
      box(ink, -88, -2, 176, 4); box(ink, -2, -88, 4, 176);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 64, 0, Math.PI/2); g.fill();
      g.rotate(Math.PI);
    }
  });
  const fluids = ['LOX', 'LCH4'].map((fuel, i) => tile(288, 128, () => {
    box(white, 0, 0, 288, 128);
    box(i ? amber : '#3ea8d2', 0, 0, 40, 128);
    text(fuel, 56, 13, 217, 62);
    text(i ? 'FLAMMABLE' : 'OXIDIZER', 56, 91, 217, 24);
  }));
  const hazard = tile(576, 32, () => stripes(576, 32));
  const path = tile(480, 48, () => {
    for (let i = 0; i < 3; i++) box(teal, 124*i, 16, 108, 16);
    arrow(425, 24, .96, teal);
  });
  const lift = tile(720, 44, () => {
    stripes(720, 44);
    box(amber, 143, 0, 434, 44);
    text('LIFT  /  ' + mass(medical_kg) + ' MAX', 163, 9, 394, 24);
  });
  const liftZone = tile(384, 148, () => {
    stripes(384, 32);
    text('LIFT', 121, 47, 142, 38);
    text('KEEP CLEAR', 8, 101, 368, 42);
  });
  const winch = tile(320, 180, () => {
    stripes(320, 28);
    text('HOIST  /  DESIGN LOAD', 8, 44, 304, 21);
    text(lift_kn + ' kN', 8, 82, 159, 47);
    text('PER LINE', 185, 96, 126, 24);
    box(red, 0, 139, 320, 41);
    text('KEEP CLEAR', 45, 148, 230, 22, white);
  });
  const hatch = [-1, 1].map(s => tile(256, 148, () => {
    box(white, 0, 0, 256, 148);
    box(red, 0, 0, 256, 49);
    text('PRESSURE LOCK', 10, 10, 236, 27, white);
    text('EQUALIZE BEFORE OPENING', 10, 64, 236, 18);
    arrow(128, 115, 1.08*s, ink);
  }));
  const rover = tile(384, 120, () => {
    stencil('R06', 0, 0, 196, 91);
    text('UTILITY', 216, 0, 168, 32);
    text(mass(rover_kg), 216, 50, 168, 30);
    box(teal, 0, 103, 329, 17); box(amber, 339, 103, 45, 17);
  });
  const carriage = tile(640, 48, () => {
    text('POWERED SHUTTERS', 123, 7, 394, 34, white);
    arrow(48, 24, -.8, amber); arrow(592, 24, .8, amber);
  });
  const cargo = [1, 2].map(n => tile(336, 148, () => {
    box(white, 0, 0, 336, 148);
    text('EQUIPMENT', 14, 13, 308, 29);
    box(ink, 14, 54, 308, 4);
    stencil('E0' + n, 14, 70, 145, 64);
    text('SLED', 205, 83, 114, 38);
  }));
  const berth = ['A   /   CREW', 'B   /   CARGO'].map(code => tile(360, 128, () => {
    text(code, 0, 0, 360, 59);
    box(teal, 0, 76, 360, 10);
    text('KEEP CLEAR', 0, 97, 360, 29);
  }));
  // Static flight-display artwork, explicitly flagged as a simulator.
  const display = tile(560, 318, () => {
    box('#081623', 0, 0, 560, 318);
    const cyan = '#87efee';
    text('ATT   /   REF', 17, 12, 121, 17, cyan);
    text('PITCH', 243, 12, 74, 17, white);
    box(amber, 471, 7, 75, 27); text('SIM', 485, 12, 47, 17);
    box('#3983ab', 138, 45, 284, 117);
    box('#865538', 138, 162, 284, 117);
    box(white, 138, 161, 284, 3);
    for (let i = -4; i <= 4; i++) {
      const w = i % 2 ? 46 : 96;
      box(white, 280 - w/2, 161+i*24, w, 3);
      box(cyan, 280+i*27, 46, 2, i%2 ? 6 : 12);
    }
    for (const s of [-1, 1]) {
      const x = s < 0 ? 159 : 335;
      box(amber, x, 158, 66, 8);
      box(amber, s < 0 ? 217 : 335, 158, 8, 20);
      for (let i = 1; i < 15; i++) {
        const w = i%2 ? 14 : 26;
        box(cyan, s < 0 ? 125-w : 435, 62+i*14, w, 2);
      }
      const tx = s < 0 ? 10 : 430;
      text(s < 0 ? 'VEL' : 'ALT', tx+28, 49, 56, 16, cyan);
      box('#164554', tx, 142, 120, 40);
      text('- - -', tx+26, 158, 68, 8, white);
    }
    box(amber, 273, 155, 14, 14);
    text('NAV', 26, 289, 50, 15, cyan);
    text('HDG', 255, 289, 50, 15, white);
    text('TEST', 464, 289, 70, 15, amber);
  });

  // A single mipmapped atlas. Leave a transparent gutter between tiles so
  // oblique samples at the edges don't pick up text from the next stencil.
  const pad = 12;
  atlas.width = 1536;
  let x = pad, y = pad, row = 0;
  for (const t of tiles.sort((a, b) => b.h - a.h)) {
    if (x + t.w + pad > atlas.width) { x = pad; y += row + 2*pad; row = 0; }
    t.x = x; t.y = y;
    x += t.w + 2*pad;
    row = Math.max(row, t.h);
  }
  atlas.height = y + row + pad;
  for (const t of tiles) {
    g.save();
    g.translate(t.x, t.y);
    g.beginPath(); g.rect(0, 0, t.w, t.h); g.clip();
    t.paint();
    g.restore();
  }
  const map = new THREE.CanvasTexture(atlas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const options = { map, transparent: true, depthWrite: false, clippingPlanes: [clip],
                    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  const paint = new THREE.MeshStandardMaterial({ ...options, metalness: .03, roughness: .74 });
  const screen = new THREE.MeshBasicMaterial({ ...options, toneMapped: false });

  // Each drawing stays in its host's native mesh coordinates. Width and height
  // vectors span the whole rectangle. A 0.25 mm rendering bias also covers the
  // rounding of exported vertices. No projected labels over holes or cut caps.
  const layers = [], rad = Math.PI/180, bias = .00025;
  function mark(key, draw) {
    for (const p of parts) {
      if (p.key !== key) continue;
      for (const [i, copy] of p.pool.entries()) {
        const xyz = [], uv = [], indices = [];
        let span = 0;
        function quad(t, centre, right, up, u0 = 0, u1 = 1) {
          const a = new THREE.Vector3(...right), b = new THREE.Vector3(...up);
          const n = new THREE.Vector3().crossVectors(a, b).normalize();
          const origin = new THREE.Vector3(...centre).addScaledVector(n, bias);
          span = Math.max(span, a.length()/(u1-u0), b.length());
          const j = xyz.length / 3;
          for (const [u, v] of [[0,0], [1,0], [1,1], [0,1]]) {
            origin.clone().addScaledVector(a, u-.5).addScaledVector(b, v-.5).toArray(xyz, xyz.length);
            uv.push((t.x + t.w*(u ? u1 : u0))/atlas.width, 1 - (t.y + t.h*(1-v))/atlas.height);
          }
          indices.push(j, j+1, j+2, j, j+2, j+3);
        }
        function face(t, angle, r, z, w, h, shift = 0, u0 = 0, u1 = 1) {
          // The face normal points away from the axis. r is its apothem.
          const c = Math.cos(angle*rad), s = Math.sin(angle*rad);
          quad(t, [r*c - shift*s, r*s + shift*c, z], [-w*s, w*c, 0], [0,0,h], u0, u1);
        }
        draw(face, quad, i, p.geometry.boundingBox);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, key === 'cr-pilot-display' ? screen : paint);
        mesh.receiveShadow = mesh.material === paint;
        mesh.name = key + ' · ink';
        mesh.renderOrder = 9999;  // after opaque structure but before see-through hardware
        copy.group.add(mesh);
        layers.push({ copy, mesh, span });
      }
    }
  }
  mark('cr-af-cabin-jackets', face => {
    for (const angle of [54, 126, -54, -126]) face(crew, angle, 3.274, 7.455, .74, .75);
  });
  mark('cr-af-plaques', face => {
    face(liftZone, 0, 5.070, 4.53, .82, .316);
    for (const angle of [45, 135, -45, -135]) face(name, angle, 5.070, 4.53, .82, .25);
  });
  mark('cr-af-servicing', face => {
    for (let bay = 1; bay <= 15; bay++)
      face(fluids[(bay-1)%2], bay*22.5 + 2.8125, 5.035, 4.03, .32, .142);
  });
  mark('cr-af-skirts', face => {
    for (const bay of [4, 8, 12]) face(target, bay*22.5 - 2.8125, 5.020, 4.48, .345, .345);
  });
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'right' : 'left';
    mark('cr-outer-' + side, face => face(hatch[(s+1)/2], 0, 3.29, 7.63, .405, .234, s*.26));
    mark('cr-inner-' + side, face => face(hatch[(1-s)/2], 180, -.934, 7.63, .405, .234, -s*.26));
  }
  mark('cr-floor', (face, quad) => {
    // Point to the overhead port. Break the paint at the inner lock track.
    for (const y of [-.43, .43]) {
      for (const [start, end] of [[-1.10, -.08], [.90, .08], [2.09, 1.02], [3.18, 2.11]])
        quad(path, [(start+end)/2, y, 6.20], [end-start,0,0], [0,Math.sign(end-start)*.087,0]);
    }
  });
  mark('cr-lift-deck', (face, quad) => {
    for (const s of [-1, 1]) quad(hazard, [1.02, s*.45, 0], [s*1.92,0,0], [0,s*.060,0]);
    face(lift, 0, 2.04, -.04, 1.1, .066);
  });
  mark('cr-pilot-display', face => face(display, 0, 1.928, 1.19, .416, .236));

  // The two shutter leaves run to opposite sides. Keep all graphics inside
  // individual leaves, also when fully open and parked in front of the jambs.
  mark('fr-shutter', (face, quad, i) => {
    face(i ? name : freight, 0, 4.09, 3.08, 1.05, i ? .32 : 1.03);
    face(hazard, 0, 4.09, 1.60, 1.12, .065);
    if (i) face(target, 0, 4.09, 2.48, .30, .30);
  });
  mark('fr-shutter-rail', face => face(carriage, 0, 4.13, 4.41, 1.53, .115));
  mark('fr-walls', face => {
    face(freight, 180, 3.98, 2.83, 1.44, 1.41);
    for (const s of [-1, 1]) face(target, 180, 3.98, 2.83, .34, .34, s*1.49);
  });
  mark('fr-rig-signs', face => {
    for (const s of [-1, 1]) face(winch, 0, 4.004, 3.02, .414, .233, s*1.704);
  });
  mark('fr-lift-floor', (face, quad) => {
    for (const s of [-1, 1]) quad(hazard, [0, s*1.054, .07], [s*3.02,0,0], [0,s*.15,0]);
  });
  mark('fr-toe', (face, quad) => {
    // 70 mm fall across the 400 mm run.
    quad(hazard, [2.25, 0, .035], [0,2.15,0], [-.12,0,.021]);
  });
  mark('fr-case', (face, quad, i) => {
    face(cargo[i], 0, .67, 1.47, .78, .344);
    for (const s of [-1, 1]) face(cargo[i], s*90, .86, 1.47, .66, .291);
  });
  mark('fr-rover-fairing', face => {
    for (const s of [-1, 1]) face(rover, s*90, .59, 1.075, .72, .225, s*.98);
    face(rover, 0, 1.73, 1.045, .52, .163);
  });
  mark('fr-quilt', (face, quad, i, bounds) => {
    // Same 32-sided cross section and (-x,-y), (-x,+y), (+x,-y),
    // (+x,+y) order as the four filled vessels. LOX occupies like-sign bays.
    const angle = [-135, 135, -45, 45][i], fuel = fluids[i === 0 || i === 3 ? 0 : 1];
    const apothem = bounds.max.x * Math.cos(Math.PI/32);
    const chord = 2*(apothem + bias)*Math.tan(Math.PI/32);
    for (let j = 0; j < 4; j++)
      face(fuel, angle + (j-1.5)*11.25, apothem, 3.57, chord, .42, 0, j/4, (j+1)/4);
  });
  mark('ca-bumper', (face, quad, i, bounds) => {
    const s = i ? -1 : 1;
    quad(berth[i], [s*.76, s*2.86, bounds.max.z], [s*1.10,0,0], [0,s*.39,0]);
  });

  // Part visibility, pose and clipping remain under viewer control. Cull a
  // whole copy when even the nearest mark is under six projected pixels.
  const centre = new THREE.Vector3();
  return state => {
    const show = state.colour === 'material' && !(stats.software && stats.moving);
    const focal = renderer.domElement.height * camera.projectionMatrix.elements[5] / 2;
    for (const { copy, mesh, span } of layers) {
      mesh.visible = show && copy.retained && copy.group.visible && copy.mesh.visible;
      if (!mesh.visible) continue;
      const sphere = mesh.geometry.boundingSphere;
      centre.copy(sphere.center).applyMatrix4(copy.group.matrixWorld);
      mesh.visible = clip.distanceToPoint(centre) >= -sphere.radius &&
                     centre.distanceTo(camera.position) - sphere.radius <= span*focal/6;
    }
  };
}
