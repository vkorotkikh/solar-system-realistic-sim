import {
  AdditiveBlending, CylinderGeometry, DoubleSide, Group, Mesh, Quaternion,
  ShaderMaterial, Vector3, type Object3D,
} from 'three';
import { KITE } from '../bayDynamics';
import type { MarsFlight } from '../marsFlight';
import { createCutter } from './cutter';
import { axialPort, bowPort, sternPort } from './kiteHull';

const inverse = new Quaternion();
const offset = new Vector3();

/** Express the flying corvette in the carrier frame with the berth at the origin. */
export function placeKiteAtBay(model: Object3D, flight: MarsFlight) {
  if (!flight.kite) {
    model.position.set(0, flight.bay.y, 0);
    model.rotation.set(flight.bay.pitch, 0, 0);
    return;
  }
  inverse.copy(flight.attitude.orientation).invert();
  model.quaternion.multiplyQuaternions(inverse, flight.kite.orientation);
  offset.set(0, 0, KITE.comOffsetZM).applyQuaternion(model.quaternion);
  model.position.subVectors(flight.kite.position, flight.position).applyQuaternion(inverse)
    .add(flight.properties.com).sub(offset);
  model.position.z -= KITE.centreZ;
}

/** Maneuvering exhaust is separate from the solid hull used by the yard export. */
export function createFlyingKite() {
  const cutter = createCutter();
  const pitch = new Group(), axial = new Group();
  pitch.name = 'Kite pitch jets';
  axial.name = 'Kite departure jets';
  pitch.visible = axial.visible = false;
  cutter.root.add(pitch, axial);
  // A short, expanding jet with a bright throat and soft edges against the bay.
  const puff = new CylinderGeometry(1.45, .25, 1, 16, 1, true).translate(0, .5, 0);
  const mist = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: `
      varying vec2 fade;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        fade = vec2(abs(dot(normalize(normalMatrix * normal), normalize(eye.xyz))), 1. - uv.y);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 fade;
      void main() {
        float density = fade.x * fade.y;
        gl_FragColor = vec4(mix(vec3(.22,.66,1.), vec3(1.,1.2,1.35), pow(fade.y,4.)), .76*density);
      }`,
  });
  for (const side of [-1, 1]) {
    // Opposite exhaust directions at bow and stern give a pure pitch couple.
    for (const port of [bowPort, sternPort]) {
      const jet = new Mesh(puff, mist);
      const face = Math.sign(port.z);
      jet.position.set(side * port.x, face * port.y, port.z);
      if (face < 0) jet.rotation.x = Math.PI;
      pitch.add(jet);
    }
    for (const face of [-1, 1]) {
      const jet = new Mesh(puff, mist);
      jet.position.set(side * axialPort.x, face * axialPort.y, axialPort.z);
      jet.rotation.x = -Math.PI / 2;
      axial.add(jet);
    }
  }
  return {
    ...cutter,
    updateJets(flight?: MarsFlight) {
      pitch.visible = axial.visible = false;
      if (!flight || flight.impact || flight.kite?.impact) return;
      const torque = flight.bay.pitchAcceleration;
      pitch.visible = torque !== 0;
      pitch.scale.y = torque < 0 ? -1 : 1;
      axial.visible = !!flight.kite && flight.bay.acceleration < 0;
      if (!pitch.visible && !axial.visible) return;
      const bank = pitch.visible ? pitch : axial;
      for (const jet of bank.children) {
        jet.scale.y = (pitch.visible ? 5.4 : 8.8) + .38 * Math.sin(7 * flight.elapsed + jet.position.x);
      }
    },
  };
}
