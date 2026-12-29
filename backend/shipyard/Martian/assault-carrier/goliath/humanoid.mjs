// CQB practice chassis. Local +X is forward, +Y is left, +Z is up.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, loft, rod } from './kit.mjs';

// Bake the different finishes into one vertex-coloured mesh per joint.
function bake(group) {
  const pieces = group.children.map(part => {
    part.updateMatrix();
    const g = part.geometry;
    g.applyMatrix4(part.matrix);
    g.deleteAttribute('uv');
    const data = new Float32Array(3*g.attributes.position.count);
    for (let i=0;i<data.length;i+=3) part.material.color.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    return g.index ? g.toNonIndexed() : g;
  });
  group.clear();
  return mergeGeometries(pieces);
}

function hardware() {
  const g = new T.Group();
  const signal = new T.MeshBasicMaterial({color:0xff4913});
  const ivory = new T.MeshBasicMaterial({color:0xffefd0});
  const visor = new T.MeshBasicMaterial({color:0x071325});
  const black = 'rubber', metal = 'edge', silver = 'steel';
  const parts = {};

  // Hip casting, telescoping spine, rib cage and two-sided scoring disc.
  box(g,black,0,0,.02,.237,.394,.19,.042);
  box(g,metal,.089,0,.014,.097,.29,.143,.035);
  rod(g,metal,[0,0,.09],[0,0,.24],.098);
  for (let i=0;i<4;i++) {
    box(g,i===3 ? silver : black,0,0,.12+.04*i,.232,.325,.033,.012);
  }
  loft(g,metal,[
    [.202,.115,.14],[.29,.125,.177],[.538,.125,.213],[.628,.085,.122],
  ],12);
  loft(g,signal,[
    [.256,.14,.179],[.306,.16,.224],[.515,.16,.252],[.598,.123,.219],[.635,.103,.14],
  ],16);
  rod(g,black,[0,0,.62],[0,0,.791],.084);
  rod(g,metal,[0,0,.627],[0,0,.66],.097);
  rod(g,silver,[0,0,.668],[0,0,.684],.086);
  for (const s of [-1,1]) {
    box(g,black,0,s*.226,.565,.19,.112,.142,.03);
    box(g,ivory,0,s*.181,.59,.231,.046,.056,.012);
    box(g,black,0,s*.18,.092,.245,.049,.084,.014);
    rod(g,black,[s*.146,0,.414],[s*.167,0,.414],.133,24);
    rod(g,ivory,[s*.167,0,.414],[s*.17,0,.414],.11,24);
    rod(g,black,[s*.17,0,.414],[s*.174,0,.414],.076,24);
    rod(g,signal,[s*.174,0,.414],[s*.177,0,.414],.044,16);
    for (let j=0;j<3;j++) {
      box(g,black,.145,s*.155,.367+j*.037,.019,.054,.016);
      box(g,black,-.145,s*.155,.367+j*.037,.019,.054,.016);
    }
  }
  parts.trunk = bake(g);

  // The sensor slit stays readable above half-height panels.
  loft(g,black,[
    [-.141,.062,.076],[-.101,.113,.114],[.068,.126,.129],[.125,.097,.113],
  ],16);
  box(g,visor,.097,0,.006,.092,.257,.105,.033);
  box(g,signal,.006,0,.095,.275,.274,.099,.04);
  box(g,ivory,.022,0,.139,.185,.043,.014);
  box(g,signal,.092,0,-.082,.078,.16,.063,.016);
  for (let i=-2;i<=2;i++) box(g,black,.13,.021*i,-.081,.009,.01,.037);
  for (const s of [-1,1]) {
    rod(g,metal,[0,s*.109,0],[0,s*.148,0],.079);
    rod(g,ivory,[0,s*.148,0],[0,s*.155,0],.061);
    rod(g,black,[0,s*.155,0],[0,s*.158,0],.037);
    box(g,ivory,.079,s*.103,-.052,.103,.047,.057,.013);
  }
  rod(g,metal,[.137,0,.012],[.149,0,.012],.049,16);
  rod(g,black,[.149,0,.012],[.155,0,.012],.041,16);
  parts.head = bake(g);
  box(g,ivory,.144,0,.012,.014,.2,.027,.006);
  rod(g,ivory,[.153,0,.012],[.158,0,.012],.032,16);
  parts.sensor = bake(g);

  // The long bones are modelled along -Z, starting at the proximal pivot.
  function hinge(radius) {
    rod(g,black,[0,-radius,0],[0,radius,0],radius);
    for (const s of [-1,1]) {
      rod(g,silver,[0,s*radius,0],[0,s*radius*1.1,0],radius*.72);
      rod(g,black,[0,s*radius*1.1,0],[0,s*radius*1.13,0],radius*.34);
    }
  }
  hinge(.084);
  rod(g,metal,[0,0,0],[0,0,-.432],.069);
  box(g,black,0,0,-.214,.176,.176,.27,.039);
  box(g,signal,.052,0,-.201,.091,.167,.204,.032);
  box(g,ivory,.064,0,-.245,.072,.169,.036,.009);
  parts.thigh = bake(g);
  hinge(.082);
  box(g,metal,.058,0,0,.084,.16,.154,.033);
  box(g,ivory,.091,0,0,.034,.129,.079,.012);
  rod(g,silver,[0,0,0],[0,0,-.432],.051);
  box(g,black,0,0,-.203,.151,.146,.242,.028);
  box(g,signal,.052,0,-.189,.075,.136,.186,.024);
  box(g,black,0,0,-.373,.133,.129,.057,.013);
  parts.shin = bake(g);
  hinge(.063);
  box(g,black,.044,0,-.078,.299,.183,.044,.012);
  box(g,metal,.03,0,-.027,.272,.169,.102,.032);
  box(g,black,.141,0,-.037,.106,.171,.067,.021);
  parts.foot = bake(g);

  ball(g,black,0,0,0,.09,.09,.09,12);
  rod(g,silver,[0,0,-.02],[0,0,-.304],.053);
  box(g,signal,0,0,-.049,.197,.182,.199,.051);
  box(g,ivory,0,0,-.097,.199,.184,.042,.013);
  rod(g,black,[0,0,-.148],[0,0,-.243],.069);
  parts.upper = bake(g);
  ball(g,black,0,0,0,.071,.071,.071,12);
  rod(g,silver,[0,0,0],[0,0,-.304],.045);
  rod(g,metal,[0,0,-.064],[0,0,-.22],.071);
  rod(g,signal,[0,0,-.076],[0,0,-.119],.072);
  rod(g,black,[0,0,-.224],[0,0,-.271],.057);
  parts.forearm = bake(g);

  // Short pressure-fed marker with a bright safety collar. Hands and
  // grips stay rigidly attached while both elbows follow the marker.
  box(g,black,.047,0,-.043,.185,.074,.117,.018);
  box(g,metal,.211,0,-.026,.273,.102,.115,.018);
  box(g,black,.218,0,.034,.216,.073,.026);
  box(g,black,.183,0,-.116,.063,.061,.161,.01);
  rod(g,black,[.31,0,0],[.49,0,0],.046);
  rod(g,signal,[.435,0,0],[.497,0,0],.048);
  rod(g,black,[.497,0,0],[.5,0,0],.029);
  rod(g,black,[.286,0,-.073],[.422,0,-.073],.05);
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) box(g,black,.229+.024*i,side*.051,0,.014,.006,.037);
    const x = side>0 ? .325 : .182;
    box(g,black,x,side*.027,-.115,.103,.099,.11,.025);
    for (let i=0;i<3;i++) box(g,metal,x,side*.068,-.14+.026*i,.082,.024,.021);
  }
  parts.marker = bake(g);
  return parts;
}

const down = new T.Vector3(0,0,-1);
const axis = new T.Vector3(), bend = new T.Vector3();
function orient(mesh,to) {
  mesh.quaternion.setFromUnitVectors(down,axis.subVectors(to,mesh.position).normalize());
}

// Intersect two equal-radius spheres. Project the preferred knee/elbow
// direction onto their circle to prevent the joint flipping at full reach.
function solve(upper,lower,end,length,pole) {
  const start = upper.position;
  const span = axis.subVectors(end,start).length();
  axis.normalize();
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize();
  lower.position.lerpVectors(start,end,.5)
    .addScaledVector(bend,Math.sqrt(Math.max(0,length*length-.25*span*span)));
  orient(upper,lower.position);
  orient(lower,end);
}

let parts, users = 0;
export function humanoid(id) {
  parts ??= hardware();
  users++;
  const root = new T.Group();
  root.name = 'Practice chassis '+(id+1);
  const paint = new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.24});
  const light = new T.MeshBasicMaterial({toneMapped:false});
  function add(name,parent=root,material=paint) {
    const mesh = new T.Mesh(parts[name],material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = material===paint;
    parent.add(mesh);
    return mesh;
  }
  const trunk = add('trunk');
  const head = add('head',trunk);
  head.position.set(0,0,.856);
  const sensor = add('sensor',head,light);
  const marker = add('marker');
  const limbs = [-1,1].map(side => ({
    side, thigh:add('thigh'), shin:add('shin'), foot:add('foot'),
    upper:add('upper'), forearm:add('forearm'),
    elbow:new T.Vector3(.45,1,-1),
    grip:new T.Vector3(side>0 ? .325 : .182,side*.055,-.115),
  }));
  const knee = new T.Vector3(1,0,0), wrist = new T.Vector3();
  const seed = id*.317%1;
  let last = 0, health = 100, hit = 0, phase = seed, forward = 0, lateral = 0, ready = 0;

  function update(time,target,dt) {
    const {position,yaw,velocity,aim,flash} = target;
    if (time<last || target.health>health) {
      phase = seed;
      hit = forward = lateral = ready = 0;
    }
    last = time;
    hit = target.health<health ? 1 : Math.max(0,hit-dt*4.8);
    health = target.health;
    root.visible = health>0;
    if (!root.visible) return;
    root.position.set(position.x,position.y,0);
    root.rotation.z = yaw;

    // Distance-driven stride in the facing frame, including backpedalling.
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const blend = 1-Math.exp(-dt*16);
    forward += (velocity.x*c+velocity.y*s-forward)*blend;
    lateral += (velocity.y*c-velocity.x*s-lateral)*blend;
    const pace = Math.hypot(forward,lateral);
    const walk = Math.min(1,pace/1.25);
    const stride = Math.max(1.25,pace)/4;
    phase = (phase+dt*stride/.255)%1;
    const beat = phase*2*Math.PI;
    const breath = Math.sin(time*2.2+seed*6);
    const sway = walk*Math.sin(beat);
    const impact = hit*Math.sin((1-hit)*4);
    const kick = flash/.09;
    ready = Math.max(aim,ready-dt*3);
    trunk.position.set(0,.019*sway,.962-.017*walk-.022*walk*Math.cos(beat)**2);
    trunk.rotation.set(.032*sway,.049*walk-.154*impact+.009*breath,.091*sway);
    head.rotation.set(0,.021*breath,.18*(1-ready)*Math.sin(1.4*time+id)-.091*sway);
    paint.emissive.setRGB(.7*hit**3,.11*hit**3,.032*hit**3);
    light.color.setRGB(1,.58*(1-ready)+.04,.012);
    sensor.scale.y = 1+.2*ready;
    sensor.scale.z = 1+.47*ready+.35*kick;
    marker.position.set(.06-.037*kick-.045*impact,-.12,
      1.715-(1-ready)*(.195+.013*breath+.014*walk)-.04*impact);
    marker.rotation.y = (1-ready)*.49-.093*kick;

    for (const {side,thigh,shin,foot,upper,forearm,elbow,grip} of limbs) {
      const step = (phase+(side>0 ? .5 : 0))%1;
      // Stance travels at deck speed. Ease the swinging boot back to
      // the next heel strike, keeping the soles apart when strafing.
      const u = 2*step-1;
      const arc = u>0 ? Math.sin(Math.PI*u)**2 : 0;
      const travel = (u>0 ? -1+2*u*u*(3-2*u) : -1-2*u)*.255/Math.max(1.25,pace);
      thigh.position.set(0,.139*side,trunk.position.z);
      foot.position.set(forward*travel,side*.15+.23*lateral*travel,.1+.13*walk*arc);
      foot.rotation.y = .33*arc*Math.cos(Math.PI*u)*forward/Math.max(1.25,pace);
      solve(thigh,shin,foot.position,.432,knee);

      upper.position.set(.015,side*.293,.561).applyQuaternion(trunk.quaternion).add(trunk.position);
      wrist.copy(grip).applyQuaternion(marker.quaternion).add(marker.position);
      if (side<0) elbow.set(-.15*(1-ready),-.17-.26*ready,-1);
      solve(upper,forearm,wrist,.304,elbow);
    }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    paint.dispose();
    light.dispose();
    if (!--users) {
      for (const geometry of Object.values(parts)) geometry.dispose();
      parts = undefined;
    }
  }
  return {root,update,dispose};
}
