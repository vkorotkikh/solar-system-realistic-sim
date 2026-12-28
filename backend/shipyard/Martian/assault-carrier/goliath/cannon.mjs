import { Group, LatheGeometry, Mesh, Vector2, Vector3 } from 'three';
import { loft, material, rod } from './kit.mjs';

// The rotor projects through the heel of the right gauntlet. The mount in
// rig.mjs uses this same centre and the elbow-to-wrist axis for the shot.
export const cannonTip = [-.357,-.050,1.057];

export function addCannon(forearm,detail,rotor=forearm) {
  const hero = detail === 'hero';
  const gun = new Group();
  gun.position.fromArray(cannonTip);
  gun.quaternion.setFromUnitVectors(new Vector3(0,0,1),new Vector3(.037,.134,.306).normalize());
  gun.scale.setScalar(.001); // millimetres from the muzzle back towards the elbow
  forearm.add(gun);
  // On the range only the outer ring moves. The spindle, bearing and
  // fairing stay fixed to the forearm. Static suits batch them all together.
  const barrels = gun.clone();
  rotor.add(barrels);

  const bushing = (finish,a,b,r,x,y,n) => rod(barrels,finish,[x,y,a],[x,y,b],r,n);

  // Turn the crown back down the inside of each bore. Even in the baked
  // rack the dark floor is recessed, so the mouths catch the light in profile.
  const profile = hero
    ? [[5.4,8.5],[5.4,1],[6.4,0],[8.7,0],[9.4,.7],[9.4,4],[9,4.5],[9,17],[8.5,17.5],[8.5,31]]
    : [[5.4,8.5],[5.4,0],[9.4,0],[9.4,31]];
  const rim = new LatheGeometry(profile.map(p => new Vector2(...p)),hero ? 20 : 8);
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3, x = 21*Math.cos(a), y = 21*Math.sin(a);
    const crown = new Mesh(rim,material(hero ? 'steel' : 'edge'));
    crown.rotation.x = Math.PI/2;
    crown.position.set(x,y,0);
    barrels.add(crown);
    bushing('rubber',8,9,6,x,y,hero ? 20 : 8);
    if (hero) {
      bushing('edge',18,24,9.1,x,y,20);
      bushing('shadow',24,31,9.8,x,y,20);
      const u = 28*Math.cos(a+Math.PI/6), v = 28*Math.sin(a+Math.PI/6);
      bushing('edge',26.5,28,2.5,u,v,12);
      bushing('rubber',26.3,27,1.35,u,v,6);
    }
  }
  const tube = (finish,a,b,r,n=hero ? 32 : 12) => rod(gun,finish,[0,0,a],[0,0,b],r,n);
  tube('shadow',7,30,10.6);
  if (hero) {
    tube('edge',6,8,9);
    tube('copper',5,7,7.4);
    tube('rubber',4.8,6,4.7,6);
  }

  // A stepped bearing disappears into the swept fairing. Leave a black
  // reveal between the rotating face and its fixed retaining ring.
  tube('shadow',27,51,33);
  tube(hero ? 'oxide' : 'copper',35,41,37);
  loft(gun,'plate',[[40,38,38,0,0,1],[48,42,43],[75,44,53,3,0,.7]],hero ? 32 : 12);
  if (hero) {
    tube('edge',28.5,32,34);
    tube('rubber',33,36,35);
    tube('shadow',40,43,38.6);
  }
}
