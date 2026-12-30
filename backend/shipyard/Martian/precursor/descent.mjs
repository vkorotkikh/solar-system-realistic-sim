// The nozzle openings stay dark in daylight. Most of the visible motion is in the
// surface streamers and lifted fines, as in the Mars 2020 descent camera views.
import * as T from 'three';

const noise = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f*f*(3. - 2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
  }
`;

// Each sheet is located by its vertex shader. One draw per effect, no depth
// writes or shadow casters. The stage frees shot geometry on chapter changes.
function sheets(parent, name, count, uniforms, vertex, fragment) {
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  geometry.instanceCount = count;
  const common = 'uniform float seconds, strength; varying vec2 p; varying float seed;';
  const material = new T.ShaderMaterial({
    name, uniforms, transparent:true, depthWrite:false,
    vertexShader: common + vertex,
    fragmentShader: common + noise + fragment + `
      void main() {
        gl_FragColor = shade();
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  geometry.addEventListener('dispose', () => material.dispose());
  const mesh = new T.Mesh(geometry,material);
  mesh.name = name;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

export function descent(set, model) {
  const seconds = {value:0}, throttle = {value:1}, dust = {value:0}, spent = {value:0};
  // Eight vertical exhausts centred on the .236 m radius bell openings.
  const jets = sheets(model, 'Descent plume', 8, {seconds, strength:throttle}, `
    void main() {
      seed = float(gl_InstanceID);
      float a = (seed + .5) * .785398163;
      vec3 lip = vec3(1.23*sin(a), .63, 1.23*cos(a));
      p = vec2(position.x, 1.-position.y);
      vec4 view = modelViewMatrix * vec4(lip - vec3(0,p.y,0),1.);
      view.x += p.x;
      gl_Position = projectionMatrix * view;
    }
  `, `
    vec4 shade() {
      vec2 flow = vec2(p.x*11. + seed*13., p.y*4.-seconds*14.);
      float eddy = noise2(flow) - .5;
      float x = (p.x + .13*p.y*eddy) / (.22 + .22*p.y);
      float alpha = exp(-1.55*x*x - 1.4*p.y) * (.49 + .22*eddy);
      alpha *= 1.-smoothstep(1.,2.,p.y);
      return vec4(1.3,.85,.54, strength*alpha);
    }
  `);

  // Fast grains skim the ground. Slower, wider wakes rise above them. Evaluate
  // emission age from shot time so seeking backwards reproduces the same eddies.
  const wakes = sheets(set, 'Radial dust', 168, {seconds, strength:dust, spent}, `
    uniform float spent;
    varying float density, altitude, light;
    void main() {
      float id = float(gl_InstanceID);
      float loft = step(96.,id);
      seed = fract(id*.618034 + .12);
      float speed = fract(id*.754878 + .31);
      float angle = (mod(id,8.) + .5)*.785398163 + .35*sin(9.*id);
      vec2 dir = vec2(sin(angle),cos(angle));
      float lifetime = mix(1.1,2.,loft) * (.8+.5*speed);
      float age = fract(seconds/lifetime + seed);
      float travel = age*(1.38-.38*age);
      float r = 1.1 + travel*(6.5 + 4.*speed);
      float lift = (.07 + loft*(.27+1.14*seed)) * travel;
      float y = .064 + lift*(1.-.64*spent);
      vec3 center = vec3(r*dir.x+.28*travel*travel, y, r*dir.y);
      vec4 view = modelViewMatrix * vec4(center,1.);
      vec3 axis = mat3(modelViewMatrix)*vec3(dir.x,0.,dir.y);
      p = position.xy;
      // Project the radial velocity onto the image. Fines spread sideways as
      // well, keeping a soft cross-section even when seen along the flow.
      float width = (.63 + 2.35*travel + speed) * (1.+.22*loft);
      float height = .11 + .24*travel + loft*(.32+1.4*travel);
      float stretch = smoothstep(.0,.5,abs(axis.x))*(1.-loft);
      vec3 along = mix(vec3(.27+.73*loft,0,0),sign(axis.x)*axis,stretch);
      view.xyz += p.x*width*along + p.y*height*modelViewMatrix[1].xyz;
      altitude = (y + p.y*height)/(.055+.12*loft);
      light = .57 + .35*smoothstep(1.3,4.5,r) + .22*seed;
      density = strength * mix(.55,.36,loft) * (.64+.6*speed)
        * smoothstep(.0,.12,age) * (1.-smoothstep(.54,1.,age))
        * smoothstep(0.,.18,age*lifetime-spent);
      // Skip invisible wakes after cutoff before paying the fragment noise cost.
      gl_Position = density>.001 ? projectionMatrix * view : vec4(2.,2.,2.,1.);
    }
  `, `
    varying float density, altitude, light;
    vec4 shade() {
      if (dot(p,p)>=1. || altitude<=0.) discard;
      vec2 q = p * vec2(3.4,2.2) + seed*93.;
      float roll = noise2(q + vec2(0.,-seconds*.47));
      float grain = noise2(q*3.2 + roll*1.7 + seconds*.3);
      float veil = .12 + 1.12*roll*roll + .68*grain + .25*noise2(q*10.);
      float alpha = density * veil * (1.-smoothstep(.0,1.,dot(p,p))) * smoothstep(.0,1.,altitude);
      vec3 color = light * mix(vec3(.27,.12,.065),vec3(.83,.49,.32),.36+.39*p.y+.38*roll);
      return vec4(color,min(1.,alpha));
    }
  `);
  wakes.renderOrder = 1;
  const cutoff = .8;
  return (u,h) => {
    seconds.value = u*6;
    spent.value = Math.max(0,u-cutoff)*6;
    throttle.value = 1-T.MathUtils.smoothstep(u,cutoff-.03,cutoff);
    dust.value = (1-T.MathUtils.smoothstep(h,.15,10)) * (1-T.MathUtils.smoothstep(u,cutoff,1));
    jets.visible = throttle.value>0;
    wakes.visible = dust.value>0;
  };
}
