import { Quaternion, Vector3 } from 'three';

const forward = new Vector3(0,0,1);

// All positions are in hull metres. Fragments have their vertices centred on
// mesh.position and inherit the parent ship's motion in the flight scene.
export function launchFragment(mesh, hit, point, random) {
  const origin = mesh.position.clone(), strike = new Vector3(...point);
  const blast = hit.kind === 'blast';
  // A part has one contact even if the ray enters and exits it. Use the
  // breach nearest each individual piece to choose its outward normal.
  const exit = hit.exit && origin.distanceToSquared(new Vector3(...hit.exit)) <
    origin.distanceToSquared(new Vector3(...hit.entry));
  const normal = new Vector3(...(exit ? hit.exitNormal : hit.entryNormal));
  const radial = origin.clone().sub(blast ? new Vector3(...hit.end) : strike);
  const energy = exit ? hit.remainingEnergy : hit.energy;
  const strength = Math.sqrt(energy / (1 + radial.length() / (blast ? hit.radius : 12)));

  // Scatter in the surface plane so the detached piece always clears the
  // struck face. A glancing rail also carries debris along its track.
  const angle = 2*Math.PI*random();
  const spray = new Vector3(Math.cos(angle), Math.sin(angle), 0)
    .applyQuaternion(new Quaternion().setFromUnitVectors(forward,normal));
  const impulse = normal.clone()
    .addScaledVector(spray, .35 + strength*random())
    .addScaledVector(radial.normalize().projectOnPlane(normal), blast ? 1.6 : .8);
  if (!blast) impulse.addScaledVector(new Vector3(...hit.direction).projectOnPlane(normal), .6);

  // Approximate thin torn panels by their box surface area. Use relative
  // mass and a finite thickness for individual triangles and narrow strips.
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const bounds = mesh.geometry.boundingBox;
  const size = bounds.getSize(new Vector3()).clampScalar(.02,Infinity);
  const { x, y, z } = size;
  const mass = x*y + y*z + z*x;
  const kick = (15 + 5*random()) * strength;
  impulse.setLength(kick * mass / (1 + .2*Math.sqrt(mass)));

  // Distribute the load between the centroid and the contact patch. A
  // small bias within the fragment models uneven release at the torn edge.
  const bias = new Vector3(random()-.5,random()-.5,random()-.5).multiply(size);
  const arm = strike.sub(origin).clamp(bounds.min,bounds.max).multiplyScalar(.25).addScaledVector(bias,.1);
  const inertia = new Vector3(y*y+z*z, z*z+x*x, x*x+y*y).multiplyScalar(mass/12);
  const spin = arm.cross(impulse).divide(inertia);
  const rate = spin.length();
  const radiansPerSecond = rate / (1 + rate/5);
  spin.normalize();
  const velocity = impulse.divideScalar(mass);

  // A single impulse followed by free drift. No per-frame integration or
  // random draws, including when replaying or jumping ahead in time.
  return function move(ageSeconds) {
    mesh.position.copy(origin).addScaledVector(velocity,ageSeconds);
    mesh.quaternion.setFromAxisAngle(spin,radiansPerSecond*ageSeconds);
  };
}
