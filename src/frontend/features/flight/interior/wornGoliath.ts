import {
  CanvasTexture, EquirectangularReflectionMapping, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, type WebGLRenderer,
} from 'three';
import { finishArmor } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/finish.mjs';
import { createGoliath, strideLength } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
import { GOLIATH } from './suitPhysics';
import type { Crew } from './crew';

// Aisle lights seen in the curved faceplate and plates. Three prefilters
// this panorama once for all the different surface roughnesses on the suit.
function cabinReflections(renderer: WebGLRenderer) {
  // The filtered map needs a renderable half-float texture.
  if (!renderer.extensions.has('EXT_color_buffer_float') &&
      !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const lining = ctx.createLinearGradient(0,0,0,256);
  lining.addColorStop(0,'#22282e');
  lining.addColorStop(.52,'#06080b');
  lining.addColorStop(1,'#131820');
  ctx.fillStyle = lining;
  ctx.fillRect(0,0,512,256);
  // Paired overhead strips, service lights on the rack uprights
  // and a warm reflection from the equipment across the aisle.
  for (const x of [128,384]) {
    ctx.fillStyle = '#d8edff';
    ctx.fillRect(x-77,56,154,8);
    ctx.fillRect(x-61,71,122,3);
    for (const offset of [-44,36]) {
      ctx.fillStyle = '#a9d6ff';
      ctx.fillRect(x+offset,95,8,34);
      ctx.fillRect(x+offset,139,8,23);
    }
    ctx.fillStyle = '#cde8ff';
    ctx.fillRect(x+96,68,8,80);
    ctx.fillStyle = '#ffcfa8';
    ctx.fillRect(x-108,78,12,62);
  }
  const map = new CanvasTexture(canvas, EquirectangularReflectionMapping);
  map.colorSpace = SRGBColorSpace;
  return map;
}

// The deck's static shadow pass is cached. Give the moving boots their
// own soft contact shadow without rebaking all the cabin lights per step.
function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32,32,2,32,32,32);
  gradient.addColorStop(0,'#000000cc');
  gradient.addColorStop(1,'#00000000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,64,64);
  const shadow = new Mesh(new PlaneGeometry(1.36,1.08),
    new MeshBasicMaterial({ map:new CanvasTexture(canvas), transparent:true, depthWrite:false }));
  shadow.position.z = .012;
  return shadow;
}

// The carrier uses the modeled bulkheads as well as furniture in the
// crew's collision list. Measure to the nearest face or corner so the
// rig can tuck its limbs in a narrow aisle without changing crew motion.
function strideClearance(crew: Crew) {
  const { position, obstacles } = crew;
  const sole = position.z - crew.eyeHeight, crown = position.z + GOLIATH.headClearance;
  let nearestSq = Infinity;
  for (const o of obstacles) {
    if ((o.maxZ ?? Infinity) <= sole+1e-9 || (o.minZ ?? 0) >= crown) continue;
    const dx = position.x - o.x, dy = position.y - o.y;
    const x = Math.max(0,Math.abs(dx*o.c + dy*o.s) - o.hx);
    const y = Math.max(0,Math.abs(dy*o.c - dx*o.s) - o.hy);
    nearestSq = Math.min(nearestSq,x*x + y*y);
  }
  return Math.sqrt(nearestSq);
}

export function wornGoliath(renderer: WebGLRenderer) {
  const rig = createGoliath();
  const disposeFinish = finishArmor(rig.root);
  const reflections = cabinReflections(renderer);
  rig.root.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    part.receiveShadow = true;
    part.material.envMap = reflections;
    part.material.envMapRotation.x = Math.PI/2; // +Z is up on the carrier.
    part.material.envMapIntensity = 3.2;
  });
  const shadow = contactShadow();
  const feet = ['Left ankle','Right ankle'].map(name => {
    const ankle = rig.root.getObjectByName(name)!;
    const contact = new Mesh(shadow.geometry, shadow.material.clone());
    const ankleHeight = ankle.getWorldPosition(contact.position).z;
    contact.scale.set(.32,.68,1);
    shadow.add(contact);
    return {ankle,ankleHeight,contact};
  });
  shadow.material.opacity = .43;
  rig.root.add(shadow);
  let gaitPhase = 0, heading = 0;
  return {
    root: rig.root,
    face(yaw:number) { heading = yaw; },
    update(crew:Crew, deckZ:number, time:number, dt:number, yaw:number, pitch:number) {
      const { position, velocity, grounded } = crew;
      const speed = Math.hypot(velocity.x,velocity.y);
      const stride = grounded ? Math.min(1,Math.sqrt(speed / GOLIATH.walkSpeed)) : 0;
      const clearance = stride ? strideClearance(crew) : Infinity;
      if (stride) gaitPhase += dt * speed * 2*Math.PI / (stride * strideLength);
      // Turn into the direction of travel. At rest the camera can orbit
      // the suit and the helmet follows the view within the collar stops.
      if (speed > .05) {
        const turn = Math.atan2(velocity.y,velocity.x) - heading;
        heading += Math.atan2(Math.sin(turn),Math.cos(turn)) * (1 - Math.exp(-12*dt));
      }
      // Ease back to neutral when looking at the suit from the front.
      // A clamped angle would snap between collar stops as yaw crosses π.
      const look = yaw-heading;
      const tracking = MathUtils.smoothstep(Math.cos(look),-.75,.1);
      rig.root.position.copy(position);
      rig.root.position.z += deckZ - crew.eyeHeight;
      rig.root.rotation.z = heading + Math.PI/2;
      shadow.visible = grounded;
      rig.pose({time,gaitPhase,stride,clearance,ready:1-stride,airborne:!grounded,boost:crew.suit?.boosting,
        headYaw:Math.sin(look)*tracking,headPitch:pitch*tracking});
      if (grounded) for (const {ankle,ankleHeight,contact} of feet) {
        const sole = contact.position.set(0,-.035,-ankleHeight);
        rig.root.worldToLocal(ankle.localToWorld(sole));
        contact.material.opacity = Math.max(0,1 - 7*Math.max(0,sole.z));
        sole.z = 0;
      }
    },
    dispose() {
      rig.root.removeFromParent();
      disposeFinish();
      reflections?.dispose();
      for (const {contact} of feet) contact.material.dispose();
      shadow.geometry.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      rig.dispose();
    },
  };
}
