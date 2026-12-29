// Fly the same Chariot shown in the carrier inspector. The origin below
// the ramp hinge is on the skids. +Y up and +Z forward become +Z and -Y.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, drum } from '../../battlecruiser-precursor/forms.mjs';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { plateUV } from '../../battlecruiser-heavy-v3/armour.mjs';
import { aftDoor, lander, landingRamp, rampDoor, rampLatch, touchdownY } from '../dropshipHull.mjs';
import { dropshipInterior } from '../dropshipInterior.mjs';
import { bulkheadFinish } from './bulkheads.mjs';

function finishes() {
  const coating = bulkheadFinish('coating');
  const paint = new T.MeshStandardMaterial({vertexColors:true,...coating});
  const metal = new T.MeshStandardMaterial({
    vertexColors:true,...coating,metalnessMap:null,metalness:.7,roughness:.74,
  });
  const fabric = new T.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const bulbs = new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(2,2,2)});
  const jump = new T.MeshBasicMaterial({name:'Jump lights'});

  // The viewer has a draw for every paint color. Bake color into each
  // vertex so we need only one draw per surface type on each moving part.
  function bake(group,casts) {
    const span = 1.38;
    batch(group,span,span);
    const sets = new Map();
    for (const {geometry,material} of group.children) {
      const finish = material.name==='Jump lights' ? jump : material.emissive.getHex() ? bulbs
        : !material.metalness ? fabric : material.metalness>.5 ? metal : paint;
      if (finish.map && !geometry.hasAttribute('uv')) plateUV(geometry,span,span);
      if (finish.vertexColors) {
        const {r,g,b} = finish===bulbs ? material.emissive : material.color;
        const colors = new T.Uint8BufferAttribute(geometry.attributes.position.count*3,3,true);
        for (let i=0;i<colors.count;i++) colors.setXYZ(i,r,g,b);
        geometry.setAttribute('color',colors);
      }
      if (!sets.has(finish)) sets.set(finish,[]);
      sets.get(finish).push(geometry);
    }
    group.clear();
    for (const [finish,parts] of sets) {
      const mesh = new T.Mesh(parts.length===1 ? parts[0] : mergeGeometries(parts),finish);
      mesh.receiveShadow = Boolean(finish.isMeshStandardMaterial);
      mesh.castShadow = casts && mesh.receiveShadow;
      group.add(mesh);
    }
  }
  return {bake,jump};
}

function airlock(cabin,jump) {
  // The pressure doors stay pocketed. Couple both lintels and the jamb
  // indicators to the jump circuit, with a manual release below each lamp.
  for (const door of cabin.getObjectsByProperty('name','Pressure door')) {
    for (const part of door.children) {
      if (part.material?.name==='ion' || part.material?.name==='lamp') part.material = jump;
    }
    for (const x of [-1.884,1.884]) {
      block(door,'black',x,1.196,-.257,.251,.298,.023);
      block(door,'steel',x,1.215,-.273,.114,.215,.032);
      block(door,'oxide',x,1.204,-.3,.063,.17,.058);
      block(door,'edge',x,1.146,-.338,.162,.041,.066);
      for (const y of [1.08,1.315]) for (const dx of [-.101,.101]) {
        drum(door,'edge',x+dx,y,-.27,.011,.011,6);
      }
    }
  }
  // Flush chevrons point out along the deck, including before the ramp moves.
  for (const side of [-1,1]) for (const dz of [-.83,0,.83]) {
    block(cabin,'cream',side*.225,landingRamp.y+.002,(aftDoor+rampDoor)/2+dz,.46,.004,.082)
      .rotation.y = side*.54;
  }
  block(cabin,'black',0,-.126,aftDoor-.74,.57,.04,.26);
  block(cabin,'lamp',0,-.151,aftDoor-.74,.48,.012,.164).material = jump;
}

export function chariotAssault() {
  const root = new T.Group();
  root.name = 'Chariot · Assault landing';
  const hull = lander(true);
  hull.name = 'Chariot · Airframe';
  const ramp = hull.getObjectByName('Boarding ramp').removeFromParent();
  const leaf = ramp.getObjectByName('Ramp extension').removeFromParent();
  const cabin = new T.Group();
  cabin.name = 'Chariot · Marine cabin';
  // Gear and lift engines are down. Only the live squad occupies the aisle.
  dropshipInterior(cabin,true,false);
  const {bake,jump} = finishes();
  airlock(cabin,jump);

  bake(hull,true);
  bake(cabin,false);
  bake(ramp,true);
  bake(leaf,true);
  ramp.add(leaf);
  hull.add(cabin,ramp);
  hull.rotation.x = Math.PI/2;
  hull.position.set(0,landingRamp.z,-touchdownY);
  root.add(hull);

  const {y,z,run,drop} = landingRamp;
  const lamp = new T.PointLight(0xff3920,19,6);
  lamp.position.set(0,y+2.08,aftDoor-.74);
  cabin.add(lamp);
  const stowed = Math.atan2(y-rampLatch.y,rampLatch.z-z);
  const lowered = ramp.rotation.x;
  const hingeLength = leaf.position.z;
  const travel = Math.hypot(run,drop)-hingeLength;

  // Use absolute travel so resetting mid-deployment also re-seals the bow.
  // The outer leaf slides out under the treads as the hinge approaches level.
  function open(progress) {
    const t = Number.isFinite(progress) ? T.MathUtils.clamp(progress,0,1) : 0;
    const extend = T.MathUtils.smoothstep(t,.4,1);
    ramp.rotation.x = T.MathUtils.lerp(stowed,lowered,T.MathUtils.smoothstep(t,0,.88));
    leaf.visible = extend>0;
    leaf.position.z = hingeLength-(1-extend)*travel;
    leaf.position.y = -.04*(1-extend);
    lamp.color.setHex(t===1 ? 0x58ffb2 : 0xff3920);
    lamp.intensity = t===1 ? 8 : 19;
    jump.color.copy(lamp.color).multiplyScalar(3);
  }
  open(0);
  return {root,open};
}
