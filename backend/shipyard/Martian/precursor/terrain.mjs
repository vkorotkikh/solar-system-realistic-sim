// A synthetic site for checking the hardware together, not surveyed terrain.
import * as T from 'three';
import { canvasMap } from './kit.mjs';

function randomStream(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}
const random = randomStream(7401);
const samples = Float32Array.from({length:65536}, () => random() - .5);
const value = (x,z) => samples[(x&255) | ((z&255)<<8)];
const smooth = f => f*f*(3-2*f);
const mix = T.MathUtils.lerp;
function noise(x,z) {
  const i=Math.floor(x), j=Math.floor(z);
  const u=smooth(x-i), v=smooth(z-j);
  return mix(mix(value(i,j),value(i+1,j),u),mix(value(i,j+1),value(i+1,j+1),u),v);
}

// Fine iron-rich sand and sheets of darker, wind-scoured material.
function regolith() {
  const size = 1024;
  const data = new Uint8Array(size * size * 4);
  const r = randomStream(420);
  for (let y=0, i=0; y<size; y++) for (let x=0; x<size; x++) {
    const a=x/size*256, b=y/size*256;
    const ripple = Math.sin(b*2.9 + 7*noise(a*.13,b*.13) + a*.84);
    const grain = noise(a,b)*22 + (r()-.5)*45 + (ripple+1)*noise(a/4,b/4)*9;
    const tone = noise(a/32,b/32)*33 + noise(a/8,b/8)*26 + noise(a/2,b/2)*24 + grain;
    data[i++] = 180 + tone;
    data[i++] = 113 + tone*.86;
    data[i++] = 79 + tone*.68;
    data[i++] = 255;
  }
  const texture = new T.DataTexture(data,size,size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.anisotropy=8;
  texture.repeat.set(24,24);
  texture.colorSpace=T.SRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
}

function height(x,z) {
  const d = Math.hypot(x,z);
  const low = T.MathUtils.smoothstep(d,18,64);
  const high = T.MathUtils.smoothstep(d,42,122);
  const ripple = noise(x*.6,z*.6)*.09+noise(x*1.7,z*1.7)*.035;
  const ridge = 1.2 - Math.abs(noise(x*.034,z*.034))*2;
  const worn = (noise(x*.018+85,z*.018)*13 + noise(x*.092,z*.092)*4 + noise(x*.33,z*.33)*1.6);
  return -.004 + ripple*(.13+low) + low*(noise(x*.08,z*.11)*3.8+1)
    + high*(worn + 6*ridge + Math.min(d-110,50)*.01);
}

function surface() {
  const geometry = new T.PlaneGeometry(350,350,300,300).rotateX(-Math.PI/2);
  const p = geometry.attributes.position;
  const colors=[];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i), y=height(x,z);
    p.setY(i,y);
    const v=.76+.23*noise(x*.25,z*.25)+.32*noise(x*.089,z*.089)+.12*Math.sin(y*2)*Math.min(1,Math.abs(y));
    colors.push(v,v*.95,v*.89);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const map=regolith();
  const floor = new T.Mesh(geometry,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.98,bumpMap:map,bumpScale:.095}));
  floor.receiveShadow=true;
  return floor;
}

function stones() {
  const stones = new T.Group();
  const r=randomStream(92), obj=new T.Object3D(), color=new T.Color();
  for(let level=0;level<3;level++) {
    const shape=new T.DodecahedronGeometry(1);
    const p=shape.attributes.position;
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      p.setXYZ(i,x+.26*y,y*(1+.45*noise(13*x,8*z)),z+.14*x);
    }
    shape.computeVertexNormals();
    const batch=new T.InstancedMesh(shape,new T.MeshStandardMaterial({roughness:1,flatShading:true}),[3400,1000,480][level]);
    for(let i=0;i<batch.count;i++) {
      const a=r()*Math.PI*2, d=[27*r()**.64, 12+44*r(), 30+95*r()][level];
      const x=Math.sin(a)*d, z=Math.cos(a)*d;
      const cleared = (Math.abs(x) < 12 && z<9 && z>-22);
      const s=(.14+.86*r()**3)*[cleared?.031:.112,.32,.95][level]*(cleared?.37:1);
      obj.position.set(x,height(x,z)-s*.08,z);
      obj.scale.set(s*(1+r()),s*(.4+r()*.54),s);
      obj.rotation.set(.25*r(),r()*Math.PI,.28*r());
      obj.updateMatrix();
      batch.setMatrixAt(i,obj.matrix);
      batch.setColorAt(i,color.setHex(r()>.5?0x774333:0x9a5740).multiplyScalar(.44+r()*.82));
    }
    batch.castShadow=batch.receiveShadow=true;
    stones.add(batch);
  }
  return stones;
}

export function contactMap() {
  return canvasMap(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'#100803');
    gradient.addColorStop(.45,'#180c07bd');
    gradient.addColorStop(1,'#20120900');
    c.fillStyle=gradient;c.fillRect(0,0,128,128);
  });
}

export function terrain() {
  const landscape=new T.Group();
  const sky = new T.Mesh(new T.SphereGeometry(420,64,40),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 ray;
    void main(){
      ray = position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
    fragmentShader:`varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      float h=max(d.y,0.);
      vec3 color=mix(vec3(.95,.64,.44),vec3(.19,.17,.21),pow(smoothstep(.0,.39,h),.38));
      float sun=max(0.,dot(d,normalize(vec3(-.87,.48,.56))));
      color+=pow(sun,22.)*vec3(.55,.43,.36)+pow(sun,4300.)*2.;
      color+=.003*fract(sin(dot(gl_FragCoord.xy,vec2(41.3,75.7)))*1548.);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  sky.frustumCulled=false;
  sky.renderOrder=-10;
  landscape.add(sky,surface(),stones());
  return landscape;
}
