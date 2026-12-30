// CQB practice chassis. Local +X is forward, +Y is left, +Z is up.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ball, box, loft, rod } from './kit.mjs';
import { createInfantryStride, solve } from './infantryStride.mjs';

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
  const g = new T.Group(), parts = {};
  const signal = new T.MeshBasicMaterial({color:0xf36324});
  const shell = new T.MeshBasicMaterial({color:0x983c2a});
  const trim = new T.MeshBasicMaterial({color:0xe3d7b7});
  const glass = new T.MeshBasicMaterial({color:0x0c1622});
  const black = 'rubber', cloth = 'weave', plate = 'plate', edge = 'edge';

  // Padded pressure liner, high collar, overlapping abdominal scales and belt.
  loft(g,cloth,[
    [-.082,.07,.114],[.012,.135,.194],[.156,.121,.172],
    [.32,.144,.204],[.565,.143,.232],[.644,.112,.175],[.70,.094,.103],
  ],16);
  loft(g,black,[[.632,.131,.145],[.684,.129,.136],[.771,.087,.088]],16);
  loft(g,plate,[[.596,.159,.215],[.637,.156,.212],[.682,.135,.156],[.699,.132,.144]],16);
  loft(g,edge,[[.676,.141,.169],[.684,.137,.16]],16);
  box(g,black,.144,0,.644,.038,.102,.086,.014).rotation.y = -.29;
  box(g,edge,.165,0,.642,.01,.071,.042).rotation.y = -.29;
  for (const s of [-1,1]) {
    box(g,black,0,s*.197,.621,.198,.083,.084,.016);
    box(g,plate,0,s*.197,.649,.165,.074,.04,.01);
    box(g,shell,0,s*.198,.669,.085,.069,.008);
  }
  for (let i=0;i<3;i++) {
    const z = .136+.056*i;
    loft(g,plate,[[z,.14,.184],[z+.022,.153,.192],[z+.054,.142,.19]],12);
  }
  loft(g,black,[[.046,.149,.207],[.126,.14,.202]],16);
  box(g,edge,.147,0,.086,.027,.113,.067,.008);
  box(g,black,.162,0,.086,.012,.078,.043);
  box(g,signal,.169,0,.086,.004,.057,.014);

  // Front and rear strike plates. The red ceramic and safety tape identify
  // range opposition even when the rifle hides the front of the vest.
  loft(g,plate,[
    [.25,.152,.194],[.29,.17,.214],[.498,.166,.224],[.594,.13,.212],[.63,.115,.174],
  ],16);
  for (const s of [-1,1]) {
    loft(g,shell,[
      [.315,.029,.137,s*.146,0,.36],[.345,.038,.183,s*.146,0,.36],
      [.47,.046,.18,s*.141,0,.36],[.571,.041,.127,s*.118,0,.36],
      [.608,.036,.089,s*.103,0,.36],
    ],12);
    for (const j of [-1,1]) {
      box(g,signal,s*.177,j*.085,.512,.014,.117,.041).rotation.set(j*.34,-s*.28,0);
      box(g,trim,s*.184,j*.085,.484,.012,.116,.009).rotation.set(j*.34,-s*.28,0);
      box(g,black,s*.121,j*.172,.578,.069,.059,.147,.012).rotation.y = -.51*s;
      box(g,edge,s*.159,j*.172,.56,.018,.068,.04).rotation.y = -.51*s;
      box(g,black,s*.14,j*.172,.599,.013,.043,.016).rotation.y = -.51*s;
      box(g,black,s*.164,j*.113,.265,.063,.087,.139);
      box(g,plate,s*.197,j*.113,.288,.008,.079,.078);
      box(g,edge,s*.202,j*.113,.253,.008,.032,.033);
      box(g,cloth,s*.073,j*.18,.1,.101,.076,.128);
      box(g,plate,s*.073,j*.218,.129,.092,.009,.041);
      box(g,edge,s*.073,j*.224,.11,.027,.008,.029);
    }
    for (let i=0;i<4;i++) {
      box(g,black,s*.185,0,.367+.022*i,.011,.117,.01);
    }
  }
  box(g,plate,-.182,0,.381,.061,.154,.202,.014);
  for (let i=0;i<5;i++) box(g,black,-.214,0,.347+.022*i,.008,.118,.013);
  box(g,signal,-.212,0,.314,.008,.088,.014);
  parts.trunk = bake(g);

  // Sloped helmet with an inset wraparound face shield, cheek filters,
  // comms housings, brow lip and a recessed status strip.
  loft(g,black,[
    [-.142,.085,.084,.019],[-.105,.117,.115,.012],[.025,.129,.13],[.094,.104,.112],
  ],16);
  loft(g,glass,[
    [-.056,.065,.082,.069],[-.017,.085,.13,.061],[.061,.078,.128,.062],
  ],16);
  loft(g,shell,[
    [-.057,.063,.13,-.061],[.04,.113,.143,-.021],[.071,.132,.14],
    [.112,.114,.121,-.006],[.142,.072,.082,-.014],[.149,.036,.041,-.013],
  ],20);
  loft(g,plate,[
    [.039,.109,.141,.033],[.057,.112,.148,.034],[.078,.115,.144,.022],
  ],16);
  loft(g,black,[
    [.034,.078,.129,.069],[.042,.084,.138,.067],
  ],16);
  loft(g,plate,[
    [-.138,.051,.066,.068],[-.11,.064,.081,.078],[-.047,.045,.053,.107],
    [-.032,.04,.026,.114],
  ],12);
  for (let i=0;i<3;i++) box(g,black,.146+.004*i,0,-.098+.017*i,.009,.065,.01);
  for (const s of [-1,1]) {
    box(g,plate,.076,s*.088,-.066,.11,.052,.088,.015).rotation.set(.3*s,.39,-.45*s);
    box(g,black,-.026,.126*s,-.017,.106,.035,.121,.015).rotation.y = .24;
    box(g,plate,-.023,.144*s,-.016,.078,.011,.092).rotation.y = .24;
    box(g,signal,-.017,.151*s,.002,.074,.006,.025).rotation.y = .24;
    box(g,trim,-.011,.129*s,.087,.068,.011,.014).rotation.x = .45*s;
    box(g,black,.14,.04*s,.012,.018,.081,.024).rotation.z = -.22*s;
    box(g,black,.12,.089*s,.012,.021,.038,.024).rotation.z = -.65*s;
  }
  box(g,plate,.119,0,.085,.035,.054,.045,.007).rotation.y = -.48;
  box(g,black,.139,0,.086,.008,.031,.021).rotation.y = -.48;
  box(g,plate,-.133,0,.017,.029,.129,.08,.009);
  box(g,signal,-.149,0,.028,.005,.106,.022);
  parts.head = bake(g);
  for (const s of [-1,1]) {
    box(g,trim,.15,.039*s,.012,.007,.069,.011).rotation.z = -.22*s;
    box(g,trim,.132,.089*s,.012,.006,.033,.011).rotation.z = -.58*s;
  }
  parts.sensor = bake(g);

  // Tapered limb sections run along -Z. A padded sleeve covers each joint.
  loft(g,cloth,[
    [-.44,.078,.077],[-.282,.092,.088],[-.115,.112,.109],[.027,.112,.104],
  ],12);
  loft(g,black,[[-.29,.1,.096],[-.252,.105,.102]],12);
  loft(g,black,[[-.16,.116,.113],[-.12,.119,.117]],12);
  loft(g,plate,[
    [-.35,.042,.061,.057],[-.312,.06,.084,.061],[-.135,.068,.102,.062],
    [-.091,.053,.075,.075],
  ],12);
  loft(g,shell,[
    [-.307,.017,.042,.112],[-.257,.021,.07,.112],
    [-.159,.021,.075,.117],[-.127,.015,.067,.121],
  ],10);
  for (let i=0;i<3;i++) box(g,black,.133,0,-.254+.019*i,.007,.073,.008);
  box(g,signal,.139,0,-.158,.009,.092,.019);
  parts.thigh = bake(g);
  loft(g,cloth,[
    [-.442,.063,.063],[-.32,.073,.072],[-.186,.095,.087,-.015],[0,.085,.083],
  ],12);
  loft(g,plate,[
    [-.36,.054,.064,.025],[-.32,.069,.079,.026],[-.126,.075,.087,.029],
    [-.087,.067,.08,.018],
  ],12);
  box(g,edge,.097,0,-.224,.012,.045,.14).rotation.y = .052;
  loft(g,black,[[-.345,.092,.087,.013],[-.316,.094,.09,.013]],12);
  loft(g,black,[[-.145,.109,.098,.006],[-.112,.109,.098,.006]],12);
  ball(g,black,0,0,0,.087,.084,.086,10);
  loft(g,edge,[
    [-.102,.041,.055,.064],[-.054,.053,.085,.062],[.042,.056,.087,.067],
    [.084,.034,.061,.061],
  ],10);
  box(g,plate,.118,0,-.005,.027,.108,.086,.013);
  box(g,signal,.131,0,.019,.004,.077,.012);
  parts.shin = bake(g);
  loft(g,black,[
    [-.1,.137,.081,.045,0,.49],[-.064,.14,.084,.045,0,.49],
    [-.021,.132,.081,.042],[.04,.083,.077],[.122,.081,.074],
  ],12);
  box(g,plate,.123,0,-.047,.121,.147,.063,.02);
  loft(g,cloth,[[.095,.078,.072],[.134,.07,.068],[.15,.044,.051]],12);
  loft(g,edge,[[-.079,.139,.084,.045,0,.49],[-.071,.141,.085,.045,0,.49]],12);
  box(g,plate,0,0,.061,.171,.157,.043,.013);
  for (let i=0;i<3;i++) box(g,edge,.073+i*.013,0,.031-i*.017,.018,.106,.013);
  parts.foot = bake(g);

  loft(g,cloth,[[-.328,.071,.068],[-.18,.089,.08],[0,.09,.088],[.043,.071,.068]],12);
  loft(g,shell,[
    [-.16,.086,.084],[-.138,.107,.098],[-.018,.109,.101],
    [.045,.098,.095],[.079,.064,.064],
  ],12);
  loft(g,signal,[[-.124,.11,.1],[-.081,.112,.103]],12);
  loft(g,trim,[[-.077,.111,.102],[-.068,.111,.102]],12);
  rod(g,black,[0,0,-.227],[0,0,-.187],.089);
  parts.upper = bake(g);
  ball(g,black,0,0,0,.074,.072,.077,10);
  loft(g,cloth,[[-.325,.053,.051],[-.119,.073,.067],[0,.068,.069]],12);
  loft(g,plate,[
    [-.259,.06,.058],[-.146,.082,.081],[-.063,.077,.076],[-.039,.071,.072],
  ],10);
  loft(g,shell,[[-.235,.071,.07],[-.198,.078,.076]],10);
  rod(g,black,[0,0,-.296],[0,0,-.262],.062);
  parts.forearm = bake(g);

  // Compact training carbine. The bore ends at x=.5, shared with droneFire.
  // Glove knuckles wrap the two grips and stay fixed to the receiver.
  box(g,black,.046,0,-.057,.173,.063,.075,.011).rotation.y = -.29;
  box(g,plate,.002,0,-.109,.047,.062,.09).rotation.y = -.11;
  box(g,plate,.125,0,-.013,.174,.08,.087,.009);
  box(g,black,.255,0,-.011,.221,.071,.084,.007);
  box(g,plate,.321,0,-.002,.143,.084,.092,.009);
  box(g,black,.208,0,.037,.302,.046,.018);
  box(g,plate,.205,0,.063,.077,.057,.049);
  box(g,glass,.246,0,.064,.008,.041,.029);
  box(g,plate,.245,0,-.119,.061,.051,.163,.008).rotation.y = -.16;
  for (let i=0;i<3;i++) box(g,black,.255,0,-.154-.015*i,.054,.054,.007);
  rod(g,edge,[.376,0,0],[.456,0,0],.021);
  rod(g,black,[.427,0,0],[.496,0,0],.032);
  rod(g,signal,[.45,0,0],[.477,0,0],.034);
  rod(g,black,[.496,0,0],[.5,0,0],.019);
  for (const side of [-1,1]) {
    for (let i=0;i<6;i++) box(g,black,.269+.02*i,side*.043,0,.011,.004,.032);
    box(g,edge,.131,side*.042,0,.077,.006,.022);
    const x = side>0 ? .325 : .158;
    box(g,black,x,0,-.096,.05,.043,.122);
    box(g,black,x,side*.029,-.105,.089,.082,.097,.023);
    box(g,plate,x,side*.068,-.103,.064,.014,.074,.007);
    for (let i=0;i<4;i++) box(g,cloth,x+.034,side*.006,-.133+.02*i,.034,.091,.017);
  }
  parts.marker = bake(g);
  return parts;
}

let parts, users = 0;
export function humanoid(id) {
  parts ??= hardware();
  users++;
  const root = new T.Group();
  root.name = 'Practice chassis '+(id+1);
  const paint = new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.2});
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
  const sensor = add('sensor',head,light);
  const marker = add('marker');
  const limbs = [-1,1].map(side => ({
    side, thigh:add('thigh'), shin:add('shin'), foot:add('foot'),
    upper:add('upper'), forearm:add('forearm'),
    grip:new T.Vector3(side>0 ? .325 : .158,side*.055,-.105),
  }));
  const pole = new T.Vector3(), wrist = new T.Vector3();
  const seed = id*.317%1;
  const stride = createInfantryStride(trunk,limbs,seed);
  let last, health, hit, ready;

  function update(time,target,dt) {
    const {position,yaw,velocity,aim,flash} = target;
    dt = T.MathUtils.clamp(dt,0,.1);
    const fresh = last===undefined || time<last || target.health>health;
    if (fresh) {
      stride.reset();
      ready = hit = 0;
    }
    last = time;
    hit = !fresh && target.health<health ? 1 : Math.max(0,hit-dt*4.8);
    health = target.health;
    root.visible = health>0;
    if (!root.visible) return;
    const turn = fresh ? 0 : yaw-root.rotation.z;
    root.position.set(position.x,position.y,0);
    root.rotation.z = yaw;
    const {sway,walk,forward} = stride.update(dt,velocity,yaw,turn);
    const breath = Math.sin(time*2.2+seed*6);
    const impact = hit*Math.sin((1-hit)*4);
    const kick = (flash/.09)**2;

    // Hold a high guard between bursts. The visor telegraphs actual fire
    // readiness independently, so a reacquired target gets a full warning.
    const guard = target.visible ? .71 : target.contact ? .46 : 0;
    ready = Math.max(aim,T.MathUtils.damp(ready,guard,7,dt));
    const raised = ready*ready*(3-2*ready), rest = 1-raised;
    const pitch = (target.pitch ?? 0)*raised;
    const roll = .034*raised+.021*sway;
    const lean = .02+.022*walk+.008*forward-.123*impact-.023*kick+.005*breath;
    const twist = -.12-.11*raised+.051*sway;
    trunk.rotation.set(roll,lean,twist);
    head.position.set(0,-.009*raised,.856+.014*walk-.006*raised);
    head.rotation.set(.132*raised-roll,-lean-.78*pitch+.013*breath,
      -twist+.18*rest*Math.sin(1.4*time+id));
    paint.emissive.setRGB(.57*hit**3,.095*hit**3,.021*hit**3);
    light.color.setRGB(1,.55*(1-aim)+.024,.009);
    sensor.scale.z = 1+.55*aim+.24*kick;

    marker.position.set(.06+.043*rest-.026*kick,-.12+rest*(.031+.009*sway),
      1.715-rest*(.135+.013*breath+.017*walk+.025*impact));
    marker.rotation.set(.054*rest,.51*rest-pitch-.065*kick,.12*rest);
    for (const {side,upper,forearm,grip} of limbs) {
      upper.position.set(.019,side*.263,.604).applyQuaternion(trunk.quaternion).add(trunk.position);
      wrist.copy(grip).applyQuaternion(marker.quaternion).add(marker.position);
      pole.set(side>0 ? .51 : -.12,side*(.27+.19*raised),-1);
      solve(upper,forearm,wrist,.325,pole);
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
