import { Color, DynamicDrawUsage, Group, InstancedMesh, MathUtils, Matrix4, Object3D } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { material, rod } from './kit.mjs';
import { addPatina } from './patina.mjs';
import { createGoliath } from './rig.mjs';

const {smoothstep} = MathUtils;

// Fold a single rack suit into the seat. Preserve the Mk II joint lengths
// and the neck pivot before baking the two independently moving assemblies.
function seatedSuit() {
  const {root} = createGoliath({detail:'rack'});
  const chest = root.getObjectByName('Torso'), helmet = root.getObjectByName('Helmet');
  chest.position.z = .86;
  chest.rotation.x = .04;
  const lamp = material('light').clone();
  lamp.emissiveIntensity = 2.5;
  for (const side of [-1,1]) {
    const joint = name=>root.getObjectByName((side<0 ? 'Right ' : 'Left ')+name);
    const thigh = joint('hip'), shin = joint('knee'), boot = joint('ankle');
    thigh.position.z = chest.position.z;
    thigh.rotation.set(-1.4803,0,.134*side,'ZXY');
    shin.rotation.x = 1.2633;
    // Cancel the two bends, then toe out on the 130 mm foot rail.
    boot.quaternion.multiplyQuaternions(thigh.quaternion,shin.quaternion).invert();
    boot.rotateZ(.08*side);

    // Leave the right elbow farther back so the cannon rides outside the
    // knee. Roll both palms down, with the knuckles over the thigh plates.
    joint('shoulder').rotation.set(side<0 ? -.07 : -.16,-.032*side,0);
    joint('elbow').rotation.set(side<0 ? -.858 : -.73,.18*side,side<0 ? .735 : -.88);
    joint('wrist').rotation.set(.08,.06*side,-.15*side);

    // Light the two small diodes in the rack helmet’s bronze cheek sockets.
    rod(helmet,lamp,[side*.103,-.15,.059],[side*.1043,-.155,.0596],.0048,10);
  }
  helmet.updateWorldMatrix(true,false);
  const neck = helmet.matrixWorld.clone();
  helmet.removeFromParent();
  batch(helmet);
  batch(root);
  return {root,helmet,neck};
}

export function podMarines(parent,stations) {
  if (!stations.length) return ()=>{};
  const {root,helmet,neck} = seatedSuit();
  const group = new Group();
  group.name = 'Goliath Mk II reserves';
  parent.add(group);

  const riders = stations.map(({s,y},i)=>{
    const seat = new Matrix4().makeRotationZ(-s*Math.PI/2).setPosition(2.035*s,y,0);
    const phase = 2.4*i + .7*s;
    const tint = new Color(1+.11*Math.sin(phase),1,1+.14*Math.cos(phase));
    return {s,seat,tint,phase,neck:seat.clone().multiply(neck)};
  });
  function instance({geometry,material,name},moving) {
    const mesh = new InstancedMesh(geometry,material,riders.length);
    mesh.name = name;
    mesh.receiveShadow = true;
    if (moving) mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const plate = material.name==='Goliath plate' || material.name==='Goliath shadow';
    if (plate) material.vertexColors = addPatina(geometry,material.name);
    riders.forEach(({seat,tint},i)=>{
      if (!moving) mesh.setMatrixAt(i,seat);
      if (plate) mesh.setColorAt(i,tint);
    });
    group.add(mesh);
    return mesh;
  }
  for (const piece of root.children) instance(piece,false);
  const heads = helmet.children.map(piece=>instance(piece,true));
  const pose = new Object3D(), matrix = new Matrix4();

  // Contact throws the helmet towards the collar. Tuck the chin before
  // ignition, rock back on the pressure wave, then watch the hatch part.
  function update({arrival=-1,blast=-3,travel=0}={},reduced=false,time=0) {
    const impact = smoothstep(arrival,0,.1)-smoothstep(arrival,.1,.48);
    const recoil = smoothstep(blast,0,.08)-smoothstep(blast,.08,.36);
    riders.forEach(({s,phase,neck},i)=>{
      const t = reduced ? 0 : time;
      const beat = phase+t*(.82+.19*Math.sin(phase));
      const glance = smoothstep(Math.cos(beat),-.4,.64);
      const nod = smoothstep(Math.sin(beat+.84),.81,1);
      const warning = blast+.125*Math.sin(phase);
      const brace = smoothstep(warning,-.69,-.08)-smoothstep(warning,.16,.81);
      const look = .08+.23*glance+.19*travel+.055*Math.sin(phase);
      const yaw = s*(look*(1-.6*brace)+(reduced ? 0 : .104*impact-.09*recoil));
      const pitch = -.043+.037*nod+.128*brace+(reduced ? 0 : .042*impact-.109*recoil);
      // Keep the chin above the collar even on a full sideways glance.
      pose.rotation.set(Math.min(pitch,.16-.22*Math.abs(yaw)),0,yaw,'ZXY');
      pose.updateMatrix();
      matrix.multiplyMatrices(neck,pose.matrix);
      for (const head of heads) head.setMatrixAt(i,matrix);
    });
    for (const head of heads) head.instanceMatrix.needsUpdate = true;
  }
  update();
  return update;
}
