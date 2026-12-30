// Every shot is sampled from absolute time. Scrubbing and video capture use the same poses.
import * as T from 'three';
import { byId } from './catalogue.mjs';
import { assemble, batch } from './assembly.mjs';
import { box, group, cyl, canvasMap } from './kit.mjs';

export const chapters = [
  [0, 'Survey the approach', 'R1-A and R1-B test separate routes before the lander arrives.', reconnaissance],
  [4, 'Bring T1 down', 'Both rovers wait beyond the plume zone. Eight engines brake the descent.', touchdown],
  [10, 'Open the wings', 'Two independent solar wings take over from the landing batteries.', wings],
  [14, 'Check the exits', 'Micro rovers ride the lifts down and test the first tracks.', unload],
  [19, 'Raise the arrays', 'Anchored frames keep the cells clear of the ground. Each radio has its own supply.', solar],
  [23, 'Make first contact', 'The relay and direct Earth links pass separately. A scout maps the next route.', field],
  [28, 'Lay the test surface', 'Later cargo flights bring tools for a 36-panel trial on compacted soil.', paving],
  [33, 'Seal the depot', 'Both end curtains close against blowing dust. The bay stays unpressurized.', shelter],
];
export const duration = 38;
export const chapterAt = time => chapters.findLastIndex(([start]) => start <= time);
const clamp = v => Math.max(0, Math.min(1, v));
const ease = v => T.MathUtils.smoothstep(v, 0, 1);
const mix = T.MathUtils.lerp;

// Lift moving subassemblies out of rigid geometry before batching by finish.
function actor(set, id, variant=false, motion=null, release=false) {
  const model = byId.get(id).make(variant,release);
  const parts = [];
  if (motion) {
    model.traverse(obj => { if (motion.test(obj.name)) parts.push(obj); });
    for (const part of parts) {
      model.attach(part);
      part.userData.dynamic = true;
    }
  }
  set.add(batch(model));
  return { model, parts };
}

function aim(camera, eye, target) {
  const focus = new T.Vector3(...target);
  camera.position.fromArray(eye).sub(focus).multiplyScalar(Math.min(2.65, Math.max(1, 1.48 / camera.aspect))).add(focus);
  camera.lookAt(focus);
}

function wheels(parts, distance) {
  for (const wheel of parts) wheel.rotateOnWorldAxis(xAxis, distance);
}
const xAxis = new T.Vector3(1,0,0);

function rolling(set, id, second, radius) {
  const {model,parts} = actor(set,id,second,/^Drive wheel$/);
  const rest = parts.map(p=>p.quaternion.clone());
  return (x,y,z,angle,distance,pitch=0) => {
    model.position.set(x,y,z);
    model.rotation.set(pitch,angle,0,'YXZ');
    parts.forEach((p,i)=>p.quaternion.copy(rest[i]));
    wheels(parts,distance/radius);
  };
}

function reconnaissance(set) {
  const a=rolling(set,'survey',false,.285), b=rolling(set,'survey',true,.285);
  return (u, camera) => {
    a(-2+u*.43,0,.2+u*1.45,.29,1.51*u);
    b(2.88-.38*u,0,-2.0+1.73*u,-.22,1.77*u);
    aim(camera, [3.5-4.8*u,1.24+.8*u,8.5+u], [0,.98,.26+u*.68]);
  };
}

function touchdown(set) {
  const {model} = actor(set,'lander',true);
  // Exhaust length follows throttle while near-surface dust spreads beyond the footpads.
  const jets=group(model,'Descent plume');
  for(let n=0;n<8;n++) {
    const theta=(n+.5)*Math.PI/4;
    for(const [color,r,length] of [[0xffac68,.203,2.03],[0xfff7d2,.126,1.18]]) {
      const mat=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.65});
      cyl(jets,mat,.022,length,[1.23*Math.sin(theta),-length/2,1.23*Math.cos(theta)],null,20,r);
    }
  }
  jets.position.y=.63;
  const dustMap=canvasMap(128,128,ctx=>{
    const g=ctx.createRadialGradient(64,64,1,64,64,64);
    g.addColorStop(0,'#dfa16f');g.addColorStop(1,'#ce8f5d00');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  const dust=new T.SpriteMaterial({map:dustMap,transparent:true,depthWrite:false});
  const cloud=Array.from({length:60},()=>new T.Sprite(dust));
  set.add(...cloud);
  return (u, camera) => {
    const t=clamp(u/.8), h=14*(1-t)**2 + .36*(1-t);
    model.position.y=h;
    jets.scale.y=(.7+.23*Math.sin(u*97)**2)*clamp((.8-u)*17);
    jets.visible=u<.8;
    dust.opacity=.24*ease((u-.37)*3)*(1-ease((u-.8)*5));
    cloud.forEach((p,i)=>{
      const a=i*2.4, f=(u*1.55+i*.618)%1, r=1.35+f*7.5;
      p.position.set(r*Math.cos(a),.11+f*f*(1.2+.75*Math.sin(i)),r*Math.sin(a));
      p.scale.setScalar(4.8*Math.sin(Math.PI*f));
    });
    aim(camera,[9-6*u,3.2+h*.76,15.4-.95*u],[0,h+2.94,0]);
  };
}

function wings(set) {
  const {parts}=actor(set,'lander',false,/^(Panel [1-5]|Telescoping rail)$/);
  const leaves=parts.map(p=>({p,rest:p.quaternion.clone(),tip:p.position.clone()}));
  return (u,camera) => {
    const q=ease((u-.055)/.83);
    for(const {p,rest,tip} of leaves) {
      if(p.name==='Telescoping rail'){
        p.scale.x=.078+.922*Math.sin(q*Math.PI/2);
        continue;
      }
      const side=Math.sign(tip.x), i=Number(p.name.slice(-1))-1;
      const a=(1-q)*Math.PI/2;
      p.position.x=mix(side*(1.793+i*.087),tip.x,Math.cos(a));
      p.position.y=tip.y+.5*Math.sin(a);
      p.quaternion.copy(rest);
      p.rotateZ((i%2?-1:1)*a);
    }
    aim(camera,[8.1-5.4*u,5.76+.7*u,12.8+3.7*u],[0,3.1,0]);
  };
}

function unload(set) {
  const {parts}=actor(set,'lander',false,/^(Roll-off platform|Lift cable|Lift ferrule)$/,'rolling');
  const haulers=[actor(set,'hauler',true).model,actor(set,'hauler',true).model];
  const drivers=[rolling(set,'micro',false,.102),rolling(set,'micro',false,.102)];
  return (u,camera) => {
    const height=2.34*(1-ease(u/.48));
    for(const part of parts) {
      if (part.name==='Lift cable') part.scale.y=1-height/part.userData.drop;
      else part.position.y=(part.name==='Lift ferrule' ? .167 : .055)+height;
    }
    drivers.forEach((drive,i)=>{
      const side=i===0?-1:1, distance=3.35*ease((u-.46-i*.06)/.47);
      const z=2.912+distance;
      // Track each axle independently as the rover crosses the hinged threshold.
      const ramp=contact=>.1065*(1-clamp((contact-3.66)/.6));
      const rear=ramp(z-.284), front=ramp(z+.284);
      const y=height+(rear+front)/2;
      const turn=clamp((distance-1.45)/1.9);
      haulers[i].position.set(.813*side+.36,.1065+height,2.9);
      drive(.813*side-.36+side*.8*turn*turn,y,z,side*.7*turn,distance,Math.atan2(rear-front,.568));
    });
    aim(camera,[3.68-2.9*u,1.08+height*.75+u*.67,7.55+2.4*u],[0,height*.83+.44,2.8+2.5*u]);
  };
}

function solar(set) {
  const {model,parts}=actor(set,'solar',false,/^(Raised photovoltaic blanket|Folding trestle and ground anchors)/);
  const terminal=actor(set,'primary').model;
  terminal.position.set(2.28,0,.6);
  model.position.x=-.35;
  return (u,camera) => {
    for (const p of parts) {
      const t=ease((u-(p.position.x>0 ? .11 : 0))/.82);
      if (p.name.startsWith('Raised')) {
        p.visible=t>.001;
        p.scale.z=Math.max(.001,t);
      } else p.visible=-p.position.z<=20*t+.1;
    }
    aim(camera,[-4.6-5*u,2.84+4.7*u,4-3*u],[0,.43,-1.1-5*u]);
  };
}

function field(set) {
  const site=assemble(byId.get('arcadia'));
  set.add(site);
  const scout=site.children.find(s=>s.userData.id==='flyer');
  return (u,camera)=>{
    scout.userData.update(u*5);
    scout.position.set(-5.2+2.3*u,3.9+1.32*ease(u*1.3),4.83-1.42*u);
    scout.rotation.z=-.074*Math.sin(Math.PI*u);
    aim(camera,[-5.2+10.6*u,3.74+2.28*u,16.5+6*u],[0,2.26,1.76]);
  };
}

function paving(set) {
  const {model,parts}=actor(set,'pad',false,/^Paver [A-F][1-6]$/);
  const roller=actor(set,'roller').model;
  roller.position.set(2.55,0,-.63);
  const excavator=actor(set,'excavator').model;
  excavator.position.set(-2.69,0,-.28);
  // A temporary placement rail lowers six captured panels in each pass.
  const carriage=group(model,'Panel handling head');
  for(const x of [-1.71,1.71]) {
    box(model,'steel',[.068,.065,3.56],[x,.04,0]);
    box(carriage,'orange',[.14,.87,.16],[x,.49,0],.018);
    box(carriage,'graphite',[.19,.15,.35],[x,.147,0],.023);
  }
  box(carriage,'steel',[3.57,.12,.16],[0,.93,0],.018);
  const gripper=group(carriage,'Pickup beam');
  box(gripper,'orange',[2.96,.08,.085],[0,.31,0],.012);
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.5;
    cyl(gripper,'steel',.025,.56,[x,.62,0]);
    cyl(gripper,'graphite',.056,.09,[x,.23,0]);
  }
  return (u,camera)=>{
    const step=clamp(u/.91)*6, row=Math.min(5,Math.floor(step)), f=step-row;
    const offset=.38*(1-ease(f/.49));
    for(const part of parts) {
      const index=70-part.name.charCodeAt(6);
      part.visible=index<=row;
      part.position.y=index===row?offset:0;
    }
    carriage.position.z=-1.25+.5*row+.5*ease((f-.65)/.35);
    gripper.position.y=offset+.38*ease((f-.5)/.18);
    aim(camera,[3.5-5.15*u,3.72+.75*u,4.38],[0,.24,0]);
  };
}

function shelter(set) {
  const {parts}=actor(set,'depot',true,/^(Perimeter seal|Cam lever)$/);
  const latches=parts.filter(p=>p.name==='Cam lever').map(p=>({p,rest:p.quaternion.clone()}));
  const carrier=actor(set,'hauler',true).model;
  carrier.position.set(.83,.032,2.42);
  const tech=actor(set,'biped',true).model;
  tech.position.set(-1,.032,2.25);
  return (u,camera)=>{
    const closed=ease((u-.15)/.66);
    for(const {p,rest} of latches) {
      p.quaternion.copy(rest);
      p.rotateZ(-Math.sign(p.position.x*p.position.z)*Math.PI/2*(1-ease((u-.82)/.11)));
    }
    for(const part of parts) {
      if(part.name!=='Perimeter seal') continue;
      part.scale.y=Math.max(.001,closed);
      part.position.y=2.18*(1-closed);
    }
    aim(camera,[1.84+3.71*u,1.55+1.26*u,10.84+1.94*u],[0,1.33,2.5]);
  };
}

export function shot(index) {
  const [start,title,caption,build]=chapters[index];
  const stop=chapters[index+1]?.[0]??duration;
  const root=group(null,title);
  const pose=build(root);
  return {root,title,caption,update(time,camera){pose(clamp((time-start)/(stop-start)),camera);}};
}
