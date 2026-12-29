// Marine inspection lane, +Z up. The reflector cards only appear in the
// image-based lighting, so the camera can travel through them freely.
import * as T from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box } from './kit.mjs';

function reflections(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float') &&
      !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const studio = new T.Scene();
  studio.background = new T.Color(0x1b1a19);
  // A diffused frontal card and strip lights pick out the rolled edges.
  // Keep some negative space between them for contrast in the faceplate.
  for (const [x,y,z,w,h,r,g,b,diffuse] of [
    [4,-3,2,3.8,6.4,7.6,7.1,6.7], [4.5,-2,.6,.12,5.1,4.5,4.4,4.3],
    [.5,-5,1,5.6,5.6,.73,.73,.74,true],
    [-4.2,-3,2,1.6,5.7,2.1,2.3,2.6], [0,-4,4,5.8,.28,6,6,6],
    [-4,3,1.2,2.6,6.4,1.8,4.8,10], [3,3,1.5,1.4,4.5,5.7,3.6,2.7],
    [0,1,5,4,3,2.2,2.2,2.3], [1,-4,-1.6,4,.07,2.1,.9,.4],
  ]) {
    const geometry = new T.PlaneGeometry(w,h,8,8);
    const levels = [];
    for (let i=0;i<geometry.attributes.uv.count;i++) {
      const u = geometry.attributes.uv.getX(i);
      const v = geometry.attributes.uv.getY(i);
      const gain = diffuse ? Math.exp(-13*((u-.5)**2+(v-.55)**2))
        : Math.sqrt(4*u*(1-u)) * (.18+.82*Math.sin(v*Math.PI*.8));
      levels.push(r*gain,g*gain,b*gain);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(levels,3));
    const strip = new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true}));
    strip.position.set(x,y,z);
    strip.up.set(0,0,1);
    strip.lookAt(0,0,0);
    studio.add(strip);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const map = pmrem.fromScene(studio,.025);
  pmrem.dispose();
  for (const mesh of studio.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  return map.texture;
}

// Faint pools of overhead light dissolve into a cooler haze at boot level.
// Bake the falloff into the distant wall to keep it independent of the
// bright, moving speculars on the subject and avoid another screen pass.
function cyclorama() {
  const geometry = new T.CylinderGeometry(10,10,12,128,48,true)
    .rotateX(Math.PI/2).translate(0,0,5.5);
  const p = geometry.attributes.position;
  const colors = [];
  const falloff = distance => Math.exp(-distance*distance);
  for (let i=0;i<p.count;i++) {
    const azimuth = Math.atan2(p.getX(i),p.getY(i));
    const z = p.getZ(i);
    const overhead = (.66+.34*Math.cos(4*azimuth-.52)) * falloff((z-3.8)/2.2);
    const haze = (.8+.2*Math.cos(4*azimuth)) * falloff((z-.69)/.95);
    const base = .015+.04*overhead;
    colors.push(base+.018*haze,base+.027*haze,base+.047*haze);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true, side:T.BackSide, fog:false,
  }));
}

function panel(points,depth,bevel) {
  const shape = new T.Shape(points.map(([u,v])=>new T.Vector2(u,v)));
  return new T.ExtrudeGeometry(shape,{depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
}

// The blurred floor still catches broad streaks from mag-boot traffic.
// Generate one reproducible sheet for both the paint and its specular wear.
function scuff(mesh) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#bbb';
  ctx.fillRect(0,0,256,1024);
  let seed = 13;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<10500;i++) {
    const x = random()*256, y = random()*1024;
    ctx.strokeStyle = random()<.6 ? '#fff3' : '#0002';
    ctx.lineWidth = .25+random()**3*4;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+(random()-.5)*12,y+random()*15);
    ctx.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 4;
  mesh.material.map = mesh.material.specularMap = map;
  const p = mesh.geometry.attributes.position;
  const uv = [];
  for (let i=0;i<p.count;i++) uv.push(.5+p.getX(i)/4.4,.5+p.getY(i)/20.8);
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
}

function deck(bay) {
  const coating = (color,specular=0x0e1013) =>
    new T.MeshPhongMaterial({color,specular,shininess:7});
  const plate = coating(0x454950,0x171a1d);
  const rim = coating(0x343436,0x232323);
  const voids = coating(0x121418,0x060606);
  const brass = coating(0x80563a,0x18120d);
  const studs = new T.MeshBasicMaterial({color:0xd0a17c});

  // Flush mag plates with cropped corners and fluted returns. Their top
  // surface is exactly z=0 to match the boot soles and the shadow catcher.
  const slab = panel([[-.68,-.585],[.68,-.585],[.84,-.425],[.84,.425],
    [.68,.585],[-.68,.585],[-.84,.425],[-.84,-.425]],.056,.009);
  box(bay,voids,0,0,-.15,22,22,.15);
  for (let i=-8;i<=8;i++) {
    const y = i*1.2;
    const tile = new T.Mesh(slab,plate);
    tile.position.set(0,y,-.065);
    bay.add(tile);
    for (const s of [-1,1]) {
      box(bay,rim,s*.894,y,-.032,.062,1.193,.061,.007);
      box(bay,rim,s*1.084,y,-.041,.062,1.193,.061,.007);
      box(bay,plate,s*1.63,y,-.054,1,1.188,.08,.009);
      box(bay,brass,s*1.168,y,-.014,.013,1.071,.002);
      for (let j=-4;j<=4;j++) {
        box(bay,plate,s*.994,y+j*.124,-.056,.157,.065,.041).rotation.z = s*.27;
      }
      for (const a of [-1,1]) {
        box(bay,voids,s*.675,y+a*.471,0,.057,.022,.001);
        box(bay,studs,s*.894,y+a*.494,-.001,.018,.09,.002);
      }
    }
  }
  return plate;
}

// Structural knees bend inward above each service recess. Light is
// shielded behind the flanges, visible in slivers from oblique angles.
function perimeter(bay) {
  const iron = new T.MeshBasicMaterial({color:0x27292b});
  const edge = new T.MeshBasicMaterial({color:0x303336});
  const louver = new T.MeshBasicMaterial({color:0x898c90});
  const pilot = new T.MeshBasicMaterial({color:0xc5987a});
  const frame = panel([[8.2,0],[8.2,.43],[8.87,1.27],[8.87,3.21],
    [7.28,4.8],[7.28,8.9],[9.51,8.9],[9.51,0]],.56,.03)
    .rotateX(Math.PI/2).rotateZ(Math.PI/2).translate(-.28,0,0);
  const rail = new T.LatheGeometry([
    new T.Vector2(10,.18), new T.Vector2(9.42,.18),
    new T.Vector2(9.38,.14), new T.Vector2(9.38,-.15),
  ],96).rotateX(Math.PI/2);
  bay.add(new T.Mesh(rail,iron));
  for (const angle of [-2.5,-1.57,-.68,.68,1.57,2.5]) {
    const rib = new T.Group();
    rib.rotation.z = angle;
    rib.add(new T.Mesh(frame,iron));
    box(rib,edge,0,8.89,2.23,.29,.14,1.96);
    box(rib,iron,0,8.79,2.23,.22,.15,1.94);
    box(rib,edge,0,8.046,3.99,.29,.1,2.18).rotation.x = Math.PI/4;
    box(rib,louver,0,7.99,3.97,.06,.04,1.36).rotation.x = Math.PI/4;
    box(rib,iron,0,8.5,.27,1.57,.63,.47,.06);
    box(rib,edge,0,8.18,.32,1.58,.05,.12);
    box(rib,pilot,0,8.14,.32,.47,.035,.026);
    bay.add(rib);
  }
}

export function makeBay(renderer,scene) {
  scene.environment = reflections(renderer);
  scene.environmentIntensity = .72;
  scene.background = new T.Color(0x111214);
  scene.fog = new T.FogExp2(0x2f3437,.046);
  const bay = new T.Group();
  const plate = deck(bay);
  perimeter(bay);
  batch(bay);
  scuff(bay.children.find(mesh=>mesh.material===plate));
  scene.add(bay,cyclorama());

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128,128,0,128,128,126);
  gradient.addColorStop(0,'#000a');
  gradient.addColorStop(.35,'#0005');
  gradient.addColorStop(1,'#0000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,256,256);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.47,1.07),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}));
  shadow.position.z = .002;
  scene.add(shadow);
  return shadow;
}
