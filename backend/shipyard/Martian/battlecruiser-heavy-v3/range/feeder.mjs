import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rackSize } from './cycle.mjs';

// Carriage-local art for the cutaway. The mount carries the entire assembly
// through slew and setback. Only the exposed surfaces face outboard (+X).
const RACK = -18.8, LIFT = -8.5, CHAMBER = 5.5, TIP = 75.71;
// Only the launch stroke advances the jacket in the channel.
const pulseZ = p => T.MathUtils.lerp(CHAMBER, TIP, p * p * (2 - p));

const RACK_X = 1.32, PITCH = .9;
// Last occupied slot feeds first. Alternate sides of the centreline.
const SLOTS = Array.from({length:rackSize}, (_, i) => (i % 2 ? 1 : -1) * (Math.floor(i / 2) + .5) * PITCH);
const carbon = 0x202831, shadow = 0x0e151b, iron = 0x535e6c, steel = 0x92a2ad;
const brass = 0xb96c3f, gold = 0xf5a24c, bone = 0xe7d9c4, ice = 0x94ecff;

// Bake the fittings on each moving part into a single vertex-coloured mesh.
function fittings(material, name, build) {
  const shapes = [];
  function add(color, geometry, x, y, z) {
    const tint = new T.Color(color);
    const colors = new T.Float32BufferAttribute(new Float32Array(3 * geometry.attributes.position.count), 3);
    for (let i = 0; i < colors.count; ++i) colors.setXYZ(i, tint.r, tint.g, tint.b);
    shapes.push(geometry.setAttribute('color', colors).translate(x, y, z));
  }
  const box = (c, x,y,z, w,h,d, tilt=0) => add(c, new T.BoxGeometry(w,h,d).rotateX(tilt), x,y,z);
  const tube = (c, x,y,z, r,d, end=r) =>
    add(c, new T.CylinderGeometry(end,r,d,16).rotateX(Math.PI/2), x,y,z);
  const cap = (c, x,y,z, r) =>
    add(c, new T.CylinderGeometry(r,r,.16,6).rotateZ(Math.PI/2), x,y,z);
  build({box, tube, cap, add});
  const mesh = new T.Mesh(mergeGeometries(shapes), material);
  mesh.name = name;
  return mesh;
}

function reserveInlet(material) {
  return fittings(material, 'Reserve inlet', ({box, cap}) => {
    // The dark back of the well is the section plane of the shipboard supply.
    box(shadow, 0,0,RACK, .3,12.9,9.9);
    for (const s of [-1,1]) {
      box(iron, .68,s*6.07,RACK, 1.5,.72,9.6);
      box(steel, 1.47,s*6.28,RACK, .15,.15,9.52);
      box(carbon, .48,0,RACK+s*4.54, .86,11.45,.59);
      for (let i = -3; i <= 3; ++i) {
        box(brass, .19,s*3.6,RACK+i, .12,3.4,.19);
        box(gold, 1.47,s*6.04,RACK+i, .1,.39,.45, .46*s);
      }
      for (const z of [-4.33,4.33]) cap(steel, 1.46,s*6.04,RACK+z, .21);
      for (const z of [-1.4,0,1.4]) box(steel, .22,s*.6,RACK+z, .14,1.55,.32, -.66*s);
    }
  });
}

function rackCassette(material) {
  return fittings(material, 'Rack cassette', ({box, cap}) => {
    box(carbon, -.81,0,0, .36,11.1,8);
    box(iron, .02,0,-3.82, 1.66,11.23,.64);
    for (const y of SLOTS) {
      box(shadow, -.58,y,0, .16,.77,7.2);
      box(iron, -.47,y,0, .14,.14,6.74);
      box(brass, .91,y,-3.82, .13,.63,.48);
      cap(steel, 1,y,-3.82, .16);
    }
    for (let i = 0; i <= SLOTS.length; ++i) {
      const y = PITCH * (i - SLOTS.length / 2);
      box(iron, -.1,y,0, 1.26,.14,7.8);
      box(steel, .55,y,0, .09,.07,7.72);
    }
  });
}

function frame(material) {
  return fittings(material, 'Open receiver', ({box, tube, cap}) => {
    // The vertical guides sit behind the shuttle, clear of the cartridge path.
    box(shadow, -.4,0,LIFT, .9,13,10.5);
    for (const y of SLOTS) {
      box(iron, .94,y,-13.99, .16,.32,1.64);
      box(steel, 1.06,y,-13.99, .1,.11,1.48);
    }
    for (let i = -6; i <= 6; ++i) box(carbon, .08,i,LIFT, .1,.23,7.4);
    for (const s of [-1, 1]) {
      const z = LIFT + s * 3.9;
      box(iron, 0,0,z, .5,13,.88);
      box(steel, .28,0,z, .12,13,.29);
      for (let i = -6; i <= 6; ++i) box(brass, .33,i,z + s*.26, .1,.24,.2);
      box(iron, .7,s*6.2,LIFT, 1.7,.55,11.1);
      box(carbon, 1,s*6.8,LIFT, 2.25,.6,8);
      for (const offset of [-4.6, 0, 4.6]) cap(steel, 1.59,s*6.2,LIFT+offset, .21);

      // Sloped supports, exposed copper returns and ribbed chamber bed.
      box(carbon, -.45,s*4.25,5, 1.3,6.3,16.5);
      for (let i = 0; i < 2; ++i) tube(brass, .75,s*(5.6+i*.62),5.1, .245,16);
      for (const station of [-2.1, 1, 9, 12.3]) {
        box(iron, 1.2,s*4.9,station, 2.1,4.8,1.15);
        box(steel, 2.25,s*4.4,station, .25,3,.77);
        for (const y of [3.35, 5.45]) cap(carbon, 2.42,s*y,station, .24);
      }
      for (const z of [2.5,7.5]) box(iron, 1.5,s*4.1,z, 1,3.65,.45, s*(z-5)*.24);
      box(iron, 1.38,s*2.38,5, .58,.72,8);
      for (const z of [3.6,6.4]) {
        cap(steel, 1.73,s*2.38,z,.35);
        cap(carbon, 1.87,s*2.38,z,.19);
      }
      for (let z = 3; z <= 7; ++z) box(iron, .5,s*4.8,z, .34,1.1,.45);
      box(iron, .62,s*1.31,5.2, 1.62,.49,16.6);
      tube(steel, 1.45,s*1.28,5.2, .15,16.8);
      for (let z = 10; z < 14; ++z) box(brass, 1.4,s*2.1,z, 2,1.6,.5);

      // Keep the actual hull rails, tracing their open inner edges to the lips.
      tube(brass, 1.46,s*1.18,44.5, .14,62);
      for (let z = 15; z < 75; z += 2.5) box(steel, 1.52,s*1.2,z, .45,.45,.39);
    }
  });
}

const practiceFinish = () => new T.MeshStandardMaterial({vertexColors:true, metalness:.41, roughness:.48});

// Local +Z points forward. The +X section is a window through one continuous
// jacket. The same two surfaces travel together from the rack to the target.
export function makePracticeRound(material = practiceFinish()) {
  const root = new T.Group();
  root.name = 'Pulse cartridge';
  const radius = .4064 / 2;
  const core = fittings(material, 'Practice dart', ({tube}) => {
    tube(steel, 0,0,-3.16, radius,.24);
    tube(carbon, 0,0,-2.91, radius,.26);
    tube(ice, 0,0,-2.71, radius,.14);
    tube(0x28475e, 0,0,-.49, radius,4.3);
    tube(0x70cee8, 0,0,2.53, radius,1.74,.012);
  });
  const jacket = fittings(material, 'Fitted jacket', ({add}) => {
    // The narrow opening reveals the blue core while keeping the cuffs intact.
    function band(color, rear, front, outer, opening = Math.PI / 5) {
      const outline = new T.Shape();
      const end = 2 * Math.PI - opening;
      outline.absarc(0,0,outer, opening,end);
      outline.absarc(0,0,radius, end,opening,true);
      outline.closePath();
      const geo = new T.ExtrudeGeometry(outline, {
        depth: front-rear, bevelEnabled: false, curveSegments: 12,
      });
      add(color, geo, 0,0,rear);
    }
    band(gold, -3.33,-3.13,.28,0);
    band(carbon,-3.13,-3.02,.264,0);
    band(brass,-3.02,-2.79,.277,0);
    band(gold, -2.79,-2.49,.28);
    band(bone, -2.49,-2.21,.266);
    band(carbon,-2.21,-2.09,.273);
    band(bone, -2.09,.93,.266);
    band(carbon,.93,1.05,.273);
    band(bone,1.05,1.38,.266);
    band(gold,1.38,1.58,.28,0);
    band(brass,1.58,1.66,.245,0);
  });
  root.add(core, jacket);
  return {root, core};
}

export function fitFeed(carriage, side) {
  const assembly = new T.Group();
  assembly.name = 'Magazine section';
  assembly.scale.x = side;
  assembly.visible = false;
  carriage.add(assembly);
  const material = practiceFinish();
  const lamps = new T.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  const sled = fittings(material, 'Transfer sled', ({box, tube, cap}) => {
    box(iron, .26,0,0, .24,1.57,9);
    box(carbon, .39,0,0, .12,1.15,7.72);
    for (const z of [-1,0,1]) {
      for (const s of [-1,1]) box(steel, .46,s*.16,z, .08,.15,.55, s*.72);
    }
    for (const s of [-1,1]) {
      tube(steel, 1.1,s*.55,0, .14,8.75);
      box(gold, 1.78,s*.59,0, .5,.22,8.55);
      for (const z of [-3.86,3.86]) {
        box(brass, 1.8,s*.56,z, .7,.5,1.07);
        cap(carbon, 2.17,s*.56,z, .16);
      }
    }
  });
  sled.position.z = LIFT;
  const jaws = [-1,1].map(s => {
    const jaw = fittings(material, 'Chamber gate', ({box, tube, cap}) => {
      box(iron, 1.85,0,0, 1.36,1.25,8.4);
      tube(brass, 2.51,-s*.5,0, .18,7.78);
      for (const z of [-3.57,3.57]) cap(steel, 2.6,0,z, .31);
      for (let i = -3; i <= 3; ++i) box(gold, 2.54,.06*s,i*.83, .16,.69,.39,.42*s);
    });
    jaw.position.z = CHAMBER;
    return jaw;
  });
  const cassette = rackCassette(material);
  // The last round is shared by the incoming cassette, sled and chamber.
  const {root:cell} = makePracticeRound(material);
  const rack = SLOTS.slice(0,-1).map(() => cell.clone());
  function seat(round, i) {
    round.quaternion.copy(cassette.quaternion);
    round.position.set(0,SLOTS[i],0).applyQuaternion(cassette.quaternion).add(cassette.position);
  }
  const inletLights = fittings(lamps, 'Reserve indicators', ({box}) => {
    for (const s of [-1,1]) {
      for (const y of SLOTS) box(ice, .95,y,RACK+s*4.54, .1,.62,.15);
    }
  });
  const strips = fittings(lamps, 'Guide lights', ({box}) => {
    for (const s of [-1,1]) {
      for (const z of [-1.7,1.7]) box(ice, 1.61,s*6.2,LIFT+z, .1,.11,2.65);
      for (let z = 15; z < 74; z += 2.5) box(ice, 1.61,s*1.1,z+1.25, .09,.08,1.44);
    }
  });
  const pulse = cell.clone();
  pulse.name = 'Channel pulse';
  const trail = new T.Mesh(new T.CylinderGeometry(.22,.02,1,16).rotateX(Math.PI/2),
    new T.MeshBasicMaterial({color:0x94eeff, transparent:true, depthWrite:false, blending:T.AdditiveBlending}));
  assembly.add(frame(material), strips, reserveInlet(material), inletLights, cassette,
    ...rack, sled, ...jaws, cell, pulse, trail);

  // Derive every pose from the magazine so switching mounts or resetting
  // mid-transfer cannot duplicate a cartridge or leave an old flash behind.
  const { smoothstep, lerp } = T.MathUtils;
  return function update({phase, progress:p, chambered, remaining}, cutaway) {
    assembly.visible = cutaway;
    if (!cutaway) return;
    const feeding = phase === 'feeding', chambering = phase === 'chambering';
    const replenishing = phase === 'replenishing';
    // Withdraw the empty cassette. Exchange it beyond the section plane and
    // tip the fresh one through the inboard hatch, top row first.
    const depth = replenishing ? smoothstep(p,0,.34) - smoothstep(p,.35,.97) : 0;
    cassette.position.set(lerp(RACK_X,-3.6,depth), 0, RACK);
    cassette.rotation.z = -.45 * smoothstep(depth,0,.52);
    inletLights.visible = replenishing;
    const incoming = replenishing && p >= .35;
    cell.visible = incoming || chambered || feeding || chambering;
    const count = remaining - Number(cell.visible);
    rack.forEach((reserve, i) => {
      reserve.visible = incoming || i < count;
      seat(reserve, i);
    });
    const fromY = replenishing ? SLOTS.at(-1) : SLOTS[remaining - 1] ?? 0;
    const lift = replenishing ? smoothstep(p,.55,.97) :
      phase === 'cooling' ? smoothstep(p,.1,.94) : feeding ? 1 - smoothstep(p,.44,.97) : 0;
    sled.position.y = lift ? fromY * lift : 0;
    if (replenishing) {
      seat(cell, SLOTS.length - 1);
    } else {
      const advance = chambered ? 1 : chambering ? smoothstep(p,0,.8) : 0;
      cell.quaternion.identity();
      cell.position.set(RACK_X * (1 - advance), sled.position.y,
        feeding ? lerp(RACK,LIFT,smoothstep(p,0,.44)) : lerp(LIFT,CHAMBER,advance));
    }

    const lock = chambered ? 1 : chambering ? smoothstep(p,.79,1) : phase === 'firing' ? 1 - smoothstep(p,0,1) : 0;
    jaws[1].position.y = lerp(2.55,1.13,lock);
    jaws[0].position.y = -jaws[1].position.y;
    pulse.visible = trail.visible = phase === 'firing';
    if (pulse.visible) {
      // Ease out of a stationary chamber, then hand off to the flying model.
      const z = pulseZ(p);
      pulse.position.z = z;
      trail.scale.z = Math.min(14,z-CHAMBER+.01);
      trail.position.z = z - 3.33 - trail.scale.z / 2;
    }
  };
}
