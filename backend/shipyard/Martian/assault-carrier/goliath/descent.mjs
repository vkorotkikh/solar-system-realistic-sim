import * as T from 'three';
import { landingStations } from '../dropshipHull.mjs';
import { chariotAssault } from './chariotAssault.mjs';
import { hingeY, skiffFloor, sternY } from './earthPlan.mjs';

const touchdown = 1.8, unlock = 2.03, deployed = 3.45, settled = 7;
const milestones = [touchdown,unlock,deployed,settled];
const {clamp,smoothstep} = T.MathUtils;

// A soft-edged cloud of concrete fines. Use a local seed so a restart
// repeats the landing without advancing the combat random stream.
function dustMap(random) {
  const size = 96, data = new Uint8Array(size*size*4);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u = x*2/size-1, v = y*2/size-1;
    const eddy = Math.sin(9*u+1.8*Math.cos(8*v))*Math.cos(11*v+2*Math.sin(6*u));
    const grain = Math.sin(27*u+2*eddy)*Math.sin(29*v+3*eddy);
    const density = .62+.21*eddy+.09*grain+.08*random();
    const i = (y*size+x)*4;
    data[i] = data[i+1] = data[i+2] = 255;
    data[i+3] = 255*density*Math.max(0,1-u*u-v*v)**2;
  }
  const map = new T.DataTexture(data,size,size);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Radiate outwards from the actual four lift nozzles. Air drag brakes
// the leading edge while the turbulent plume rises and spreads behind it.
function downwash(root) {
  let seed = 731;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  const material = new T.MeshBasicMaterial({
    map:dustMap(random),transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  });
  const clouds = [];
  for (const side of [-1,1]) for (const [x,z] of landingStations) {
    for (let i=0;i<18;i++) {
      const angle = (i+random())*Math.PI/9;
      const speed = 5+random()*5;
      clouds.push({x:side*x,y:sternY-z,delay:random()*1.4,
        vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
        lift:.25+1.65*random(),turn:(random()-.5)*1.8});
    }
    // Opposing jets meet below the bow and roll a higher, slower
    // billow over each shoulder of the entry lane as the ramp drops.
    if (sternY-z<hingeY+2) for (let i=0;i<4;i++) {
      clouds.push({x:side*x,y:sternY-z,delay:.9+.26*i,
        vx:-side*(2+random()*2),vy:-7-random()*4,
        lift:2.2+random(),turn:side*(.4-random()*.8)});
    }
  }
  const dust = new T.InstancedMesh(new T.PlaneGeometry(),material,clouds.length);
  dust.name = 'Chariot · Lift wash';
  dust.frustumCulled = false;
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(dust);
  const card = new T.Object3D();
  const warm = new T.Color(0xffd19a), cool = new T.Color(0xbab6aa);
  return time => {
    dust.visible = time>.45 && time<settled;
    if (!dust.visible) return;
    material.color.lerpColors(warm,cool,smoothstep(time,touchdown,deployed));
    material.opacity = .46*smoothstep(time,.45,touchdown)*(1-smoothstep(time,unlock,settled));
    for (const [i,{x,y,vx,vy,lift,delay,turn}] of clouds.entries()) {
      const age = Math.max(0,time-.45-delay);
      const spread = 1-Math.exp(-age);
      const height = .25+lift*spread;
      card.position.set(x+vx*spread+.4*age,y+vy*spread,height);
      card.rotation.set(Math.PI/2,0,turn+.08*age,'ZXY');
      card.scale.set(2+5*spread,height*2.35,1);
      card.updateMatrix();
      dust.setMatrixAt(i,card.matrix);
    }
    dust.instanceMatrix.needsUpdate = true;
  };
}

export function descent(root,plan) {
  const {root:craft,open,hatch} = chariotAssault();
  craft.position.set(0,hingeY,6);
  root.add(craft);
  const wash = downwash(root);
  let time = 0, contact = false, shake = 0;
  function update(dt) {
    contact = false;
    if (time===settled) return;
    const previous = time;
    if (Number.isFinite(dt) && dt>0) time = Math.min(settled,time+dt);
    // Keep rounding error from delaying a signal for a whole frame.
    for (const t of milestones) if (time<t && t-time<1e-10) time = t;
    contact = previous<touchdown && time>=touchdown;

    // Brake from 5.77 m/s to .9 m/s over the last six metres. Only the
    // camera mount shudders at skid contact, leaving the boots planted.
    const remaining = Math.max(0,touchdown-time);
    craft.position.z = remaining*(.9+(6-.9*touchdown)*remaining/(touchdown*touchdown));
    const impact = time-touchdown;
    shake = impact<0 ? .002*Math.sin(33*time)
      : impact<.56 ? .018*Math.exp(-9*impact)*Math.cos(32*impact) : 0;
    if (previous<deployed) {
      open(clamp((time-unlock)/(deployed-unlock),0,1));
      plan.roof.open = time<touchdown;
      plan.ramp.open = time>=deployed;
    }
    wash(time);
  }
  update(0);
  return {
    update,hatch,
    get contact() { return contact; },
    get ready() { return time>=deployed; },
    get shake() { return shake; },
    get phase() {
      if (time<touchdown) return 'Final approach · '+craft.position.z.toFixed(1)+' m';
      if (time<unlock) return 'Touchdown';
      return time<deployed ? 'Ramp lowering' : '';
    },
    floor(x,y) {
      if (y<hingeY && time<deployed) return 0;
      const height = skiffFloor(x,y);
      return height ? height+craft.position.z : 0;
    },
  };
}
