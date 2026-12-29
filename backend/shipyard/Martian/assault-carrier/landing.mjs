import * as T from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { landingRamp, landingStations, touchdownY as groundY } from './dropshipHull.mjs';
import layout from './layout.json' with { type:'json' };

export const hoverHeight = .55;
const midpoint = layout.dropshipLengthM/2;
const nozzleY = -3.61 + hoverHeight;

// The same field supplies the broad haze, fine grit and turbulent downwash.
// Mipmaps keep the sand stable as the camera approaches the horizon.
function grain(random) {
  const data = Uint8Array.from({length:256*256}, () => random()*256);
  const map = new T.DataTexture(data,256,256,T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const atmosphere = `
  uniform sampler2D grain;
  const vec3 haze = vec3(.97,.887,.792);
  float noiseAt(vec2 p) {
    return texture2D(grain, p/256.).r - .5;
  }
  float turbulence(vec2 p) {
    mat2 octave = mat2(1.63,1.26,-1.26,1.63);
    float f = noiseAt(p);
    p = octave*p;
    f += .55*noiseAt(p);
    p = octave*p;
    return f + .32*noiseAt(p) + .18*noiseAt(octave*p);
  }
`;

function sky(uniforms) {
  const material = new T.ShaderMaterial({
    uniforms, side:T.BackSide, depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray = (modelMatrix * vec4(position,1.)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader:atmosphere + `
      varying vec3 ray;
      void main() {
        vec3 direction = normalize(ray);
        float y = max(0.,direction.y);
        vec2 p = direction.xz * 3. / (.24+y);
        float clouds = turbulence(p) + .38*turbulence(p*4.);
        vec3 color = mix(haze, vec3(.568,.636,.685), 1.-exp(-2.5*y));
        color += (.079*clouds + .035) * smoothstep(.01,.24,y);
        color += vec3(.16,.13,.09)*pow(max(0.,dot(direction,normalize(vec3(-.55,.85,.5)))),5.);
        gl_FragColor = vec4(color,1.);
      }`,
  });
  return new T.Mesh(new T.SphereGeometry(270,32,16),material);
}

function basin(uniforms,random) {
  const noise = new SimplexNoise({random});
  const geo = new T.RingGeometry(0,210,384,96).rotateX(-Math.PI/2);
  const vertices = geo.attributes.position;
  for (let i=0; i<vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i), r = Math.hypot(x,z);
    const ridges = .45 + .43*noise.noise(x/73,z/73) + .21*noise.noise(x/27,z/27)
      + .08*noise.noise(x/12,z/12) + .035*noise.noise(x/6,z/6);
    const height = .14*Math.max(0,r-26)*Math.max(0,ridges);
    vertices.setXYZ(i, x, height+groundY, z+midpoint);
  }
  const material = new T.ShaderMaterial({
    uniforms, defines:{STATIONS:landingStations.length},
    vertexShader:`
      varying vec3 point;
      void main() {
        point = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point,1.);
      }`,
    fragmentShader:atmosphere + `
      varying vec3 point;
      uniform vec4 stations[STATIONS];
      uniform float midpoint;
      uniform float hullRadius;
      uniform vec2 rampShade;
      uniform float groundY;
      void main() {
        vec2 p = point.xz;
        float r = length(p-vec2(0.,midpoint));
        float large = turbulence(p*.19);
        float wind = turbulence(p*vec2(.69,3.54)+large*1.6);
        float grit = turbulence(p*9.5) + .84*noiseAt(p*25.);
        vec3 n = normalize(cross(dFdx(point), dFdy(point)));
        float sun = dot(n,normalize(vec3(-.55,.85,.5)));
        vec3 sand = mix(vec3(.432,.308,.268),vec3(.85,.689,.50),sun);
        sand += large*.084 + wind*.083 + grit*.147;
        float exposed = smoothstep(.4,2.,point.y-groundY);
        float seams = noiseAt(vec2(.06*p.x,point.y*1.3+large));
        sand *= 1.-exposed*(.14+.12*seams);
        // Diffuse occlusion between the surface, belly, ramp and landing feet.
        vec2 hull = abs(p-vec2(0.,midpoint-.6)) / vec2(hullRadius,midpoint+.2);
        float shade = .43*(1.-smoothstep(.46,1.39,length(hull*hull)));
        vec2 lip = (p-vec2(0.,rampShade.x)) / vec2(2.8,rampShade.y);
        shade += .28*exp(-dot(lip,lip));
        float bounce = 0.;
        for (int i=0; i<STATIONS; i++) {
          vec2 delta = vec2(abs(p.x),p.y)-stations[i].xy;
          vec2 foot = vec2(abs(p.x)-stations[i].z,(p.y-stations[i].w)*.72);
          shade += .29*exp(-1.52*dot(foot,foot));
          float d = dot(delta,delta);
          bounce += .78*exp(-d*1.4)+.27*exp(-d*.19);
        }
        sand *= 1.-shade;
        sand += vec3(1.,.49,.13)*bounce;
        float dust = 1.-exp(-.014*max(0.,r-16.));
        gl_FragColor = vec4(mix(sand,haze,dust),1.);
      }`,
  });
  const floor = new T.Mesh(geo,material);
  // Leave the centre level so the viewer's shadow map can resolve each boot.
  const shadows = new T.Mesh(new T.CircleGeometry(23,48).rotateX(-Math.PI/2),
    new T.ShadowMaterial({color:0x342d2b,opacity:.26,depthWrite:false}));
  shadows.position.set(0,groundY+.004,midpoint);
  shadows.receiveShadow = true;
  shadows.renderOrder = -1;
  floor.add(shadows);
  return floor;
}

function gravel(random) {
  const stones = new T.InstancedMesh(new T.IcosahedronGeometry(),
    new T.MeshStandardMaterial({roughness:1,flatShading:true}),1500);
  const stone = new T.Object3D();
  const color = new T.Color();
  for (let i=0; i<stones.count; i++) {
    const angle = random()*Math.PI*2, r = 6+random()*18;
    const size = .018+random()**6*(.071+.13*Math.abs(Math.sin(angle*5+r*.42)));
    stone.position.set(Math.cos(angle)*r,groundY,midpoint+Math.sin(angle)*r);
    stone.scale.set(size,.2*size+.45*size*random(),size*(.4+random()));
    stone.rotation.set(random()*.4,random()*Math.PI,random()*.4);
    stone.updateMatrix();
    stones.setMatrixAt(i,stone.matrix);
    stones.setColorAt(i,color.setHex(0x8e7058).multiplyScalar(.36+random()*.69));
  }
  stones.castShadow = stones.receiveShadow = true;
  return stones;
}

// Keep the column aligned with the nozzle as the viewer circles the lander.
// The loose dust can face the camera freely, but fades where it meets the sand.
const plumeVertex = `
  varying vec2 offset;
  varying vec3 plume;
  varying float altitude;
  uniform float groundY;
  void main() {
    offset = uv*2.-1.;
    plume = instanceColor;
    vec4 center = instanceMatrix[3];
    vec2 size = vec2(instanceMatrix[0].x,instanceMatrix[1].y);
    vec3 up = modelViewMatrix[1].xyz;
    vec3 delta = position * vec3(size,1.);
    #ifdef JET
      vec3 eye = -(modelViewMatrix*center).xyz;
      delta = normalize(cross(up,eye))*delta.x + up*delta.y;
    #endif
    altitude = center.y - groundY + dot(up,delta);
    gl_Position = projectionMatrix * (modelViewMatrix*center + vec4(delta,0.));
  }`;

const jetFragment = `
  varying vec2 offset;
  varying vec3 plume;
  void main() {
    float fall = .5-.5*offset.y;
    float ripple = turbulence(vec2(offset.x*12.,fall*3.4)+plume.z);
    float radius = abs(offset.x) / (.43 + fall*(.14+ripple*.11));
    float core = exp(-radius*radius*2.5);
    float hot = core*(.93-.74*fall) + ripple*.19;
    vec3 color = mix(vec3(1.,.21,.022), vec3(1.,1.,.88), smoothstep(.12,.9,hot));
    float alpha = exp(-radius*radius*1.08) * (1.23-.64*fall+ripple*.36);
    gl_FragColor = vec4(color,clamp(alpha,0.,1.));
  }`;

const dustFragment = `
  varying vec2 offset;
  varying vec3 plume;
  varying float altitude;
  void main() {
    vec2 p = offset*vec2(3.8,2.3) + plume.z;
    float cloud = turbulence(p) + .34*turbulence(p*5.);
    float edge = max(0.,1.-dot(offset,offset));
    float alpha = edge*edge * clamp(.68+cloud,0.,1.2)*plume.x;
    vec3 color = mix(vec3(.88,.742,.58),vec3(1.,.836,.625),plume.y);
    color += cloud*.093;
    gl_FragColor = vec4(color,alpha*smoothstep(0.,.23,altitude));
  }`;

function downwash(stage,uniforms,random) {
  function billboards(count,jet) {
    const material = new T.ShaderMaterial({
      uniforms, transparent:true, depthWrite:false, defines:jet ? {JET:1} : {},
      vertexShader:plumeVertex,fragmentShader:atmosphere + (jet ? jetFragment : dustFragment),
    });
    const cards = new T.InstancedMesh(new T.PlaneGeometry(),material,count);
    cards.renderOrder = jet ? 1 : 2;
    stage.add(cards);
    let index = 0;
    return (x,y,z,w,h,opacity,warmth) => {
      cards.setMatrixAt(index,new T.Matrix4().makeScale(w,h,1).setPosition(x,y,z));
      cards.setColorAt(index++,new T.Color(opacity,warmth,random()*100));
    };
  }
  const count = landingStations.length*2, clouds = 31;
  const jet = billboards(count,true), dust = billboards(count*clouds,false);
  for (const side of [-1,1]) for (const [station,z] of landingStations) {
    const x = side*station;
    jet(x,(nozzleY+groundY)/2,z,2.03,nozzleY-groundY+.08,.9,1);
    const light = new T.PointLight(0xff802c,3.3,3.8);
    light.position.set(x,nozzleY-.69,z);
    stage.add(light);
    for (let i=0; i<clouds; i++) {
      const a = random()*Math.PI*2, d = random();
      const rise = d*d*(.23+random()*2.9);
      dust(x+side*d*(6+4*Math.sin(a)),groundY+.28+rise,z+Math.cos(a)*d*9,
        3.5+d*11,1.25+d*(2.4+random()*4),.44-.19*d,1-d);
    }
  }
}

export function landingStage() {
  const stage = new T.Group();
  stage.name = 'Landing site';
  let seed = 162;
  const random = () => (seed = Math.imul(seed,16807) >>> 0)/4294967296;
  const uniforms = {
    grain:{value:grain(random)}, groundY:{value:groundY},
    midpoint:{value:midpoint},
    hullRadius:{value:layout.dropshipWidthM/2-.45},
    // The low end of the ramp occludes more light than the hinge.
    rampShade:{value:new T.Vector2(landingRamp.z+.7*landingRamp.run,.625*landingRamp.run)},
    stations:{value:landingStations.map(station => new T.Vector4(...station))},
  };
  stage.add(sky(uniforms),basin(uniforms,random),gravel(random));
  downwash(stage,uniforms,random);
  return stage;
}
