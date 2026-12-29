// One shadow pass per scene. Coordinates and environment directions are Z up.
import * as T from 'three';
import { contactShadows } from './contactShadows.mjs';
import { stripLighting } from './stripLighting.mjs';

const sun = new T.Vector3(23,21,32).normalize();

// Bake the cloud layer into the sky and reflections once at startup.
function cloudLayer() {
  let seed = 721;
  const grid = Float32Array.from({length:4096},()=>(seed=seed*16807%2147483647)/2147483647);
  const cell = (x,y)=>grid[(x&63)+64*(y&63)];
  const {lerp,smoothstep} = T.MathUtils;
  return (x,y)=>{
    let sum=0, weight=.58;
    for (let i=0;i<5;i++) {
      const a=Math.floor(x), b=Math.floor(y);
      const u=smoothstep(x-a,0,1), v=smoothstep(y-b,0,1);
      sum+=weight*lerp(lerp(cell(a,b),cell(a+1,b),u),lerp(cell(a,b+1),cell(a+1,b+1),u),v);
      x*=2.17;
      y*=2.17;
      weight*=.5;
    }
    return smoothstep(sum,.38,.82);
  };
}

function daylight() {
  const clouds = cloudLayer();
  const blue = new T.Color(.09,.32,.76);
  const haze = new T.Color(1.24,1.5,1.62);
  const cloud = new T.Color(1.85,1.97,2.1);
  return (color,x,y,z)=>{
    if (z<0) return color.setRGB(.16,.16,.17);
    const scale=2.8/(z+.15);
    const sunward = Math.max(0,x*sun.x+y*sun.y+z*sun.z);
    color.copy(blue).lerp(haze,(1-z)**3)
      .lerp(cloud,clouds(x*scale,y*scale)*T.MathUtils.smoothstep(z,0,.45));
    const shine = .72*sunward**8 + 3*sunward**170 + 40*sunward**5000;
    color.r+=shine;
    color.g+=.86*shine;
    color.b+=.64*shine;
  };
}

// Trace a small bay of light strips into the brushed metal, goggles and sights.
// Prefiltered by Three once for all roughness levels on the deck.
function cabin(deck) {
  const beam = new T.Color([0,0xffefd7,0xeaffff,0xd7edff][deck]);
  const marker = new T.Color([0,0xffa248,0x5fffe6,0x63c4ff][deck]);
  return (color,x,y,z)=>{
    // Reflected ceiling, pressure liner and guide rail. Use a finite bay
    // so strips end at the wall instead of wrapping onto the floor.
    const scale = 3/Math.max(.01,z);
    const u = Math.abs(x)*scale, v = Math.abs(y)*scale;
    if (z>0 && u<5 && v<8) {
      const rib = Math.abs(v-4.8);
      const rail = Math.abs(u-2);
      if (rib>.24 && rail<(deck===2 ? .4 : .23)) return color.copy(beam).multiplyScalar(11);
      if (rib<.18 || rail<.62) return color.setRGB(.06,.076,.09);
      return color.setRGB(.22,.26,.32);
    }
    const side = Math.abs(x)>.78;
    if (side && Math.abs(z-.18)<.04) return color.copy(marker).multiplyScalar(4);
    if (side && Math.abs(y)<.08) return color.copy(beam).multiplyScalar(1.7);
    return z>-.28 ? color.setRGB(.09,.115,.14) : color.setRGB(.045,.055,.07);
  };
}

function panorama(earth,deck) {
  const w = earth ? 512 : 256, h=w/2;
  const pixels = new Uint16Array(w*h*4);
  const sample = earth ? daylight() : cabin(deck);
  const color = new T.Color();
  const {toHalfFloat} = T.DataUtils;
  for (let j=0;j<h;j++) {
    // Three's equirectangular projection uses Y for latitude.
    const latitude = Math.PI*((j+.5)/h-.5);
    const y = Math.sin(latitude), radius = Math.cos(latitude);
    for (let i=0;i<w;i++) {
      const angle = 2*Math.PI*((i+.5)/w-.5);
      sample(color,radius*Math.cos(angle),y,radius*Math.sin(angle));
      const k=4*(j*w+i);
      pixels[k] = toHalfFloat(color.r);
      pixels[k+1] = toHalfFloat(color.g);
      pixels[k+2] = toHalfFloat(color.b);
      pixels[k+3] = toHalfFloat(1);
    }
  }
  const map = new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Fit the entire playable volume in light space, including the new pad.
// Keeping the projection fixed avoids shimmer as the camera moves.
function castShadows(key,plan) {
  const earth = plan.kind==='earth';
  const {minX,maxX,minY,maxY,ceiling} = plan.bounds;
  key.target.position.set((maxX+minX)/2,(maxY+minY)/2,ceiling/2);
  key.position.copy(earth ? sun : new T.Vector3(.47,.33,.92)).multiplyScalar(80).add(key.target.position);
  key.castShadow = true;
  const {shadow} = key;
  const camera = shadow.camera;
  camera.position.copy(key.position);
  camera.lookAt(key.target.position);
  camera.updateMatrixWorld();
  const volume = new T.Box3(new T.Vector3(minX,minY,0),new T.Vector3(maxX,maxY,ceiling));
  volume.applyMatrix4(camera.matrixWorldInverse).expandByScalar(1);
  camera.left = volume.min.x;
  camera.right = volume.max.x;
  camera.bottom = volume.min.y;
  camera.top = volume.max.y;
  camera.near = 1;
  camera.far = -volume.min.z;
  camera.updateProjectionMatrix();
  shadow.mapSize.set(1024,earth ? 2048 : 1536);
  shadow.normalBias = .014;
  shadow.bias = -.00006;
  shadow.radius = earth ? 1.25 : 1.6;
}

export function atmosphere(scene,plan,fixtures) {
  const earth = plan.kind==='earth';
  const {deck} = plan;
  const previous = {
    background:scene.background, environment:scene.environment,
    environmentIntensity:scene.environmentIntensity, fog:scene.fog,
  };
  const lights = new T.Group();
  lights.name = earth ? 'Directorate daylight' : 'Deck luminaires';
  const map = panorama(earth,deck);
  scene.environment = map;
  scene.environmentIntensity = earth ? .31 : .47;
  scene.background = earth ? map : new T.Color(0x10171f);
  scene.fog = new T.FogExp2(earth ? 0xb2c8db : 0x405775,earth ? .012 : .016);

  const sky = new T.HemisphereLight(0xdaebff,0xa48a7d,earth ? .71 : .66);
  sky.position.set(0,0,1);
  const rim = new T.DirectionalLight(earth ? 0xacd9ff : deck===2 ? 0x8be9e0 : 0x86c3ff,earth ? .73 : 1.28);
  rim.position.set(-6,-8,4);
  const key = new T.DirectionalLight(earth ? 0xffe6c6 : deck===3 ? 0xcde1ff : 0xfff8ec,earth ? 5.3 : 2.1);
  castShadows(key,plan);
  lights.add(sky,key,key.target,rim);
  const strips = stripLighting(plan,fixtures);
  if (strips) lights.add(strips,strips.target);

  // Keep the number of local sources constant through a blast. The pod's
  // work lamp briefly doubles as the reflected light from the hull opening.
  function lamp(tint,intensity,x,y,z,range) {
    const light = new T.PointLight(tint,intensity,range);
    light.position.set(x,y,z);
    lights.add(light);
    return light;
  }
  let collar, warning;
  if (earth) {
    lamp(0xffcb8c,19,0,-8,3.3,10);
  } else if (deck===1) {
    collar = lamp(0xffc79b,16,.5,10.45,3.22,6);
    warning = lamp(0xff4021,0,-1.65,5.45,2.98,8);
  } else if (deck===2) {
    lamp(0x90ffef,27,-10,-7,3.6,11);
  } else {
    lamp(0x3dd9ff,39,0,-16,2.6,11);
  }
  const contacts = contactShadows(lights,plan.starts.length);
  scene.add(lights);

  const {fog,environmentIntensity} = scene;
  const {density} = fog, {intensity} = key;
  const outside = fog.color.clone(), inside = new T.Color(0x506784);
  const day = key.color.clone(), cool = new T.Color(0xe3edff);
  function update(eye,_dt,flash=0,boarding) {
    if (!lights.parent) return;
    if (collar) {
      const pulse = Number.isFinite(flash) ? T.MathUtils.clamp(flash,0,1) : 0;
      // A steady emergency wash over the damaged passage, independent
      // of the short reflected flash on the cabin side of the seal.
      warning.intensity = boarding?.blast>=0 ? 24+52*pulse : 0;
      collar.intensity = 16+39*pulse;
      collar.position.set(.5*(1-pulse),10.45-1.5*pulse,3.22-.6*pulse);
    }
    if (!earth || !Number.isFinite(eye?.y)) return;
    // A spatial transition also runs backwards when withdrawing through the gate.
    const indoor = T.MathUtils.smoothstep(-eye.y,-1,4);
    fog.color.lerpColors(outside,inside,indoor);
    fog.density = T.MathUtils.lerp(density,.017,indoor);
    scene.environmentIntensity = T.MathUtils.lerp(environmentIntensity,.17,indoor);
    key.color.lerpColors(day,cool,indoor);
    key.intensity = T.MathUtils.lerp(intensity,1.72,indoor);
  }
  function dispose() {
    lights.removeFromParent();
    contacts.dispose();
    key.shadow.dispose();
    strips?.map.dispose();
    map.dispose();
    if (scene.environment===map) Object.assign(scene,previous);
  }
  return {update,contacts:contacts.update,dispose};
}
