// Fly the same Chariot shown in the carrier inspector. The origin below
// the ramp hinge is on the skids. +Y up and +Z forward become +Z and -Y.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, drum, loft } from '../../battlecruiser-precursor/forms.mjs';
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

// A recessed pull handle with a pinned pivot and two guard cheeks.
// The pocket remains outboard of the 2.94 m opening on both bulkheads.
function release(door,x) {
  loft(door,'black',[[-.265,x,1.197,.127,.173,.032],[-.239,x,1.197,.144,.19,.039]]);
  loft(door,'steel',[[-.279,x,1.204,.081,.131,.018],[-.263,x,1.204,.104,.14,.027]]);
  block(door,'black',x,1.195,-.28,.116,.206,.011);
  drum(door,'oxide',x,1.262,-.302,.042,.094,12).rotation.y = Math.PI/2;
  block(door,'oxide',x,1.208,-.321,.054,.15,.043).rotation.x = .27;
  drum(door,'edge',x,1.146,-.341,.026,.142,12).rotation.y = Math.PI/2;
  for (const s of [-1,1]) {
    block(door,'plate',x+s*.105,1.194,-.308,.026,.16,.09);
    for (const y of [1.073,1.32]) drum(door,'edge',x+s*.107,y,-.266,.012,.011,6);
  }
}

function jamb(door,s) {
  const x = s*1.884;
  release(door,x);
  // Protect the original jump indicator. The metal lip leaves its full
  // illuminated area visible on final approach and at the foot of the ramp.
  block(door,'black',x,1.464,-.249,.292,.144,.018);
  for (const y of [1.405,1.523]) block(door,'edge',x,y,-.263,.258,.012,.039);
  for (const y of [.709,1.927]) {
    loft(door,'black',[[-.233,x,y,.187,.238,.045],[-.21,x,y,.203,.25,.05]]);
    loft(door,'plate',[[-.248,x,y,.16,.21,.029],[-.232,x,y,.172,.223,.04]]);
    for (const t of [-1,1]) drum(door,'edge',x+t*.128,y,-.25,.013,.01,6);
    if (y<1) {
      for (let i=-2;i<=2;i++) block(door,'black',x,y+i*.05,-.25,.189,.029,.013).rotation.x = -.36;
    } else {
      block(door,'slate',x,y,-.25,.196,.339,.013);
      for (const dy of [-.05,.05]) for (const t of [-1,1]) {
        block(door,'cream',x+t*.037,y+dy,-.258,.088,.026,.006,t*.57);
      }
    }
  }
  for (const y of [.259,1.084,2.27]) {
    block(door,'steel',s*1.586,y,-.246,.104,.066,.028);
    drum(door,'edge',s*1.586,y,-.264,.022,.015,6);
  }
  for (const y of [.66,1.628]) block(door,'oxide',s*1.527,y,-.19,.024,.554,.017);
  // Recess the overhead signal between protective steel returns.
  for (const y of [2.48,2.554]) block(door,'black',s*.787,y,-.191,1.344,.029,.038);
  for (const x of [.132,.446,1.128,1.442]) block(door,'steel',s*x,2.517,-.204,.026,.11,.032);
  block(door,'black',s*.785,.004,0,1.336,.008,.191);
  for (const dz of [-.061,.061]) block(door,'steel',s*.785,.009,dz,1.336,.01,.027);
}

// The pressure equalization duct sits between the airlock light rails,
// above the suit clearance, with two banks of angled louvres.
function vent(cabin,mid) {
  block(cabin,'black',0,.012,mid,1.29,.046,3.09);
  for (const s of [-1,1]) {
    const z = mid+s*.762;
    loft(cabin,'plate',[[.006,0,z,.615,.734,.085],[.058,0,z,.587,.702,.071]]).rotation.x = Math.PI/2;
    block(cabin,'black',0,-.059,z,.752,.026,.958);
    for (let i=-4;i<=4;i++) block(cabin,'steel',0,-.079,z+i*.098,.711,.026,.071).rotation.x = -.51;
    drum(cabin,'steel',s*.841,-.023,mid,.052,3.052,10);
    for (const dz of [-1.374,0,1.374]) {
      block(cabin,'slate',s*.841,-.022,mid+dz,.186,.144,.065);
    }
  }
}

function airlock(cabin,jump) {
  for (const door of cabin.getObjectsByProperty('name','Pressure door')) {
    for (const part of door.children) {
      if (part.material?.name==='ion' || part.material?.name==='lamp') part.material = jump;
    }
    for (const s of [-1,1]) jamb(door,s);
  }
  const mid = (aftDoor+rampDoor)/2;
  vent(cabin,mid);
  // Flush chevrons point out along the deck, including before the ramp moves.
  for (const s of [-1,1]) {
    for (const dz of [-.83,0,.83]) {
      block(cabin,'cream',s*.225,landingRamp.y+.002,mid+dz,.46,.004,.082).rotation.y = s*.54;
    }
    block(cabin,'black',s*1.205,landingRamp.y+.004,mid,.074,.008,2.98);
    block(cabin,'edge',s*1.205,landingRamp.y+.009,mid,.027,.008,2.91);
    for (const dz of [-1.26,-.42,.42,1.26]) {
      block(cabin,'black',s*.862,landingRamp.y+.004,mid+dz,.346,.008,.073);
      block(cabin,'steel',s*.862,landingRamp.y+.009,mid+dz,.292,.008,.029);
    }
  }
  block(cabin,'black',0,-.126,aftDoor-.74,.57,.04,.26);
  block(cabin,'lamp',0,-.151,aftDoor-.74,.48,.012,.164).material = jump;
  for (const x of [-.258,-.126,.126,.258]) block(cabin,'steel',x,-.142,aftDoor-.74,.019,.034,.218);
}

// Keep the inlays flush with the 24 mm treads. Both the fixed section
// and the sliding toe carry scuff strips across two files of boots.
function runners(group,start,spacing,count) {
  for (const s of [-1,1]) {
    for (let i=0;i<count;i++) {
      const z = start+i*spacing;
      block(group,'edge',s*.727,.023,z-.036,.798,.003,.015);
      block(group,'black',s*1.31,.023,z,.266,.003,.087);
      block(group,'oxide',s*1.31,.0246,z,.125,.002,.046).rotation.y = -s*.34;
    }
  }
}

function rampDetails(ramp,leaf) {
  const run = leaf.position.z;
  const reach = Math.hypot(landingRamp.run,landingRamp.drop)-run;
  runners(ramp,.15,(run-.3)/13,14);
  runners(leaf,reach/8,reach/8,7);
  // Centre the warning panel over two crossbars. It becomes a tread plate
  // when lowered. The repeated side markers continue onto the extension.
  const z = .15+8.5*(run-.3)/13;
  loft(ramp,'black',[[-.025,0,z,.846,.223,.024],[0,0,z,.86,.237,.034]]).rotation.x = Math.PI/2;
  loft(ramp,'slate',[[-.025,0,.685,.485,.408,.083],[0,0,.685,.51,.428,.094]]).rotation.x = Math.PI/2;
  for (const s of [-1,1]) {
    block(ramp,'steel',s*.817,.025,z,.037,.0016,.42);
    for (const dz of [-.145,.145]) {
      drum(ramp,'edge',s*.817,.0258,z+dz,.012,.001,6).rotation.x = Math.PI/2;
    }
    for (const h of [.47,.9]) {
      block(ramp,'cream',s*.214,.0253,h,.482,.0016,.061).rotation.y = s*.52;
    }
  }
  return z;
}

// A worn stencil with a little bounce light. In flight the ramp stands on
// its hinge, with local +Z above the operator and +X on the left.
function warning(ramp,z) {
  if (typeof document==='undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.fillStyle = '#222931';
  c.fillRect(0,0,768,192);
  c.textAlign = 'center';
  c.fillStyle = '#e3e0d3';
  c.font = '900 102px sans-serif';
  c.fillText('RAMP',384,107);
  c.fillStyle = '#f5a949';
  c.font = 'bold 41px monospace';
  c.fillText('KEEP CLEAR',384,164);
  for (const x of [0,768]) {
    c.save();
    c.translate(x,0);
    if (x) c.scale(-1,1);
    for (let i=0;i<3;i++) {
      const u = 12+i*52;
      c.beginPath();
      c.moveTo(u,163);
      c.lineTo(u+47,29);
      c.lineTo(u+76,29);
      c.lineTo(u+29,163);
      c.fill();
    }
    c.restore();
  }
  let seed = 23;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  for (let i=0;i<3700;i++) {
    c.fillStyle = i%4 ? '#161d235c' : '#fff2d433';
    c.fillRect(random()*768,random()*192,1+random()**5*14,1+random()**3*3);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new T.PlaneGeometry(1.562,.39).rotateX(Math.PI/2).rotateZ(Math.PI);
  const label = new T.Mesh(face,new T.MeshStandardMaterial({
    map,roughness:.77,emissiveMap:map,emissive:0x686868,
  }));
  label.position.set(0,.0262,z);
  ramp.add(label);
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
  const placard = rampDetails(ramp,leaf);

  bake(hull,true);
  bake(cabin,false);
  bake(ramp,true);
  bake(leaf,true);
  warning(ramp,placard);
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
