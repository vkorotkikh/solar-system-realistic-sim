import * as T from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createGoliath } from './rig.mjs';
import { finishArmor } from './finish.mjs';

// Orthographic projection on a 1920 × 1280 layout. Keep the boot soles and
// crowns registered across all four elevations, including both profiles.
const width = 1920, height = 1280, scale = 2, strip = 520;
const floor = 1217, suitHeight = 2.24, pixelsPerMetre = (floor-50)/suitHeight;
const centerZ = suitHeight/2;
const origins = [337,780,1216,1654];

export function studio(renderer,scene) {
  // Diffusion panels shape the specular bands in the metal and smoked glass.
  const cards = new T.Scene();
  cards.background = new T.Color(0x303037);
  const mask = document.createElement('canvas');
  mask.width = mask.height = 128;
  const ctx = mask.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,18,64,64,64);
  glow.addColorStop(0,'white');
  glow.addColorStop(.63,'#fffa');
  glow.addColorStop(1,'#fff0');
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  const diffuser = new T.CanvasTexture(mask);
  const softbox = new T.Mesh(new T.PlaneGeometry(3.6,1.22),
    new T.MeshBasicMaterial({map:diffuser,transparent:true,color:new T.Color(2.07,1.98,1.8)}));
  softbox.position.set(0,-1,.21);
  softbox.up.set(0,0,1);
  softbox.lookAt(0,0,0);
  cards.add(softbox);
  for (const [x,y,z,w,h,r,g,b] of [
    [ 3,-3, 3,    2.6,2.9,   2,1.7,1.6],
    [-4,-1.5, 1,  .5,5.8,    .9,1.2,1.45],
    [ 0,0, 4,     3,2,       2.2,2.3,2.5],
    [-3,2,1.2,    1,6,       1.4,2.6,4.2],
    [ 3,2,.9,     1,6,       4,3.1,2.5],
    [ 0,-3,-2,    5,1.8,     .8,.72,.65],
  ]) {
    const panel = new T.Mesh(new T.PlaneGeometry(w,h),
      new T.MeshBasicMaterial({color:new T.Color(r,g,b)}));
    panel.position.set(x,y,z);
    panel.up.set(0,0,1);
    panel.lookAt(0,0,0);
    cards.add(panel);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const map = pmrem.fromScene(cards,.045);
  pmrem.dispose();
  diffuser.dispose();
  for (const panel of cards.children) {
    panel.geometry.dispose();
    panel.material.dispose();
  }
  scene.environment = map.texture;
  scene.environmentIntensity = .85;

  for (const [x,y,z,color,power] of [
    [3,-4,4.2,0xffedda,1.95],
    [-4,4,1.8,0x99c5ff,2.1],
    [4,3,.6,0xffd9b6,1.5],
  ]) {
    const light = new T.DirectionalLight(color,power);
    light.target.position.z = centerZ;
    light.position.set(x,y,z+centerZ);
    light.castShadow = true;
    light.shadow.mapSize.set(1024,2048);
    light.shadow.camera.up.set(0,0,1);
    Object.assign(light.shadow.camera,{left:-.66,right:.66,top:1.32,bottom:-1.32,near:3,far:9});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.normalBias = .0018;
    light.shadow.bias = -.00008;
    light.shadow.radius = 3;
    scene.add(light,light.target);
  }
  return map;
}

function backdrop(ctx) {
  const cove = ctx.createRadialGradient(975,520,110,975,520,1230);
  cove.addColorStop(0,'#303031');
  cove.addColorStop(.67,'#282829');
  cove.addColorStop(1,'#1b1b1c');
  ctx.fillStyle = cove;
  ctx.fillRect(0,0,width,height);

  // The level orthographic camera sees the ground plane edge-on. Place the
  // soft contact shadows directly under the projected stance and each sole.
  function shade(x,w,h,alpha) {
    ctx.save();
    ctx.translate(x,floor);
    ctx.scale(w,h);
    const shadow = ctx.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'rgba(0,0,0,'+alpha+')');
    shadow.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  for (const [view,x] of origins.entries()) {
    shade(x,225,25,.58);
    if (view % 2) {
      shade(x+(view===1 ? -13 : 13),151,7,.94);
    } else {
      for (const side of [-1,1]) shade(x+side*105,69,7,.96);
    }
  }
}

export function draw() {
  const canvas = document.createElement('canvas');
  canvas.width = width*scale;
  canvas.height = height*scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale,scale);
  backdrop(ctx);

  const renderer = new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setSize(strip*scale,height*scale,false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  const environment = studio(renderer,scene);
  const suit = createGoliath({detail:'hero'});
  const clearFinish = finishArmor(suit.root);
  suit.root.traverse(part => {
    if (part.isMesh && !part.material.isShaderMaterial) {
      part.castShadow = part.receiveShadow = true;
    }
  });
  scene.add(suit.root);
  // Work one strip at a time to keep the depth and occlusion buffers small.
  const halfWidth = strip/(2*pixelsPerMetre);
  const camera = new T.OrthographicCamera(-halfWidth,halfWidth,
    floor/pixelsPerMetre-centerZ,(floor-height)/pixelsPerMetre-centerZ,18,22);
  camera.up.set(0,0,1);
  camera.position.set(0,-20,centerZ);
  camera.lookAt(0,0,centerZ);
  const occlusion = new GTAOPass(scene,camera,strip*scale,height*scale,undefined,
    {radius:.06,thickness:.12,distanceExponent:1.65,samples:40},
    {radius:3*scale,depthPhi:.04});
  occlusion.output = GTAOPass.OUTPUT.Denoise;
  // Reuse GTAO's fixed sampling pattern for repeatable Poisson denoising.
  occlusion.pdMaterial.uniforms.tNoise.value = occlusion.gtaoNoiseTexture;
  occlusion.renderToScreen = true;
  for (const [view,x] of origins.entries()) {
    suit.root.rotation.z = -view*Math.PI/2;
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,x-strip/2,0,strip,height);
    occlusion.render(renderer);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = .72;
    ctx.drawImage(renderer.domElement,x-strip/2,0,strip,height);
    ctx.restore();
    if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost in view ' + view);
  }
  occlusion.dispose();
  clearFinish();
  suit.dispose();
  environment.dispose();
  renderer.dispose();
  return canvas;
}
