import { BoxGeometry, CylinderGeometry, LatheGeometry, Matrix4, type Object3D, Vector2 } from 'three';
import { axialScale } from '../../../../backend/shipyard/Martian/battlecruiser-precursor/stations.mjs';
import { carbon, iron, Section, steel } from './interior/kiteSection';
import type { SteeringBank } from './steeringJets';
import { pavonis } from './vehicles';

// Pavonis and Acheron share the same drive shields and forward shoulder flats.
// Their shipyard meshes have no steering hardware. Seat a three-port saddle
// at each exit and batch all twelve saddles into a single flight mesh.
export function precursorJets(model: Object3D): SteeringBank[] {
  const banks: SteeringBank[] = [];
  const fittings = new Section();
  const radius = .84;
  const bell = new LatheGeometry([
    new Vector2(1.1, -.68), new Vector2(1, -.05), new Vector2(.94, 0),
    new Vector2(radius, 0), new Vector2(.68, -.46),
  ], 12);

  function bank(x: number, y: number, z: number, dx: number, dy: number, mix: SteeringBank['mix']) {
    // Local +Y is exhaust. The origin is on the outer lip of the centre bell.
    const mount = new Matrix4().makeRotationZ(Math.atan2(-dx, dy)).setPosition(x, y, z);
    fittings.add(iron, new BoxGeometry(3.8, 2.3, 8).translate(0, -1.83, 0).applyMatrix4(mount));
    fittings.add(carbon, new BoxGeometry(3.3, .16, 7.5).translate(0, -.65, 0).applyMatrix4(mount));
    const ports: SteeringBank['ports'] = [];
    for (const offset of [-2.45, 0, 2.45]) {
      fittings.add(steel, bell.clone().translate(0, 0, offset).applyMatrix4(mount));
      fittings.add(carbon, new CylinderGeometry(.72, .74, .2, 12).translate(0, -.52, offset).applyMatrix4(mount));
      ports.push([x, y, z + offset]);
    }
    banks.push({ ports, direction: [dx, dy], radius, mix });
  }

  const aft = 25.5 * axialScale;
  const fore = aft + pavonis.rcs.pitchArmM;
  for (const [x, y] of pavonis.nozzles) {
    // The shield flats are clocked at 45 degrees despite the 39 x 36 m
    // drive spacing. Project each drive centre onto the actual moment arm.
    const nx = Math.sign(x) * Math.SQRT1_2, ny = Math.sign(y) * Math.SQRT1_2;
    const roll = pavonis.rcs.rollArmM / (4 * (x * nx + y * ny));
    bank(33.8 * nx, 33.8 * ny, fore, nx, ny, [ny, -nx, 0]);
    for (const side of [-1, 1]) {
      const dx = -side * ny, dy = side * nx;
      // Two drives share each tangential direction aft, balancing the
      // single radial bank forward. All four drives contribute to roll.
      bank(x + 20.15 * dx, y + 20.15 * dy, aft, dx, dy, [-dy / 2, dx / 2, -side * roll]);
    }
  }

  const jets = fittings.build('Precursor steering jets');
  jets.rotation.x = -Math.PI / 2;
  model.add(jets);
  return banks;
}
