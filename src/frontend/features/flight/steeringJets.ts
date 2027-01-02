import {
  AdditiveBlending, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3,
  type BufferGeometry, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { jetDiameters, jetExposure, jetSpread } from './rcsPhysics';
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

// A dim aperture and a single expanding shell. A cone of radius R carries
// density proportional to R⁻², so a transverse sight line samples R⁻³
// relative emission (density² × path length). The nominal half-angle is 8°.
// Limit visibility to six diameters and Hyperion’s 18 m clearance envelope.
function exhaustMesh(ports: Vector3[], radius: number) {
  const length = Math.min(18, 2 * jetDiameters * radius);
  const spread = length * jetSpread;
  const disk = new CircleGeometry(.88 * radius, 12).rotateX(Math.PI / 2);
  const uv = disk.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, -1);
  const cloud = new CylinderGeometry(radius, radius + spread, length, 12, 1, true)
    .translate(0, -length / 2, 0);
  const geometry = mergeGeometries(ports.flatMap(p => [disk, cloud].map(g =>
    g.clone().translate(p.x, p.y, p.z))));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: {
      power: { value: 0 }, spread: { value: spread / radius }, radius: { value: radius },
      exits: { value: ports.length }, lengthScale: { value: 1 },
    },
    // Short pulses scale the mesh along its axis. Scale the flare around each
    // outlet too, so the cone keeps its half-angle and clears the nozzle lip.
    vertexShader: `varying float d, facing;
      uniform float spread, radius, lengthScale;
      void main(){
        d = uv.y < 0. ? -1. : 1. - uv.y;
        vec3 point = position, n = normal;
        if (d >= 0.) {
          point.xz += normalize(n.xz) * radius * spread * (lengthScale - 1.) * d;
          n.y *= lengthScale;
        }
        vec4 p = modelViewMatrix * vec4(point, 1.);
        vec3 ray = isOrthographic ? vec3(0.,0.,-1.) : normalize(p.xyz);
        facing = abs(dot(normalize(normalMatrix * n), ray));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying float d, facing;
      uniform float power, spread, lengthScale;
      void main(){
        float s = max(0., d);
        float emission = pow(1. + spread * lengthScale * s, -3.) * (1. - smoothstep(.65, 1., s));
        // Compress the range after time averaging so brief pulses and the
        // blue falloff stay visible. The shell contributes twice, the lip once.
        float light = sqrt(power * emission);
        float alpha = d < 0. ? 1.4 * light : .9 * facing * light;
        vec3 color = mix(vec3(.83,.95,1.), vec3(.13,.47,1.), smoothstep(0.,.65,s));
        gl_FragColor = vec4(color, alpha);
      }`,
  });
  const jet = new Mesh(geometry, material);
  jet.name = 'Steering exhaust';
  jet.visible = false;
  return jet;
}

function addBanks(model: Object3D, vehicle: FlightVehicle): Bank[] {
  const layout = vehicle.id === 'scirocco' ? carrierJets()
    : vehicle.id === 'kite' ? kiteJets() : precursorJets(model);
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
    const jet = exhaustMesh(local, radius);
    jet.position.copy(center);
    jet.rotation.z = angle;
    root.add(jet);
    return { jet, mix, splitAxes };
  });
}

// Hyperion exports named jet throats. Derive port spacing and lip positions
// from each local bounding box, so the jets follow the model's transforms.
function hyperionBanks(throats: Mesh[], vehicle: FlightVehicle): Bank[] {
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
      const jet = exhaustMesh(ports, radius);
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

export function rigSteeringJets(model: Object3D, throats: Mesh[], vehicle: FlightVehicle) {
  const banks = vehicle.id === 'arsia' ? hyperionBanks(throats, vehicle) : addBanks(model, vehicle);
  const { jetN, pitchArmM, rollArmM } = vehicle.rcs;
  const activity = new Float64Array(banks.length);
  const duty = new Float64Array(banks.length);
  const exposure = new Float64Array(banks.length);
  let lastFlight: MarsFlight | undefined;
  let lastTime = 0, sampled = false, averaged = false;

  // Accumulate positive commands separately for each direction. A turn
  // and its braking pulse can occur within one simulated video frame.
  function observe(torque: Vector3, seconds: number) {
    const pitch = torque.x / pitchArmM, yaw = torque.y / pitchArmM, roll = torque.z / rollArmM;
    const totalN = 2 * (Math.hypot(pitch, yaw) + Math.abs(roll));
    let sum = 0;
    for (let i = 0; i < banks.length; i++) {
      const { mix: [x,y,z], splitAxes } = banks[i];
      // The two slopes of the carrier bow need separate allocation.
      activity[i] = splitAxes ? Math.max(0,x*pitch) + Math.max(0,y*yaw)
        : Math.max(0,x*pitch + y*yaw + z*roll);
      sum += activity[i];
    }
    // Allocate the simulator's ideal pair budget once, across all active
    // apertures. The vehicle model neglects cosine losses at canted ports.
    for (let i = 0; i < banks.length; i++) {
      const { radius, exits } = banks[i].jet.material.uniforms;
      const force = sum ? totalN * (activity[i] / sum) / exits.value : 0;
      exposure[i] += seconds * jetExposure(force, radius.value, vehicle.exhaustMps);
      duty[i] += seconds * activity[i] / jetN;
    }
    sampled = true;
  }

  function update(flight: MarsFlight) {
    if (lastFlight !== flight) averaged = false;
    const dt = lastFlight === flight ? flight.elapsed - lastTime : 0;
    lastFlight = flight;
    lastTime = flight.elapsed;
    const off = !!flight.impact || !flight.propellant;
    if (!off && !dt && averaged && !sampled) return; // Preserve the exposure while paused.
    averaged = sampled && dt > 0 && !off;
    if (!averaged) {
      exposure.fill(0);
      duty.fill(0);
      observe(flight.attitude.rcsTorque, 1);
    }
    for (let i = 0; i < banks.length; i++) {
      const { jet } = banks[i];
      const duration = averaged ? dt : 1;
      const power = off ? 0 : exposure[i] / duration;
      jet.visible = power > .0001;
      jet.material.uniforms.power.value = jet.visible ? power : 0;
      jet.scale.y = jet.visible ? Math.sqrt(duty[i] / duration) : 0;
      jet.material.uniforms.lengthScale.value = jet.scale.y;
    }
    exposure.fill(0);
    duty.fill(0);
    sampled = false;
  }
  return { observe, update };
}
