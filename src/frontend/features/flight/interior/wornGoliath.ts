import {
  CanvasTexture, EquirectangularReflectionMapping, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SRGBColorSpace, Vector3, type WebGLRenderer,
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

/** Bind a rig in its rest pose, before moving it into a cabin or the range. */
export function createSuitMotion(rig: ReturnType<typeof createGoliath>, field=false) {
  const ankle = rig.root.getObjectByName('Left ankle')!;
  const radius = rig.root.worldToLocal(ankle.getWorldPosition(new Vector3())).x;
  let cycle = .25, stride = 0, heading = 0, travel = 0;
  let onDeck = false, air = 0, thrust = 0, brace = 0;
  let impactId: number | undefined, compression = 0, compressionRate = 0, rebound = 0;
  return {
    get landing() { return Math.min(1,compression)*(1-MathUtils.smoothstep(air,0,1)); },
    face(yaw:number) {
      heading = travel = yaw;
      cycle = .25;
      stride = 0;
      onDeck = false;
      air = thrust = brace = compression = compressionRate = rebound = 0;
      // The same cartridge can be taken to another deck after a landing.
      impactId = undefined;
    },
    update(crew:Crew, deckZ:number, time:number, dt:number, yaw:number, pitch:number,
      weapon?:GoliathWeapon, kick=0, reload=0, rifleSpares?:number, rifleSlot?:number, crouch=0, peek=0,
      sprint=crew.suit?.sprint ?? 0, slide=crew.suit?.slide ?? 0) {
      crouch = MathUtils.clamp(crouch,0,1);
      slide = Number.isFinite(slide) ? MathUtils.clamp(slide,0,1) : 0;
      const { position, velocity, grounded, suit, footroom } = crew;
      const speed = Math.hypot(velocity.x,velocity.y);
      // Use actual deck displacement, including the last fraction of a step
      // before a collision. Discard the gap across a station change or jump.
      const distance = grounded && onDeck && dt > 0
        ? Math.hypot(position.x-rig.root.position.x,position.y-rig.root.position.y) : 0;

      // Extend the legs over the final quarter second of descent. Use the
      // local walking surface so the boots also meet a raised gallery.
      const fall = Math.max(0,-velocity.z);
      const tuck = fall > .05 ? MathUtils.clamp((footroom-.035*fall)/(.09+.21*fall),0,1) : 1;
      air = grounded ? 0 : MathUtils.clamp(tuck,air-9*dt,air+6*dt);
      const airBlend = MathUtils.smoothstep(air,0,1);
      const boost = suit?.throttle ?? 0;
      thrust = MathUtils.damp(thrust,boost,14,dt);

      // Brace before the legs extend. A soft drift only needs a fraction
      // of the reach. Carry the last approach pose through first contact,
      // then let the arms yield over the 100 ms knee compression.
      if (!grounded || onDeck) {
        const approach = !grounded && fall > .1 ? 1-MathUtils.smoothstep(footroom/fall,.11,.43) : 0;
        const reach = approach*MathUtils.smoothstep(fall,.1,2.2);
        brace = MathUtils.damp(brace,reach,grounded ? 10 : 22,dt);
      }
      onDeck = grounded;

      // Exact critically damped spring. A single contact impulse peaks at
      // 100 ms, reaching full knee compression at 2.8 m/s. Crew may already
      // have zeroed velocity and taken several supported steps this frame.
      const omega = 10, decay = Math.exp(-omega*dt);
      const slope = compressionRate+omega*compression;
      // Follow the same spring with one more 100 ms lag. Integrating the
      // compression over this step peaks at 200 ms at 2/e of its amplitude.
      rebound = (rebound + omega*dt*(compression + .5*slope*dt))*decay;
      compression = (compression+slope*dt)*decay;
      compressionRate = (compressionRate-omega*slope*dt)*decay;
      if (suit && impactId !== undefined && impactId !== suit.impactId) {
        compressionRate += omega*Math.E*MathUtils.clamp((suit.impactSpeed-.1)/2.7,0,1);
      }
      impactId = suit?.impactId;
      const landing = Math.min(1,compression);

      const moving = speed > .05;
      if (moving) {
        const direction = Math.atan2(velocity.y,velocity.x);
        // Reversing direction swaps toe-off and strike on the same boot.
        if (Math.abs(angleDelta(direction,travel)) > .75*Math.PI) {
          cycle = (1.5-cycle)%1;
          travel += Math.PI;
        }
        // A collision can remove one velocity component in a single step.
        // Turn the stride around the supporting foot instead of snapping it.
        const turn = angleDelta(direction,travel);
        travel += stride ? MathUtils.clamp(turn,-8*dt,8*dt) : turn;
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

      // About 120 steps/min walking forward at 1.2 m/s. Shorten the step
      // for deliberate side and back steps. Never run in place in flight.
      const previous = stride;
      const pace = grounded ? Math.min(1,speed/GOLIATH.walkSpeed) : 0;
      const shorten = .24*Math.sin(travelAngle)**2 + .12*Math.max(0,-Math.cos(travelAngle));
      // Lengthen the free part of each running step to match deck speed
      // without cycling the legs faster than 2.2 full strides per second.
      const run = MathUtils.clamp(speed/GOLIATH.walkSpeed,1,1.65);
      const target = (1-(1-pace)**2.5)*(1-shorten*(1-MathUtils.smoothstep(pace,.5,1)))*(1-.34*crouch)*run*(1-slide);
      // Give the rear knee time to unload before the first low step.
      stride = MathUtils.clamp(target,stride-(3.8-2.6*crouch+8*slide)*dt,stride+(3.6-2.4*crouch)*dt);
      if (stride) {
        // Start a side step by lifting the boot on that side.
        if (!previous) cycle = Math.sin(travelAngle) > .25 ? .75 : .25;
        // A turning hip also advances the outside leg. Project that
        // arc onto the travel direction at the boot's rest radius.
        const track = cycle < .5 ? radius : -radius;
        const arc = track*(Math.sin(travelAngle)-Math.sin(travel-lastHeading));
        const advance = (distance+MathUtils.clamp(arc,-distance,distance))/strideLength;
        // Keep the planted boot fixed as the stride length changes.
        // Measure from midstance and bound the correction on braking.
        const resize = (previous-stride)*(cycle%.5 - .25);
        const adjust = stride < previous ? MathUtils.clamp(resize,-advance,advance) : resize;
        // A fast landing or slide can outrun a short first step.
        cycle = (cycle + Math.min(2.2*dt,(advance + adjust)/stride))%1;
      }
      const clearance = !grounded || stride || crouch || landing > .001 || brace > .001 || rebound > .001
        ? strideClearance(crew) : Infinity;

      // Ease back to neutral when looking at the suit from the front.
      // A clamped angle would snap between collar stops as yaw crosses π.
      const look = yaw-heading;
      const tracking = MathUtils.smoothstep(Math.cos(look),-.75,.1);
      rig.root.position.copy(position);
      rig.root.position.z += deckZ - crew.eyeHeight;
      rig.root.rotation.z = heading + Math.PI/2;
      rig.pose({time,gaitPhase:cycle*2*Math.PI,stride,clearance,ready:1-stride,travelAngle,weapon,kick,reload,
        airborne:!grounded,airBlend,boost,thrust,verticalSpeed:velocity.z,landing,brace,
        rebound:Math.min(1,rebound*Math.E/2),rifleSpares,rifleSlot,crouch,peek,sprint,slide,
        headYaw:Math.sin(look)*tracking,headPitch:pitch*tracking});
      return footroom;
    },
  };
}

export function wornGoliath(renderer: WebGLRenderer, field=false) {
  // Both worn suits carry the field kit. In Walk the rifle stays docked
  // and the operator turns with the stride, independent of the camera.
  const rig = createGoliath({field:true});
  const disposeFinish = finishArmor(rig.root);
  const reflections = cabinReflections(renderer);
  rig.root.traverse(part => {
    if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
    part.receiveShadow = true;
    part.material.envMap = reflections;
    part.material.envMapRotation.x = Math.PI/2; // +Z is up on the carrier.
    part.material.envMapIntensity = 3.2;
  });
  return wearRig(rig,field,() => {
    disposeFinish();
    reflections?.dispose();
  });
}

// Each Marine has their own pose and boot contacts. The fireteam can share
// a single set of finished meshes and dispose those with its donor rig.
export function wearRig(rig: ReturnType<typeof createGoliath>, field:boolean, cleanup=() => {}) {
  const shadow = contactShadow();
  const feet = ['Left ankle','Right ankle'].map(name => {
    const ankle = rig.root.getObjectByName(name)!;
    const contact = new Mesh(shadow.geometry, shadow.material.clone());
    const {z:ankleHeight} = ankle.getWorldPosition(contact.position);
    contact.scale.set(.32,.68,1);
    shadow.add(contact);
    return {ankle,ankleHeight,contact};
  });
  rig.root.add(shadow);
  const motion = createSuitMotion(rig,field);
  return {
    rig, shadow, wearRig,
    root: rig.root,
    face: motion.face,
    get landing() { return motion.landing; },
    update(...args: Parameters<typeof motion.update>) {
      const footroom = motion.update(...args);
      // Keep the contact patch on the deck as the suit lifts clear.
      shadow.position.z = .012-footroom;
      shadow.visible = footroom < 1.5;
      shadow.material.opacity = .43*(1-MathUtils.smoothstep(footroom,0,1.5));
      if (shadow.visible) for (const {ankle,ankleHeight,contact} of feet) {
        const sole = contact.position.set(0,-.035,-ankleHeight);
        rig.root.worldToLocal(ankle.localToWorld(sole));
        contact.material.opacity = Math.max(0,1 - 7*Math.max(0,sole.z+footroom));
        sole.z = 0;
      }
    },
    dispose() {
      rig.root.removeFromParent();
      cleanup();
      for (const {contact} of feet) contact.material.dispose();
      shadow.geometry.dispose();
      shadow.material.map?.dispose();
      shadow.material.dispose();
      rig.dispose();
    },
  };
}
