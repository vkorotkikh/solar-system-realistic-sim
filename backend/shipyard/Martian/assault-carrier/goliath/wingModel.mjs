import { MathUtils, Vector3 } from 'three';
import { crouchDrop } from './step.mjs';
import { rifleReload } from './reload.mjs';
import { rifleSpareCount } from './vestSlots.mjs';

// The companion wears a private copy of the operator's field rig. Retain the
// armour finish, but pick out the service stripes and lamps in friendly teal.
export function wingModel({scene,suit,plan,position,velocity}) {
  const {root} = suit;
  const barrel = root.getObjectByName('Rifle muzzle');
  const muzzle = new Vector3();
  root.name = 'Goliath 2';
  root.traverse(({material}) => {
    if (material?.name==='Goliath orange') material.color.setHex(0x42b4ad);
    if (material?.name==='Goliath oxide') {
      material.color.setHex(0x278786);
      material.emissive.setHex(0x164846);
    }
    if (material?.name==='Goliath light') material.emissive.setHex(0x4ce8d5);
  });
  scene.add(root);
  const obstacles = plan.panels.map(panel => ({...panel,c:1,s:0,source:panel}));
  const crew = {position:new Vector3(),velocity,grounded:true,eyeHeight:2.08,footroom:0,obstacles};
  suit.face(-Math.PI/2);

  function pose(time,dt,yaw,pitch,crouch,kick,reload,slot,down) {
    // Position tracks the visor, whereas the stride solver takes an upright
    // eye and applies its own knee and head travel about the planted boots.
    crew.position.copy(position);
    crew.position.z += .032+crouchDrop*crouch;
    // Once the soles leave the floor the contact patches would rotate
    // upright with the suit. Fade them out during the collapse.
    crew.footroom = 1.5*MathUtils.smoothstep(down,.05,.22);
    for (const obstacle of obstacles) obstacle.maxZ = obstacle.source.open ? 0 : obstacle.height;
    const spares = rifleSpareCount-slot-Number(reload>=rifleReload.insert);
    suit.update(crew,0,time,dt,yaw,pitch,'rifle',kick,reload,spares,slot,crouch);
    if (down) {
      // Drop onto the pack after the operator's knees give way.
      const fall = MathUtils.smoothstep(down,.16,.83);
      root.rotation.set(-Math.PI/2*fall,0,yaw+Math.PI/2,'ZXY');
      root.position.z += .34*fall;
    }
    return barrel.getWorldPosition(muzzle);
  }

  return {root,pose,dispose:() => suit.dispose()};
}
