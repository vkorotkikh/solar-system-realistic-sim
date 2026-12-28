import { Group, LatheGeometry, Mesh, Vector2, Vector3 } from 'three';
import { box, loft, material, rod } from './kit.mjs';

// The cluster sits in the channel between the right cuff and its rear fairing.
// Its axis follows the elbow-to-wrist line. Both the rig and visor use this tip.
export const cannonTip = [-.412,-.120,1.020];

export function addCannon(forearm,detail) {
  const hero = detail === 'hero';
  const gun = new Group();
  gun.position.fromArray(cannonTip);
  gun.quaternion.setFromUnitVectors(new Vector3(0,0,1),new Vector3(.037,.134,.306).normalize());
  gun.scale.setScalar(.001); // millimetres from the muzzle back towards the elbow
  forearm.add(gun);

  const tube = (finish,a,b,r,x=0,y=0,n=hero ? 24 : 10) =>
    rod(gun,finish,[x,y,a],[x,y,b],r,n);

  // Leave daylight between the six barrels. The turned crowns flare outward
  // from a recessed dark bore so the ends still read from an oblique view.
  const profile = [[3,7],[3,.8],[3.7,0],[4.8,0],[5.2,.6],[5.2,5],[4.4,6]];
  const rim = hero && new LatheGeometry(profile.map(p => new Vector2(...p)),16);
  if (hero) {
    tube('shadow',6,92,5.4);
    tube('copper',5,8,4.3);
    tube('rubber',4.8,6,2.5,0,0,6);
  }
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3, x = 12*Math.cos(a), y = 12*Math.sin(a);
    tube('edge',hero ? 6 : .3,94,4.4,x,y,hero ? 14 : 8);
    if (!hero) {
      tube('rubber',0,1,3,x,y,8);
      continue;
    }
    const crown = new Mesh(rim,material('steel'));
    crown.rotation.x = Math.PI/2;
    crown.position.set(x,y,0);
    gun.add(crown);
    tube('rubber',5.8,6.2,4.25,x,y,16);
    tube('shadow',23,33,5.1,x,y,12);
    tube('plate',73,87,5.2,x,y,12);
  }

  tube('shadow',14,25,19.5);
  tube('edge',16,23,20);
  tube('shadow',84,104,21);
  tube('copper',89,95,22);
  if (hero) {
    tube('rubber',13,15,18);
    tube('edge',81,86,20);
    tube('rubber',95,99,21.5);
  }

  // A narrow blast shield follows the glove side of the cluster. The
  // receiver widens over the two shells and disappears into the elbow plate.
  loft(gun,'shadow',[
    [28,1.6,7,20,7,.5],[40,2,12,21,7,.5],[98,3,16,21,5,.5],[116,5,18,19,3,.5],
  ],hero ? 16 : 8);
  loft(gun,'plate',[
    [98,21,21],[105,24,24,0,0,.7],[128,27,29,-2,-3,.52],
    [166,28,33,-3,-5,.5],[229,27,31,-5,-7,.5],[267,23,27,-5,-9,.6],
    [280,18,21,-3,-9,.7],
  ],hero ? 24 : 12);
  loft(gun,'shadow',[
    [117,4,13,-23,-1,.45],[136,7,22,-25,-4,.46],[219,7,24,-27,-7,.48],
    [246,5,18,-26,-8,.5],[256,3,13,-25,-8,.5],
  ],hero ? 16 : 8);

  // Raised access cover with a copper witness stripe, recessed cooling fins
  // and hex sockets on either side. Keep these in the existing elbow batches.
  loft(gun,'copper',[
    [125,2,9,-28,-1,.5],[139,3,19,-30,-4,.5],[153,3,19,-30,-5,.5],
  ],hero ? 12 : 8);
  loft(gun,'plate',[
    [135,2,11,-31,-4,.55],[149,3,19,-32,-5,.47],[218,3,19,-33,-7,.47],
    [235,2,15,-33,-8,.55],[241,2,10,-31,-8,.6],
  ],hero ? 16 : 8);
  if (!hero) return;
  box(gun,'rubber',-35,-6,187,4,24,52,1.8);
  for (let i=0; i<6; i++) {
    const fin = box(gun,'edge',-37,-6,168+i*7.5,2,20,3,.8);
    fin.rotation.x = -.17;
  }
  for (const [y,z] of [[-5,151],[-8,226]]) {
    rod(gun,'edge',[-33,y,z],[-36.5,y,z],4,12);
    rod(gun,'rubber',[-36,y,z],[-36.8,y,z],2,6);
  }
}
