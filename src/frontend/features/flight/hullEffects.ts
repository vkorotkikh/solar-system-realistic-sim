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
    if (key === 'jets-throats') throats.push(part);
    if (key !== 'radiators' && key !== 'pod-radiators') return;
    // The same carbon finish covers armour and radiator cores. Only the latter glow.
    const base = part.material;
    if (!(base instanceof MeshStandardMaterial)) return;
    if (!emitters.has(base)) emitters.set(base, base.clone());
    part.material = emitters.get(base)!;
  });

  // Each nacelle has a mirrored pair of three-port banks, along local ±Y.
  // Derive the pitch and lip station from the exported mouths, including scale.
  const banks = throats.flatMap(part => {
    const geom = part.geometry;
    if (!geom.boundingBox) geom.computeBoundingBox();
    const box = geom.boundingBox!;
    const centre = box.getCenter(new Vector3());
    const radius = (box.max.z - box.min.z) / 2;
    const pitch = box.max.x - centre.x - radius;
    const ports = mergeGeometries([-pitch, 0, pitch].map(x =>
      new CylinderGeometry(radius * .76, radius, 18, 12, 1, true).translate(x, -9, 0)));
    const radial = new Vector3(1, 0, 0).applyQuaternion(part.quaternion);
    return [-1, 1].map(side => {
      const jet = new Mesh(ports, exhaust.clone());
      jet.position.set(centre.x, side * box.max.y, centre.z);
      if (side > 0) jet.rotation.x = Math.PI;
      jet.visible = false;
      part.add(jet);
      return { jet, side, radial };
    });
  });

  return ({ thermal, attitude, impact, water }: MarsFlight) => {
    // Show a gradual dull-red incandescence above 800 K. Keep fading on coast.
    const glow = Math.max(0, (thermal.temperature - 800) / 450) ** 3;
    for (const [base, panel] of emitters) {
      panel.emissive.copy(base.emissive);
      panel.emissive.r += 1.4 * glow;
      panel.emissive.g += .13 * glow;
    }
    for (const { jet, side, radial } of banks) {
      const duty = -side * steeringFraction(attitude.torque, radial);
      jet.visible = !impact && water > 0 && duty > .001;
      if (!jet.visible) continue;
      jet.scale.y = jet.material.uniforms.power.value = Math.sqrt(duty);
    }
  };
}
