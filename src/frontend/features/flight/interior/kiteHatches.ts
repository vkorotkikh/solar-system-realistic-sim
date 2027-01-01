import {
  DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial,
  PlaneGeometry, ShaderMaterial, TorusGeometry,
} from 'three';
import { Section, AIRLOCK, sides, carbon, iron, slate, steel, silver, ivory, rust, red, ochre, teal, glass, ice } from './kiteSection';
import { cabinGraphics } from './kiteGraphics';
import { cycleSeconds, sampleCycle, type CyclePose } from './kiteCycle';

export const wash = 2.92;
export const jetRows = [wash - .71, wash + .71];
export const jetHeights = [.496, 1.241, 2.073];

export function innerLeaf(decks: Section, z: number, side: number, moving = false) {
  const inner = AIRLOCK.innerY;
  if (moving) {
    // Make an opening through the plate for the observation port.
    decks.box(steel, side * 1.56, inner - .054, z + .615, .636, .108, 1.23);
    decks.box(steel, side * 1.56, inner - .054, z + 2.24, .636, .108, .44);
    for (const [x, w] of [[1.39, .296], [1.844, .068]]) {
      decks.box(steel, side * x, inner - .054, z + 1.625, w, .108, .79);
    }
    for (const x of [1.55, 1.798]) decks.box(carbon, side * x, inner - .054, z + 1.625, .024, .108, .79);
    for (const h of [1.242, 2.008]) decks.box(carbon, side * 1.674, inner - .054, z + h, .224, .108, .024);
    decks.box(slate, side * 1.413, inner - .123, z + 1.231, .237, .03, 1.974);
    for (let i = 0; i < 5; i++) decks.box(iron, side * 1.69, inner - .115, z + .425 + .083 * i, .248, .014, .036);
  } else {
    decks.box(steel, side * 1.56, inner - .054, z + 1.23, .636, .108, 2.46);
    decks.box(slate, side * 1.455, inner - .123, z + 1.231, .321, .03, 1.974);
  }
  decks.box(carbon, side * 1.26, inner - .054, z + 1.23, .06, .128, 2.46);
  decks.box(ochre, side * 1.38, inner - .236, z + 1.241, .052, .056, .677);
  for (const h of [.94, 1.54]) {
    decks.box(iron, side * 1.38, inner - .182, z + h, .124, .115, .073);
  }
  if (decks.near) {
    decks.box(carbon, side * 1.38, inner - .149, z + 1.241, .146, .022, .817);
    for (const h of [.44, 2.026]) {
      for (const slope of sides) {
        decks.panel(ivory, (u, v, t) => {
          const f = slope < 0 ? 1 - t : t;
          return [side * (1.514 - .147 * f) + (u - .5) * .073,
            inner - .144 + .006 * v, z + h + .107 * slope * f];
        });
      }
    }
    if (!moving) decks.label('INNER', side * 1.456, inner - .141, z + 1.814, .263, .066);
  }
}

const outerWarning = (side: number) => side < 0 ? 'STAND CLEAR' : 'KEEP SEALED';

export function outerLeaf(decks: Section, z: number, side: number, moving = false) {
  // The moving pressure plates withdraw from the side gaskets before swinging.
  const door = moving ? 0 : AIRLOCK.outerY, width = moving ? 1.35 : 1.42;
  decks.box(steel, side * width / 2, door, z + 1.24, width, .14, 2.48);
  if (moving) decks.box(carbon, side * .011, -.0775, z + 1.24, .022, .035, 2.48);
  decks.box(carbon, side * .09, door - .087, z + 1.24, .14, .055, 2.45);
  for (let i = 0; i < 10; i++) {
    if (decks.near) {
      decks.panel(ochre, (u,v,t) => [
        side * .09 + (u - .5) * .136, door - .126 + .019*v,
        z + .265 + i * .218 + .092*t - side * (u - .5) * .098,
      ]);
    } else decks.box(ochre, side * .09, door - .124, z + .3 + i * .218, .105, .03, .1, side * .46);
  }
  // Shear ribs follow the two halves of the outer pressure door.
  const rib = (a: number, low: number, b: number, high: number) =>
    decks.beam(silver, [side * a, door - .122, z + low], [side * b, door - .122, z + high], .072, .041);
  decks.box(decks.near ? steel : iron, side * .766, door - .087, z + 1.28, 1.10, .06, 1.74);
  rib(.24, 1.12, 1.28, 1.51);
  if (!decks.near) {
    rib(.24, 1.68, .55, 1.37);
    rib(.55, 1.37, .55, 1.81);
    rib(.55, 1.81, .884, 2.135);
  }
  rib(1.28, .959, .736, .444);
  decks.box(red, side * .352, door - .13, z + .78, .19, .053, .43);
  decks.box(silver, side * .352, door - .165, z + .82, .085, .042, .21);
  decks.box(ice, side * .75, door - .1, z + 2.26, .64, .071, .053);
  if (decks.near) {
    decks.box(carbon, side * .75, door - .085, z + .225, 1.134, .059, .235);
    if (!moving) decks.label(outerWarning(side), side * .75, door - .121, z + .225, .781, .098);
    // Recess the manual dog wheels between the ribs. Neither crosses
    // the centre seal or projects into the clear passage.
    const cx = side * .687, cz = z + .854;
    decks.drum(iron, cx, door - .128, cz, .208, .033, true);
    decks.drum(steel, cx, door - .158, cz, .067, .057, true);
    decks.drum(carbon, cx, door - .189, cz, .035, .015, true);
    decks.add(ochre, new TorusGeometry(.166, .017, 6, 18)
      .rotateX(Math.PI / 2).translate(cx, door - .177, cz));
    for (let i = 0; i < 3; i++) {
      const a = i * 2 * Math.PI / 3;
      decks.beam(silver, [cx, door - .169, cz],
        [cx + .166 * Math.sin(a), door - .177, cz + .166 * Math.cos(a)], .032, .024);
    }
    // A deep raked window above the diagonal pressure brace.
    for (const [paint, inset, depth] of [[carbon, 0, .125], [rust, .037, .149], [glass, .077, .165]]) {
      decks.panel(paint, (a,b,t) => {
        const dx = .257 + inset + (side > 0 ? a : 1-a) * (1.011 - inset * 2);
        return [side * dx, door - depth + .029*b, z + (t ? 2.105 - inset : 1.171 + .375*dx + inset)];
      });
    }
    decks.box(teal, side * .715, door - .17, z + 1.952, .664, .018, .016);
  }
}

// All twelve jets share one draw. The sample time drives the billboards in
// camera space, so a paused or restarted inspection reproduces the same spray.
function decon(z: number) {
  const plane = new PlaneGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  const nozzles = [];
  for (const side of sides) for (const y of jetRows) for (const h of jetHeights) {
    for (let i = 0; i < 64; i++) nozzles.push(side * 1.25, y, z + h, i / 64);
  }
  geometry.instanceCount = nozzles.length / 4;
  geometry.setAttribute('nozzle', new InstancedBufferAttribute(new Float32Array(nozzles), 4));
  const spray = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, flow: { value: 0 } },
    vertexShader: `
      attribute vec4 nozzle;
      uniform float time;
      varying vec2 offset;
      varying float strength;
      void main() {
        float seed = nozzle.w * 64. + dot(nozzle.xyz, vec3(9., 7., 2.));
        float age = fract(time * 2.4 + nozzle.w);
        vec3 p = nozzle.xyz;
        p.x -= sign(p.x) * age * 1.62;
        p.yz += age * vec2(.34 * sin(seed * 7.), .28 * cos(seed * 3.) - .10 * age);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        eye.xy += position.xy * (.042 + .38 * age);
        offset = 2. * position.xy;
        strength = 1. - age;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float flow;
      varying vec2 offset;
      varying float strength;
      void main() {
        float edge = max(0., 1. - dot(offset, offset));
        gl_FragColor = vec4(.62, .89, 1., flow * strength * edge * edge);
        #include <colorspace_fragment>
      }`,
  }));
  spray.name = 'D03 · decontamination jets';
  spray.frustumCulled = false;
  return spray;
}

export function createAirlockRig(z: number, covered: boolean) {
  const root = new Group();
  root.name = 'D03 · pressure hatches';
  const spray = decon(z);
  root.add(spray);
  // Pack both warnings on one printed sheet. Keep the UV-mapped planes
  // separate so each can ride its own pressure plate.
  const signs = sides.map(side => ({
    text: outerWarning(side),
    geometry: new PlaneGeometry(.781, .098).rotateX(Math.PI / 2).translate(side * .75, -.121, z + .225),
  }));
  const sheet = cabinGraphics(signs);
  sheet.geometry.dispose();
  // Match the Float32 position of the rubber edge exactly when closed.
  const travel = Math.fround(1.23);
  const leaves = sides.map((side, i) => {
    const leading = new Section(true, true), follower = new Section(true, true), plate = new Section(true, true);
    innerLeaf(leading, z, side, true);
    follower.box(slate, side * 1.555, AIRLOCK.innerY + .05, z + 1.23, .65, .076, 2.46);
    follower.box(steel, side * 1.56, AIRLOCK.innerY + .015, z + 1.23, .51, .008, 2.04);
    outerLeaf(plate, z, side, true);
    const front = leading.build('Inner hatch · seal');
    const rear = follower.build('Inner hatch · sliding panel');
    const outer = plate.build('Outer hatch · pressure plate');
    outer.add(new Mesh(signs[i].geometry, sheet.material));
    const pane = new Mesh(new PlaneGeometry(.235, .76), new MeshBasicMaterial({
      color: ice, side: DoubleSide, forceSinglePass: true, transparent: true, opacity: .17, depthWrite: false,
    }));
    pane.position.set(side * 1.674, AIRLOCK.innerY - .054, z + 1.625);
    pane.rotation.x = Math.PI / 2;
    pane.renderOrder = 1;
    front.add(pane);
    root.add(front, rear, outer);
    return { side, front, rear, outer };
  });
  function apply(pose: CyclePose, duration = cycleSeconds) {
    const angle = pose.outer * Math.PI / 2;
    const swing = Math.sin(angle), stroke = 1 - Math.cos(angle);
    for (const { side, front, rear, outer } of leaves) {
      front.position.x = side * travel * (pose.inner - 1);
      rear.position.x = front.position.x / 2;
      // The 1.04 m deep sill cannot accommodate a full-width swing.
      // Shift each plate sideways as it turns, straddling the threshold.
      outer.rotation.z = -side * angle;
      // First pivot about the jamb to unseat the gasket, then draw the
      // pivot .45 m back into the chamber so the tips clear the sill.
      const x = .10 * swing + 1.14 * stroke * stroke;
      const y = AIRLOCK.outerY + swing * (1.35 - .45 * swing * swing);
      outer.position.set(side * x, y, 0);
    }
    spray.visible = pose.mist > 0;
    spray.material.uniforms.time.value = pose.progress * duration;
    spray.material.uniforms.flow.value = pose.mist * (covered ? .47 : .62);
  }
  apply(sampleCycle(0));
  return { root, apply };
}
