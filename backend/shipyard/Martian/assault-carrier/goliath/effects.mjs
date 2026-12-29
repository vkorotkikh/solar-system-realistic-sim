import * as T from 'three';

// All flashes, streaks and smoke use the same two triangles. Extrude the
// streak across its projected axis, so it also reads end-on in the visor.
const capacity = 640;
const flashLife = .11; // Visible for at least one frame even at the range's 100 ms cap.
const streak = 0, smoke = 1, fire = 2, pressure = 3;
const vertexShader = `
  attribute vec3 fromPoint, toPoint;
  attribute vec4 shape, tint;
  varying vec4 local, style, light;
  void main() {
    vec3 a = (modelViewMatrix * vec4(fromPoint,1.)).xyz;
    vec3 b = (modelViewMatrix * vec4(toPoint,1.)).xyz;
    vec2 axis = a.xy*b.z-b.xy*a.z;
    vec2 along = dot(axis,axis)<1e-10 ? vec2(1.,0.) : normalize(axis);
    vec3 point = mix(a,b,uv.x);
    float radius = max(shape.x,-point.z*.006);
    point.xy += radius * mat2(along,vec2(-along.y,along.x)) * position.xy;
    gl_Position = projectionMatrix * vec4(point,1.);
    // Interpolate length in screen space and width in metres. Otherwise
    // most of a tracer collapses to a few pixels near its distant end.
    local = vec4(position.x*gl_Position.w,gl_Position.w,position.y*radius,radius);
    style = shape;
    style.x = length(a-b)>shape.x ? .1 : 1.;
    light = vec4(tint.rgb,tint.a*smoothstep(.14,.62,-point.z));
  }`;

const fragmentShader = `
  uniform sampler2D grain;
  varying vec4 local, style, light;
  void main() {
    vec2 uvLocal = local.xz/local.yw;
    float r2 = dot(uvLocal,uvLocal);
    if (r2>1.) discard;
    float seed = style.y, age = style.z, kind = style.w;
    float opacity = light.a*(1.-age);
    vec3 color = light.rgb;
    float absorb = 0.;
    if (kind<${streak+.5}) {
      // Broad, faint spill around a narrow incandescent filament.
      float filament = dot(uvLocal,uvLocal*vec2(style.x,1.));
      opacity *= (1.-r2)*(.28*exp(-3.*filament)+exp(-24.*filament));
      color += color*color*2.*exp(-48.*filament);
    } else {
      // Advect different scales of noise through the billows.
      vec2 p = uvLocal * .10 + seed + vec2(.05,-.12)*age;
      float coarse = texture2D(grain,p).r;
      float fine = texture2D(grain,3.*p+.32*age).r;
      float eddies = texture2D(grain,8.*p-.53*age).r;
      float density = .56*coarse + .28*fine + .16*eddies;
      if (kind>${pressure-.5}) {
        float shell = abs(r2-.77-.09*(coarse-.5));
        opacity *= .65*exp(-25.*shell)+.28*exp(-8.*shell);
      } else {
        float cloud = 1.-smoothstep(.0,.73,r2+.52*(.5-density));
        opacity *= cloud;
        if (kind>${fire-.5}) {
          // Pockets of orange fire cool independently into drifting soot.
          float heat = smoothstep(.08,.76,.37+density-.39*r2-1.1*age);
          color = mix(vec3(.018,.017,.016),color*vec3(1.,heat,heat*heat)*2.,heat*heat);
          absorb = 1.-.52*heat;
        } else {
          absorb = 1.;
          color *= .45+density;
        }
      }
    }
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Premultiplied: smoke attenuates the background, light adds to it.
    gl_FragColor *= vec4(vec3(opacity),opacity*absorb);
  }`;

export function createEffects(scene) {
  // Match the cartridge in the pod window, with its nose at the swept point.
  const roundLength = .175, roundRadius = .011;
  const casing = new T.LatheGeometry([
    [0,-roundLength],[.005,-roundLength],[.005,-.161],[roundRadius,-.158],
    [roundRadius,-.044],[.0084,-.039],[.0074,-.021],[.0048,-.009],[0,0],
  ].map(p => new T.Vector2(...p)),12);
  const rounds = new T.InstancedMesh(casing,
    new T.MeshStandardMaterial({color:0xb7bcc5,metalness:.72,roughness:.29}),4);
  rounds.frustumCulled = false;
  const body = new T.Object3D(), along = new T.Vector3(0,1,0);
  scene.add(rounds);
  const noise = new Uint8Array(32*32);
  for (let i=0;i<noise.length;i++) noise[i] = Math.random()*256;
  const grain = new T.DataTexture(noise,32,32,T.RedFormat);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = grain.magFilter = T.LinearFilter;
  grain.needsUpdate = true;

  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  function field(name,size) {
    const attribute = new T.InstancedBufferAttribute(new Float32Array(capacity*size),size);
    geometry.setAttribute(name,attribute.setUsage(T.DynamicDrawUsage));
    return attribute;
  }
  const start = field('fromPoint',3), end = field('toPoint',3);
  const shape = field('shape',4), tint = field('tint',4);
  const material = new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms:{grain:{value:grain}},
    transparent:true, depthWrite:false, premultipliedAlpha:true,
  });
  const particles = new T.Mesh(geometry,material);
  particles.name = 'Range pyrotechnics';
  particles.frustumCulled = false;
  particles.visible = false;
  // Keep the light count fixed to avoid recompiling materials during fire.
  const muzzle = new T.PointLight(0xffab59,0,3);
  const strike = new T.PointLight(0xff993c,0,8);
  scene.add(particles,muzzle,strike);

  const pool = Array.from({length:capacity},()=>({
    age:0, life:0, head:new T.Vector3(), tail:new T.Vector3(),
    velocity:new T.Vector3(), color:new T.Color(),
  }));
  let cursor = 0;
  function spawn(kind,position,radius,life,color,power=1) {
    const p = pool[cursor];
    cursor = (cursor+1)%capacity;
    p.head.copy(position);
    p.tail.copy(position);
    p.velocity.setScalar(0);
    p.kind = kind;
    p.radius = radius;
    p.life = life;
    p.age = 0;
    p.seed = Math.random();
    p.color.setHex(color);
    p.power = power;
    p.gravity = 0;
    p.growth = 0;
    return p;
  }

  function sparks(position,count,speed,life,outward) {
    for (let i=0;i<count;i++) {
      // Larger fragments cool to black as they fall back to the deck.
      const p = i%8===0 && life>.5
        ? spawn(fire,position,.12+.13*Math.random(),life,0xff7a1a)
        : spawn(streak,position,.025+.034*Math.random(),life*(.25+.75*Math.random()),
          i%3 ? 0xff701e : 0xffcf78,1.6);
      p.velocity.randomDirection();
      if (outward) {
        // Scatter back into the lane. Keep a wide fan of grazing sparks
        // without losing half the shower inside the struck surface.
        const inward = Math.min(0,p.velocity.dot(outward));
        p.velocity.addScaledVector(outward,.12-2*inward).normalize();
      }
      p.velocity.multiplyScalar(speed*(.25+Math.random()));
      if (!outward) p.velocity.z += speed*.3;
      p.gravity = .38*9.80665;
    }
  }

  function explosion(position,scale) {
    strike.position.copy(position);
    strike.intensity = 280*scale;
    const wave = spawn(pressure,position,.5,.28,0xffcf8b,.56);
    wave.growth = 5*scale;
    spawn(streak,position,4*scale,.17,0xffb35a,1.65);
    for (let i=0;i<17;i++) {
      const p = spawn(fire,position,scale*(.38+.5*Math.random()),.78+.64*Math.random(),0xff6813,.96);
      p.velocity.randomDirection().multiplyScalar(scale*(1+4.5*Math.random()));
      p.velocity.z += 1.15;
      p.growth = 1.2*scale;
    }
    sparks(position,65,12*scale,1.16);
  }

  const axis = new T.Vector3();
  const sample = new T.Vector3();
  const outward = new T.Vector3();
  let muzzlePower = 0;
  function emit({type,weapon,position,end,damage,powered}) {
    if (type==='shot') {
      const rifle = weapon==='rifle', launch = weapon==='missile';
      muzzle.position.copy(position);
      muzzle.color.setHex(launch ? 0x9ddaff : 0xffab59);
      muzzlePower = launch ? 7 : rifle ? 2.8 : 1.2;
      spawn(streak,position,launch ? .16 : rifle ? .22 : .16,flashLife,launch ? 0x9ddaff : 0xffaf5a,.78);
      if (end) {
        axis.subVectors(end,position).normalize();
        // The drill pairs each direct shot with its impact in event order.
        outward.copy(axis).negate();
        const tracer = spawn(streak,position,rifle ? .018 : .014,flashLife,rifle ? 0xffcf82 : 0xff8c38,1.12);
        tracer.head.copy(end);
        // Break up the flare in the plane normal to the moving muzzle.
        // Two short tongues leave the reticle clear even in the visor.
        const length = (rifle ? .44 : .27)*(.82+.36*Math.random());
        const flash = spawn(fire,position,rifle ? .084 : .06,flashLife,0xff8224,.72);
        flash.head.addScaledVector(axis,length);
        sample.set(axis.y,-axis.x,0).normalize().applyAxisAngle(axis,Math.random()*Math.PI);
        for (let side=-1;side<=1;side+=2) {
          const flare = spawn(streak,position,length*.074,flashLife,0xff922c,.68);
          flare.head.addScaledVector(axis,length*.35).addScaledVector(sample,side*length*(.22+.19*Math.random()));
        }
      }
      const vapor = spawn(smoke,position,.09,.31,0x908680,.19);
      vapor.velocity.set(0,0,.55);
      if (end) vapor.velocity.addScaledVector(axis,1.4);
      vapor.growth = .19;
    } else if (type==='impact') {
      strike.position.copy(position).addScaledVector(outward,.12);
      strike.intensity = damage ? 6 : 2;
      spawn(streak,position,damage ? .54 : .35,.135,0xffba60,damage ? 1.22 : .78);
      const dust = spawn(smoke,position,.12,.42,0x9c948e,.22);
      dust.velocity.copy(outward).multiplyScalar(1.25);
      dust.velocity.z += .48;
      dust.growth = .51;
      sparks(position,damage ? 14 : 8,damage ? 7 : 5,.41,outward);
    } else if (type==='trail') {
      // The sim emits swept segments at 120 Hz. Ease in the motor glow
      // as the round clears the pack and accelerates out of its arc.
      const distance = position.distanceTo(end);
      const power = powered ? Math.min(1,distance/.23) : .08;
      const steps = Math.max(1,Math.ceil(distance/.25));
      const beam = spawn(streak,position,.066,flashLife,0x89deff,power);
      beam.head.copy(end);
      for (let i=0;i<steps;i++) {
        sample.lerpVectors(position,end,(i+Math.random())/steps);
        const puff = spawn(smoke,sample,.21,.59+.18*Math.random(),0xa3b2bd,.37*power);
        puff.velocity.randomDirection().multiplyScalar(.32);
        puff.velocity.z += .49;
        puff.growth = .38;
      }
      spawn(streak,end,.12+.29*power,flashLife,0x72b7ff,.44*power);
    } else if (type==='blast') {
      explosion(position,1);
    } else if (type==='kill') {
      if (weapon==='missile') sparks(position,28,8,.94);
      else explosion(position,.5);
    }
  }

  function update(dt,missiles=[]) {
    rounds.count = 0;
    for (const {position,previous,arc} of missiles) {
      // As the round turns away from the tube, leave a radius of clearance
      // at the lip and show only the length that has emerged.
      const exposed = position.distanceTo(arc.v0)-roundRadius;
      if (exposed<=0) continue;
      body.scale.y = Math.min(1,exposed/roundLength);
      body.position.copy(position);
      body.quaternion.setFromUnitVectors(along,axis.subVectors(position,previous).normalize());
      body.updateMatrix();
      rounds.setMatrixAt(rounds.count++,body.matrix);
    }
    rounds.visible = rounds.count>0;
    if (rounds.visible) rounds.instanceMatrix.needsUpdate = true;
    // Show the first pulse with the flash, even at the 100 ms frame cap.
    muzzle.intensity = dt<flashLife ? muzzlePower : 0;
    muzzlePower *= Math.exp(-40*dt);
    strike.intensity *= Math.exp(-17*dt);
    if (muzzlePower<.001) muzzlePower = 0;
    if (strike.intensity<.001) strike.intensity = 0;
    let n = 0;
    for (const p of pool) {
      if (p.age>=p.life) continue;
      const age = p.age/p.life;
      p.age += dt;
      if (p.age>=p.life) continue;
      if (p.velocity.lengthSq()>0) {
        p.velocity.z -= p.gravity*dt;
        p.head.addScaledVector(p.velocity,dt);
        if (p.head.z<0 && p.gravity) {
          p.head.z = .01;
          p.velocity.z = Math.abs(p.velocity.z)*.43;
        }
        p.velocity.multiplyScalar(Math.exp(-dt*(p.gravity ? 1.2 : 2.6)));
        p.tail.copy(p.head);
        if (p.gravity) p.tail.addScaledVector(p.velocity,-.034);
      }
      start.setXYZ(n,p.tail.x,p.tail.y,p.tail.z);
      end.setXYZ(n,p.head.x,p.head.y,p.head.z);
      shape.setXYZW(n,p.radius+p.growth*age,p.seed,age,p.kind);
      tint.setXYZW(n,p.color.r,p.color.g,p.color.b,p.life===flashLife ? p.power*(1-age) : p.power);
      n++;
    }
    particles.visible = n>0;
    geometry.instanceCount = n;
    if (n) start.needsUpdate = end.needsUpdate = shape.needsUpdate = tint.needsUpdate = true;
  }

  function dispose() {
    scene.remove(particles,muzzle,strike,rounds);
    rounds.dispose();
    rounds.geometry.dispose();
    rounds.material.dispose();
    geometry.dispose();
    material.dispose();
    grain.dispose();
  }
  return {emit,update,dispose};
}
