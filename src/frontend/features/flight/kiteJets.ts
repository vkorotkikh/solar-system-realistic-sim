import type { Object3D } from 'three';
import { axialPort, bowPort, sternPort } from './interior/kiteHull';
import { carbon, iron, rust, Section, sides, steel } from './interior/kiteSection';
import type { SteeringBank } from './steeringJets';

// The independently flown Kite adds transverse outlets to the four existing
// departure pods. Keep their axial bells reserved for leaving the hangar.
export function kiteJets(model: Object3D): SteeringBank[] {
  const banks: SteeringBank[] = [];
  const fittings = new Section();
  const z = sternPort.z;
  const arm = axialPort.x;
  const rollLip = axialPort.y + .74;
  const yawLip = arm + .62;
  const c = Math.sqrt(3) / 2;
  const lip = 3.47 + .44; // Inclined well and nozzle depth in kiteHull.forepeak.

  // One raised collar with a dark throat, mounted on the outer face of a pod.
  function collar(x: number, y: number, angle: number) {
    const port = new Section();
    port.drum(iron, x, y-.19, z, .33, .24, true);
    port.drum(steel, x, y-.08, z, .28, .11, true);
    port.drum(carbon, x, y-.04, z, .21, .08, true);
    fittings.insert(port, angle);
  }

  for (const side of sides) {
    for (const port of [bowPort, sternPort]) {
      banks.push({
        ports: sides.map(s => [s * port.x, side * port.y, port.z]),
        direction: [0, side], radius: .21, mix: [side * Math.sign(port.z), 0, 0],
      });
    }

    // Select the outer mouth of each 60° forepeak cluster to clear the
    // antenna vanes. Their Y components cancel and the X components add.
    for (const face of sides) {
      banks.push({
        ports: [[side * (lip * c + bowPort.x / 2), face * (lip / 2 - bowPort.x * c), bowPort.z]],
        direction: [side * c, face / 2], radius: .20, mix: [0, -side / (2 * c), 0],
      });

      // Opposite tangential jets form a pure roll couple about the keel.
      collar(side * face * arm, rollLip, face < 0 ? Math.PI : 0);
      banks.push({
        ports: [[side * arm, face * rollLip, z]],
        direction: [0, face], radius: .21, mix: [0, 0, -side * face],
      });
    }

    // A single yaw outlet bridges the two pod housings on each flank.
    fittings.box(iron, side * (arm-.25), 0, z, 1.34, 2.02, 1.02);
    fittings.box(rust, side * (arm+.42), 0, z, .04, 1.92, .76);
    collar(0, yawLip, -side * Math.PI / 2);
    banks.push({ ports: [[side * yawLip, 0, z]], direction: [side, 0], radius: .21, mix: [0, side, 0] });
  }

  const pods = fittings.build('Kite steering collars');
  pods.rotation.x = -Math.PI / 2;
  model.add(pods);
  return banks;
}
