import { CylinderGeometry, Mesh, MeshStandardMaterial, Vector3, type Object3D, type ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { steeringFraction } from './attitude';
import type { MarsFlight } from './marsFlight';

/** Bind the live drive instruments to the actual GLB fittings, in their local metre frame. */
export function rigHullEffects(model: Object3D, exhaust: ShaderMaterial) {
  const throats: Mesh[] = [];
  const emitters = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const key = part.userData.key;
    if (key === 'jets-throats' || key === 'waist-jets-throats' || key === 'fork-jets-throats') throats.push(part);
    if (key !== 'radiators' && key !== 'pod-radiators') return;
    // The same carbon finish covers armour and radiator cores. Only the latter glow.
    const base = part.material;
    if (!(base instanceof MeshStandardMaterial)) return;
    if (!emitters.has(base)) emitters.set(base, base.clone());
    part.material = emitters.get(base)!;
  });

  // Nacelle banks exhaust along local ±Y. Waist and fin banks exhaust along +X.
  // Derive the pitch and lip station from the exported mouths, including scale.
  const banks = throats.flatMap(part => {
    const fore = part.userData.key !== 'jets-throats';
    const longitudinal = part.userData.key === 'fork-jets-throats';
    const geom = part.geometry;
    if (!geom.boundingBox) geom.computeBoundingBox();
    const box = geom.boundingBox!;
    const centre = box.getCenter(new Vector3());
    const row = longitudinal ? 'z' : fore ? 'y' : 'x';
    const width = longitudinal ? 'y' : 'z';
    const radius = box.max[width] - centre[width];
    const pitch = box.max[row] - centre[row] - radius;
    const ports = mergeGeometries([-pitch, 0, pitch].map(x =>
      new CylinderGeometry(radius * .76, radius, 18, 12, 1, true).translate(x, -9, 0)));
    // A forward radial exhaust gives a torque along local −Y. Aft jets
    // act about the nacelle radius and can also twist the ship about its keel.
    const axis = (fore ? new Vector3(0, -1, 0) : new Vector3(1, 0, 0)).applyQuaternion(part.quaternion);
    return (fore ? [1] : [-1, 1]).map(side => {
      const jet = new Mesh(ports, exhaust.clone());
      if (fore) {
        jet.position.set(box.max.x, centre.y, centre.z);
        // Rotate the row across the waist or along the narrow bow fin.
        jet.rotation.set(longitudinal ? Math.PI / 2 : 0, 0, Math.PI / 2);
      } else {
        jet.position.set(centre.x, side * box.max.y, centre.z);
        if (side > 0) jet.rotation.x = Math.PI;
      }
      jet.visible = false;
      part.add(jet);
      return { jet, side, axis, fore };
    });
  });

  const turn = new Vector3();
  return ({ thermal, attitude, impact, propellant }: MarsFlight) => {
    // Show a gradual dull-red incandescence above 800 K. Keep fading on coast.
    const glow = Math.max(0, (thermal.temperature - 800) / 450) ** 3;
    for (const [base, panel] of emitters) {
      panel.emissive.copy(base.emissive);
      panel.emissive.r += 1.4 * glow;
      panel.emissive.g += .13 * glow;
    }
    turn.set(attitude.torque.x, attitude.torque.y, 0);
    for (const { jet, side, axis, fore } of banks) {
      const duty = fore ? steeringFraction(turn, axis) : -side * steeringFraction(attitude.torque, axis);
      jet.visible = !impact && propellant > 0 && duty > .001;
      if (!jet.visible) continue;
      jet.scale.y = jet.material.uniforms.power.value = Math.sqrt(duty);
    }
  };
}
