// Synthetic landscape for checking the hardware at both sites.
import * as T from 'three';
import { horizonColor, sunDirection } from './daylight.mjs';
import { stones } from './stones.mjs';

function randomStream(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}
const random = randomStream(7401);
const samples = Float32Array.from({length:65536}, () => random() - .5);
const smooth = f => f*f*(3-2*f);
const { lerp:mix, smoothstep } = T.MathUtils;
function noise(x,z,mask=255) {
  const i=Math.floor(x), j=Math.floor(z), u=smooth(x-i), v=smooth(z-j);
  const a=i&mask, b=(i+1)&mask, c=(j&mask)<<8, d=((j+1)&mask)<<8;
  return mix(mix(samples[a+c],samples[b+c],u),mix(samples[a+d],samples[b+d],u),v);
}

// Eight metres of fine sand. Wrap every octave and gravel imprint across the tile edges.
function regolith() {
  const size = 2048;
  const data = new Uint8ClampedArray(size * size * 4);
  const r = randomStream(420);
  for (let y=0; y<size; y+=2) for (let x=0; x<size; x+=2) {
    const a=x/8, b=y/8;
    const drift=noise(a/32,b/32,7), wind=noise(a/8,b/8,31);
    const sand=smoothstep(drift+.6*wind,-.33,.31);
    const ripple=Math.sin((x*11+y*41)*Math.PI*2/size+10*drift+1.6*wind);
    const grain=34*noise(a,b)+22*noise(a/2,b/2,127);
    const tone=168+22*drift+16*wind+grain*(1-.55*sand)
      +sand*(ripple+.36*ripple*ripple)*12;
    for (let i=0; i<4; i++) {
      const k=((y+(i>>1))*size+x+(i&1))*4;
      const v=tone+(r()-.5)*(73-26*sand);
      data[k]=v;
      data[k+1]=v*.82-3;
      data[k+2]=v*.7-4-10*drift;
      data[k+3]=255;
    }
  }
  // V points along −Z. Project the sun into this plane for gravel below mesh resolution.
  const [sx,sy,sz]=sunDirection;
  const shadowU=-.32*sx/sy, shadowV=.32*sz/sy;
  for (let i=0;i<19600;i++) {
    const x=Math.floor(r()*size), y=Math.floor(r()*size);
    if (r() < .36+1.4*noise(x/256,y/256,7)) continue;
    const radius=1+r()**4*7, stretch=.35+.72*r(), albedo=85+r()*116;
    const skew=r()*1.45-.72, cut=.3+r()*.55;
    const n=Math.ceil(radius*2);
    for(let j=-n;j<=n;j++) for(let h=-n;h<=n;h++) {
      const u=h/radius, v=(j/radius+skew*u)/stretch;
      const k=(((y+j)&(size-1))*size+((x+h)&(size-1)))*4;
      if (Math.max(Math.abs(u),Math.abs(v))+cut*Math.min(Math.abs(u),Math.abs(v)) < .8+.32*r()) {
        const slope=sx*u-sz*v;
        const light=albedo+52*slope+27*Math.sign(slope)+(r()-.5)*52;
        data[k]=light;
        data[k+1]=light*.82;
        data[k+2]=light*.71;
      } else if ((u-shadowU)**2+(v-shadowV)**2 < 1.0) {
        data[k]*=.55;
        data[k+1]*=.49;
        data[k+2]*=.46;
      }
    }
  }
  return tile(data,size);
}

function tile(data,size) {
  const texture = new T.DataTexture(new Uint8Array(data.buffer),size,size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.anisotropy=4;
  texture.colorSpace=T.SRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
}

function height(x,z) {
  const d=Math.hypot(x,z);
  // A level work area blends into shallow rises and broad, wind-scoured hollows.
  const swale=noise(x*.045,z*.065)*1.6+noise(x*.13,z*.21)*.48+noise(x*.42,z*.4)*.14;
  return -.002 + smoothstep(d,27,61)*(.45+swale);
}

function surface(map) {
  const geometry = new T.PlaneGeometry(270,270,174,174).rotateX(-Math.PI/2);
  const {position:p,uv} = geometry.attributes;
  const colors=[];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i), y=height(x,z);
    const cut=noise(x*.12,z*.26), dust=noise(x*.057+cut*.22,z*.084);
    const fines=noise(x*.33,z*.51);
    p.setY(i,y);
    // Vary the spacing of the ripples across the plain at a larger scale than the tile.
    const drift=noise(x*.081,z*.049);
    uv.setXY(i,x/8+.44*dust+.04*fines,-z/8+.095*cut+.32*drift);
    const v=.81+.17*fines+.28*cut+.33*dust;
    colors.push(v,v*(1-.11*dust),v*(1-.24*dust-.13*cut));
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const floor = new T.Mesh(geometry,new T.MeshStandardMaterial({map,vertexColors:true,roughness:1,bumpMap:map,bumpScale:.004}));
  floor.receiveShadow=true;
  return floor;
}

// Sub-horizontal strata break up where erosion has cut into the flank.
function bedding() {
  const size=512, data=new Uint8ClampedArray(size*size*4);
  for(let y=0,k=0;y<size;y++) for(let x=0;x<size;x++) {
    const fleck=noise(x/2,y/2), joint=noise(x/8,y/8,63);
    const bed=y+4*noise(x/32,y/32,15)+2*joint;
    const cement=smoothstep(noise(x/128,y/128,3)+.44*joint,-.25,.2);
    const stratum=noise(0,bed/8,63)+.7*noise(0,bed/2);
    const scour=noise(x/16+.75*joint,y/16,31);
    const light=153+stratum*(4+42*cement)+38*joint+45*fleck-16*cement+24*scour;
    data[k++]=light;
    data[k++]=light*.82;
    data[k++]=light*.69-12*stratum;
    data[k++]=255;
  }
  return tile(data,size);
}

// Separate belts of foothills and distant uplands let the skyline recede through
// the gaps. The near slopes expose darker rock above a shallow apron of dust.
function hills(map, distant) {
  const segments=distant?768:896, layers=distant?9:14;
  const offset=distant?47:0;
  const geometry=new T.PlaneGeometry(1,1,segments,layers);
  const {position:p,uv}=geometry.attributes;
  const colors=[];
  for(let j=0;j<=layers;j++) {
    const t=j/layers;
    for(let i=0;i<=segments;i++) {
      const angle=i*Math.PI*2/segments;
      const x=Math.sin(angle), z=Math.cos(angle);
      const fold=noise(4*x+offset,4*z);
      const spur=noise(13*x+offset,13*z);
      const wash=noise(37*x+offset+1.2*t,37*z);
      const rubble=noise(104*x+offset,104*z+5*t);
      const ridge=.65+.21*spur+.1*wash;
      const radius=(distant?104:54)+50*t+21*fold+12*spur+3*wash;
      const peak=(distant?7:2.2)+(distant?9:6)*fold+3.6*spur+1.1*wash+.34*rubble;
      const slope=smoothstep(t,0,ridge)*(1-smoothstep(t,ridge,1));
      const rise=peak*slope;
      const channel=noise(52*x+offset+.8*t,52*z+2*t);
      const exposure=smoothstep(rise,1,3.4)*smoothstep(wash+channel,-.4,.51);
      const y=rise+.27*wash+.28*rubble-1.15*(1-slope)+.35*exposure;
      const k=j*(segments+1)+i;
      p.setXYZ(k,x*radius,y,z*radius);
      uv.setXY(k,i*(distant?66:48)/segments,(y+1.7*fold+.32*spur+.15*wash+t*2+.36*channel)/9);
      const v=.94-.31*exposure+.18*spur+.2*wash+.26*rubble;
      colors.push(v,v*(1+.06*exposure),v*(1+.13*exposure));
    }
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  // Both ends of each ring share a position but need separate texture coordinates.
  const normal=geometry.attributes.normal, seam=new T.Vector3(), other=new T.Vector3();
  for (let j=0;j<=layers;j++) {
    const a=j*(segments+1), b=a+segments;
    seam.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,seam.x,seam.y,seam.z);
    normal.setXYZ(b,seam.x,seam.y,seam.z);
  }
  return new T.Mesh(geometry,new T.MeshStandardMaterial({map,vertexColors:true,roughness:1}));
}

export function contactMap() {
  const data=new Uint8ClampedArray(128*128*4);
  for(let y=0,k=0;y<128;y++) for(let x=0;x<128;x++) {
    const d=Math.hypot(x-63.5,y-63.5)/64;
    data[k++]=24;
    data[k++]=12;
    data[k++]=7;
    data[k++]=255*(1-d**1.65);
  }
  return tile(data,128);
}

export function terrain() {
  const landscape=new T.Group();
  const map=regolith(), floor=surface(map);
  const sky = new T.Mesh(new T.SphereGeometry(420,32,18),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    uniforms:{
      dust:{value:new T.Color(horizonColor)},
      zenith:{value:new T.Color(0xb68776)},
      sunlight:{value:new T.Vector3(...sunDirection)},
      grains:{value:map},
    },
    vertexShader:`varying vec3 ray;
    void main(){
      ray = position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
    fragmentShader:`varying vec3 ray;
    uniform vec3 dust, zenith, sunlight;
    uniform sampler2D grains;
    void main(){
      vec3 d=normalize(ray);
      float h=max(d.y,0.);
      vec3 color=mix(dust,zenith,1.-exp(-2.6*h));
      vec2 uv=vec2(.24*d.x+.13*d.z,1.44*h+.06*d.z);
      float haze=textureLod(grains,uv,7.).r;
      color+=vec3(.043,.033,.026)*(smoothstep(.32,.46,haze)-.5)*smoothstep(.0,.1,h);
      float sun=max(0.,dot(d,sunlight));
      color+=pow(sun,12.)*vec3(.18,.22,.29)+pow(sun,210.)*.36+smoothstep(.999993,.999998,sun)*2.;
      color+=.003*fract(sin(dot(gl_FragCoord.xy,vec2(41.3,75.7)))*1548.);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.frustumCulled=false;
  sky.renderOrder=10;
  const beds=bedding();
  landscape.add(sky,floor,hills(beds,false),hills(beds,true),stones(floor));
  return landscape;
}
