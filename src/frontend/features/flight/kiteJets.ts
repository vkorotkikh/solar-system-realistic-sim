import { bowPort, bowYawRadius, rollPort, sternPort, yawPort } from './interior/kiteHull';
import { sides } from './interior/kiteSection';
import type { SteeringBank } from './steeringJets';

// The four axial bells stay reserved for leaving Hyperion's hangar.
export function kiteJets(): SteeringBank[] {
  const banks: SteeringBank[] = [];
  const c = Math.sqrt(3) / 2;
  const lip = bowYawRadius;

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
      banks.push({
        ports: [[side * rollPort.x, face * rollPort.y, rollPort.z]],
        direction: [0, face], radius: .21, mix: [0, 0, -side * face],
      });
    }

    banks.push({
      ports: [[side * yawPort.x, yawPort.y, yawPort.z]],
      direction: [side, 0], radius: .21, mix: [0, side, 0],
    });
  }

  return banks;
}
