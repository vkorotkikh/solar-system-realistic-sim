// Compact UNN bullpup. Work in millimetres with the bore along local +X.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { serviceMaterial, serviceUV } from './serviceFinish.mjs';

const black = 0x181c21, rubber = 0x2c3032, polymer = 0x40484e;
const sling = 0x575544, receiver = 0x454c53, glass = 0x225b73;
const slate = 0x4d5860, steel = 0x838c90, blue = 0x2a6499, bone = 0xc7c8ba;

function hardware() {
  const parts = [], exposedSteel = new T.Color(steel);
  function add(geometry,paint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const surface = paint===sling ? 'web' : paint===receiver ? 'receiver'
      : paint===steel || paint===slate ? 'steel' : paint===rubber || paint===black ? 'rubber' : 'polymer';
    if (paint===glass) {
      const {position,uv} = g.attributes;
      for (let i=0;i<position.count;i++) uv.setXY(i,.5+position.getY(i)/32,.5+(position.getZ(i)-55)/32);
      serviceUV(g,'glass',true);
    } else serviceUV(g,surface);
    const rgb = new Float32Array(3*g.attributes.position.count);
    const color = new T.Color(paint);
    const light = new T.Color(), normal = g.attributes.normal;
    for (let i=0;i<rgb.length;i+=3) {
      const up = normal.getZ(i/3);
      const bevel = Math.abs(normal.getY(i/3));
      const exposed = bevel>.1 && bevel<.96 && geometry.type==='ExtrudeGeometry';
      light.copy(color).multiplyScalar(.95+.23*up);
      if (exposed) light.lerp(exposedSteel,.19);
      light.toArray(rgb,i);
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  function block(paint,x,y,z,w,d,h,rake=0) {
    add(new T.BoxGeometry(w,d,h).rotateY(rake).translate(x,y,z),paint);
  }
  function plate(paint,width,points,bevel=0,y=0) {
    const shape = new T.Shape(points.map(([x,z]) => new T.Vector2(x,z)));
    const depth = width-2*bevel;
    const g = new T.ExtrudeGeometry(shape,{
      depth,bevelEnabled:bevel>0,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel,
    });
    add(g.translate(0,0,-depth/2).rotateX(Math.PI/2).translate(0,y,0),paint);
  }
  function pin(paint,x,y,z,radius,length) {
    add(new T.CylinderGeometry(radius,radius,length,8).translate(x,y,z),paint);
  }
  // Turn the profiles around the bore or the sight axis. Return the lip
  // inwards to recess both the glass and the dark muzzle opening.
  function turn(paint,z,profile) {
    const curve = profile.map(([x,r]) => new T.Vector2(r,x));
    add(new T.LatheGeometry(curve,16).rotateZ(-Math.PI/2).translate(0,0,z),paint);
  }

  // Shoulder pad, cheek rest and the flared lip of the rear magazine well.
  plate(rubber,56,[[3,8],[17,8],[26,-91],[13,-97],[3,-58]],3);
  plate(polymer,51,[[16,5],[149,8],[193,-39],[128,-67],[119,-83],[42,-83],[24,-91]],3);
  plate(slate,55,[[19,10],[136,13],[164,-5],[145,-14],[31,-14],[18,-8]],2);
  plate(black,43,[[27,11],[35,17],[120,17],[131,12]],1);
  block(black,84,0,-82,85,57,10);
  plate(rubber,39,[[52,-80],[115,-80],[107,-155],[94,-214],[30,-207],[46,-144]],3);
  plate(polymer,44,[[30,-202],[95,-209],[92,-223],[27,-216]],2);
  for (const side of [-1,1]) {
    // Longitudinal ribs, folded feed cover and its latch.
    for (let i=0;i<3;i++) {
      const x = 61+i*17;
      plate(slate,2,[[x,-99],[x+5,-99],[x,-147],[x-11,-198],[x-16,-198],[x-5,-147]],0,20*side);
    }
    block(black,97,26*side,-32,81,3,21);
    block(slate,92,28*side,-33,62,3,14);
    block(steel,91,30*side,-26,55,1,2);
    block(black,90,30*side,-37,42,1,2);
    block(steel,116,30*side,-34,6,3,10);
    block(black,116,32*side,-34,2,2,6);
    for (const x of [44,135]) {
      pin(black,x,26*side,-31,5,4);
      pin(steel,x,28*side,-31,2,2);
    }
    for (let i=0;i<4;i++) block(black,37+i*8,28*side,-2,4,2,13,-.3);
    block(blue,83,26*side,-68,72,3,8);
    for (let i=0;i<2;i++) block(bone,57+i*8,28*side,-68,4,2,8,.3);
  }

  // Receiver and swept trigger guard. Keep the grip centres aligned with
  // the hands on the animated arms, including the forward support hand.
  plate(receiver,54,[[127,8],[153,18],[290,18],[328,3],[311,-39],[262,-48],
    [213,-48],[200,-70],[157,-63],[146,-40]],3);
  plate(slate,58,[[146,3],[159,13],[296,13],[287,-11],[165,-11]],2);
  plate(polymer,19,[[210,-44],[258,-44],[253,-81],[242,-93],[197,-93],
    [197,-86],[238,-86],[247,-77],[249,-47]],1);
  plate(black,11,[[216,-44],[226,-44],[222,-64],[229,-79],[219,-73],[215,-62]],1);
  for (const x of [182,325]) {
    const rake = x===182 ? 10 : -5;
    plate(rubber,39,[[x-23+rake,-42],[x+24+rake,-42],[x+21-rake,-170],
      [x-21-rake,-170],[x-18,-115]],3);
    block(polymer,x-rake,0,-174,47,43,12);
    for (let i=-3;i<=3;i++) block(polymer,x+i*rake*.22,0,-115+i*14,41,41,5);
  }
  for (const side of [-1,1]) {
    block(black,218,30*side,1,109,3,11);
    block(steel,210,32*side,1,85,2,3);
    block(slate,182,35*side,1,30,10,10);
    for (const x of [174,180,186,192]) block(black,x,40*side,1,2,2,7,-.25);
    pin(black,179,28*side,-30,9,5);
    block(slate,187,33*side,-34,24,5,7,.43);
    block(0xda813d,177,29*side,-18,4,4,4);
    for (const x of [148,269]) {
      pin(black,x,27*side,-26,6,4);
      pin(steel,x,30*side,-26,3,3);
    }
  }

  // Ventilated handguard, accessory rail and protected light below the bore.
  plate(rubber,55,[[285,12],[405,12],[423,-4],[398,-40],[345,-55],[304,-55],[279,-24]],3);
  plate(slate,61,[[292,9],[398,9],[405,-4],[389,-25],[302,-25]],2);
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) {
      block(black,312+i*16,31*side,-8,9,3,23,.32);
      block(steel,309+i*16,32*side,-10,1,2,17,.32);
    }
    block(blue,370,28*side,-34,53,4,8,-.12);
    block(bone,388,31*side,-32,5,3,8,.35);
  }
  block(black,278,0,16,241,25,9);
  for (let i=0;i<20;i++) block(polymer,164+i*12,0,22,8,31,5);

  block(polymer,376,0,-43,34,34,14);
  turn(black,-39,[[361,0],[361,10],[396,10],[403,12],[422,12],[422,9],[417,9],[417,0]]);
  turn(slate,-39,[[409,12],[410,13],[416,13],[417,12]]);
  turn(steel,-39,[[419,9],[420,7],[421,0]]);

  // Low tube sight with a recessed blue objective and adjustment drums.
  block(slate,222,0,29,75,40,11);
  turn(black,55,[[177,0],[177,20],[182,22],[203,22],[209,19],[251,19],
    [258,22],[269,22],[269,17],[259,16],[259,0]]);
  turn(polymer,55,[[204,20],[208,22],[241,22],[245,20]]);
  turn(steel,55,[[263,22],[263,23],[266,23],[266,22]]);
  turn(glass,55,[[263,16],[264,12],[265,0]]);
  // Knurled rear ring and the elevation drum's witness marks.
  turn(slate,55,[[183,22],[184,23],[196,23],[197,22]]);
  for (let i=0;i<12;i++) {
    add(new T.BoxGeometry(9,2,2).translate(190,0,23).rotateX(i*Math.PI/6),black);
  }
  pin(rubber,223,0,55,11,53);
  pin(slate,223,0,55,9,57);
  pin(black,223,0,55,3,59);
  for (const side of [-1,1]) {
    for (const angle of [-.8,0,.8]) {
      block(angle ? steel : bone,223+7*Math.sin(angle),29*side,55+7*Math.cos(angle),1.5,1,4,angle);
    }
    block(steel,223,30*side,55,4,1,1,-.5);
  }
  for (const x of [197,245]) pin(black,x,0,29,4,44);

  turn(black,0,[[387,0],[387,19],[422,19],[430,13],[465,13],[465,0]]);
  turn(slate,0,[[414,19],[417,21],[424,21],[428,17]]);
  turn(polymer,0,[[452,13],[456,16],[463,16],[466,18],[495,18],[500,16],[500,10],[498,8]]);
  turn(black,0,[[499,9],[496,7],[472,7],[472,0]]);
  for (let i=0;i<8;i++) {
    add(new T.BoxGeometry(18,6,2).translate(482,0,18).rotateX(i*Math.PI/4),black);
  }

  // Two-point web sling cinched up on the inboard side. It stays with
  // the rifle if the soldier lets go.
  plate(sling,4,[[36,-24],[119,-46],[204,-53],[293,-42],[391,-12],
    [393,-30],[297,-60],[204,-72],[116,-65],[35,-43]],1,38);
  for (const [x,z] of [[38,-34],[389,-22]]) {
    pin(black,x,33,z,11,16);
    pin(steel,x,41,z,5,4);
  }
  for (const x of [118,135]) block(rubber,x,38,-56-(x-118)*.1,5,12,26,.08);
  for (const z of [-69,-45]) block(steel,126,38,z,21,11,4,.08);

  return mergeVertices(mergeGeometries(parts)).scale(.001,.001,.001);
}

function muzzleFlash() {
  // Cross two soft plumes along the bore, then add a short end-on
  // bloom and narrow off-axis jets. All layers fade to transparent.
  function plume(length,width,power) {
    const g = new T.RingGeometry(0,1,16,5);
    const p = g.attributes.position, rgba = [];
    for (let i=0;i<p.count;i++) {
      const x = p.getX(i), y = p.getY(i);
      const heat = Math.max(0,1-Math.hypot(x,y));
      rgba.push(1,.06+.4*heat,.12*heat**3,power*heat**2);
      p.setXYZ(i,length*x,width*y,0);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
    return g;
  }
  const core = plume(.091,.038,.94).translate(.046,0,0);
  const pieces = [core,core.clone().rotateX(Math.PI/2),
    plume(.079,.079,1).rotateY(Math.PI/2).translate(.017,0,0)];
  for (let i=0;i<4;i++) {
    pieces.push(plume(.048+.008*Math.sin(i*3.7),.013,.54)
      .translate(.026,0,0).rotateZ(1.06).rotateX(i*Math.PI/2));
  }
  const g = mergeGeometries(pieces);
  const flash = new T.Mesh(g,new T.MeshBasicMaterial({
    vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,toneMapped:false,fog:false,
  }));
  flash.name = 'Carbine muzzle flash';
  flash.position.set(.5,0,0);
  flash.scale.setScalar(0);
  flash.visible = false;
  return flash;
}

let template;
export function opRifle(marker,id) {
  // Bake once. Each actor owns its own buffers for independent disposal.
  template ??= hardware();
  const body = new T.Mesh(template.clone(),serviceMaterial());
  body.name = 'UNN service carbine';
  body.castShadow = body.receiveShadow = true;
  const flash = muzzleFlash();
  marker.add(body,flash);
  function update(target) {
    // The shot clock counts down from .09 s. No secondary timer can
    // outlive a reset or keep a dropped weapon lit.
    const pulse = target?.health>0 && Number.isFinite(target.flash)
      ? T.MathUtils.clamp((target.flash-.045)/.045,0,1) : 0;
    flash.visible = pulse>0;
    flash.rotation.x = id*.61+pulse*.36;
    flash.scale.setScalar(Math.sqrt(pulse));
    flash.material.opacity = .66*pulse;
  }
  return {update};
}
