// One shadow pass per scene. Coordinates and environment directions are Z up.
import * as T from 'three';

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
function cabin(color,x,y,z) {
  if (z<0) return color.setRGB(.055,.065,.08);
  const rail = Math.abs(x)/Math.max(.01,z);
  if (Math.abs(y)<.86 && (rail<.09 || Math.abs(rail-.86)<.11)) return color.setRGB(4.9,6.4,7.2);
  if (Math.abs(x)>.82 && Math.abs(y)<.09) return color.setRGB(2.4,1.12,.43);
  return color.setRGB(.12,.17,.21);
}

function panorama(earth) {
  const w=earth ? 512 : 256, h=w/2;
  const pixels = new Uint16Array(w*h*4);
  const sample = earth ? daylight() : cabin;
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

export function atmosphere(scene,plan) {
  const earth = plan.kind==='earth';
  const {deck} = plan;
  const previous = {
    background:scene.background, environment:scene.environment,
    environmentIntensity:scene.environmentIntensity, fog:scene.fog,
  };
  const lights = new T.Group();
  lights.name = earth ? 'Directorate daylight' : 'Deck luminaires';
  const map = panorama(earth);
  scene.environment = map;
  scene.environmentIntensity = earth ? .29 : .51;
  scene.background = earth ? map : new T.Color(0x10171f);
  scene.fog = new T.FogExp2(earth ? 0xb2c8db : 0x405775,earth ? .012 : .018);

  const sky = new T.HemisphereLight(0xdaebff,0xa48a7d,.86);
  sky.position.set(0,0,1);
  const rim = new T.DirectionalLight(earth ? 0xacd9ff : deck===2 ? 0x8be9e0 : 0x86c3ff,earth ? .86 : 1.63);
  rim.position.set(-6,-8,4);
  const key = new T.DirectionalLight(earth ? 0xffe6c6 : deck===3 ? 0xb0d6ff : 0xfff8ec,earth ? 5.2 : 1.94);
  key.target.position.set(0,earth ? -13 : -15,1.5);
  key.position.copy(earth ? sun : new T.Vector3(.37,.19,.91)).multiplyScalar(68).add(key.target.position);
  key.castShadow = true;
  const {shadow} = key;
  const width=earth ? 22 : 19, depth=earth ? 39 : 32;
  shadow.mapSize.set(1024,1536);
  Object.assign(shadow.camera,{left:-width,right:width,bottom:-depth,top:depth,near:1,far:110});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias = .016;
  shadow.bias = -.0001;
  shadow.radius = 1.75;
  lights.add(sky,key,key.target,rim);

  // Local pools keep bright machinery and counters legible between the strips.
  function lamp(tint,intensity,x,y,z,range) {
    const light = new T.PointLight(tint,intensity,range);
    light.position.set(x,y,z);
    lights.add(light);
  }
  if (earth) {
    lamp(0xffcb8c,42,0,-8,4.6,12);
    lamp(0x82caff,40,0,-40,4.3,14);
  } else if (deck===1) {
    lamp(0xff873c,17,1.5,9.3,3.2,5);
    lamp(0xffa657,35,3,1,3.8,10);
    lamp(0x86c8ff,50,-2,-5,4.5,15);
  } else if (deck===2) {
    lamp(0x90ffef,55,-10,-7,4.2,14);
    lamp(0xffbc83,35,3,1,3.8,12);
  } else {
    lamp(0x3dd9ff,50,0,-16,2.6,13);
    lamp(0xff974e,34,-4,-27,3.9,11);
  }
  scene.add(lights);

  const {fog,environmentIntensity} = scene;
  const {density} = fog, {intensity} = key;
  const outside = fog.color.clone(), inside = new T.Color(0x506784);
  const day = key.color.clone(), cool = new T.Color(0xe3edff);
  function update(eye) {
    if (!earth || !lights.parent || !Number.isFinite(eye?.y)) return;
    // A spatial transition also runs backwards when withdrawing through the gate.
    const indoor = T.MathUtils.smoothstep(-eye.y,-.5,6);
    fog.color.lerpColors(outside,inside,indoor);
    fog.density = T.MathUtils.lerp(density,.017,indoor);
    scene.environmentIntensity = T.MathUtils.lerp(environmentIntensity,.24,indoor);
    key.color.lerpColors(day,cool,indoor);
    key.intensity = T.MathUtils.lerp(intensity,2.05,indoor);
  }
  function dispose() {
    lights.removeFromParent();
    shadow.dispose();
    map.dispose();
    if (scene.environment===map) Object.assign(scene,previous);
  }
  return {update,dispose};
}
