import {
  CircleGeometry, CylinderGeometry, Group, Mesh, Vector3,
  type BufferGeometry, type Object3D, type ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { jetForce } from './attitude';
import { carrierJets } from './carrierJets';
import { kiteJets } from './kiteJets';
import { precursorJets } from './precursorJets';
import type { FlightVehicle } from './vehicles';
import type { MarsFlight } from './marsFlight';

// Physical exits are expressed in the ship's body frame (+Z toward the bow).
// Each bank exhausts in the XY plane. Its weights select fractions of the
// pitch, yaw and roll commanded by the attitude controller.
export type SteeringBank = {
  ports: [number, number, number][];
  direction: [number, number];
  radius: number;
  mix: [number, number, number];
  splitAxes?: boolean;
};

type Bank = Pick<SteeringBank, 'mix' | 'splitAxes'> & { jet: Mesh<BufferGeometry, ShaderMaterial> };

// A bright inner stream, flared mantle and hot exit disk share one draw
// per bank. Local -Y always points downstream, with the lips fixed at Y=0.
function exhaustMesh(material: ShaderMaterial, ports: Vector3[], r: number, length: number) {
  const disk = new CircleGeometry(r, 12).rotateX(Math.PI / 2);
  const uv = disk.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1);
  const mantle = new CylinderGeometry(r, r + length*.105, length, 12, 1, true).translate(0, -length/2, 0);
  const core = new CylinderGeometry(r*.88, r*1.6, length*.58, 12, 1, true).translate(0, -length*.29, 0);
  const geometry = mergeGeometries(ports.flatMap(p => [disk, mantle, core].map(g =>
    g.clone().translate(p.x, p.y, p.z))));
  const jet = new Mesh(geometry, material.clone());
  jet.material.defines.STEERING_JET = 1;
  jet.name = 'Steering exhaust';
  jet.visible = false;
  return jet;
}

function addBanks(model: Object3D, plume: ShaderMaterial, vehicle: FlightVehicle): Bank[] {
  const layout = vehicle.id === 'scirocco' ? carrierJets()
    : vehicle.id === 'kite' ? kiteJets(model) : precursorJets(model);
  const root = new Group();
  root.name = 'Maneuvering jets';
  root.rotation.x = -Math.PI / 2; // Same +Y bow conversion as the exported GLB.
  model.add(root);
  return layout.map(({ ports, direction: [x,y], radius, mix, splitAxes }) => {
    const angle = Math.atan2(x, -y);
    const center = new Vector3();
    for (const point of ports) center.add(new Vector3(...point));
    center.divideScalar(ports.length);
    const local = ports.map(point => new Vector3(...point).sub(center)
      .applyAxisAngle(new Vector3(0,0,1), -angle));
    const jet = exhaustMesh(plume, local, radius, vehicle.lengthM*.15);
    jet.position.copy(center);
    jet.rotation.z = angle;
    root.add(jet);
    return { jet, mix, splitAxes };
  });
}

// Hyperion exports named jet throats. Derive port spacing and lip positions
// from each local bounding box, so the jets follow the model's transforms.
function hyperionBanks(throats: Mesh[], plume: ShaderMaterial, vehicle: FlightVehicle): Bank[] {
  return throats.flatMap(part => {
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
    const ports = [-pitch,0,pitch].map(x => new Vector3(x,0,0));
    const axis = (fore ? new Vector3(0,-1,0) : new Vector3(1,0,0)).applyQuaternion(part.quaternion);
    return (fore ? [1] : [-1,1]).map((side): Bank => {
      const jet = exhaustMesh(plume, ports, radius, vehicle.lengthM*.15);
      if (fore) {
        jet.position.set(box.max.x, centre.y, centre.z);
        jet.rotation.set(longitudinal ? Math.PI / 2 : 0, 0, Math.PI / 2);
      } else {
        jet.position.set(centre.x, side * box.max.y, centre.z);
        if (side > 0) jet.rotation.x = Math.PI;
      }
      part.add(jet);
      // The waist and fork each supply half the radial impulse. For roll,
      // distribute the requested moment over the four real nacelle arms.
      if (fore) return { jet, mix: [axis.x/2, axis.y/2, 0] };
      const arm = part.position.dot(axis) + centre.x;
      return { jet, mix: [-side*axis.x/2, -side*axis.y/2, -side*vehicle.rcs.rollArmM/(4*arm)] };
    });
  });
}

export function rigSteeringJets(model: Object3D, throats: Mesh[], plume: ShaderMaterial, vehicle: FlightVehicle) {
  const banks = vehicle.id === 'arsia' ? hyperionBanks(throats, plume, vehicle)
    : addBanks(model, plume, vehicle);
  const { jetN, pitchArmM, rollArmM } = vehicle.rcs;
  return ({ attitude, steeringPulse, impact, propellant }: MarsFlight) => {
    const current = attitude.torque;
    const force = jetForce(current, vehicle.rcs);
    // Prefer the live command, including the opposite jets during braking.
    const torque = force < steeringPulse.force * .01 ? steeringPulse.torque : current;
    const pitch = torque.x / (jetN*pitchArmM), yaw = torque.y / (jetN*pitchArmM);
    const roll = torque.z / (jetN*rollArmM);
    for (const { jet, mix: [x,y,z], splitAxes } of banks) {
      // Scirocco's two bow slopes are unequal. Their exhaust directions
      // aren't opposite, so mix the positive commands on each axis first.
      const duty = splitAxes ? Math.max(0,x*pitch) + Math.max(0,y*yaw) : x*pitch + y*yaw + z*roll;
      jet.visible = !impact && propellant > 0 && duty > .0001;
      jet.scale.y = jet.material.uniforms.power.value = jet.visible ? Math.sqrt(duty) : 0;
    }
  };
}
