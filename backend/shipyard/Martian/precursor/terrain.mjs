// Synthetic landscape for checking the hardware at both sites.
import * as T from 'three';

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
    const ripple = Math.sin((x*11+y*47)*Math.PI*2/size + 14*drift+2.6*wind);
    const grain = noise(a,b)*34 + noise(a/2,b/2,127)*24 + wind*22;
    const tone = 176 + drift*39 + grain + (ripple + .48*ripple*ripple)*(7-13*drift);
    for (let i=0; i<4; i++) {
      const k=((y+(i>>1))*size+x+(i&1))*4;
      const v=tone+(r()-.5)*63;
      data[k]=v;
      data[k+1]=v*.82-33;
      data[k+2]=v*.68-43;
      data[k+3]=255;
    }
  }
  // Pale upwind facets and a short lee shadow for chips below the mesh resolution.
  for (let i=0;i<13200;i++) {
    const x=Math.floor(r()*size), y=Math.floor(r()*size);
    const radius=1+r()**4*7, stretch=.35+.72*r(), albedo=85+r()*110;
    const skew=r()*1.45-.72, cut=.3+r()*.55;
    const n=Math.ceil(radius*2);
    for(let j=-n;j<=n;j++) for(let h=-n;h<=n;h++) {
      const u=h/radius, v=(j/radius+skew*u)/stretch;
      const k=(((y+j)&(size-1))*size+((x+h)&(size-1)))*4;
      if (Math.max(Math.abs(u),Math.abs(v))+cut*Math.min(Math.abs(u),Math.abs(v)) < .8+.32*r()) {
        const light=albedo-32*u-18*v+22*Math.sign(-v-.45*u)+(r()-.5)*52;
        data[k]=light;
        data[k+1]=light*.74;
        data[k+2]=light*.6;
      } else if ((u-.42)**2+(v-.2)**2 < 1.0) {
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
  const low = smoothstep(d,27,53), high=smoothstep(d,47,116);
  const ridge = 1 - Math.abs(noise(x*.034,z*.034))*2;
  const worn = noise(x*.018+85,z*.018)*15 + noise(x*.092,z*.092)*4 + noise(x*.33,z*.33)*2;
  return -.002 + low*(noise(x*.08,z*.11)*3.8+noise(x*.4,z*.4)*.5+1) + high*(worn+7*ridge);
}

function surface(map) {
  const geometry = new T.PlaneGeometry(350,350,260,260).rotateX(-Math.PI/2);
  const {position:p,uv} = geometry.attributes;
  const colors=[];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i), y=height(x,z);
    const cut=noise(x*.11,z*.16), dust=noise(x*.059,z*.07);
    p.setY(i,y);
    uv.setXY(i,x/8+.16*dust,-z/8+.12*cut);
    const v=.81+.23*noise(x*.25,z*.25)+.38*cut+.36*dust;
    colors.push(v,v*(.97-.16*dust),v*(.94-.33*dust));
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const floor = new T.Mesh(geometry,new T.MeshStandardMaterial({map,vertexColors:true,roughness:1,bumpMap:map,bumpScale:.009}));
  floor.receiveShadow=true;
  return floor;
}

// Eroded beds with a shallow apron of talus, resistant ledges and a slumped back slope.
function escarpments() {
  const size=512;
  const data=new Uint8ClampedArray(size*size*4);
  for(let y=0,k=0;y<size;y++) for(let x=0;x<size;x++) {
    const crack=noise(x/4,y/4,127), chip=noise(x/2,y/2);
    const bed=y+3*noise(x/32,y/32,15)+2*crack;
    const light=166+68*noise(0,bed/8,63)+56*noise(0,bed/2)+41*crack+42*chip;
    data[k++]=light;
    data[k++]=light*.8-25;
    data[k++]=light*.65-31;
    data[k++]=255;
  }
  const map=tile(data,size);
  const segments=896, layers=32;
  const geometry=new T.PlaneGeometry(1,1,segments,layers);
  const {position:p,uv}=geometry.attributes;
  const colors=[];
  for(let j=0;j<=layers;j++) {
    const t=j/layers;
    const bed=noise(j,13), layer=t*28-6;
    const slope=smoothstep(t,.75,1);
    const apron=14*smoothstep(layer,-5,4);
    const ledge=2*smoothstep(layer,4,5.5)+1.5*smoothstep(layer,7,8);
    const offset=apron+ledge+t*8+bed*.48+16*slope;
    for(let i=0;i<=segments;i++) {
      const angle=i*Math.PI*2/segments;
      const x=Math.sin(angle), z=Math.cos(angle);
      const fold=noise(5*x,5*z), erosion=noise(23*x,23*z);
      const cleft=noise(70*x,70*z);
      const top=Math.min(11+2*fold+.65*cleft,6+18*fold+4*erosion+cleft+.65*noise(125*x,125*z));
      const radius=60+13*fold+10*erosion+2.7*cleft+offset;
      // Let beds taper out under the cap instead of bending down over eroded gullies.
      const y=layer-Math.log1p(Math.exp(2*(layer-top)))/2-(top+10)*slope;
      const k=j*(segments+1)+i;
      p.setXYZ(k,x*radius,y,z*radius);
      uv.setXY(k,i*62/segments,(y+fold*.63+erosion*.31+cleft*.13)/8);
      const v=Math.max(.12,.68+.51*bed*smoothstep(top-layer,0,1)+.25*erosion+.2*cleft+.3*noise(x*98+t*3,z*98));
      colors.push(v,v*(.96+.26*bed),v*(.97+.35*bed));
    }
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return new T.Mesh(geometry,new T.MeshStandardMaterial({map,vertexColors:true,roughness:1}));
}

function stones(floor) {
  const stones = new T.Group();
  const r=randomStream(92), obj=new T.Object3D(), color=new T.Color();
  const material=new T.MeshStandardMaterial({map:floor.material.map,roughness:1,flatShading:true,vertexColors:true});
  // Interpolate the actual ground triangles so even small chips stay in contact.
  const {width,widthSegments:n}=floor.geometry.parameters;
  const ground=floor.geometry.attributes.position;
  function seatStone(x,z,radius) {
    const a=(x/width+.5)*n, b=(z/width+.5)*n;
    const i=Math.floor(a), j=Math.floor(b), u=a-i, v=b-j, k=j*(n+1)+i;
    if (radius>.39) {
      const colors=floor.geometry.attributes.color;
      for(const q of [k,k+1,k+n+1,k+n+2]) {
        const occlusion=.42+.58*smoothstep(Math.hypot(ground.getX(q)-x,ground.getZ(q)-z),0,1.9*radius);
        colors.setXYZ(q,colors.getX(q)*occlusion,colors.getY(q)*occlusion,colors.getZ(q)*occlusion);
      }
    }
    const s=ground.getY(k+1), t=ground.getY(k+n+1);
    return u+v<=1 ? (1-u-v)*ground.getY(k)+u*s+v*t
      : (u+v-1)*ground.getY(k+n+2)+(1-v)*s+(1-u)*t;
  }
  for(let level=0;level<3;level++) {
    const shape=new T.IcosahedronGeometry(1,level?1:0);
    const {position:p,uv}=shape.attributes;
    const colors=[];
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const fracture=noise(9*x+level,8*z+3*y);
      const scale=1+.56*fracture;
      p.setXYZ(i,x*scale+.28*y,Math.min(.72,y*scale)+.16*fracture,z*scale+.14*x);
      uv.setXY(i,(x+z*.33)*.12,(y+z*.41)*.12);
      const v=.37+.8*smoothstep(y,-.1,.63)+.3*fracture;
      colors.push(v,v,v);
    }
    shape.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    shape.computeVertexNormals();
    const batch=new T.InstancedMesh(shape,material,[2800,860,360][level]);
    let placed=0;
    for(let i=0;i<batch.count;i++) {
      const a=r()*Math.PI*2, d=[27*r()**.64, 13+38*r(), 31+73*r()][level];
      const x=Math.sin(a)*d, z=Math.cos(a)*d;
      if (Math.abs(x)<13 && z<9 && z>-23) continue;
      const s=(.12+.88*r()**3)*[.13,.39,1.28][level];
      obj.position.set(x,seatStone(x,z,s)-s*.14,z);
      obj.scale.set(s*(1+r()),s*(.33+r()*.65),s);
      obj.rotation.set(.25*r(),r()*Math.PI*2,.28*r());
      obj.updateMatrix();
      batch.setMatrixAt(placed,obj.matrix);
      batch.setColorAt(placed,color.setHex(r()>.45?0xd4dee5:0xf4c4a5).multiplyScalar(.32+r()*.59));
      placed++;
    }
    batch.count=placed;
    batch.castShadow=level<2;
    batch.receiveShadow=true;
    stones.add(batch);
  }
  return stones;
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
  const sky = new T.Mesh(new T.SphereGeometry(420,64,40),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    uniforms:{dust:{value:new T.Color(0xe7ad86)},grains:{value:map}},
    vertexShader:`varying vec3 ray;
    void main(){
      ray = position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,
    fragmentShader:`varying vec3 ray;
    uniform vec3 dust;
    uniform sampler2D grains;
    void main(){
      vec3 d=normalize(ray);
      float h=max(d.y,0.);
      vec3 color=mix(dust,vec3(.135,.125,.16),1.-exp(-4.15*h));
      vec2 uv=vec2(.24*d.x+.13*d.z,1.44*h+.06*d.z);
      float haze=textureLod(grains,uv,5.).r+.38*textureLod(grains,uv*3.,4.).r;
      color+=vec3(.12,.098,.074)*smoothstep(.54,.77,haze)*smoothstep(.0,.1,h);
      float sun=max(0.,dot(d,normalize(vec3(-1.75,1.29,.75))));
      color+=pow(sun,17.)*vec3(.49,.52,.63)+pow(sun,240.)*.54+smoothstep(.99999,.999997,sun)*4.;
      color+=.003*fract(sin(dot(gl_FragCoord.xy,vec2(41.3,75.7)))*1548.);
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.frustumCulled=false;
  sky.renderOrder=10;
  landscape.add(sky,floor,escarpments(),stones(floor));
  return landscape;
}
