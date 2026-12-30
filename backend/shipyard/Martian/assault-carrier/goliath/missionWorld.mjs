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
import { trainerRoom } from './trainerRoom.mjs';
import { trainerGantry } from './trainerGantry.mjs';
import { atmosphere } from './atmosphere.mjs';

// Only the occupied deck stays resident. Releasing the scenery must not also
// release the camera, rig or weapon optics that travel with the operator.
export function missionWorld(scene,plan) {
  const root = new Group();
  root.name = plan.title;
  scene.add(root);
  let fixtures, passengers, closeDoor, sealTime = 0, cabinTime = 0;
  if (!plan.trainer) bulkheads(root,plan);
  if (plan.kind==='earth') {
    city(root,plan);
    embassy(root,plan);
    fixtures = earthRooms(root,plan);
  } else if (plan.trainer) {
    fixtures = trainerRoom(root,plan);
    if (plan.airlock) {
      passengers = pod(root,{...plan,exit:null});
      closeDoor = trainerGantry(root,plan);
      fixtures.push([0,16],[0,20],[0,24]);
    }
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
    get phase() {
      if (plan.airlock && !plan.gate.open) {
        if (plan.airlock.open) return 'Board Mosquito 01';
        if (!plan.gate.opening) return 'Sealing aft hatch';
        if (hatch.boarding.arrival<0) return 'Engaging clamps';
        if (hatch.phase==='Arming charges') return 'Breach simulation';
      }
      return landing?.phase ?? hatch.phase;
    },
    get shake() { return landing?.shake ?? hatch.shake; },
    get contact() { return landing?.contact ?? hatch.contact; },
    get bang() { return hatch.bang; },
    get boarding() { return hatch.boarding; },
    get cabinTime() { return cabinTime; },
    get unseal() { return hatch.unseal; },
    update(eye,dt,reduced=false) {
      landing?.update(dt);
      // The decommissioned pod has no approach burn. Interlock its collar
      // with the aft hatch and start the troop release clock only on seal.
      let cabinStep = dt;
      if (closeDoor && !plan.gate.opening && !plan.gate.open) {
        const duration = .8;
        const remaining = duration-sealTime;
        cabinStep = 0;
        if (!plan.airlock.open && Number.isFinite(dt) && dt>0) {
          sealTime = Math.min(duration,sealTime+dt);
          if (sealTime>=duration) {
            plan.gate.opening = true;
            cabinStep = Math.max(0,dt-remaining);
          }
        }
        closeDoor(sealTime/duration);
      }
      const clear = hatch.update(cabinStep,reduced);
      if (passengers) {
        if (Number.isFinite(cabinStep) && cabinStep>0) cabinTime += cabinStep;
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
