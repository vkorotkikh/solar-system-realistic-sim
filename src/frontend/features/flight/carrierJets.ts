import { aftJet, bevelAngle, bevelCentre, foreJet } from '../../../../backend/shipyard/Martian/assault-carrier/jetLayout.mjs';
import layout from '../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { hullScale } from '../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { angle, flankPoint } from '../../../../backend/shipyard/Martian/assault-carrier/section.mjs';
import type { SteeringBank } from './steeringJets';

export function carrierJets(): SteeringBank[] {
  const banks: SteeringBank[] = [];
  // Exhaust is attached alongside the scaled hull in the GLB scene.
  // Convert only lengths to metres. Directions and mixer ratios are unchanged.
  const port = (x: number, y: number, z: number): [number, number, number] =>
    [x * hullScale, y * hullScale, z * hullScale];

  // A unit of yaw needs a horizontal exhaust. Solve the two angled bow
  // banks together so their vertical components cancel, even on a turn.
  const spread = Math.sin(angle - bevelAngle);
  const faces = [
    { at: flankPoint(1, foreJet.upperT), slope: angle, yaw: -Math.sin(bevelAngle) / spread },
    { at: bevelCentre, slope: bevelAngle, yaw: Math.sin(angle) / spread },
  ];
  let yawOffset = 0;
  for (const { at: [x, y], slope, yaw } of faces) {
    const dx = Math.cos(slope), dy = Math.sin(slope);
    yawOffset += (x * dy - y * dx) * yaw;
    for (const side of [-1, 1]) {
      banks.push({
        ports: foreJet.stations.map(z => port(side * (x + foreJet.lip * dx), y + foreJet.lip * dy, z)),
        direction: [side * dx, dy],
        radius: foreJet.radius * hullScale,
        mix: [.5 / dy, -side * yaw, 0],
        splitAxes: true,
      });
    }
  }

  // Each transverse triple is centred on the drive axis. Bias the
  // dorsal/ventral pair to cancel the bow's roll moment during yaw.
  const lip = layout.driveCaseRadiusM + aftJet.lip;
  for (const [x, y] of layout.nozzles) {
    const r = Math.hypot(x, y);
    for (const sign of [-1, 1]) {
      const dx = -sign * y / r, dy = sign * x / r;
      banks.push({
        ports: aftJet.offsets.map(offset => port(
          x + offset * x / r + dx * lip, y + offset * y / r + dy * lip, aftJet.station,
        )),
        direction: [dx, dy],
        radius: aftJet.radius * hullScale,
        mix: [-.5 * dy, .5 * dx * (1 - y / r * yawOffset / r), -.5 * sign],
      });
    }
  }
  return banks;
}
