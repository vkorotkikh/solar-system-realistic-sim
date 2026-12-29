// World-space position based dynamics. The live animation supplies the initial
// transforms, including each joint's roll. All distances in m, time in s.
import { Euler, Quaternion, Vector3 } from 'three';

const step = 1/90;
const v = (x,y,z) => new Vector3(x,y,z);
const armA = v(), armB = v(), n = v(), torqueA = v(), torqueB = v(), tangent = v();
const dq = new Quaternion(), local = new Quaternion(), angles = new Euler(0,0,0,'YXZ');
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));

function spin(body,axis,amount) {
  const k = amount*.5;
  dq.set(axis.x*k,axis.y*k,axis.z*k,1).normalize();
  body.q.premultiply(dq).normalize();
}

// Split corrections at contact points according to inverse mass and moment
// of inertia. Off-centre hits and contacts rotate the part about its centre.
function push(a,b,distance) {
  torqueA.crossVectors(armA,n);
  let scale = a.w+a.invI*torqueA.lengthSq();
  if (b) {
    torqueB.crossVectors(armB,n);
    scale += b.w+b.invI*torqueB.lengthSq();
  }
  const impulse = distance/scale;
  a.p.addScaledVector(n,impulse*a.w);
  spin(a,torqueA,impulse*a.invI);
  if (b) {
    b.p.addScaledVector(n,-impulse*b.w);
    spin(b,torqueB,-impulse*b.invI);
  }
}

// Infer the elbow hinge from the current bend plane. The arms can be
// twisted very differently when shouldering and when carrying the rifle.
function elbow(upper,arm) {
  const rest = upper.q.clone().invert().multiply(arm.q);
  const forward = v(0,0,-1).applyQuaternion(rest);
  const bend = Math.acos(clamp(-forward.z,-1,1));
  forward.z = 0;
  if (forward.lengthSq()<1e-6) forward.x = 1;
  forward.normalize();
  const axis = v(forward.y,-forward.x,0);
  rest.premultiply(dq.setFromAxisAngle(axis,-bend));
  return {axis,forward,rest};
}

function constrain({a,b,anchor,socket,limit}) {
  if (limit) {
    local.copy(a.q).invert().multiply(b.q);
    if (limit.axis) {
      n.set(0,0,-1).applyQuaternion(local);
      const bend = Math.atan2(n.dot(limit.forward),-n.z);
      local.setFromAxisAngle(limit.axis,clamp(bend,0,2.66)).multiply(limit.rest);
    } else {
      angles.setFromQuaternion(local);
      const [x,y0,y1,z] = limit;
      angles.x = clamp(angles.x,-x,x);
      angles.y = clamp(angles.y,y0,y1);
      angles.z = clamp(angles.z,-z,z);
      local.setFromEuler(angles);
    }
    local.premultiply(a.q).multiply(dq.copy(b.q).invert());
    n.set(local.x,local.y,local.z);
    const k = (local.w<0 ? -1.6 : 1.6)/(a.invI+b.invI);
    spin(a,n,-k*a.invI);
    spin(b,n,k*b.invI);
  }
  armA.copy(anchor).applyQuaternion(a.q);
  armB.copy(socket).applyQuaternion(b.q);
  n.subVectors(b.p,a.p).add(armB).sub(armA);
  const d = n.length();
  if (d>1e-6) {
    n.divideScalar(d);
    push(a,b,d);
  }
}

function contact(body,offset,x,y,z,depth) {
  n.set(x,y,z);
  push(body,null,depth);
  // Limit tangential correction to Coulomb friction at this contact.
  tangent.copy(offset).applyQuaternion(body.prevQ).add(body.prevP).sub(body.p).sub(armA);
  tangent.addScaledVector(n,-tangent.dot(n));
  const slip = tangent.length();
  if (slip>1e-6) {
    n.copy(tangent).divideScalar(slip);
    push(body,null,Math.min(slip,depth*body.friction));
  }
}

// Extend the collision spheres to small protrusions (magazines, soles,
// pockets). Keep a few extreme points from the baked local meshes.
function supports(node,centre) {
  const offsets = [];
  for (const child of node.children) {
    if (child.name==='glove') {
      for (const point of supports(child,v())) offsets.push(point.applyMatrix4(child.matrix).sub(centre));
    }
    if (!child.isMesh || child.material.transparent) continue;
    const {array} = child.geometry.attributes.position;
    const points = new Set();
    // Shallow slopes catch the pack edges and front magazine pouches.
    const xs = node.name==='trunk' ? [-5,-1,0,1,5] : [-1,0,1];
    for (const x of xs) for (let y=-1;y<=1;y++) for (let z=-1;z<=1;z++) {
      if (!x && !y && !z) continue;
      let best = -Infinity, index;
      for (let i=0;i<array.length;i+=3) {
        const d = x*array[i]+y*array[i+1]+z*array[i+2];
        if (d>best) { best = d; index = i; }
      }
      points.add(index);
    }
    for (const i of points) offsets.push(v().fromArray(array,i).applyMatrix4(child.matrix).sub(centre));
  }
  return offsets;
}

function collide(body,bounds,panels) {
  const {p,q} = body;
  for (const {offset,r} of body.contacts) {
    armA.copy(offset).applyQuaternion(q);
    const x = p.x+armA.x, y = p.y+armA.y, z = p.z+armA.z;
    if (z<r) contact(body,offset,0,0,1,r-z);
    if (bounds) {
      if (x<bounds.minX+r) contact(body,offset,1,0,0,bounds.minX+r-x);
      if (x>bounds.maxX-r) contact(body,offset,-1,0,0,x-bounds.maxX+r);
      if (y<bounds.minY+r) contact(body,offset,0,1,0,bounds.minY+r-y);
      if (y>bounds.maxY-r) contact(body,offset,0,-1,0,y-bounds.maxY+r);
    }
    for (const box of panels) {
      const dz = box.height+r-z;
      if (dz<=0) continue;
      const dx = box.hx+r-Math.abs(x-box.x);
      if (dx<=0) continue;
      const dy = box.hy+r-Math.abs(y-box.y);
      if (dy<=0) continue;
      if (dz<dx && dz<dy) contact(body,offset,0,0,1,dz);
      else if (dx<dy) contact(body,offset,x<box.x ? -1 : 1,0,0,dx);
      else contact(body,offset,0,y<box.y ? -1 : 1,0,dy);
    }
  }
}

// Keep distal limbs and the released carbine outside the vest and helmet.
function separate(a,b) {
  for (const s of a.shape) {
    armA.copy(s.offset).applyQuaternion(a.q);
    for (const t of b.shape) {
      armB.copy(t.offset).applyQuaternion(b.q);
      n.subVectors(a.p,b.p).add(armA).sub(armB);
      const min = .94*(s.r+t.r), d2 = n.lengthSq();
      if (d2<min*min && d2>1e-10) {
        const d = Math.sqrt(d2);
        n.divideScalar(d);
        push(a,b,min-d);
      }
    }
  }
}

function advance(body,gravity) {
  const {p,q,prevQ,prevP,velocity,omega} = body;
  prevP.copy(p);
  prevQ.copy(q);
  velocity.z -= gravity*step;
  p.addScaledVector(velocity,step);
  spin(body,omega,step);
}

function measure(body,damping) {
  const {p,q,prevQ,prevP,velocity,omega} = body;
  velocity.subVectors(p,prevP).multiplyScalar(damping/step).clampLength(0,7);
  dq.copy(prevQ).invert().premultiply(q);
  omega.set(dq.x,dq.y,dq.z).multiplyScalar(1.91*damping/step).clampLength(0,14);
  return velocity.lengthSq()+.03*omega.lengthSq();
}

function motion(vector) {
  if (!Number.isFinite(vector?.x) || !Number.isFinite(vector.y)) return v();
  return v(vector.x,vector.y,Number.isFinite(vector.z) ? vector.z : 0).clampLength(0,3);
}

export function ragdoll(rig,field) {
  const bodies = [], joints = [], pairs = [], nearby = [];
  const {root,trunk,head,marker,limbs} = rig;
  const {bounds,panels=[],gate} = field?.plan ?? {};
  const gravity = 9.80665*(field?.plan?.kind==='ship' ? .38 : 1);
  let elapsed = 0, remainder = 0, quiet = 0, opened, torso, gun;

  function part(node,mass,centre,gyration,shape,friction=.56) {
    const q = node.getWorldQuaternion(new Quaternion());
    const p = node.getWorldPosition(v()).add(armA.copy(centre).applyQuaternion(q));
    const body = {
      node,p,q,friction,pivot:centre.clone().negate(),prevP:v(),prevQ:new Quaternion(),
      w:1/mass,invI:1/(mass*gyration*gyration),velocity:v(),omega:v(),
      shape:shape.map(([x,y,z,r]) => ({offset:v(x,y,z).sub(centre),r})),
      startP:node.position.clone(),startQ:node.quaternion.clone(),
    };
    const points = supports(node,centre).map(offset => ({offset,r:.005}));
    body.contacts = points.concat(body.shape);
    bodies.push(body);
    return body;
  }

  function join(a,b,limit,height=0) {
    const socket = b.pivot.clone();
    socket.z += height;
    const anchor = socket.clone().applyQuaternion(b.q).add(b.p).sub(a.p).applyQuaternion(dq.copy(a.q).invert());
    joints.push({a,b,anchor,socket,limit});
  }

  function start(target) {
    if (bodies.length) return;
    opened = gate?.open;
    root.updateWorldMatrix(true,true);
    torso = part(trunk,34,v(0,0,.34),.27,[
      [0,0,.055,.175],[-.005,-.055,.395,.216],[-.005,.055,.395,.216],[0,0,.565,.165],
    ]);
    const helmet = part(head,6,v(),.14,[[.005,0,0,.154]]);
    join(torso,helmet,[.46,-.44,.65,.87],-.164);
    gun = part(marker,4,v(.2,0,-.035),.157,[
      [.019,0,-.004,.03],[.046,0,-.05,.054],[.063,0,-.18,.047],
      [.328,0,-.14,.04],[.22,0,.021,.06],[.30,0,-.025,.049],[.47,0,0,.03],
    ]);
    pairs.push([gun,torso],[gun,helmet]);
    let other;
    for (const limb of limbs) {
      const thigh = part(limb.thigh,9,v(0,0,-.19),.16,[
        [0,0,-.011,.112],[0,0,-.188,.11],[0,0,-.357,.094],
      ]);
      const shin = part(limb.shin,5,v(0,0,-.19),.16,[
        [.012,0,0,.095],[0,0,-.178,.084],[0,0,-.334,.073],
      ]);
      const boot = part(limb.foot,2,v(.045,0,-.026),.112,[
        [-.016,0,-.024,.076],[.125,0,-.024,.076],
      ]);
      const upper = part(limb.upper,3.2,v(0,0,-.15),.13,[
        [0,0,-.03,.103],[0,0,-.145,.098],[0,0,-.263,.08],
      ]);
      const arm = part(limb.forearm,2.3,v(0,0,-.17),.13,[
        [0,0,0,.074],[0,0,-.145,.071],[0,0,-.315,.071],
      ],.26);
      join(torso,thigh,[.78,-1.92,.44,.59]);
      join(thigh,shin,[.10,0,2.46,.14]);
      join(shin,boot,[.31,-.58,.82,.47]);
      join(torso,upper);
      join(upper,arm,elbow(upper,arm));
      pairs.push([arm,torso],[arm,helmet],[arm,thigh],[gun,thigh]);
      if (other) pairs.push([shin,other.shin],[thigh,other.thigh],[boot,other.boot],[arm,other.arm]);
      other = {thigh,shin,boot,arm};
      // Loss of muscle tone unlocks a straight leg even at a standstill.
      thigh.omega.set(0,-1.35,0).applyQuaternion(torso.q);
      shin.omega.set(0,1.7,0).applyQuaternion(torso.q);
      arm.velocity.set(.22,limb.side*.6,0).applyQuaternion(torso.q);
    }

    const direction = motion(target?.impact?.direction).normalize();
    if (!direction.lengthSq()) direction.set(-1,.16,0).applyQuaternion(torso.q).normalize();
    const point = target?.impact?.point;
    const hit = Number.isFinite(point?.x+point?.y+point?.z) ? point : torso.p;
    const movement = motion(target?.velocity);
    const force = target?.impact?.weapon==='missile' ? 1.6 : 1;
    for (const body of bodies) {
      const proximity = 1/(1+6*body.p.distanceToSquared(hit));
      body.velocity.add(movement).addScaledVector(direction,(.24+1.31*proximity)*force);
      body.omega.addScaledVector(n.copy(hit).sub(body.p).clampLength(0,.4).cross(direction),10*proximity*force);
    }
    gun.velocity.add(v(.36,-.91,.02).applyQuaternion(torso.q));
    gun.omega.add(v(4,2,-1).applyQuaternion(torso.q));
  }

  function simulate() {
    for (const body of bodies) advance(body,gravity);
    nearby.length = 0;
    const origin = torso.p;
    for (const panel of panels) {
      if (panel.open) continue;
      if ((Math.abs(panel.x-origin.x)<panel.hx+1.7 && Math.abs(panel.y-origin.y)<panel.hy+1.7) ||
          (Math.abs(panel.x-gun.p.x)<panel.hx+.48 && Math.abs(panel.y-gun.p.y)<panel.hy+.48)) nearby.push(panel);
    }
    for (let pass=0;pass<7;pass++) {
      for (const joint of joints) constrain(joint);
      for (const [a,b] of pairs) separate(a,b);
      for (const body of bodies) collide(body,bounds,nearby);
    }
    // Correct any initial overlap with the vest without converting the
    // displacement of the released stock into launch velocity.
    if (elapsed===0) {
      elapsed += step;
      return;
    }
    let peak = 0;
    const damping = .992-clamp((elapsed-1.12)*.08,0,.1);
    for (const body of bodies) peak = Math.max(peak,measure(body,damping));
    quiet = peak<.0036 ? quiet+step : 0;
    elapsed += step;
  }

  function update(dt) {
    if (!bodies.length || !Number.isFinite(dt) || dt<=0) return;
    if (opened!==gate?.open) {
      opened = gate?.open;
      if (nearby.includes(gate)) elapsed = quiet = 0;
    }
    if (quiet>.24 || elapsed>4) return;
    remainder += Math.min(dt,.2);
    while (remainder+1e-9>=step && quiet<=.24 && elapsed<=4) {
      simulate();
      remainder -= step;
    }
    // Update parents before children. The head is local to the trunk.
    for (const {node,p,q,pivot} of bodies) {
      node.position.copy(pivot).applyQuaternion(q).add(p);
      node.parent.worldToLocal(node.position);
      node.quaternion.copy(q).premultiply(node.parent.getWorldQuaternion(dq).invert());
    }
  }

  function reset() {
    for (const {node,startP,startQ} of bodies) {
      node.position.copy(startP);
      node.quaternion.copy(startQ);
    }
    bodies.length = joints.length = pairs.length = nearby.length = 0;
    torso = gun = undefined;
    elapsed = quiet = remainder = 0;
  }
  return {start,update,reset};
}
