import { createDeployment, deployments } from './deployment.mjs';
import { createWing } from './wing.mjs';

// Keep one high-detail field kit off scene. The rig solver owns references
// to its original joints. Copy just the resulting pose into each moving
// suit, sharing buffers, maps and finishes until the whole team disembarks.
function copySuit({rig,wearRig}) {
  const root = rig.root.clone(), joints = [];
  function link(source,copy) {
    if (source!==rig.root) joints.push({source,copy});
    source.children.forEach((child,i) => link(child,copy.children[i]));
  }
  link(rig.root,root);
  function pose(state) {
    rig.pose(state);
    for (const {source,copy} of joints) {
      copy.visible = source.visible;
      copy.position.copy(source.position);
      copy.quaternion.copy(source.quaternion);
      copy.scale.copy(source.scale);
      const weights = source.morphTargetInfluences;
      if (weights) for (let i=0;i<weights.length;i++) copy.morphTargetInfluences[i] = weights[i];
    }
  }
  // Boot shadows and gait, including each foot's position on the previous
  // frame, belong to one walker. Only the donor releases the shared kit.
  return wearRig({root,pose,dispose() {}},true);
}

export function createFireteam({makeSuit,suit,healths=[],...options}) {
  const {plan} = options;
  const count = plan.kind==='ship' ? 3 : 1;
  const members = [];
  const first = suit ?? makeSuit();
  const donor = count>1 && first.wearRig ? first : null;
  donor?.shadow.removeFromParent();
  // Bind every ankle in the rest pose before the first call to rig.pose.
  const suits = donor ? Array.from({length:count},() => copySuit(donor)) : [first];
  for (let index=0;index<count;index++) {
    const rig = suits[index] ?? makeSuit();
    const launch = index && plan.gate && plan.kind==='ship' ? deployments[index-1] : null;
    const deploy = launch && createDeployment(rig.root,launch);
    members.push(createWing({...options,suit:rig,index,members,launch,deploy,
      health:healths[index] ?? (index ? 100 : options.health)}));
  }
  const [primary] = members;
  let disposed = false;
  return {
    root:primary.root,position:primary.position,members,
    get health() { return primary.health; },
    update(dt,player,active,heading,boarding,cabinTime) {
      const events = [];
      for (const member of members) {
        events.push(...member.update(dt,player,active,heading,boarding,cabinTime));
      }
      return events;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const member of members) member.dispose();
      donor?.dispose();
    },
  };
}
