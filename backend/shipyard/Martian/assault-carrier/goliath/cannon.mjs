import { Group, LatheGeometry, Mesh, Vector2, Vector3 } from 'three';
import { box, loft, material, rod } from './kit.mjs';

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
    ? [[5.4,2],[5.4,1],[6.4,0],[8.7,0],[9.4,.7],[9.4,5],[8.2,6],[8.2,40]]
    : [[5.4,8.5],[5.4,0],[9.4,0],[9.4,31]];
  const turn = points => new LatheGeometry(points.map(p => new Vector2(...p)),hero ? 20 : 8);
  const rim = turn(profile);
  const liner = hero && turn([[5.4,10],[5.4,2]]);
  const jacket = hero && turn([[8,11],[8.9,12],[8.9,16],[8.2,17]]);
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3, x = 21*Math.cos(a), y = 21*Math.sin(a);
    function fit(geometry,finish) {
      const part = new Mesh(geometry,material(finish));
      part.rotation.x = Math.PI/2;
      part.position.set(x,y,0);
      barrels.add(part);
    }
    fit(rim,hero ? 'steel' : 'edge');
    bushing('rubber',8,9,6,x,y,8);
    if (hero) {
      fit(liner,'rubber');
      fit(jacket,'shadow');
      bushing('edge',33,43,9.5,x,y,12);
      const u = Math.cos(a+Math.PI/6), v = Math.sin(a+Math.PI/6);
      bushing('edge',38,40,2.5,28*u,28*v,10);
      bushing('rubber',37.8,39,1.35,28*u,28*v,6);
      // Six matching keys carry the indexing motion around the drum.
      box(barrels,'steel',31*u,31*v,43,3,5,6).rotation.z = a+Math.PI/6;
    }
  }
  const tube = (finish,a,b,r,n=hero ? 32 : 12) => rod(gun,finish,[0,0,a],[0,0,b],r,n);
  tube('shadow',7,hero ? 41 : 30,10.6,hero ? 20 : 12);
  if (hero) {
    tube('edge',6,8,9,20);
    tube('copper',5,7,7.4,20);
    tube('rubber',4.8,6,4.7,6);
  }

  // A stepped bearing disappears into the swept fairing. Leave a black
  // reveal between the rotating face and its fixed retaining ring.
  if (hero) {
    rod(barrels,'shadow',[0,0,39],[0,0,47],32,36);
    tube('rubber',47,55,33);
    tube('edge',49,53,34);
    tube('oxide',54,60,36);
    tube('shadow',59,63,37);
    loft(gun,'plate',[[62,36,36,0,0,1],[72,37,37],[96,35,35]],32);
  } else {
    tube('shadow',27,51,33);
    tube('copper',35,41,37);
    loft(gun,'plate',[[40,38,38,0,0,1],[48,42,43],[75,44,53,3,0,.7]],12);
  }
}
