import * as T from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createGoliath } from './rig.mjs';
import { finishArmor } from './finish.mjs';
import { studio } from './turntable.mjs';

const size = 2048;

function compose(suit,kind,aspect) {
  const camera = new T.PerspectiveCamera(kind==='helmet' || kind==='thrusters' ? 12 : 22,aspect,.15,4);
  camera.up.set(0,0,1);
  const target = new T.Vector3(0,-.235,1.666);
  if (kind==='helmet') {
    target.set(0,-.1,2.045);
    camera.position.set(.105,-2.16,.12);
  } else if (kind==='thrusters') {
    // Look up at the manifold to expose the downward-canted boost nozzle.
    suit.root.rotation.z = Math.PI;
    target.set(0,-.21,1.521);
    camera.position.set(0,-1.04,-.54);
  } else if (kind==='wrist') {
    // Frame the actual aiming pose from slightly below the muzzle.
    suit.pose({weapon:'wrist',headPitch:-.68});
    suit.root.rotation.z = Math.PI/2-.88;
    const arm = suit.root.getObjectByName('Right elbow');
    arm.traverse(part => part.layers.set(1));
    arm.getWorldPosition(target);
    const tip = suit.root.getObjectByName('Wrist muzzle').getWorldPosition(new T.Vector3());
    target.lerp(tip,.64).add(new T.Vector3(.015,0,.038));
    camera.position.set(0,-1.38,-.34);
  } else {
    suit.root.rotation.z = Math.PI-.028;
    target.z = 1.724;
    camera.position.set(0,-1.89,-.16);
  }
  camera.position.add(target);
  camera.lookAt(target);
  return {camera,target};
}

function portraitStudio(renderer,scene) {
  // Graduated softboxes. The visor sees a tall front diffuser, two thin
  // strips behind the temples, and the flag below the camera.
  const cards = new T.Scene();
  cards.background = new T.Color(0x15151a);
  function panel(x,y,z,w,h,r,g,b,stops) {
    const geometry = new T.PlaneGeometry(w,h,1,stops.length-1);
    const gradient = stops.flatMap(t => [t,t,t,t,t,t]);
    geometry.setAttribute('color',new T.Float32BufferAttribute(gradient,3));
    const material = new T.MeshBasicMaterial({color:new T.Color(r,g,b),vertexColors:true});
    const card = new T.Mesh(geometry,material);
    card.position.set(x,y,z);
    card.up.set(0,0,1);
    card.lookAt(0,0,0);
    cards.add(card);
    return card;
  }
  panel(.63,-4,-.48,3.18,5.46,4.9,5.2,6.2,[.03,.08,.24,.87,1,.7,.24,.08,.04]);
  panel(.26,-2,-1,.34,1.64,1.03,.88,.77,[1,.12,.58]).rotateZ(-.26);
  panel(.16,-1.7,-.17,.58,.45,1.12,.85,.76,[.56,.12,.05]).rotateZ(.67);
  panel(-4,1.52,-.84,.43,1.76,25,24,20,[.006,.94,.84,.02,0,.18,.66,1,.34]);
  panel(4,.82,-1.552,.96,.41,31,33,39,[.02,1,.43]);
  panel(0,0,4,5,4,3,2.8,2.7,[1,.7]);
  panel(0,4,2,2.8,3,2.65,2.5,2.84,[.65,1,.06]);
  panel(-3,-3,3,3,2,1,.95,1,[.3,.9,.5]);
  for (const s of [-1,1]) {
    panel(s*5,.8,-1,5,4,.85,.81,.74,[.5,.09,.23,1]);
    panel(s*2,-3,-2,1.65,2,.74,.77,.83,[.05,.17,.86,1]);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const map = pmrem.fromScene(cards);
  pmrem.dispose();
  for (const card of cards.children) {
    card.geometry.dispose();
    card.material.dispose();
  }
  scene.environment = map.texture;
  scene.add(new T.AmbientLight(0xede8ff,.66));
  for (const [x,y,z,color,power] of [
    [-.6,-1.25,5,0xfff5f0,3.8],
    [-2.32,5,-.36,0xffefe5,2.25],
    [1.9,5,-.38,0xe8ebff,2.35],
  ]) {
    const light = new T.DirectionalLight(color,power);
    light.position.set(x,y,z);
    light.castShadow = true;
    light.shadow.camera.up.set(0,0,1);
    light.shadow.radius = 3;
    scene.add(light,light.target);
  }
  return map;
}

function lightDetail(scene,target,kind) {
  // Concentrate the studio shadows on the millimetre-wide panel gaps.
  const lights = scene.children.filter(light => light.isDirectionalLight);
  for (const {position,target:aim,shadow} of lights) {
    position.sub(aim.position).add(target);
    aim.position.copy(target);
    shadow.mapSize.set(size,size);
    Object.assign(shadow.camera,{left:-.54,right:.54,top:.54,bottom:-.54,near:3,far:9});
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = .00062;
    shadow.bias = -.00003;
  }
  if (kind==='helmet') return lights;
  const wrist = kind==='wrist';
  if (!wrist) {
    // Rake the light over the missile nose and catch the silver warning strip.
    scene.environmentRotation.set(-.27,.16,0);
    const [key,,rim] = lights;
    key.position.set(-1,-5,6);
    rim.color.set(0xeedfff);
    rim.intensity = 2.8;
  }
  const bounce = new T.DirectionalLight(0xc8dcff,wrist ? 1.55 : .6);
  bounce.target.position.copy(target);
  bounce.position.copy(target).add(new T.Vector3(-.3,-2,wrist ? .73 : -1.1));
  if (kind==='thrusters') {
    // Catch the underside of the boost collar and its six locking dogs.
    scene.environmentIntensity = 1.15;
    bounce.intensity = 2.4;
    bounce.position.set(0,-1.2,-1.3);
  }
  scene.add(bounce,bounce.target);
  lights.push(bounce);
  if (wrist) for (const light of lights) light.layers.enable(1);
  return lights;
}

export function drawDetail(kind) {
  const wrist = kind==='wrist', helmet = kind==='helmet';
  const height = kind==='thrusters' ? 1320 : size;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const cove = ctx.createRadialGradient(size*.46,size*.36,0,size*.46,size*.36,size*.82);
  cove.addColorStop(0,helmet ? '#070708' : '#303134');
  cove.addColorStop(1,helmet ? '#000000' : '#111114');
  ctx.fillStyle = cove;
  ctx.fillRect(0,0,size,height);

  const renderer = new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setSize(size,height,false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const environment = helmet ? portraitStudio(renderer,scene) : studio(renderer,scene);
  const suit = createGoliath({field:wrist});
  const clearFinish = finishArmor(suit.root);
  suit.root.traverse(part => {
    if (part.isMesh && !part.material.isShaderMaterial) {
      part.castShadow = !part.material.transparent;
      part.receiveShadow = true;
    }
  });
  scene.add(suit.root);
  const {camera,target} = compose(suit,kind,size/height);
  const lights = lightDetail(scene,target,kind);
  const occlusion = new GTAOPass(scene,camera,size,height,undefined,
    {radius:.029,thickness:.06,distanceExponent:1.65,samples:40},
    {radius:8,depthPhi:.015});
  occlusion.output = GTAOPass.OUTPUT.Denoise;
  occlusion.pdMaterial.uniforms.tNoise.value = occlusion.gtaoNoiseTexture;
  occlusion.renderToScreen = true;
  try {
    // Render the distant torso behind the raised arm on its own focal plane.
    if (wrist) {
      renderer.render(scene,camera);
      ctx.filter = 'blur(8px) brightness(.57)';
      ctx.drawImage(renderer.domElement,0,0);
      ctx.filter = 'none';
      camera.layers.set(1);
    }
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,0,0);
    occlusion.render(renderer);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = .72;
    ctx.drawImage(renderer.domElement,0,0);
    ctx.restore();
    if (helmet) {
      // Let the shoulders fall off below the chin.
      const shade = ctx.createRadialGradient(size/2,size*.35,size*.46,size/2,size*.35,size*.82);
      shade.addColorStop(0,'#0000');
      shade.addColorStop(1,'#0009');
      ctx.fillStyle = shade;
      ctx.fillRect(0,0,size,size);
    }
    if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost in '+kind);
    return canvas;
  } finally {
    occlusion.dispose();
    for (const light of lights) light.dispose();
    clearFinish();
    suit.dispose();
    environment.dispose();
    renderer.dispose();
  }
}
