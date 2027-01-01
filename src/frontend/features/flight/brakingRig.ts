import { CylinderGeometry, Group, Mesh, Vector3, type Object3D, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { FlightVehicle } from './vehicles';
import { createDriveGlare, createPlumeMaterial, driveLighting } from './driveGlare';

type Brakes = Omit<NonNullable<FlightVehicle['brakes']>, 'mountsM'>;

/** Shipyard and flight share the same keyed parts and nozzle-local metre frame. */
export function rigBrakes(model: Object3D, brakes: Brakes) {
  const leaves: { part: Mesh; rest: Vector3; travel: Vector3 }[] = [];
  const exits: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    const key: string = part.userData.key ?? '';
    if (key === 'brake-exit') exits.push(part);
    if (!key.startsWith('brake-door-')) return;
    // Each pod's local +Y points tangentially around the spine.
    const side = key.startsWith('brake-door-left') ? -1 : 1;
    const travel = new Vector3(0, side * brakes.shutterTravelM, 0).applyQuaternion(part.quaternion);
    leaves.push({ part, rest: part.position.clone(), travel });
  });

  const radius = brakes.exitRadiusM;
  // Hold the half-angle below three degrees even as the plume fades.
  const length = 16 * radius;
  const stream = new CylinderGeometry(radius, radius + length * .04, length, 32, 1, true).translate(0, -length / 2, 0);
  const jets = exits.map(exit => {
    const plume = createPlumeMaterial();
    const jet = new Group();
    jet.name = 'Brake plume';
    jet.visible = false;
    // The exported mouths already carry their rotations about the spine.
    jet.rotation.y = Math.acos(brakes.axialFraction);
    exit.add(jet);
    const glare = createDriveGlare([[0, 0]]);
    glare.root.name = 'Brake glare';
    // The lip is inside the sloping shutter pocket. Put the halo on the
    // emerging jet so the surrounding armour cannot slice the glare in half.
    glare.root.position.z = radius * 1.3;
    glare.root.rotation.y = Math.PI;
    glare.root.scale.setScalar(radius / 18);
    const outer = new Mesh(stream, plume);
    outer.rotation.x = -Math.PI / 2;
    const inner = outer.clone();
    inner.scale.set(.52, .72, .52);
    jet.add(outer, inner, glare.root);
    exit.material = exit.material.clone();
    exit.material.emissive.set(0x8acfff);
    exit.material.emissiveIntensity = 0;
    return { exit, jet, glare, plume };
  });

  // The standalone shipyard previews the bank at its rated mass.
  return (opening: number, axialG: number, fractions?: readonly number[], capacityG = brakes.maxG) => {
    for (const { part, rest, travel } of leaves) part.position.copy(rest).addScaledVector(travel, opening);
    const { power, jetPowers } = driveLighting(opening === 1 ? axialG : 0, fractions, capacityG);
    for (const [i, { exit, jet, glare, plume }] of jets.entries()) {
      const value = jetPowers?.[i] ?? power;
      jet.visible = value > 0;
      plume.uniforms.power.value = value;
      exit.material.emissiveIntensity = 4 * value;
      glare.setPower(value);
    }
  };
}
