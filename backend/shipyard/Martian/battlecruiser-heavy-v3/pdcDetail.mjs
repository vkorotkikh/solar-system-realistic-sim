import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { headFrame } from './pdcFinish.mjs';
import { pdcBurst } from './pdcBurst.mjs';

// A single reusable inspection model. Preserve the hull mesh's casting and
// pedestal, exchanging just the coarse, fixed barrel cluster for a rotor.
function casting(template, spec) {
  const geo = template.geometry.clone().applyMatrix4(headFrame(spec).invert());
  const position = geo.attributes.position;
  const keep = [];
  for (let i=0; i<position.count; i+=3) {
    // Clip only the cylinder swept by the rotor. The splayed side
    // packs and the optical head project past the front plate as well.
    const rotating = [i,i+1,i+2].every(j=>position.getZ(j)>=spec.faceM-.001 &&
      Math.hypot(position.getX(j),position.getY(j)) < spec.collarRadiusM+.001);
    if (!rotating) {
      keep.push(i,i+1,i+2);
    }
  }
  return new T.Mesh(geo.setIndex(keep), template.material);
}

function machinedMetal() {
  // A repeatable brushed finish, with much finer grain than the hull plates.
  const n = 256, grain = new Uint8Array(n*n*4);
  let seed = 32167;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i=0; i<grain.length; i+=4) {
    const scratch = i % 128 ? grain[i-4] : 133 + rand()*102;
    const value = .85*scratch + .15*(108 + 142*rand());
    grain.set([value,value,value,255],i);
  }
  const map = new T.DataTexture(grain,n,n);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  const metal = (color, roughness=.46, metalness=.74) =>
    new T.MeshStandardMaterial({color, roughness, metalness, roughnessMap:map, map});
  return {
    plate:metal(0x434c59,.64), edge:metal(0x737e89,.59),
    black:metal(0x202631,.76), bore:metal(0x0b0c10,1,.07),
    tube:metal(0xbbc5cc,.46,.84), worn:metal(0x8c9298,.46),
    oxide:metal(0xbe5536,.74,.36), lamp:new T.MeshBasicMaterial({color:0xd5f6ff,toneMapped:false})
  };
}

// Batch the machined details by finish, separately for each moving group.
function fittings(parent) {
  const parts = new Map();
  function put(mat, geo, x, y, z, angle) {
    geo.translate(x,y,z).rotateZ(angle);
    if (!parts.has(mat)) parts.set(mat,[]);
    parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function box(mat,x,y,z,w,h,d,angle=0,bevel=0) {
    const geo = bevel ? new RoundedBoxGeometry(w,h,d,1,bevel) : new T.BoxGeometry(w,h,d);
    put(mat,geo,x,y,z,angle);
  }
  function ring(mat,r,z,length,inner=0,x=0,y=0,angle=0,n=36) {
    const half = length/2;
    const profile = [[inner,-half],[r,-half],[r,half],[inner,half]];
    if (inner) profile.push(profile[0]);
    const geo = new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),n);
    geo.rotateX(Math.PI/2);
    put(mat,geo,x,y,z,angle);
  }
  function finish() {
    for (const [mat,list] of parts) parent.add(new T.Mesh(mergeGeometries(list),mat));
  }
  return {box,ring,put,finish};
}

// The two packs cant away from the optical head. Their front vents lie
// in the plane of the muzzle plate, with a second set on the outer wall.
function sidePack(head, spec, sign, mat) {
  const pack = new T.Group();
  head.add(pack);
  pack.rotation.z = -sign*T.MathUtils.degToRad(spec.podCantDeg);
  pack.position.set(spec.podRiseM,sign*spec.podOffsetM,0);
  const {box,ring,finish} = fittings(pack);
  const {plate,edge,black,bore,oxide,worn} = mat;
  const h = spec.podHeightM, w = spec.podWidthM, d = spec.podLengthM;
  for (const end of [-1,1]) {
    const z = end*d/2;
    box(plate,0,0,z,h+.018,w+.018,.074,0,.025);
    box(end===1 ? oxide : edge,0,0,z+end*.037,h-.04,w-.04,.014,0,.007);
    box(bore,0,0,z+end*.046,h-.056,w-.056,.014,0,.007);
    for (let i=0;i<17;i++) {
      const x = (i-8)*(h-.14)/16;
      box(plate,x,0,z+end*.055,.026,w-.061,.023);
      box(edge,x+.011,0,z+end*.059,.005,w-.069,.018);
    }
    for (const side of [-1,1]) {
      ring(worn,.009,z+end*.04,.009,0,side*(h/2-.035),.177,0,6);
    }
  }
  const outer = sign*w/2;
  box(black,0,outer,0,h-.03,.021,d-.07,0,.01);
  for (const end of [-1,1]) {
    const z = end*.46;
    box(plate,0,outer+sign*.015,z,h-.06,.035,.5,0,.016);
    box(bore,0,outer+sign*.033,z,h-.16,.014,.324);
    for (let i=0; i<14; i++) {
      box(plate,(i-6.5)*.067,outer+sign*.048,z,.038,.042,.321,0,.003);
    }
    for (const x of [-1,1]) box(edge,x*(h/2-.046),outer+sign*.03,z,.039,.039,.51);
  }
  box(plate,0,outer+sign*.023,0,h,.049,.41,0,.009);
  box(black,0,outer+sign*.048,0,h-.15,.015,.29);
  for (let i=-2;i<=2;i++) box(edge,0,outer+sign*.065,i*.051,h-.24,.018,.023);
  for (const side of [-1,1]) {
    for (let i=-1; i<=1;i++) {
      const z=side*.217+i*.052;
      box(i ? edge : oxide,0,outer+sign*.044,z,h+.042,.065,.032,0,.005);
      for (const dir of [-1,1]) box(i ? plate : oxide,dir*(h/2+.01),0,z,.03,w+.028,.032);
    }
  }
  finish();
}

function receiver(head,mat,spec) {
  const {box,ring,put,finish} = fittings(head);
  const {plate,edge,black,bore,oxide,worn,lamp} = mat;
  const {sensorXM:x, sensorZM:z, sensorRadiusM:r, faceM:f, ventZM:v} = spec;
  put(black,new T.SphereGeometry(r+.002,36,24),x,0,z,0);
  // Ceramic stripe across the sight dome, with a recessed lens and
  // four tiny reference lights surrounding the aperture.
  put(oxide,new T.SphereGeometry(r+.004,40,5,0,Math.PI*2,1.32,.34).rotateX(Math.PI/2),x,0,z,0);
  ring(plate,r+.007,z+.035,.03,r-.013,x);
  ring(plate,.111,z+r-.013,.04,0,x);
  ring(edge,.066,z+r+.015,.022,.049,x);
  ring(bore,.05,z+r+.009,.017,0,x);
  ring(lamp,.011,z+r+.018,.004,0,x+.013,-.01);
  for (let i=0; i<4;i++) {
    const a = Math.PI/4+i*Math.PI/2;
    ring(lamp,.005,z+r+.008,.008,0,x+.086*Math.cos(a),.086*Math.sin(a));
  }
  ring(black,.335,f+.019,.081,0,0,0,0,12);
  ring(edge,.303,f+.062,.042,.257,0,0,0,12);
  ring(plate,.255,f+.089,.091,.195);
  for (let i=0;i<12;i++) ring(worn,.011,f+.086,.01,0,.279,0,i*Math.PI/6,6);
  ring(black,.32,v+.014,.065,.25);
  ring(edge,.311,v-.02,.014,.288);
  ring(bore,.253,v-.012,.016);
  ring(plate,.086,v-.026,.043,.05);
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    box(i%3 ? plate : edge,.166,0,v-.03,.17,.016,.026,a);
    if (!(i%3)) ring(worn,.015,v-.026,.009,0,.274,0,a,6);
  }
  for (const sign of [-1,1]) {
    sidePack(head,spec,sign,mat);
    box(black,-.226,.371*sign,0,.21,.06,1.05,0,.024);
    for (let i=0;i<4;i++) box(lamp,-.249,.404*sign,-.18+i*.082,.037,.012,.05);
  }
  finish();
}

function barrels(rotor,mat,spec) {
  const {ring,finish} = fittings(rotor);
  const {faceM:f, muzzleM:m, pitchRadiusM:x, barrelRadiusM:r, collarRadiusM:c} = spec;
  const bore = spec.caliberMm / 2000;
  ring(mat.black,c,f+.131,.123);
  ring(mat.edge,c+.008,f+.187,.028,c-.018);
  ring(mat.plate,.042,(f+m)/2,m-f-.18);
  for (let i=0;i<spec.barrels;i++) {
    const a=i*2*Math.PI/spec.barrels;
    ring(mat.tube,r*.85,(f+m)/2,m-f-.047,bore,x,0,a);
    ring(mat.bore,bore,m-.095,.01,0,x,0,a);
    ring(mat.worn,r,m-.057,.114,bore,x,0,a);
    ring(mat.plate,r,f+.338,.277,bore,x,0,a);
    for (const z of [f+.264,f+.455,f+.529,m-.4]) ring(mat.edge,r,z,.021,r*.8,x,0,a);
  }
  ring(mat.black,c,m-.142,.083,c-.034);
  for (const z of [m-.181,m-.105]) ring(mat.edge,c+.004,z,.012,c-.016);
  finish();
}

function turntable(root,mat,spec) {
  const base = new T.Group();
  root.add(base);
  base.rotation.y = Math.PI/2;
  const {box,ring,finish} = fittings(base);
  const {baseRadiusM:r, baseTopM:t, bracketOffsetM:y} = spec;
  ring(mat.black,r,t-.18,.33);
  ring(mat.plate,r+.022,t-.32,.055);
  ring(mat.edge,r+.02,t-.037,.041);
  ring(mat.plate,r-.016,t,.049);
  for (let i=0;i<48;i++) {
    const a = i*Math.PI/24;
    box(i%8===0 ? mat.edge : mat.plate,r+.002,0,t-.173,.036,i%8 < 4 ? .088 : .036,.227,a,.006);
    if (i%4===0) ring(mat.worn,.014,t+.025,.015,0,r-.083,0,a,6);
  }
  for (const sign of [-1,1]) {
    box(mat.black,0,y*sign,t+.026,.74,.22,.086,0,.034);
    for (const side of [-1,1]) box(mat.edge,side*.247,y*sign,t+.347,.063,.121,.691,0,.009);
    for (let i=0;i<6;i++) box(mat.plate,0,y*sign,t+.087+i*.099,.51,.086,.04);
  }
  finish();
}

export function inspectionMount(template,spec) {
  const root = new T.Group(), head = new T.Group(), rotor = new T.Group();
  const mat = machinedMetal();
  head.applyMatrix4(headFrame(spec));
  head.add(casting(template,spec),rotor);
  root.add(head);
  receiver(head,mat,spec);
  barrels(rotor,mat,spec);
  turntable(root,mat,spec);
  root.traverse(m=>{
    if (m.isMesh) {
      m.castShadow=m.receiveShadow=true;
      m.userData.label=spec.caliberMm+' mm point defence mount';
    }
  });
  const pose = pdcBurst(head,rotor,spec);
  return {root,pose};
}
