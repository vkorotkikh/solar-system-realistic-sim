import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, Path, Shape, Vector2,
} from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { bindSkiffPDC } from './skiffMotion.mjs';
import casting from './hyperionPDC.json' with { type:'json' };

const {pdc,v,faces} = casting;
const station = 14.80, deck = 4.83, floor = 2.14;
const pitch = MathUtils.degToRad(pdc.elevationDeg);
const muzzle = 2.75;
const hinge = 1.66, hatchZ = 15.475;

function bearing(g,paint,y,r,h) {
  drum(g,paint,0,y,0,r,h,24).rotation.x = -Math.PI/2;
}

// The 03 B front and side silhouettes span about 63 and 83 pixels
// against a 368 × 460 px hull. Keep the Hyperion receiver, sight and six
// 40 mm bores. Add Chariot cheek armor and extend only the straight run
// of the barrels, preserving the original collars and recessed muzzle.
function lengthenCluster(skin) {
  skin.rotateX(pitch);
  const pos = skin.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const z = pos.getZ(i);
    if (z <= pdc.faceM+.001 || Math.hypot(pos.getX(i),pos.getY(i)) > pdc.collarRadiusM+.001) continue;
    pos.setZ(i,z+muzzle-pdc.muzzleM);
  }
  skin.rotateX(-pitch);
}

function gunHead() {
  const gun = new Group();
  gun.name = 'Forward PDC';
  gun.position.z = station;
  const stowed = 3.5;
  gun.userData = {skiffPDC:'gun', stowed, travel:3.41,
    retractedHeight:stowed+pdc.baseTopM-pdc.pivotM-.26-floor};
  for (const [paint,indices] of Object.entries(faces)) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(v,3));
    const skin = geometry.setIndex(indices).toNonIndexed();
    skin.translate(-pdc.pivotM,0,0).rotateZ(Math.PI/2);
    lengthenCluster(skin);
    skin.computeVertexNormals();
    gun.add(new Mesh(skin,material(paint)));
  }
  const head = new Group();
  head.rotation.x = -pitch;
  gun.add(head);
  drum(head,'black',0,pdc.sensorXM,.892,.142,.067,20);
  drum(head,'ion',0,pdc.sensorXM,.929,.101,.012,20);
  // Slotted barrel shroud, rear drive and transverse trunnions.
  drum(head,'steel',0,0,1.63,.226,1.79,24,.211,true);
  for (const z of [.792,1.12,2.36,2.5]) drum(head,'black',0,0,z,.237,.064,24,.237,true);
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    block(head,'black',-.217*Math.sin(a),.217*Math.cos(a),1.74,.048,.018,1.1,a);
  }
  drum(head,'steel',0,0,-.963,.376,.475,20,.448);
  drum(head,'black',0,0,-1.221,.337,.053,20);
  for (let i=-3;i<=3;i++) block(head,'plate',0,i*.074,-1.253,.56-.05*Math.abs(i),.024,.032);
  drum(head,'steel',0,0,-.055,.275,1.91,16).rotateY(Math.PI/2);
  for (const s of [-1,1]) {
    const pod = new Group();
    pod.position.set(s*.895,.342,0);
    pod.scale.set(1.25,1.22,1.24);
    pod.rotation.z = s*MathUtils.degToRad(pdc.podCantDeg);
    head.add(pod);
    block(pod,'plate',0,0,0,pdc.podWidthM,pdc.podHeightM,pdc.podLengthM);
    block(pod,'black',0,0,.76,.342,1.03,.03);
    block(pod,'steel',0,0,-.767,.355,1.05,.05);
    for (const end of [-1,1]) {
      block(pod,'slate',0,end*.52,0,.415,.089,1.52);
      block(pod,'edge',0,end*.533,.762,.388,.056,.03);
    }
    for (let i=0;i<10;i++) block(pod,'steel',0,i*.094-.428,.783,.309,.035,.025);
    block(pod,'oxide',s*.202,.36,0,.015,.094,1.42);
    block(pod,'slate',s*.204,-.06,0,.016,.57,1.11);
    for (let i=0;i<7;i++) block(pod,'black',s*.217,-.06,i*.13-.39,.02,.36,.057);
  }
  const top = pdc.baseTopM-pdc.pivotM;
  bearing(gun,'steel',top-.055,1.05,.11);
  bearing(gun,'black',top-.16,1,.10);
  bearing(gun,'oxide',top-.24,1.021,.06);
  return gun;
}

// The steel coaming fills the four corners of the square roof cut.
// Each cover rotates about its outboard long edge.
function covers(rig) {
  const outline = [[-1.12,-2.16],[1.12,-2.16],[hinge,-1.62],[hinge,1.62],
    [1.12,2.16],[-1.12,2.16],[-hinge,1.62],[-hinge,-1.62]];
  const points = xy => xy.map(([x,z])=>new Vector2(x,-z));
  function panel(parent,shape,y,h,paint) {
    const geo = new ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
    const mesh = new Mesh(geo.rotateX(-Math.PI/2),material(paint));
    mesh.position.y = y;
    parent.add(mesh);
  }
  const frame = new Shape(points([[-1.89,-2.49],[1.89,-2.49],[1.89,2.49],[-1.89,2.49]]));
  frame.holes.push(new Path(points(outline)));
  const rim = new Group();
  rim.position.z = hatchZ;
  rig.add(rim);
  panel(rim,frame,deck-.024,.065,'steel');
  for (const s of [-1,1]) {
    const lid = new Group();
    lid.name = s<0 ? 'Port shutter' : 'Starboard shutter';
    lid.userData.skiffPDC = s<0 ? 'port' : 'starboard';
    lid.position.set(s*hinge,deck+.118,hatchZ);
    rig.add(lid);
    for (const [inset,y,h,paint] of [[.009,-.078,.1,'black'],[.04,.022,.056,'plate'],[.158,.078,.014,'slate']]) {
      const path = [[inset,-2.16+inset],[1.12-inset,-2.16+inset],[hinge-inset,-1.62+inset],
        [hinge-inset,1.62-inset],[1.12-inset,2.16-inset],[inset,2.16-inset]];
      panel(lid,new Shape(points(path.map(([x,z])=>[s*(x-hinge),z]))),y,h,paint);
    }
    for (const end of [-1,1]) {
      drum(rim,'black',s*hinge,deck+.118,end*1.18,.102,.68,12);
      drum(rim,'steel',s*hinge,deck+.118,end*1.18,.099,.74,12);
      block(lid,'oxide',-s*.55,.097,end*1.735,.4,.01,.07);
      block(lid,'black',-s*1.38,.097,end*1.3,.15,.01,.32);
    }
    block(rim,'black',s*1.77,3.46,0,.13,2.58,2.16);
    for (let i=0;i<8;i++) block(rim,'steel',s*1.66,3.46,i*.24-.84,.09,2.54,.108);
  }
}

export function setSkiffPDC(craft,progress) {
  bindSkiffPDC(craft)(progress);
}

// Keep the four moving parts separate while merging the fixed coaming,
// guides and hinges into the airframe. Preserve local pivots in the GLB.
export function batchSkiff(craft) {
  const moving = craft.getObjectByName('Retractable PDC').children.filter(g=>g.userData.skiffPDC);
  for (const group of moving) {
    group.removeFromParent();
    batch(group,20,24);
  }
  batch(craft,20,24);
  craft.add(...moving);
}

export function addSkiffPDC(craft,open) {
  const rig = new Group();
  rig.name = 'Retractable PDC';
  craft.add(rig);
  covers(rig);
  const lift = new Group();
  lift.name = 'Lift ram';
  lift.userData.skiffPDC = 'ram';
  lift.position.set(0,floor,station);
  for (let i=0;i<4;i++) {
    bearing(lift,i%2 ? 'plate' : 'steel',.125+i*.25,.87-i*.092,.25);
    bearing(lift,'black',.225+i*.25,.896-i*.092,.043);
  }
  // A broad stepped skirt covers the last section of the extended ram.
  for (const [y,r,upper,paint] of [[.813,1.27,1.25,'steel'],[.888,1.236,1.12,'plate'],[.963,1.09,1.06,'slate']]) {
    drum(lift,paint,0,y,0,r,.075,16,upper).rotateX(-Math.PI/2);
  }
  rig.add(lift,gunHead());
  setSkiffPDC(craft,Number(open));
}
