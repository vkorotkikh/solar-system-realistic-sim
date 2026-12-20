import {
  BoxGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedMesh,
  LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, Vector2, Vector3,
  type BufferGeometry, type Material, type Raycaster,
} from 'three';

type Deck = { number: number; floor_m: number; use: string; kind: string };
const pitch = 3.5, halfHeight = 56, cut = Math.PI / 8;
const black = 0x10151d, carbon = 0x232e39, basalt = 0x414d5c, steel = 0x788b9d;
const titanium = 0xb6c4cc, bone = 0xe5e1d7, oxide = 0xe96020, copper = 0x9f5232;
const zones: Record<string, number> = {
  ops: 0x5f9faf, cabins: 0x83aa98, mess: 0xdaba78,
  medical: 0xb497ba, plant: 0xdd9952, stores: 0xb58161,
};

// Each frame places parts in metres along a sector's radial, tangential and thrust axes.
type Part = { matrix: Matrix4; color: number };
function fittings() {
  const boxes: Part[] = [], lights: Part[] = [], pipes: Part[] = [];
  function frame(level = 0, angle = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    function place(parts: Part[]) {
      return (color: number, x: number, y: number, z: number, w: number, d: number, h: number) => {
        const matrix = new Matrix4().makeRotationZ(angle)
          .scale(new Vector3(w, d, h)).setPosition(x*c - y*s, x*s + y*c, z + level);
        parts.push({ matrix, color });
      };
    }
    return { box: place(boxes), light: place(lights), pipe: place(pipes) };
  }

  function build(root: Group) {
    const metal = new MeshStandardMaterial({roughness: .61, metalness: .24, vertexColors: true});
    function batch(name: string, parts: Part[], shape: BufferGeometry, material: Material) {
      // Bake a contact gradient into the fittings. The lamps stay bright at every depth.
      const lit = material === metal;
      if (lit) {
        const positions = shape.getAttribute('position');
        const colors = new Float32Array(positions.count*3);
        for (let i = 0; i < positions.count; i++) {
          colors.fill(.74 + .52 * positions.getZ(i), i*3, i*3+3);
        }
        shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
      }
      const mesh = new InstancedMesh(shape, material, parts.length);
      mesh.name = name;
      const tint = new Color();
      parts.forEach(({matrix, color}, i) => {
        mesh.setMatrixAt(i, matrix);
        const x = matrix.elements[12], y = matrix.elements[13];
        const interior = Math.hypot(x,y) < 22;
        const exposure = interior && lit ? 3 / (3 + Math.max(y, 0)) : 1;
        mesh.setColorAt(i, tint.setHex(color).multiplyScalar(exposure));
      });
      root.add(mesh);
    }
    batch('Bulkheads and fittings', boxes, new BoxGeometry(), metal);
    batch('Service lines and machinery', pipes, new CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI/2), metal);
    batch('Work lights and signs', lights, new BoxGeometry(), new MeshBasicMaterial({toneMapped: false}));
  }
  return {frame, build};
}

type Frame = ReturnType<typeof fittings>['frame'];

// The cut follows two opposite radial bulkheads, leaving four complete sectors.
function sector(frame: Frame, level: number, angle: number, kind: string, tint: number) {
  const {box, light, pipe} = frame(level, angle);
  for (const side of [-1, 1]) {
    // Leave an open hatch between each pair of wall panels.
    box(steel, 6.34, side*1.75, 1.83, .18, 1.8, 3.34);
    box(carbon, 6.34, side*1.73, 1.6, .2, 1.41, 2.42);
    box(tint, 6.34, side*1.73, 2.43, .22, 1.41, .36);
    light(0x92e6df, 6.34, side*1.31, 1.53, .23, .11, .37);
    box(basalt, 13.18, side*3.16, 1.83, .16, 4.32, 3.34);
    box(tint, 13.18, side*3.16, 2.43, .19, 4.32, .36);
    box(oxide, 3.55, side*.94, .63, .09, .09, .94);
    for (const r of [4.9, 10, 16.5, 21]) {
      light(0xfff4d6, r, side*.78, 3.34, r > 7 && r < 20 ? 3.15 : 1.2, .13, .1);
    }

    if (kind === 'ops') {
      for (const x of [9, 11.4, 15.7, 18]) {
        const y = side*2.1;
        box(basalt, x-.62, y, .51, .6, .68, .7);
        box(carbon, x-.9, y, 1.1, .17, .7, .98);
        box(tint, x+.5, y, .74, 1, 2.36, 1.16);
        box(black, x+.5, y, 1.38, 1.04, 2.4, .14);
        box(carbon, x+.93, y, 1.72, .15, 1.95, .58);
        light(0x78cbdc, x+.84, y, 1.72, .04, 1.78, .43);
      }
    } else if (kind === 'cabins') {
      for (const [x, y] of [[7.7, 2.2], [10.3, 2.8], [14.5, 4.4], [17, 5.3]]) {
        box(tint, x+1.05, side*y, 1.31, 2.1, 1.2, 2.3);
        for (const z of [.8, 1.86]) {
          box(carbon, x+1.05, side*(y+.6), z, 1.84, .04, .87);
          box(bone, x+1.05, side*(y+.63), z-.3, 1.84, .04, .21);
          light(0xffc787, x+1.55, side*(y+.63), z+.33, .66, .04, .08);
        }
      }
    } else if (kind === 'medical') {
      for (const [x, y] of [[8, 2], [14.4, 3.6], [17.6, 3.6]]) {
        box(tint, x+1.12, side*y, .54, 1.64, .84, .76);
        box(bone, x+1.12, side*y, .96, 2.25, 1.26, .21);
        box(steel, x+.12, side*y, 1.32, .2, 1.26, .65);
        light(0x83ede0, x+.25, side*y, 1.43, .06, .9, .18);
      }
    } else if (kind === 'mess') {
      for (const x of side === 1 ? [10, 15, 18] : [15, 18]) {
        const y = x === 10 ? 0 : side*2.7;
        box(steel, x+.7, y, .49, .48, 2.5, .66);
        box(tint, x+.7, y, .88, 1.4, 3.2, .12);
        for (const dx of [-.42, 1.82]) box(basalt, x+dx, y, .42, .54, 3, .52);
      }
    } else if (kind === 'plant') {
      for (const x of [10, 16.5]) {
        pipe(steel, x, side*2.38, 1.48, 2.5, 2.5, 2.64);
        for (const z of [.46, 2.49]) pipe(carbon, x, side*2.38, z, 2.6, 2.6, .3);
        pipe(tint, x, side*2.38, 2.1, 2.54, 2.54, .24);
        pipe(copper, x, side*2.38, 3.15, .95, .95, .7);
      }
    } else if (kind === 'stores') {
      for (const y of [2, 4.45]) {
        box(carbon, 16.3, side*y, 1.46, 4.6, 1.5, 2.59);
        for (const x of [14.8, 16.3, 17.8]) {
          for (const z of [.83, 2.06]) box(tint, x, side*(y+.75), z, 1.33, .08, 1.09);
        }
      }
    }
  }
  box(oxide, 3.55, 0, 1.14, .09, 2, .08);
  for (const x of [6.34, 13.18]) {
    box(oxide, x, 0, .18, .53, 2, .04);
    box(carbon, x, 0, 3.03, .22, 2, .94);
    light(0xbde9ef, x, 0, 2.78, .24, 1.7, .11);
  }
}

// Illuminated numerals built with the other lamp instances, independent of fonts or a canvas.
function panel(frame: Frame, level: number, number: number, tint: number, zoneEnd: boolean) {
  const {box, light} = frame(level);
  // Break the stripe at every change of use, even between zones of the same colour.
  box(black, -27.88, -.52, 1.75, .95, .25, pitch);
  light(tint, -27.88, -.68, zoneEnd ? 2 : 1.75, .66, .1, zoneEnd ? 3 : pitch);
  if (zoneEnd) {
    box(carbon, -24.85, -.47, .34, 5.33, .21, .68);
    for (const x of [-26.8, -24, -22.8]) box(steel, x, -.62, .34, .52, .18, .68);
    light(tint, -25.54, -.61, .34, 1.3, .18, .27);
  }
  box(steel, 24.82, .37, 1.75, 4.88, 1.05, 3.44);
  box(black, 24.82, -.21, 1.75, 4.64, .14, 3.24);
  light(tint, 22.73, -.3, 1.75, .23, .05, 2.97);
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  for (const [i, digit] of String(number).padStart(2, '0').split('').entries()) {
    const x = 24.12 + i*1.68, segments = digits[Number(digit)];
    for (const [key, z] of [['a', 2.72], ['g', 1.75], ['d', .78]] as const) {
      if (segments.includes(key)) light(0xe6f5f5, x, -.32, z, 1.27, .06, .29);
    }
    for (const [key, dx, z] of [['f', -.49, 2.23], ['b', .49, 2.23], ['e', -.49, 1.27], ['c', .49, 1.27]] as const) {
      if (segments.includes(key)) light(0xe6f5f5, x+dx, -.32, z, .29, .06, .8);
    }
  }
  for (const sign of [-1, 1]) {
    // Shaft indexing lamps and the exposed service raceway at the edge of each deck.
    box(black, sign*3.17, -.25, 1.75, .48, .09, 1.03);
    light(tint, sign*3.17, -.32, 1.75, .22, .06, .69);
    box(titanium, sign*12.7, .04, .08, 18.6, .08, .16);
    box(carbon, sign*12.7, .21, 3.28, 18.6, .48, .44);
    box(tint, sign*12.7, -.04, 3.28, 18.6, .05, .21);
    for (const r of [5, 9.8, 16.6, 21]) {
      light(0xffedd6, sign*r, .04, 3, r > 6 && r < 20 ? 2.9 : 1.3, .25, .12);
    }
  }
}

// Half of the octagonal tower in the frame of the longitudinal cut.
function outline(radius: number) {
  const y = radius * Math.tan(cut);
  return [[radius, y], [radius, radius/2], [radius/2, radius], [-radius/2, radius],
    [-radius, radius/2], [-radius, -y]].map(([x, v]) => new Vector2(x, v).rotateAround(new Vector2(), -cut));
}

function tower(root: Group, frame: Frame) {
  const wall = new Shape([...outline(28), ...outline(25.6).reverse()]);
  const shell = new ExtrudeGeometry(wall, {depth: 112, bevelEnabled: false}).translate(0, 0, -56);
  root.add(new Mesh(shell, new MeshStandardMaterial({color: basalt, metalness: .3, roughness: .63})));
  const vessel = new CylinderGeometry(22.03, 22.03, 112, 32, 1, true, Math.PI/2, Math.PI).rotateX(Math.PI/2);
  root.add(new Mesh(vessel, new MeshStandardMaterial({color: carbon, side: DoubleSide})));

  // Armour, longerons and strap ties on the uncut side.
  for (let i = 1; i <= 4; i++) {
    const {box, light} = frame(0, i*Math.PI/4 - cut);
    const corner = i % 2 === 1;
    const r = corner ? 29.7 : 28, width = corner ? 19.6 : 23.4;
    for (let z = -49; z < 56; z += 14) {
      for (const sign of [-1, 1]) {
        box(steel, r+.14, sign*width/4, z, .4, width/2-.19, 13.77);
        box(basalt, r+.35, sign*width/4, z, .23, width/2-.54, 13.44);
        box(carbon, r+.48, sign*(width/2-1.24), z, .14, 1.42, 11.5);
        box(titanium, r+.57, sign*(width/2-1.24), z+3.6, .12, .51, 3.5);
      }
    }
    box(carbon, r+.54, 0, 0, .26, 11.4, 112);
    box(corner ? oxide : steel, r+.84, 0, 0, .4, 10.8, 110);
    for (const y of [-4, 0, 4]) box(corner ? copper : basalt, r+1.08, y, 0, .12, .72, 109);
    for (let z = -53; z <= 53; z += 5) {
      box(carbon, r+1.17, 0, z, .43, 11.24, .73);
      light(0xffce86, r+1.4, 0, z, .07, 1.42, .19);
    }
  }

  // Anchor the pressure vessel to the armour at the ends and every four decks.
  for (let i = 1; i < 8; i++) {
    const {box, pipe} = frame(0, i*cut);
    // Stop at the first flat or chamfer of the 25.6 m half-width inner octagon.
    const angle = (i+1)*cut;
    const x = Math.abs(Math.cos(angle)), y = Math.abs(Math.sin(angle));
    const depth = Math.min(25.6 / Math.max(x,y), 38.4 / (x+y)) - 22;
    pipe(i % 2 ? copper : steel, 23.42, 0, 0, 1.86, 1.86, 112);
    for (let z = -56; z <= 56; z += 14) {
      const centreZ = Math.max(-55.5, Math.min(55.5, z));
      box(basalt, 22+depth/2, 0, centreZ, depth, 4.7, .96);
      for (const side of [-1, 1]) box(steel, 22+depth/2, side*1.8, centreZ, depth, .5, .98);
    }
  }

  const {box, pipe} = frame();
  // Exposed service risers opposite the illuminated deck directory.
  box(black, -25, 1.22, 0, 5.8, .4, 112);
  for (const x of [-26.8, -25.54, -24, -22.8]) {
    const d = x === -25.54 ? 1.5 : .77;
    pipe(x === -25.54 ? oxide : titanium, x, .43, 0, d, d, 112);
    for (let z = -52.5; z < 56; z += 7) pipe(carbon, x, .43, z, d+.16, d+.16, .53);
  }
  for (const side of [-1, 1]) {
    box(carbon, side*28.93, .33, 0, 2.74, .83, 112);
    box(steel, side*29.01, -.16, 0, 1.8, .27, 112);
    box(oxide, side*29.51, -.36, 0, .59, .23, 112);
    for (let z = -55.5; z < 56; z += 7) {
      box(black, side*28.93, -.48, z, 2.74, .49, .92);
      box(titanium, side*28.93, -.74, z, 1.48, .1, .34);
    }
  }
}

function lifts(frame: Frame) {
  for (let i = 0; i <= 4; i++) {
    const {box} = frame(0, i*Math.PI/4);
    box(oxide, 3.16, 0, 0, .33, .48, 112);
    box(steel, 2.89, 0, 0, .18, .29, 112);
  }
  // Place the two lift cars at landings either side of the stack centre.
  for (const [x, z] of [[-1.32, -7 * pitch], [1.32, 4 * pitch]]) {
    const {box, light} = frame(z, -cut);
    box(basalt, x, 0, 1.45, 2.4, 3.24, 2.9);
    box(black, x, -1.63, 1.45, 1.98, .11, 2.6);
    for (const dx of [-.45, .45]) box(titanium, x+dx, -1.7, 1.33, .85, .14, 2.17);
    light(0xffbd69, x, -1.71, 2.59, 1.76, .11, .18);
  }
}

function plates(decks: Deck[], centre: number) {
  // Step up onto the ring aisles and trace their inner edges in brass.
  const brass = 0xd5934b;
  const profile = [
    [3.4, 0, black], [22, 0, carbon], [22, .16, steel], [21.78, .16, steel],
    [21.78, .175, carbon], [20.55, .175, carbon], [20.53, .18, brass], [20.4, .18, brass],
    [20.4, .16, basalt], [13.25, .16, steel], [5.65, .16, basalt], [5.65, .175, carbon],
    [5.56, .18, brass], [5.46, .18, brass], [5.44, .175, carbon], [4.1, .175, carbon],
    [4.1, .16, steel], [3.4, .16, steel], [3.4, 0, carbon],
  ];
  const shape = new LatheGeometry(profile.map(([r,z]) => new Vector2(r,z)), 32, Math.PI/2, Math.PI)
    .rotateX(Math.PI/2);
  const positions = shape.getAttribute('position');
  const colors = new Float32Array(positions.count*3);
  const tint = new Color();
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    tint.setHex(profile[i % profile.length][2]).multiplyScalar(3 / (3 + y)).toArray(colors, i*3);
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new InstancedMesh(shape, new MeshStandardMaterial({vertexColors: true, flatShading: true}), decks.length);
  mesh.name = 'Transverse floors';
  decks.forEach((deck, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, deck.floor_m-centre)));
  return mesh;
}

export function createStack(decks: Deck[]) {
  const centre = Math.min(...decks.map(deck => deck.floor_m)) + halfHeight;
  const root = new Group();
  root.name = 'Arsia deck stack';
  const section = new Group();
  section.rotation.z = cut;
  root.add(section);
  const {frame, build} = fittings();
  tower(section, frame);
  lifts(frame);
  section.add(plates(decks, centre));
  for (const deck of decks) {
    const level = deck.floor_m-centre, tint = zones[deck.kind] ?? steel;
    const next = decks.find(d => d.number === deck.number+1);
    panel(frame, level, deck.number, tint, next?.use !== deck.use);
    for (let i = 0; i < 4; i++) {
      const angle = i*Math.PI/4;
      sector(frame, level, angle+cut, deck.kind, tint);
      if (i) frame(level, angle).box(steel, 13.45, 0, 1.83, 13.5, .16, 3.34);
    }
  }
  build(section);

  // One convex target spans every floor, including the gaps in the lift trunk and the signs.
  // Its shape also defines the illuminated bands around the active compartment.
  const shape = new ExtrudeGeometry(new Shape(outline(30)), {depth: 1, bevelEnabled: false})
    .translate(0, -.89, 0);
  const wash = new MeshBasicMaterial({color: 0xff8028, transparent: true, opacity: .24, depthWrite: false});
  const target = new Mesh(shape, new MeshBasicMaterial({side: DoubleSide}));
  target.visible = false;
  target.position.z = -halfHeight;
  target.scale.z = 2*halfHeight;
  const marker = new Group();
  marker.name = 'Selected deck';
  marker.visible = false;
  const fill = new Mesh(shape, wash);
  fill.scale.z = pitch;
  marker.add(fill);
  const border = new Shape(outline(30));
  border.holes.push(new Shape(outline(29.52).map(p => p.setY(p.y + .44))));
  const ring = new ExtrudeGeometry(border, {depth: 1, bevelEnabled: false}).translate(0, -.89, 0);
  const edge = new MeshBasicMaterial({color: 0xff9c43, toneMapped: false});
  for (const z of [0, pitch-.28]) {
    const rim = new Mesh(ring, edge);
    rim.position.z = z;
    rim.scale.z = .28;
    marker.add(rim);
  }
  section.add(target, marker);

  function select(number: number) {
    const deck = decks.find(d => d.number === number);
    marker.visible = !!deck;
    if (deck) marker.position.z = deck.floor_m-centre;
  }

  function pick(ray: Raycaster) {
    target.updateWorldMatrix(true, false);
    const hit = ray.intersectObject(target, false)[0];
    if (!hit) return null;
    // End caps belong to the outermost deck. Clamp round-off at either boundary.
    const z = Math.max(-halfHeight, Math.min(halfHeight - 1e-6, section.worldToLocal(hit.point).z)) + centre;
    return decks.find(d => z >= d.floor_m && z < d.floor_m+pitch)?.number ?? null;
  }
  return {root, select, pick};
}
