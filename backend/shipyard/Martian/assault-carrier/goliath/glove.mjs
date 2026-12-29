import { MathUtils, Vector3 } from 'three';
import { loft } from './kit.mjs';

// Left hand in millimetres, from the metacarpal heads to the finger pads.
// The fingers converge as they flex. The thumb rolls across the open palm.
const digits = [
  [14, [346,-204,1081], [348,-215,1049], [328,-214,1022], [306,-207,1016]],
  [14, [357,-175,1077], [356,-183,1040], [328,-181,1015], [304,-179,1013]],
  [13, [364,-147,1081], [361,-152,1043], [335,-154,1020], [307,-152,1019]],
  [12, [366,-121,1088], [361,-125,1055], [336,-128,1036], [312,-127,1041]],
  [17, [337,-166,1131], [318,-204,1103], [306,-217,1064], [292,-216,1041]],
];

// Absolute bend toward the palm and spread across it, in degrees, for
// the three bones of each open digit. The little finger keeps more curl
// than the index and the thumb swings out of opposition.
const extended = [
  [[-10,-17], [-4,-16], [ 2,-14]],
  [[ -7, -4], [-1, -4], [ 7, -3]],
  [[ -4,  6], [ 4,  6], [14,  5]],
  [[  0, 18], [11, 17], [23, 15]],
  [[ 42,-57], [36,-48], [29,-42]],
];
const poses = [-1,.5,1];

function jointFrames(points, digit, openness) {
  const thumb = digit===4;
  const joints = points.map(p => new Vector3(...p));
  if (openness) {
    const bones = joints.slice(1).map((p,i) => p.clone().sub(joints[i]));
    // The index and thumb lead on release. Build back out from the
    // knuckles at fixed bone lengths so the pads travel on arcs.
    const lead = [.18,.06,-.06,-.18,.14][digit];
    const open = Math.max(0,openness);
    const t = open + lead*open*(1-open);
    // Under load the distal joints close around the grip while the
    // broad knuckle guards stay seated against the palm.
    const squeeze = thumb ? [1,6,9] : [0,8,14];
    for (const [i,bone] of bones.entries()) {
      const length = bone.length();
      const [bend,spread] = extended[digit][i];
      const curl = MathUtils.lerp(Math.atan2(-bone.x,-bone.z),MathUtils.degToRad(bend),t)
        + Math.max(0,-openness)*MathUtils.degToRad(squeeze[i]);
      const splay = MathUtils.lerp(Math.asin(bone.y/length),MathUtils.degToRad(spread),t);
      const span = length*Math.cos(splay);
      joints[i+1].set(-span*Math.sin(curl),length*Math.sin(splay),-span*Math.cos(curl)).add(joints[i]);
    }
  }
  const axes = joints.slice(1).map((p,i) => p.clone().sub(joints[i]).normalize());
  const across = thumb ? new Vector3(1,.22,-.1) : new Vector3(.24,1,0);
  return joints.map((center,i) => {
    const down = axes[Math.max(i-1,0)].clone().add(axes[Math.min(i,2)]).normalize();
    const back = new Vector3().crossVectors(down,across).normalize();
    const side = new Vector3().crossVectors(back,down);
    return {center,back,side,down};
  });
}

function finger(shell, hero, [radius,...points], digit) {
  const thumb = digit===4;
  const frames = (hero ? [0,...poses] : [0]).map(t => jointFrames(points,digit,t));

  // Cross sections at each joint bisect the bend. Interpolate them along
  // the bones so the liner and all the hinged plates share one curvature.
  function bent(x,y,z,key) {
    const t = -z;
    const i = Math.max(0,Math.min(2,Math.floor(t)));
    const a = frames[key][i], b = frames[key][i+1];
    const v = t-i;
    const p = a.center.clone().lerp(b.center,v);
    return p.addScaledVector(a.back,x*(1-v)).addScaledVector(b.back,x*v)
      .addScaledVector(a.side,y*(1-v)).addScaledVector(b.side,y*v);
  }

  const rings = [];
  for (let i=0; i<3; i++) {
    const r = radius*(1-.06*i);
    if (hero) {
      rings.push([-i,r,r*.94],[-i-.32,r*.94,r*.88],[-i-.79,r*.91,r*.83]);
    } else {
      // The rack bakes the joint breaks and raised guards into one skin.
      rings.push([-i,.91*r,.84*r],[-i-.24,1.11*r,r,.1*r,0,.61]);
      if (i<2) rings.push([-i-.79,1.08*r,.97*r,.08*r,0,.6]);
    }
  }
  rings.push([-3,radius*.8,radius*.78],[-3.28,radius*.63,radius*.61],[-3.47,radius*.23,radius*.26]);
  shell(hero ? 'weave' : 'shadow',rings.reverse(),hero ? 8 : 6,bent);
  if (!hero) return;

  for (let i=0; i<3; i++) {
    const r = radius*(1-.06*i);
    const end = i===2 ? 3.11 : i+.84;
    // The dorsal plate rolls around the sides, leaving a flexible pad
    // exposed on the inside. Shorter end plates protect the fingertips.
    shell('shadow',[
      ...(i===2 ? [[-3.32,.24*r,.48*r,.58*r]] : []),
      [-end,   .41*r,.71*r,.72*r,0,.54],
      [.05-end,.54*r,.93*r,.63*r,0,.5],
      [-i-.34, .61*r,.98*r,.61*r,0,.54],
      [-i-.22, .58*r,.8*r,.67*r,0,.54],
      [-i-.17, .48*r,.68*r,.65*r],
    ],12,bent);
    shell('plate',[
      [.09-end,.09*r,.39*r,1.1*r],
      [.15-end,.13*r,.54*r,1.12*r,0,.48],
      [-i-.36, .14*r,.53*r,1.16*r,0,.48],
      [-i-.24, .10*r,.32*r,1.16*r],
    ],8,bent);
    // Split each grip pad where it rolls over the inside of the finger.
    shell('rubber',[
      [-end,   .18*r,.48*r,-.75*r],
      [.11-end,.33*r,.78*r,-.78*r],
      [-i-.51, .24*r,.73*r,-.72*r],
      [-i-.32, .36*r,.78*r,-.77*r],
      [-i-.23, .21*r,.6*r,-.73*r],
    ],8,bent);

    // The rounded knuckle cap overlaps the compressed joint seal.
    shell('rubber',[
      [-i-.17, .95*r,.94*r],
      [-i-.12,1.04*r,1.03*r],
      [-i-.04,1.03*r,1.02*r],
      [-i,     .99*r,.97*r],
      [-i+.04,1.03*r,1.02*r],
      [-i+.12,1.02*r,.99*r],
      [-i+.16, .95*r,.94*r],
    ],8,bent);
    shell('plate',[
      [-i-.24,.24*r,.52*r,.87*r],
      [-i-.14,.39*r,.84*r,.86*r,0,.62],
      [-i,    .53*r,.94*r,.8*r,0,.53],
      [-i+.14,.4*r,.81*r,.86*r,0,.62],
      [-i+.21,.24*r,.52*r,.86*r],
    ],12,bent);

    // Recessed hinge fasteners only on the exposed sides of the hand.
    if (i && (thumb || digit===0 || digit===3)) {
      const outward = digit===3 ? 1 : -1;
      function hinge(x,y,z,key) {
        const {center,back,side,down} = frames[key][i];
        return center.clone().addScaledVector(back,x+.18*r)
          .addScaledVector(down,y*outward).addScaledVector(side,z*outward);
      }
      shell('shadow',[
        [.82*r,5.5,5.5], [1.06*r,5.5,5.5], [1.1*r,4.6,4.6],
      ],10,hinge);
      shell('edge',[[1.09*r,3,3], [1.12*r,2.6,2.6]],6,hinge);
      shell('rubber',[[1.11*r,1.7,1.7], [1.13*r,1.7,1.7]],6,hinge);
    }
  }
}

export function glove(g, side, hero) {
  // Bend the kit's superellipses before batching. Mirroring the entire
  // surface also reverses its winding, so keep both gloves front-facing.
  function shell(finish, rings, n, deform) {
    const mesh = loft(g,finish,rings,n);
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    if (side<0) {
      const index = geo.index.array;
      for (let i=0; i<index.length; i+=3) {
        const tmp = index[i];
        index[i] = index[i+1];
        index[i+1] = tmp;
      }
    }
    const moving = hero && deform!==palm;
    const source = moving ? pos.clone() : pos;
    function bake(key) {
      for (let i=0; i<pos.count; i++) {
        const p = deform(source.getX(i),source.getY(i),source.getZ(i),key);
        pos.setXYZ(i,side*p.x*.001,p.y*.001,p.z*.001);
      }
      geo.computeVertexNormals();
    }
    // Every shell of a material is batched together, including fixed
    // palm sections. Reuse their base attributes for each target.
    const morph = geo.morphAttributes;
    const normal = geo.attributes.normal;
    if (!moving) {
      bake(0);
      if (!hero) return;
      morph.position = poses.map(() => pos);
      morph.normal = poses.map(() => normal);
    } else {
      morph.position = [];
      morph.normal = [];
      for (let i=1; i<=poses.length; i++) {
        bake(i);
        morph.position.push(pos.clone());
        morph.normal.push(normal.clone());
      }
      bake(0);
      // Convert the halfway sample to a quadratic Bézier control point.
      // A straight blend from grip to open would shorten the fingertips.
      for (const name of ['position','normal']) {
        const base = geo.attributes[name].array;
        const mid = morph[name][1].array, end = morph[name][2].array;
        for (let i=0; i<mid.length; ++i) mid[i] = 2*mid[i]-.5*(base[i]+end[i]);
      }
    }
    mesh.updateMorphTargets();
  }

  // The broad, cupped palm narrows and untwists into the wrist seal.
  function palm(x,y,z) {
    const d = y+167;
    const spread = Math.min(1,Math.max(0,(1148-z)/64));
    return new Vector3(
      x+spread*(.23*d-.0028*d*d),
      y,
      z+spread*(.004*d*d+.085*d),
    );
  }
  shell('weave',[
    [1063,20,51,354,-166,.7],
    [1081,30,59,357,-166,.68],
    [1107,33,56,355,-159,.74],
    [1128,34,50,355,-147],
    [1158,34,44,355,-140],
  ],hero ? 24 : 8,palm);
  shell('shadow',[
    [1071, 7,44,381,-165,.55],
    [1077,12,54,380,-165,.54],
    [1106,11,46,380,-160,.58],
    [1114, 5,34,381,-155],
  ],hero ? 24 : 8,palm);

  if (hero) {
    // The pressure seal belongs to the glove. Its raised folds slide under
    // the fixed cuff as the support hand turns toward the magazine.
    shell('rubber',[
      [1109,32,54,355,-158], [1114,36,57,355,-155],
      [1117,36,56,355,-153], [1121,34,53,355,-151],
      [1125,37,54,355,-149], [1128,37,53,355,-147],
      [1132,34,50,355,-146], [1136,37,51,355,-145],
      [1139,37,50,355,-144], [1145,34,46,355,-142],
    ],20,palm);

    // Palm heel, thumb saddle and the four ridges above the tendons.
    shell('rubber',[
      [1074, 6,14,336,-135], [1089,13,25,334,-134],
      [1116,13,22,334,-130], [1132, 5,14,335,-124],
    ],16,palm);
    shell('weave',[
      [1062, 9,22,334,-190], [1082,19,28,330,-187],
      [1117,21,32,331,-175], [1136, 8,22,334,-160],
    ],16,palm);
    for (const z of [1071,1079,1087]) {
      shell('rubber',[
        [z-4, 3,21,330,-163], [z-2, 6,25,324,-163,.58],
        [z+2, 6,25,324,-163,.58], [z+4, 3,21,330,-163],
      ],10,palm);
    }
    for (const y of [-203,-178,-152,-127]) {
      const base = 391-.002*(y+164)**2;
      shell('plate',[
        [1072,2,6,base-6,y], [1079,4,11,base-1,y,.52],
        [1090,4,9,base,y+1,.55], [1104,3,7,base-.5,y+6,.54],
        [1110,1,4,base-3,y+8],
      ],12,palm);
    }
  }

  digits.forEach((digit,i) => finger(shell,hero,digit,i));
}

// Zero is the authored rifle and magazine grip. The rack has no targets.
export function poseGlove(hand, openness=0) {
  const open = MathUtils.clamp(openness,0,1);
  const squeeze = MathUtils.clamp(-openness,0,1);
  for (const part of hand.children) {
    const weights = part.morphTargetInfluences;
    if (!weights) continue;
    weights[0] = squeeze;
    weights[1] = 2*open*(1-open);
    weights[2] = open*open;
  }
}
