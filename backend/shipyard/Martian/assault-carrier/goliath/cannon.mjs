import { CircleGeometry, Group, LatheGeometry, Mesh, Vector2, Vector3 } from 'three';
import { box, loft, material, rod } from './kit.mjs';

// Set the cluster outboard of the glove, level with the curled fingertips.
// The rig mounts both the flash and the rotor here, along the forearm axis.
export const cannonTip = [-.375,-.030,1.003];

export function addCannon(forearm,detail,rotor=forearm) {
  const hero = detail === 'hero';
  const gun = new Group();
  gun.position.fromArray(cannonTip);
  gun.quaternion.setFromUnitVectors(new Vector3(0,0,1),new Vector3(.037,.134,.306).normalize());
  gun.scale.setScalar(.001); // millimetres from the muzzle back towards the elbow
  forearm.add(gun);
  // Only the six tubes and their retaining hardware index. The spindle,
  // bearing and fairing stay fixed. Static suits batch both groups together.
  const barrels = gun.clone();
  rotor.add(barrels);

  function turn(profile,segments=hero ? 20 : 8) {
    return new LatheGeometry(profile.map(p => new Vector2(...p)),segments).rotateX(Math.PI/2);
  }
  function fit(geometry,finish,x=0,y=0) {
    const part = new Mesh(geometry,material(finish));
    part.position.set(x,y,0);
    barrels.add(part);
  }
  // Turn the crown back down the inside of each bore. The rack keeps
  // the same shoulder and recessed dark mouths with fewer radial facets.
  const rim = turn(hero
    ? [[7,3],[7,1.2],[8.2,0],[12.5,0],[13.4,.9],[13.4,7],[11.5,9],[11.5,98]]
    : [[7,11],[7,0],[13.4,0],[13.4,7],[11.5,9],[11.5,98]]);
  const bore = new CircleGeometry(7.8,8).rotateX(Math.PI).translate(0,0,11);
  const liner = hero && turn([[7,11],[7,3]]);
  const jacket = hero && turn([[11.5,10],[12.25,11],[12.25,17],[11.5,18]]);
  const bushing = (finish,a,b,r,x,y,n) => rod(barrels,finish,[x,y,a],[x,y,b],r,n);
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3, x = 30*Math.cos(a), y = 30*Math.sin(a);
    fit(rim,'steel',x,y);
    fit(bore,'rubber',x,y);
    if (hero) {
      fit(liner,'rubber',x,y);
      fit(jacket,'shadow',x,y);
      bushing('edge',85,99,13,x,y,16);
      const u = Math.cos(a+Math.PI/6), v = Math.sin(a+Math.PI/6);
      bushing('edge',94,97,3.5,39*u,39*v,10);
      bushing('rubber',93.8,95,2,39*u,39*v,6);
      box(barrels,'steel',45*u,45*v,102,3,8,9).rotation.z = a+Math.PI/6;
    }
  }

  // A thin annular clamp leaves daylight between the barrels and spindle.
  // Keep the raised edges and index keys on the rotating side of the joint.
  const hoop = hero
    ? [[40,55],[42,55],[43,56],[43,66],[42,67],[40,67],[40,55]]
    : [[40,55],[43,55],[43,67],[40,67],[40,55]];
  fit(turn(hoop,hero ? 36 : 12),'shadow');
  if (hero) fit(turn([[43,58],[43.5,59],[43.5,61],[43,62]],36),'edge');
  bushing('shadow',96,108,45,0,0,hero ? 36 : 12);

  const tube = (finish,a,b,r,n=hero ? 36 : 12) => rod(gun,finish,[0,0,a],[0,0,b],r,n);
  tube('shadow',10,98,14,hero ? 20 : 12);
  if (hero) {
    tube('edge',8,11,12,20);
    tube('copper',6,9,10,20);
    tube('rubber',5.8,7,6,6);
    tube('rubber',108,117,46);
  }
  tube('edge',hero ? 110 : 108,hero ? 114 : 117,48);
  tube('oxide',116,124,50);
  tube('shadow',123,129,51);
  loft(gun,'plate',[[128,50,50,0,0,1],[141,51,52],[165,49,51]],hero ? 32 : 12);
}
