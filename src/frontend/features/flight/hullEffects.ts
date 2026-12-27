import { Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { rigSteeringJets } from './steeringJets';
import { arsia } from './vehicles';
import type { MarsFlight } from './marsFlight';

/** Bind the live drive instruments to the actual GLB fittings, in their local metre frame. */
export function rigHullEffects(model: Object3D, vehicle = arsia) {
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

  const steering = rigSteeringJets(model, throats, vehicle);
  function update(flight: MarsFlight) {
    steering.update(flight);
    const { thermal } = flight;
    // Show a gradual dull-red incandescence above 800 K. Keep fading on coast.
    const glow = Math.max(0, (thermal.temperature - 800) / 450) ** 3;
    for (const [base, panel] of emitters) {
      panel.emissive.copy(base.emissive);
      panel.emissive.r += 1.4 * glow;
      panel.emissive.g += .13 * glow;
    }
  }
  return Object.assign(update, { observe: steering.observe });
}
