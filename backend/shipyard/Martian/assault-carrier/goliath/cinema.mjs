import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeBay } from './bay.mjs';
import { finishArmor } from './finish.mjs';
import { armorPass } from './contact.mjs';
import { createGoliath, strideLength } from './rig.mjs';

const $ = id => document.getElementById(id);
const station = '?flight=scirocco&aboard=walk&deck=13&station=goliath';
const base = location.protocol === 'file:' ? 'http://127.0.0.1:5173/'
  : location.pathname.includes('/shipyard/scirocco/') ? '../../' : '/';
$('wear').href = base + station;

const renderer = new T.WebGLRenderer({ canvas:$('film'), antialias:true });
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene();
const occlusion = makeBay(renderer,scene);
const suit = createGoliath();
const actor = suit.root;
finishArmor(actor);
actor.traverse(child => {
  if (child.isMesh && !child.material.isShaderMaterial) {
    child.castShadow = true;
    child.receiveShadow = true;
  }
});
scene.add(actor);

function spot(color,power,x,y,z) {
  const light = new T.DirectionalLight(color,power);
  light.position.set(x,y,z);
  scene.add(light);
  return light;
}

const key = spot(0xfff4e7,2.25,5,-1.5,4.25);
scene.add(key.target);
key.castShadow = true;
key.shadow.mapSize.set(1536,1536);
Object.assign(key.shadow.camera,{left:-1.65,right:1.65,top:1.65,bottom:-1.65,near:.1,far:12});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias = .002;
key.shadow.bias = -.00015;
key.shadow.radius = 3;
spot(0x8acdff,2.8,-1.3,4,1.4);
spot(0xffddd2,2.55,4.6,4,2.1);
// A high frontal light catches the inset lettering during the visor close-up.
const browLight = spot(0xf1ebff,0,-.95,-4,6);
const fill = new T.HemisphereLight(0xd1e5ff,0x705449,.3);
fill.position.set(0,0,5);
scene.add(fill);

const camera = new T.PerspectiveCamera(22,1,.026,50);
const renderSuit = armorPass(renderer,camera);
camera.up.set(0,0,1);
const orbit = new OrbitControls(camera,renderer.domElement);
orbit.enablePan = false;
orbit.minDistance = 1.1;
orbit.maxDistance = 12;
orbit.minPolarAngle = 1.12;
orbit.maxPolarAngle = 2.25;
orbit.enabled = false;

// Focus on the armor. A second camera layer keeps the bulkheads just out
// of focus without softening the visor, plate seams or helmet markings.
const room = new T.WebGLRenderTarget(1,1,{
  type:renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true,
});
const backdrop = new T.Color(0x0b121b);
const glass = new T.ShaderMaterial({
  uniforms: { room:{value:room.texture}, blur:{value:1} },
  vertexShader:`varying vec2 coord;
    void main(){ coord=uv; gl_Position=vec4(position.xy,1.,1.); }`,
  fragmentShader:`varying vec2 coord;
    uniform sampler2D room;
    uniform float blur;
    void main() {
      vec2 xy = coord-.5;
      float vignette = 1.-1.15*dot(xy,xy);
      vec3 rgb = textureLod(room,coord,blur).rgb;
      gl_FragColor = vec4(rgb*.60*vignette,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  depthWrite:false,
});
const background = new T.Mesh(new T.PlaneGeometry(2,2),glass);
background.frustumCulled = false;
background.renderOrder = -1;
scene.add(background);
const roomParts = scene.children.filter(m => m!==actor && m!==background && !m.isLight);
const floorShadow = new T.Mesh(new T.PlaneGeometry(9,16),
  new T.ShadowMaterial({opacity:.4,depthWrite:false}));
floorShadow.receiveShadow = true;
scene.add(floorShadow);
function shoot(distance) {
  key.target.position.set(0, actor.position.y, 1.1);
  key.position.y = actor.position.y - 1.5;
  // Keep foreground walls behind the near plane when orbiting in a narrow
  // viewport. The suit and the contacts on the floor are entirely in frame.
  camera.near = Math.max(.1,distance-4.8);
  camera.updateProjectionMatrix();
  glass.uniforms.blur.value = Math.max(0,Math.log2(room.height/540)) + 2.4 - 1.3*T.MathUtils.smoothstep(distance,2.6,3.6);
  for (const piece of roomParts) piece.visible = true;
  background.visible = false;
  actor.visible = floorShadow.visible = false;
  scene.background = backdrop;
  renderer.setRenderTarget(room);
  renderer.render(scene,camera);
  renderer.setRenderTarget(null);
  for (const piece of roomParts) piece.visible = false;
  background.visible = true;
  actor.visible = floorShadow.visible = true;
  renderSuit(scene);
}

// Azimuth, dolly radius, lens and target heights relative to each anchor.
// The inserts follow the hardware through the suit's breathing motion.
const walkStart = 10.5;
const marks = [
  [0, 'Armor check', [-.72,7.24,1.03,1.08],[-.34,7.08,1.13,1.08]],
  [2.7,'Wrist gun', [-1.68,1.44,.085,.145],[-2.22,1.04,-.56,.08],actor.getObjectByName('Wrist muzzle')],
  [4.5,'Visor', [.75,1.8,2.09,2.02],[-.36,1.33,1.96,2.06]],
  [7.5,'Missile pack', [2.35,1.56,.42,-.16],[3.22,1.99,-.24,-.27],actor.getObjectByName('Missile muzzle')],
  [walkStart,'Magnetic boots', [-1.52,3.7,.25,.49],[-1.06,3.9,.39,.51]],
  [13,'Stride test', [-1.4,7.55,.85,1.04],[-.25,7.31,1.13,1.06]],
];
const duration = 18;
const ease = t => t*t*(3-2*t);
function film(t) {
  const i = marks.findLastIndex(mark => t >= mark[0]);
  const [from,name,a,b,anchor=actor] = marks[i];
  const s = (t-from)/((marks[i+1]?.[0] ?? duration)-from);
  const [angle,distance,height,center] = a.map((n,j)=>T.MathUtils.lerp(n,b[j],.55*s+.45*ease(s)));
  // Six cycles at 108 steps per minute. Advance the hips by the integral
  // of the stride ramp in cycle time so both starting and braking stay planted.
  const u = T.MathUtils.clamp((t-walkStart)*.9,0,6);
  const stride = .8*Math.min(1,2*u,2*(6-u));
  const elapsed = u<.5 ? u*u : u<=5.5 ? u-.25 : 5.5-(6-u)**2;
  actor.position.y = strideLength*.8*(2.75-elapsed);
  suit.pose({ time:t, stride, display:true, ready:1-stride/.8, gaitPhase:u*Math.PI*2, headYaw:.23*Math.sin(t*.74-.52),
    stepOffset:strideLength*stride*(1-stride/.8)/4,
    headPitch:.052*Math.sin(.91*t)-.035 });
  occlusion.position.y = actor.position.y;
  // Pull back for the heel-to-toe span on narrow screens. Tilt up with
  // that move to hold the deck line near the lower edge of the frame.
  const boots = from===walkStart;
  browLight.intensity = name==='Visor' ? 2.65 : 0;
  const pullback = Math.max(1,(boots ? 1.1 : name==='Visor' ? .78 : .64)/camera.aspect);
  const r = distance * pullback;
  anchor.getWorldPosition(orbit.target);
  // Start close to the launch port, then track across to the center of the
  // back so the chamber, the opposite shoulder and the lower jets stay in view.
  if (name==='Missile pack') orbit.target.x = T.MathUtils.lerp(orbit.target.x,actor.position.x,.36+.64*ease(s));
  if (name==='Wrist gun') orbit.target.y += .045;
  if (boots) orbit.target.y -= .1; // Leave room ahead of the leading toe.
  camera.position.set(r*Math.sin(angle),-r*Math.cos(angle),height).add(orbit.target);
  orbit.target.z += boots ? Math.min(1.08,center*pullback) : center;
  camera.lookAt(orbit.target);
  if ($('shot').textContent !== name) {
    $('shot').textContent = name;
    const view = name==='Visor' ? 'helmet' : name==='Wrist gun' ? 'wrist' : name==='Missile pack' ? 'pack' : 'turnaround';
    $('markup').href = 'goliath-review.html#'+view;
  }
  $('time').textContent = '00:' + String(Math.floor(t)).padStart(2,'0');
  $('seek').value = String(t);
  shoot(r);
}

// Inspection links pause at the same frame in the offline and live viewers.
function detailTime() {
  if (location.hash==='#helmet') return 7;
  if (location.hash==='#pack') return 9.9;
  if (location.hash==='#wrist') return 4.15;
  return 0;
}
let time = detailTime(), previous;
let playing = !time && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function setPlayback(active) {
  playing = active;
  previous = undefined;
  $('play').textContent = active ? 'Pause' : time>=duration ? 'Replay' : 'Play';
}
function display() {
  if (orbit.enabled) shoot(orbit.getDistance());
  else film(time);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(3840*2160/(w*h))));
  renderer.setSize(w,h,false);
  room.setSize(renderer.domElement.width,renderer.domElement.height);
  camera.aspect = w/h;
  camera.updateProjectionMatrix();
  display();
}
function inspect(enabled) {
  orbit.enabled = enabled;
  $('inspect').setAttribute('aria-pressed',String(enabled));
  $('inspect').textContent = enabled ? 'Return to film' : 'Orbit';
  if (enabled) {
    setPlayback(false);
    $('shot').textContent = 'Drag to orbit';
    // Keep the current shot's focus so a paused close-up can be orbited.
    orbit.update();
  }
  display();
}
function toggle() {
  if (orbit.enabled) inspect(false);
  if (time>=duration) time = 0;
  setPlayback(!playing);
}
function seek() {
  const cursor = Number($('seek').value);
  if (orbit.enabled) inspect(false);
  time = cursor;
  setPlayback(false);
  display();
}
$('seek').max = String(duration);
$('seek').addEventListener('input',seek);
addEventListener('hashchange',()=>{
  $('seek').value = String(detailTime());
  seek();
});
$('inspect').onclick = () => inspect(!orbit.enabled);
$('play').onclick = toggle;
orbit.addEventListener('change',()=>{ if (orbit.enabled) display(); });
addEventListener('keydown',e=>{
  if (e.code==='Space' && e.target===document.body) {
    e.preventDefault();
    toggle();
  }
  if (e.code==='Escape' && orbit.enabled) inspect(false);
});
addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{ previous = undefined; });
resize();
setPlayback(playing);
renderer.setAnimationLoop(now=>{
  if (!playing || document.hidden) return;
  time = Math.min(duration,time+(now-(previous ?? now))/1000);
  previous = now;
  display();
  if (time>=duration) setPlayback(false);
});
