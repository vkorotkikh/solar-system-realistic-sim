import { Group } from 'three';
import { descent } from './descent.mjs';
import { city } from './city.mjs';
import { embassy } from './embassy.mjs';
import { earthRooms } from './earthRooms.mjs';
import { vessel } from './vessel.mjs';
import { pod } from './pod.mjs';
import { compartments } from './compartments.mjs';
import { bulkheads } from './bulkheads.mjs';
import { breach } from './breach.mjs';
import { atmosphere } from './atmosphere.mjs';

// Only the occupied deck stays resident. Releasing the scenery must not also
// release the camera, rig or weapon optics that travel with the operator.
export function missionWorld(scene,plan) {
  const root = new Group();
  root.name = plan.title;
  scene.add(root);
  let fixtures, passengers, cabinTime = 0;
  bulkheads(root,plan);
  if (plan.kind==='earth') {
    city(root,plan);
    embassy(root,plan);
    fixtures = earthRooms(root,plan);
  } else {
    fixtures = vessel(root,plan);
    passengers = pod(root,plan);
    compartments(root,plan);
  }
  const lighting = atmosphere(scene,plan,fixtures);
  const landing = plan.kind==='earth' ? descent(root,plan) : null;
  const hatch = breach(root,plan);
  return {
    contacts:lighting.contacts,
    moveHatch:landing?.hatch,
    floor(x,y) { return landing?.floor(x,y) ?? 0; },
    get ready() { return landing ? landing.ready : !plan.gate || plan.gate.open; },
    get phase() { return landing?.phase ?? hatch.phase; },
    get shake() { return landing?.shake ?? hatch.shake; },
    get contact() { return landing?.contact ?? hatch.contact; },
    get bang() { return hatch.bang; },
    get boarding() { return hatch.boarding; },
    get cabinTime() { return cabinTime; },
    get unseal() { return hatch.unseal; },
    update(eye,dt,reduced=false) {
      landing?.update(dt);
      const clear = hatch.update(dt,reduced);
      if (passengers) {
        if (Number.isFinite(dt) && dt>0) cabinTime += dt;
        passengers(hatch.boarding,reduced,cabinTime);
      }
      lighting.update(eye,dt,hatch.flash,hatch.boarding);
      return clear;
    },
    dispose() {
      root.removeFromParent();
      const resources = new Set();
      root.traverse(node => {
        if (node.isInstancedMesh) resources.add(node);
        if (node.geometry) resources.add(node.geometry);
        for (const material of [].concat(node.material ?? [])) {
          resources.add(material);
          for (const value of Object.values(material)) {
            if (value?.isTexture) resources.add(value);
          }
        }
      });
      for (const item of resources) item.dispose();
      lighting.dispose();
    },
  };
}
