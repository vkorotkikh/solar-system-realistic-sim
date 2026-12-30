import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Crew } from '../../../../../src/frontend/features/flight/interior/crew.ts';
import { SuitPhysics } from '../../../../../src/frontend/features/flight/interior/suitPhysics.ts';
import { createSuitMotion } from '../../../../../src/frontend/features/flight/interior/wornGoliath.ts';
import { makeBay } from './bay.mjs';
import { changeStance } from './operator.mjs';
import { createDrill } from './drill.mjs';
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
const suit = createGoliath({field:true});
const actor = suit.root;
const frames = [];
// Record pose inputs, not meshes. The same frame plays forward, backwards
// or on a direct seek with the same planted feet and landing compression.
const motion = createSuitMotion({...suit, pose:pose => {
  frames.push({pose,position:actor.position.clone()});
}},true);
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
// A frontal light catches the inset lettering, glove seams and vest latches.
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
  key.target.position.set(0, actor.position.y, actor.position.z+1.1);
  key.position.y = actor.position.y - 1.5;
  key.position.z = actor.position.z + 4.25;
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
  [18,'Vest',[-.28,2.33,1.58,1.48],[.45,2.47,1.64,1.49]],
];
const filmLength = 21, spineStart = 18;
const lumbar = [1,2,3].map(i => actor.getObjectByName('Lumbar '+i));
function lumbarSpan() {
  return lumbar[0].position.distanceTo(lumbar[1].position)
    + lumbar[1].position.distanceTo(lumbar[2].position);
}
const restingSpan = lumbarSpan();
const ease = t => t*t*(3-2*t);
const landingStart = 8.5, recoilStart = 11.5, reloadStart = 13.5;
const rifleStart = 21, kneelStart = 24, studyEnd = 28;
const study = [
  [0,'Run',[-.78,7.68,1.29,1.08],[-1.42,7.71,.84,1.08]],
  // Cross the front quarter to separate the leading hand from the cannon.
  [1.8,'Jump',[-1.12,8.13,1.2,1.05],[-.41,7.63,.96,1.04]],
  [4.8,'Boost',[2.4,7.81,1.19,1.09],[3.88,8.71,.76,1]],
  // The rear quarter exposes the sliding lumbar plates through compression.
  [landingStart,'Landing',[2.93,7.52,1.14,1.08],[2.22,6.98,.93,1.02]],
  [recoilStart,'Recoil',[1.25,3.9,1.84,1.6],[.86,3.7,1.72,1.61]],
  // Look beneath the trigger arm so the hand leaves the well, reaches
  // the vest and brings the spare back into view in one continuous shot.
  [reloadStart,'Reload',[-1.34,3.75,1.02,1.58],[-.82,3.55,1.26,1.58]],
  // Stay on the middle pivot as the hip and shoulder frames move independently.
  [spineStart,'Spine',[3.19,1.36,.018,0],[3.52,1.25,-.08,0],lumbar[1]],
  [rifleStart,'Rifle',[-1.52,1.95,.09,.05],[-.94,1.92,.23,.06],actor.getObjectByName('MCRN rifle')],
  [kneelStart,'Kneel',[-1.32,6.84,.87,1.05],[-.73,6.22,.59,.92]],
];
for (const [start,label] of study) $('chapter').add(new Option(label,String(start)));
// Slow the braking burn and the rifle exercise at the cuts. The underlying
// simulation always advances at the range's fixed 120 Hz.
const hz = 120;
function simulationTime(t) {
  return Math.min(t,landingStart)
    + Math.max(0,Math.min(t,recoilStart)-landingStart)/4
    + Math.max(0,t-recoilStart)/2;
}
function recordStudy() {
  const crew = new Crew([],0,{ceiling:9.6});
  const gravity = new T.Vector3(0,0,-.38*9.80665);
  const field = () => gravity;
  const travel = new T.Vector3(), direction = new T.Vector3(0,-1,0);
  crew.position.set(0,5,crew.eyeHeight);
  crew.wear(new SuitPhysics(),field);
  const drill = createDrill();
  drill.select('rifle');
  const yaw = -Math.PI/2;
  motion.face(yaw);
  const rifleTick = simulationTime(recoilStart)*hz;
  const reloadTick = simulationTime(reloadStart)*hz;
  const downTick = simulationTime(kneelStart+.4)*hz, upTick = simulationTime(studyEnd-1)*hz;
  let kick = 0, crouch = 0;
  motion.update(crew,0,0,0,yaw,0);
  for (let tick=0;tick<simulationTime(studyEnd)*hz;tick++) {
    const t = tick/hz;
    if (t===2) crew.suit.requestJump();
    travel.set(0,t>=.2 && t<2 ? -1 : 0,t>=5 && t<6.4 ? 1 : 0);
    crew.step(1/hz,travel,field);
    if (tick>=rifleTick) {
      if (tick===reloadTick) drill.reload();
      const elapsed = (tick-rifleTick)/hz;
      const fire = elapsed>=.2 && elapsed<.63;
      const events = drill.step(1/hz,fire,crew.position,direction,crew.position);
      kick = events.some(e => e.type==='shot') ? 1 : kick*Math.exp(-15/hz);
    }
    const weapon = tick+1>=rifleTick ? drill.weapon : undefined;
    crouch = changeStance(crouch,tick>=downTick && tick<upTick,1/hz);
    motion.update(crew,0,(tick+1)/hz,1/hz,yaw,0,weapon,kick,drill.reloadProgress,
      drill.rifleSpares,drill.rifleSlot,crouch);
  }
}
function film(t) {
  const shots = studying ? study : marks;
  const i = shots.findLastIndex(mark => t >= mark[0]);
  const [from,name,a,b,anchor=actor] = shots[i];
  const s = (t-from)/((shots[i+1]?.[0] ?? duration)-from);
  const [angle,distance,height,center] = a.map((n,j)=>T.MathUtils.lerp(n,b[j],.55*s+.45*ease(s)));
  if (studying) {
    if (!frames.length) recordStudy();
    // Reuse the landing samples. Stop one tick before the switch to the rifle.
    const replay = from===spineStart;
    const sample = replay ? Math.min(recoilStart-4/hz,landingStart+t-spineStart) : t;
    const frame = Math.floor(simulationTime(sample)*hz);
    const {pose,position} = frames[frame];
    actor.position.copy(position);
    suit.pose(pose);
    $('chapter').value = String(from);
    const speed = frame ? (frames[frame-1].position.y-position.y)*hz : 0;
    $('reading').textContent = replay ? '¼ speed  ·  '+((lumbarSpan()-restingSpan)*1000).toFixed(1)+' mm travel'
      : name==='Run' ? '0.38 g  ·  '+speed.toFixed(2)+' m/s'
      : t<landingStart ? '0.38 g  ·  '+position.z.toFixed(2)+' m above deck'
      : t<recoilStart ? '¼ speed  ·  '+pose.verticalSpeed.toFixed(2)+' m/s vertical'
      : name==='Kneel' ? '½ speed  ·  '+(pose.crouch===1 ? 'Knee planted' : pose.crouch ? 'Weight transfer' : 'Standing')
      : '½ speed  ·  '+(pose.reload ? Math.round(pose.reload*100)+'% reloaded' : 'Rifle');
  } else inspection(t);
  occlusion.position.y = actor.position.y;
  occlusion.material.opacity = 1-T.MathUtils.smoothstep(actor.position.z,0,1.5);
  const boots = from===walkStart;
  browLight.intensity = name==='Visor' ? 2.65 : name==='Vest' || name==='Rifle' ? 1.7 : name==='Reload' ? 1.2 : name==='Jump' ? .8 : 0;
  const armed = studying && t>=recoilStart && t<spineStart;
  const pullback = Math.max(1,(name==='Rifle' ? 1.5 : armed ? 1.24 : boots ? 1.1 : name==='Visor' ? .78 : studying ? .72 : .64)/camera.aspect);
  const r = distance * pullback;
  anchor.getWorldPosition(orbit.target);
  if (name==='Rifle') orbit.target.y -= .085;
  if (armed) {
    orbit.target.y -= name==='Recoil' ? .17 : .31;
    // Fit the boots above the readout when a portrait display sees the whole suit.
    orbit.target.z -= .27*T.MathUtils.smoothstep(pullback,1.65,2.4);
  }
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
    const view = name==='Visor' ? 'wearer' : name==='Wrist gun' ? 'wrist' : name==='Missile pack' ? 'pack'
      : ['Spine','Vest','Rifle','Kneel','Reload'].includes(name) ? name.toLowerCase() : 'turnaround';
    $('markup').href = 'goliath-review.html#'+view;
  }
  $('time').textContent = '00:' + String(Math.floor(t)).padStart(2,'0');
  $('seek').value = String(t);
  shoot(r);
}

function inspection(t) {
  // Six cycles at 108 steps per minute. Advance the hips by the integral
  // of the stride ramp in cycle time so both starting and braking stay planted.
  const u = T.MathUtils.clamp((t-walkStart)*.9,0,6);
  const stride = .8*Math.min(1,2*u,2*(6-u));
  const elapsed = u<.5 ? u*u : u<=5.5 ? u-.25 : 5.5-(6-u)**2;
  actor.position.set(0,strideLength*.8*(2.75-elapsed),0);
  suit.pose({ time:t, stride, display:true, ready:1-stride/.8, gaitPhase:u*Math.PI*2, headYaw:.23*Math.sin(t*.74-.52),
    stepOffset:strideLength*stride*(1-stride/.8)/4,
    headPitch:.052*Math.sin(.91*t)-.035 });
}

// Inspection links pause at the same frame in the offline and live viewers.
function detailTime() {
  if (location.hash==='#spine') return spineStart;
  if (location.hash==='#rifle') return rifleStart;
  if (location.hash==='#kneel') return kneelStart+2;
  if (location.hash==='#reload') return reloadStart;
  if (location.hash==='#vest') return 19;
  if (location.hash==='#helmet') return 7;
  if (location.hash==='#pack') return 9.9;
  if (location.hash==='#wrist') return 4.15;
  return 0;
}
let time, previous, studying, playing, duration;
function selectFilm() {
  studying = ['#motion','#spine','#kneel','#rifle','#reload'].includes(location.hash);
  duration = studying ? studyEnd : filmLength;
  $('seek').max = String(duration);
  time = detailTime();
  $('chapter').hidden = $('reading').hidden = !studying;
  $('shot').hidden = studying;
  $('motion').setAttribute('aria-current',String(studying));
  $('inspection').setAttribute('aria-current',String(!studying));
  if (orbit.enabled) inspect(false);
  setPlayback(!time && !matchMedia('(prefers-reduced-motion: reduce)').matches);
}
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
  if (time>=duration) time = location.hash==='#spine' ? spineStart : 0;
  setPlayback(!playing);
}
function seek() {
  const cursor = Number($('seek').value);
  if (orbit.enabled) inspect(false);
  time = cursor;
  setPlayback(false);
  display();
}
$('seek').addEventListener('input',seek);
$('chapter').onchange = () => {
  $('seek').value = $('chapter').value;
  seek();
};
addEventListener('hashchange',()=>{ selectFilm(); display(); });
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
selectFilm();
resize();
renderer.setAnimationLoop(now=>{
  if (!playing || document.hidden) return;
  time = Math.min(duration,time+(now-(previous ?? now))/1000);
  previous = now;
  display();
  if (time>=duration) setPlayback(false);
});
