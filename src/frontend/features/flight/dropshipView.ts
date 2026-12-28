import { CylinderGeometry, Group, MathUtils, Mesh, Vector3, type Object3D } from 'three';
import { AU_M } from '../../../constants';
import { createPlumeMaterial } from './driveGlare';
import type { MarsFlight } from './marsFlight';
import { DROPSHIP_BERTH_Y_M, DROPSHIP_COM_Z_M, DROPSHIP_STATIONS } from './vehicles';

// The two recessed engine faces either side of the docking collar in dropshipHull.mjs.
// Keep their mouths on the GLB fittings, with exhaust along dropship −Z.
function departureJets() {
  const jets = new Group();
  jets.name = 'Departure jets';
  const plume = createPlumeMaterial();
  plume.uniforms.power.value = .94;
  const stream = new CylinderGeometry(.54, 1.5, 9, 20, 1, true)
    .translate(0, -4.5, 0).rotateX(Math.PI / 2);
  for (const x of [-5.97, 5.97]) {
    const jet = new Mesh(stream, plume);
    jet.position.set(x, 0, .44);
    jets.add(jet);
  }
  return jets;
}

/** Reparent the exported hull itself, accounting for the offset from seal to mass centre. */
export function rigDropships(root: Group, carrier: Object3D) {
  return DROPSHIP_STATIONS.map((_, index) => {
    const hull = carrier.getObjectByName('Dropship_' + (index + 1));
    if (!hull) return;
    const berth = hull.position.clone();
    const docked = hull.quaternion.clone();
    const dockedScale = hull.scale.clone(); // Cancels the carrier's drawing scale.
    const centre = new Vector3();
    let jets: Group | undefined;

    const update = (drop: MarsFlight['dropships'][number]) => {
      if (!drop) {
        if (hull.parent !== carrier) {
          carrier.add(hull);
          hull.position.copy(berth);
          hull.quaternion.copy(docked);
          hull.scale.copy(dockedScale);
          hull.visible = true;
          if (jets) jets.visible = false;
        }
        return;
      }
      if (!jets) {
        jets = departureJets();
        hull.add(jets);
      }
      if (hull.parent !== root) root.add(hull);
      hull.scale.setScalar(1 / AU_M);
      hull.quaternion.copy(drop.orientation);
      hull.position.set(0, 0, -DROPSHIP_COM_Z_M).applyQuaternion(drop.orientation)
        .add(drop.position).divideScalar(AU_M);
      centre.copy(root.position).addScaledVector(drop.position, 1 / AU_M);
      jets.visible = drop.powered;
    };
    return { hull, centre, update };
  });
}

// Stay to port to read all three numbered ribs. Aim at the docked bows to
// leave space for the first part of the descent above the flight strip.
export function dropshipShot(flight: MarsFlight, tracking: boolean, mars: Vector3,
  shipCentre: Vector3, aim: Vector3, direction: Vector3) {
  const drop = tracking && flight.dropships[flight.selectedDrop];
  if (drop) {
    aim.copy(mars).addScaledVector(drop.position, 1 / AU_M);
    // Start between the ribs. Come alongside to see the two egress jets,
    // then sweep toward the nose as the boat coasts away from the carrier.
    let travel = Infinity;
    if (flight.departingDrop === flight.selectedDrop) {
      direction.set(0, DROPSHIP_BERTH_Y_M, DROPSHIP_STATIONS[flight.selectedDrop])
        .sub(flight.properties.com).applyQuaternion(flight.attitude.orientation).add(flight.position);
      travel = direction.distanceTo(drop.position);
    }
    const side = MathUtils.smoothstep(travel, 0, 11);
    const nose = MathUtils.smoothstep(travel, 16, 38);
    direction.set(-1, .16 + .68 * side, .56 - .4 * side + .68 * nose).applyQuaternion(drop.orientation);
  } else {
    const q = flight.attitude.orientation;
    aim.set(0, DROPSHIP_BERTH_Y_M - DROPSHIP_COM_Z_M, DROPSHIP_STATIONS[1] - flight.vehicle.lengthM / 2)
      .applyQuaternion(q).divideScalar(AU_M).add(shipCentre);
    direction.set(-1, -.58, .24).applyQuaternion(q);
  }
  direction.normalize();
}
