import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { crouchDrop, hipZ } from './step.mjs';
import { frame } from './pack.mjs';
import { rifleReload } from './reload.mjs';
import { rifleSpareCount } from './vestSlots.mjs';

const {smoothstep} = MathUtils;

// The issued field kit carries the operator's personal engraving. Fit a
// curved unit plate over it on the brow and pack, readable from either side.
export function unitPlates(helmet,torso,index) {
  if (!helmet || !torso) return;
  const material = new MeshStandardMaterial({vertexColors:true,metalness:.25,roughness:.48});
  const ink = new Color(0xd9e6dd), teal = new Color(0x45bdb8), dark = new Color(0x243336);
  function plate(parent,point) {
    const positions = [], colors = [], indices = [];
    function bar(x,y,w,h,color=ink) {
      const n = Math.ceil(w/5);
      for (let i=0;i<=n;i++) {
        const j = positions.length/3;
        for (const v of [y,y+h]) {
          positions.push(...point(x+w*i/n,v,color===dark ? 0 : .35));
          colors.push(color.r,color.g,color.b);
        }
        if (i) indices.push(j-2,j,j+1,j-2,j+1,j-1);
      }
    }
    bar(-38,-10,76,20,dark);
    for (const side of [-1,1]) bar(side*28-6,-6,12,12,teal);
    // G followed by the number of the rifle calling in on the radio.
    bar(-12,-6,2,12);
    for (const y of [-6,4]) bar(-10,y,8,2);
    bar(-4,-4,2,5);
    bar(-7,-1,3,2);
    if (index!==2) for (const y of [-6,4]) bar(2,y,10,2);
    bar(2,-1,10,2);
    bar(10,1,2,index===2 ? 5 : 3);
    bar(index===0 ? 2 : 10,index===2 ? -6 : -4,2,index===2 ? 5 : 3);
    if (index===2) bar(2,1,2,5);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry,material);
    mesh.name = 'Unit plate G'+(index+2);
    mesh.scale.setScalar(.001);
    parent.add(mesh);
    return geometry;
  }
  const front = plate(helmet,(x,v,d)=>{
    const z = v-.0012*x*x;
    return [x,-208+.5*z+.0025*x*x+.009*v*v-4.3-d,241+z];
  });
  const back = plate(torso,(x,v,d)=>{
    const {p,normal} = frame(-1.3*x,1815+1.45*v);
    p.addScaledVector(normal,6+d).z -= 1000*hipZ;
    return p.toArray();
  });
  return () => {
    front.dispose();
    back.dispose();
    material.dispose();
  };
}

// The fireteam shares a field kit separate from the operator's own suit.
// Retain the armour finish and pick out the stripes and lamps in teal.
export function wingModel({scene,suit,plan,position,velocity,index=0}) {
  const {root} = suit;
  const barrel = root.getObjectByName('Rifle muzzle');
  const torso = root.getObjectByName('Torso');
  const removePlates = unitPlates(root.getObjectByName('Helmet'),torso,index);
  const muzzle = new Vector3();
  root.name = 'Goliath '+(2+index);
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

  function pose(time,dt,yaw,pitch,crouch,kick,reload,slot,down,boarding) {
    // Position tracks the visor, whereas the stride solver takes an upright
    // eye and applies its own knee and head travel about the planted boots.
    crew.position.copy(position);
    crew.position.z += .032+crouchDrop*crouch;
    // Once the soles leave the floor the contact patches would rotate
    // upright with the suit. Fade them out during the collapse.
    crew.footroom = 1.5*smoothstep(down,.05,.22);
    for (const obstacle of obstacles) obstacle.maxZ = obstacle.source.open ? 0 : obstacle.height;
    const spares = rifleSpareCount-slot-Number(reload>=rifleReload.insert);
    // Load the knees before contact, stay low through the charge and
    // shoulder the rifle as the doors part. Keep the standing eye above
    // the planted feet and leave the fire controller's aim untouched.
    let rock = 0;
    if (boarding) {
      const {arrival,blast,clear} = boarding;
      const brace = smoothstep(arrival,-.55,-.05)-smoothstep(clear,-.88,-.08);
      const impact = smoothstep(arrival,0,.1)-smoothstep(arrival,.1,.53);
      const duck = smoothstep(blast,-.55,-.08)-smoothstep(blast,.15,.75);
      const recoil = smoothstep(blast,0,.08)-smoothstep(blast,.08,.4);
      crouch += .125*brace+.16*impact+.18*duck+.055*recoil;
      pitch -= .12*brace+.08*impact+.19*duck-.07*recoil;
      rock = .045*impact-.05*recoil;
    }
    suit.update(crew,0,time,dt,yaw,pitch,'rifle',kick,reload,spares,slot,crouch);
    // Deceleration throws the shoulders forward. The pressure wave
    // pushes them back with both hands and the stock still together.
    if (rock && torso) torso.rotation.x += rock;
    if (down) {
      // Drop onto the pack after the operator's knees give way.
      const fall = smoothstep(down,.16,.83);
      root.rotation.set(-Math.PI/2*fall,0,yaw+Math.PI/2,'ZXY');
      root.position.z += .34*fall;
    }
    return barrel.getWorldPosition(muzzle);
  }

  return {root,pose,dispose() {
    removePlates?.();
    suit.dispose();
  }};
}
