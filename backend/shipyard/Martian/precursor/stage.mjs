import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { daylight, sunDirection, horizonColor } from './daylight.mjs';
import { prepareForGLB } from './kit.mjs';
import { shot, chapterAt } from './sequence.mjs';
import { assemble } from './assembly.mjs';
import { terrain, contactMap } from './terrain.mjs';

export function makeStage(canvas, onSelect) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room,.035).texture;
  room.dispose();
  pmrem.dispose();
  const camera = new T.PerspectiveCamera(36,1,.03,730);
  const controls = new OrbitControls(camera,canvas);
  controls.enableDamping=true;
  controls.dampingFactor=.14;
  controls.screenSpacePanning=true;
  const sun = new T.DirectionalLight();
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.00008;
  const sky = new T.HemisphereLight();
  const bounce = new T.DirectionalLight(0xffb47e);
  bounce.position.set(1,1,-2);
  const landscape = terrain();
  const shadow = new T.ShadowMaterial({color:0x000004,opacity:.48,transparent:true});
  const plane = new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shadow);
  plane.receiveShadow=true;
  const grid = new T.GridHelper(12,60,0x667784,0x445465);
  grid.material.transparent=true;
  grid.material.opacity=.15;
  grid.material.depthWrite=false;
  const studio = new T.Group();
  studio.add(plane,grid);
  const contacts = new T.Group();
  const contactTexture = contactMap();
  const aoMaterial = new T.MeshBasicMaterial({map:contactTexture,transparent:true,opacity:.46,depthWrite:false});
  const quad = new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  scene.add(sun,sun.target,sky,bounce,landscape,studio,contacts);
  const dust = new T.Fog(horizonColor,18,184);
  const bounds = new T.Box3(), center=new T.Vector3(), size=new T.Vector3();
  const ray = new T.Raycaster();
  let reel, chapter=-1, playhead=0;
  let grounded=false, detailMode=false;
  let system, entry, alternate, anchor, moving, frame=0, dirty=false, wireMode=false;
  const markers = new Map();
  const ratio=()=>canvas.clientWidth/canvas.clientHeight;

  function draw(time) {
    frame=0;
    if (reel) return;
    controls.update();
    if (moving && !document.hidden) {
      moving.userData.update(time*.001);
      renderer.shadowMap.needsUpdate=true;
      request();
    }
    if (!dirty) return;
    dirty=false;
    studio.visible=grounded && camera.position.y>0;
    contacts.visible=landscape.visible || studio.visible;
    renderer.render(scene,camera);
    for (const [button,world] of markers) {
      const p=world.clone().project(camera);
      button.hidden=p.z>1 || p.z<0 || Math.abs(p.x)>.89 || p.y>.725 || p.y<-.48;
      button.style.left=50*(1+p.x)+'%';
      button.style.top=50*(1-p.y)+'%';
    }
  }

  function request() {
    dirty=true;
    if (!frame) frame=requestAnimationFrame(draw);
  }
  controls.addEventListener('change',request);
  document.addEventListener('visibilitychange',request);
  function home(detail=false) {
    detailMode=detail;
    controls.reset();
    camera.aspect=ratio();
    const narrow=camera.aspect<1 || canvas.clientWidth<=690;
    const radius = Math.max(size.x,size.y,size.z);
    if (entry.layout) {
      controls.target.fromArray(entry.aim);
      camera.position.fromArray(entry.eye);
      if (!entry.terrain && camera.aspect<1.82) camera.position.sub(controls.target)
        .multiplyScalar(Math.min(4,1.82/camera.aspect)).add(controls.target);
      camera.near=.055;camera.far=710;
      controls.minDistance=entry.terrain?.14:1.25;
      controls.maxDistance=Math.max(54,camera.position.distanceTo(controls.target)*1.25);
      controls.maxPolarAngle=Math.PI*(entry.terrain?.499:.483);
      controls.enablePan=false;
    } else {
      // Fit projected corners rather than a sphere so long ships can fill a wide viewport.
      const dir=new T.Vector3(...(entry.angle??[.68,.37,1])).normalize();
      const right = new T.Vector3().crossVectors(camera.up,dir).normalize();
      const up = new T.Vector3().crossVectors(dir,right);
      let distance=0;
      const tan=Math.tan(camera.fov*Math.PI/360);
      for (const part of system.children) {
        part.traverse(m=>{
          if (!m.isMesh) return;
          const p=m.geometry.attributes.position, v=new T.Vector3();
          for (let i=0;i<p.count;i++) {
            v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center);
            const w=Math.abs(v.dot(right))/(camera.aspect*(narrow ? .85:.76));
            const h=Math.abs(v.dot(up))/(narrow ? .49:.62);
            distance=Math.max(distance,v.dot(dir)+Math.max(w,h)/tan);
          }
        });
      }
      controls.target.copy(center);
      if (detail) {
        controls.target.set(0,34.6,4);
        dir.set(5,5.6,18).normalize();
        distance=narrow ? 34 : 21;
      }
      controls.target.addScaledVector(up,tan*distance*(narrow?-.155:-.105));
      camera.position.copy(controls.target).addScaledVector(dir,distance);
      controls.minDistance=radius*.027;
      controls.maxDistance=distance*3;
      controls.maxPolarAngle=Math.PI;
      controls.enablePan=true;
      camera.near=radius*.0008;
      camera.far=Math.max(distance*6,30);
    }
    camera.updateProjectionMatrix();
    controls.update();
    request();
  }

  function discard() {
    if (!system) return;
    scene.remove(system);
    system.traverse(m=>{
      if (m.isSprite) {
        m.material.map?.dispose();
        m.material.dispose();
      } else m.geometry?.dispose();
    });
    system=null;
    markers.clear();
    contacts.clear();
  }

  function seek(seconds) {
    playhead=seconds;
    const index=chapterAt(seconds);
    if (index!==chapter) {
      discard();
      controls.enabled=false;
      moving=null;
      studio.visible=contacts.visible=false;
      landscape.visible=true;
      reel=shot(index);
      system=reel.root;
      scene.add(system);
      chapter=index;
    }
    camera.aspect=ratio();
    camera.updateProjectionMatrix();
    reel.update(seconds,camera);
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
    return reel;
  }

  function load(next, state=false) {
    discard();
    reel=null;
    chapter=-1;
    controls.enabled=true;
    entry=next;
    alternate=state;
    system=assemble(entry,alternate);
    scene.add(system);
    moving = entry.id==='flyer' && state ? system.children[0] : null;
    const outdoor=!!entry.layout;
    landscape.visible=outdoor;
    const space = ['thermal','electric','orbiter'].includes(entry.id);
    grounded=!outdoor && !space;
    if (outdoor) daylight({sun,sky,bounce,scene,renderer,fog:dust});
    else {
      scene.fog=null;
      scene.environmentIntensity=.58;
      renderer.toneMappingExposure=1.02;
      sky.color.setHex(0xdfeaff);
      sky.groundColor.setHex(0x716957);
      sky.intensity=.54;
      sun.color.setHex(0xfff0de);
      sun.intensity=2.86;
      bounce.intensity=2.42;
      bounce.color.setHex(0xbddaff);
    }
    bounds.setFromObject(system,true);
    bounds.getSize(size);
    bounds.getCenter(center);
    const radius=Math.max(size.x,size.y,size.z);
    anchor=outdoor?new T.Vector3(0,2,1):center.clone();
    const span=outdoor?15:radius*.85;
    const direction=outdoor ? new T.Vector3(...sunDirection).multiplyScalar(2.33) : new T.Vector3(-1.75,1.29,.75);
    sun.position.copy(anchor).addScaledVector(direction,span);
    sun.target.position.copy(anchor);
    sun.shadow.normalBias=span*.00035;
    Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.02,far:span*6});
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate=true;
    plane.scale.setScalar(radius*10);
    grid.scale.setScalar(radius*.55);
    grid.position.y=-radius*.001;
    if (!space) for(const obj of system.children) {
      if (!obj.userData.id) continue;
      const b=new T.Box3().setFromObject(obj,true);
      const span=b.getSize(new T.Vector3());
      const center2=b.getCenter(new T.Vector3());
      const patch=new T.Mesh(quad,aoMaterial);
      if (obj.userData.id==='lander') patch.scale.set(5,1,5);
      else patch.scale.set(1.18*span.x,1,1.18*span.z);
      patch.position.set(center2.x,.002,center2.z);
      contacts.add(patch);
    }
    wire(wireMode);
    home();
  }

  function wire(enabled) {
    wireMode=enabled;
    system.traverse(m=>{ if (m.isMesh) m.material.wireframe=enabled; });
    request();
  }

  function pin(element, id) {
    const obj=system.children.find(x=>x.userData.id===id);
    const box=new T.Box3().setFromObject(obj,true);
    const p=box.getCenter(new T.Vector3());
    p.y = box.max.y + .23;
    if (id==='lander') {p.x=-1.1;p.y-=.3;}
    if (id==='flyer') p.y+=.09;
    markers.set(element,p);
    request();
  }

  let start=null;
  canvas.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY]});
  canvas.addEventListener('pointerup',e=>{
    if (reel || !start || !entry.layout || Math.hypot(e.clientX-start[0],e.clientY-start[1])>5) return;
    ray.setFromCamera({x:e.clientX/canvas.clientWidth*2-1,y:1-e.clientY/canvas.clientHeight*2},camera);
    let obj=ray.intersectObject(system,true)[0]?.object;
    while(obj && !obj.userData.id) obj=obj.parent;
    if (obj) onSelect(obj.userData.id);
  });

  function resize() {
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    if (reel) seek(playhead);
    else if (entry) home(detailMode);
  }
  window.addEventListener('resize',resize);
  resize();

  async function download() {
    const id=entry.id;
    const model=assemble(entry,alternate,false);
    prepareForGLB(model);
    const buffer=await new GLTFExporter().parseAsync(model,{binary:true,maxTextureSize:1024});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));
    a.download='mars-'+id+'.glb';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  return { load, home, wire, pin, download, seek };
}
