import {
  CanvasTexture, EquirectangularReflectionMapping, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, type WebGLRenderer,
} from 'three';
import { finishArmor } from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/finish.mjs';
import {
  createGoliath, type GoliathWeapon, strideLength,
} from '../../../../../backend/shipyard/Martian/assault-carrier/goliath/rig.mjs';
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

function angleDelta(to:number, from:number) {
  return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}

export function wornGoliath(renderer: WebGLRenderer, field=false) {
  const rig = createGoliath({field});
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
    const {x:track,z:ankleHeight} = ankle.getWorldPosition(contact.position);
    contact.scale.set(.32,.68,1);
    shadow.add(contact);
    return {ankle,track,ankleHeight,contact};
  });
  shadow.material.opacity = .43;
  rig.root.add(shadow);
  let cycle = .25, stride = 0, heading = 0, travel = 0;
  let onDeck = false, air = 0;
  return {
    root: rig.root,
    face(yaw:number) {
      heading = travel = yaw;
      cycle = .25;
      stride = 0;
      onDeck = false;
      air = 0;
    },
    update(crew:Crew, deckZ:number, time:number, dt:number, yaw:number, pitch:number,
      weapon?:GoliathWeapon, kick=0) {
      const { position, velocity, grounded } = crew;
      const speed = Math.hypot(velocity.x,velocity.y);
      // Use actual deck displacement, including the last fraction of a step
      // before a collision. Discard the gap across a station change or jump.
      const distance = grounded && onDeck && dt > 0
        ? Math.hypot(position.x-rig.root.position.x,position.y-rig.root.position.y) : 0;
      onDeck = grounded;

      // Unweight the boots gradually. When descending, start extending
      // before touchdown, allowing extra room for a faster approach.
      const height = Math.max(0,position.z-crew.eyeHeight);
      const fallSpeed = -velocity.z;
      const tuck = fallSpeed > .1 ? Math.min(1,height/(.08+.16*fallSpeed)) : 1;
      air = MathUtils.clamp(grounded ? 0 : tuck,air-8*dt,air+6*dt);
      const airBlend = MathUtils.smoothstep(air,0,1);

      const moving = speed > .05;
      if (moving) {
        const direction = Math.atan2(velocity.y,velocity.x);
        // Reversing direction swaps toe-off and strike on the same boot.
        if (Math.abs(angleDelta(direction,travel)) > .75*Math.PI) cycle = (1.5-cycle)%1;
        travel = direction;
      }
      // The range faces the sights even when strafing or backing up.
      // On board, turn into the motion at a bounded rate and allow the
      // camera to orbit independently at rest.
      const lastHeading = heading;
      if (field) heading = yaw;
      else if (moving) {
        const turn = MathUtils.damp(0,angleDelta(travel,heading),10,dt);
        heading += MathUtils.clamp(turn,-5*dt,5*dt);
      }
      const travelAngle = angleDelta(travel,heading);

      // At walking pace (~1.2 m/s), aim for 120 steps a minute.
      // The suit takes longer steps before breaking into a jog.
      const previous = stride;
      const pace = Math.min(1,speed/GOLIATH.walkSpeed);
      stride = MathUtils.clamp(1-(1-pace)**2.5, stride-2.4*dt, stride+3*dt);
      if (stride) {
        // Start a side step by lifting the boot on that side.
        if (!previous) cycle = Math.sin(travelAngle) > .25 ? .75 : .25;
        // A turning hip also advances the outside leg. Project that
        // arc onto the travel direction at the boot's rest radius.
        const {track} = feet[cycle < .5 ? 0 : 1];
        const arc = track*(Math.sin(travelAngle)-Math.sin(travel-lastHeading));
        const advance = (distance+MathUtils.clamp(arc,-distance,distance))/strideLength;
        // Keep the planted boot fixed as the stride length changes.
        // Measure from midstance and bound the correction on braking.
        const resize = (previous-stride)*(cycle%.5 - .25);
        const adjust = stride < previous ? MathUtils.clamp(resize,-advance,advance) : resize;
        cycle = (cycle + (advance + adjust)/stride)%1;
      }
      const clearance = stride && airBlend < 1 ? strideClearance(crew) : Infinity;

      // Ease back to neutral when looking at the suit from the front.
      // A clamped angle would snap between collar stops as yaw crosses π.
      const look = yaw-heading;
      const tracking = MathUtils.smoothstep(Math.cos(look),-.75,.1);
      rig.root.position.copy(position);
      rig.root.position.z += deckZ - crew.eyeHeight;
      rig.root.rotation.z = heading + Math.PI/2;
      shadow.visible = grounded;
      rig.pose({time,gaitPhase:cycle*2*Math.PI,stride,clearance,ready:1-stride,travelAngle,weapon,kick,
        airborne:!grounded,airBlend,boost:crew.suit?.boosting,headYaw:Math.sin(look)*tracking,headPitch:pitch*tracking});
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
