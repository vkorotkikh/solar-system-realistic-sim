// The operator looks down -Y. The inner doors sit one short passage aft
// of the cutting collar, entirely on the Mosquito's side of the blast.
import * as T from 'three';

const seal = 0x101820, recess = 0x22313b, shell = 0x536572, steel = 0x93a4aa;
const oxide = 0xae4525, stripe = 0xe1a247, ivory = 0xe3ded0;
const doorY = 1.11, height = 3.32;

function stencil(parent,map,x,y,z,width,side=1) {
  if (!map) return;
  const surface = new T.PlaneGeometry(width,width/2).rotateX(Math.PI/2).rotateZ(Math.PI);
  const label = new T.Mesh(surface,new T.MeshStandardMaterial({map,alphaTest:.35}));
  label.scale.x = side; // Undo the mirror on the lettering.
  label.position.set(x,y,z);
  parent.add(label);
}

// Continuous backing from the forward collar to the clamp racks. Recess
// the liners into the jambs to preserve the full 3.20 x 3.32 m opening.
function tunnel(frame,{hx,hy},hardware,paint,signal) {
  const kit = hardware(signal);
  const {bar,plate,bolt} = kit;
  const depth = doorY-hy, mid = hy+depth/2;
  for (const s of [-1,1]) {
    bar(seal,s*(hx+.47),mid,2.8,.86,depth+.1,5.6);
    bar(seal,s*(hx+.048),doorY,1.66,.096,.135,height);
    for (const z of [.51,1.65,2.79]) {
      bar(shell,s*(hx+.05),mid,z,.066,depth-.16,1.04);
      bar(recess,s*(hx+.026),mid,z,.035,depth-.25,.91);
      for (const dy of [-.26,.26]) bar(steel,s*(hx+.012),mid+dy,z,.024,.034,.81);
    }
    for (const y of [hy+.04,doorY-.115]) {
      bar(steel,s*(hx+.033),y,1.66,.055,.06,height);
      for (const z of [.36,1.66,2.96]) bar(null,s*(hx+.012),y,z,.024,.039,.38);
    }
  }
  bar(seal,0,mid,4.48,2*hx+.14,depth+.1,2.24);
  bar(seal,0,doorY+.052,4.06,2*hx+.09,.306,1.48);
  for (const y of [hy+.04,mid,doorY-.115]) {
    bar(shell,0,y,height+.032,2*hx+.11,.13,.054);
    bar(null,0,y,height+.006,1.64,.041,.012);
  }
  // Low tread, two recessed slide tracks and a band of caution paint.
  bar(recess,0,mid+.08,.009,2*hx,depth+.20,.018);
  for (const y of [doorY-.08,doorY+.05]) bar(steel,0,y,.018,2*hx,.036,.008);
  for (let i=-8;i<=8;i++) {
    kit.part(stripe,new T.BoxGeometry(.079,.114,.005).rotateZ(-.51),i*.18,doorY+.123,.02);
  }
  for (const y of [hy+.085,mid,doorY-.19]) {
    bar(shell,0,y,.019,2*hx,.134,.01);
    for (const s of [-1,1]) bar(null,s*(hx-.14),y,.024,.12,.055,.006);
  }
  plate(shell,0,1.32,4.05,3.12,1.29);
  plate(recess,0,1.34,4.08,2.93,1.09);
  for (const s of [-1,1]) {
    for (let i=0;i<9;i++) bar(seal,s*1.23,1.36,3.8+.067*i,.34,.035,.042);
    for (const z of [3.54,4.56]) bolt(s*1.48,1.32,z);
    bar(null,s*.96,1.35,4.07,.039,.018,.63);
    for (let i=0;i<8;i++) bar(i%2 ? recess : stripe,s*(.11+i*.18),1.35,3.44,.12,.02,.073,-.56);
  }
  const top = kit.finishLeaf();
  top.name = 'Forward airlock';
  stencil(top,paint(c=>{
    c.textAlign='center';
    c.fillStyle='#e4ecf2';
    c.font='900 65px sans-serif';
    c.fillText('AIRLOCK',256,137);
    c.fillStyle='#ffc369';
    c.font='bold 24px monospace';
    c.fillText('01   /   STAND CLEAR',256,180);
  }),0,1.344,4.065,1.77);
  frame.add(top);
}

// A split breech. Each half carries its own cam, fasteners and telltale,
// so the spindle separates with the doors without crossing the passage.
function spindle({part,bar,bolt},z) {
  for (const [r,front,color] of [[.417,.12,seal],[.387,.131,steel],[.356,.143,recess],
    [.266,.152,seal],[.226,.16,oxide],[.167,.164,steel],[.139,.17,recess]]) {
    part(color,new T.CylinderGeometry(r,r,.022,32,1,false,0,Math.PI),0,front-.011,z);
  }
  for (let i=0;i<8;i++) {
    const angle = (i+.5)*Math.PI/8;
    bolt(.325*Math.sin(angle),.143,z+.325*Math.cos(angle),.018);
  }
  const arc = new T.TorusGeometry(.281,.011,6,32,Math.PI-.19);
  part(null,arc.rotateZ(-Math.PI/2+.095).rotateX(Math.PI/2),0,.145,z);
  bar(seal,.008,.15,z,.016,.056,.76);
  bar(steel,.067,.173,z,.047,.013,.15);
}

// A single continuous slab covers the entire aperture. Lap the meeting
// edges and the jambs underneath the visible seals, even at grazing angles.
function leafModel(hx,hardware,signal) {
  const kit = hardware(signal);
  const {bar,plate,bolt} = kit;
  const mid = hx/2;
  bar(seal,mid,0,height/2,hx+.02,.12,height+.016);
  plate(shell,mid,.089,1.66,hx-.055,3.234,.082);
  plate(recess,mid,.096,1.66,hx-.22,3.09,.151);
  for (const x of [.076,hx-.076]) {
    bar(steel,x,.095,1.66,.022,.018,2.83);
    for (const z of [.33,.85,1.37,2.01,2.58,3.01]) bolt(x,.104,z,.017);
  }
  // Upper identification panel and a reinforced, ribbed kick plate.
  plate(seal,mid,.101,2.763,1.273,.805,.095);
  plate(oxide,mid,.111,2.763,1.214,.75,.092);
  bar(ivory,mid,.114,3.031,1.038,.009,.031);
  plate(seal,mid,.102,.829,1.267,1.338,.124);
  plate(shell,mid,.109,.829,1.206,1.267,.117);
  for (const x of [.385,.663,.937,1.215]) {
    plate(recess,x,.114,.803,.139,.768,.052);
    bar(steel,x,.117,.795,.021,.012,.573);
  }
  bar(oxide,mid,.115,.325,1.055,.012,.075);
  for (let i=0;i<11;i++) bar(i%2 ? seal : stripe,.3+i*.10,.116,1.304,.055,.012,.117,-.54);
  // The lock dogs ride in steel guides behind the split central hub.
  plate(seal,mid,.105,1.94,1.474,.689,.117);
  plate(0x394952,mid,.111,1.94,1.362,.562,.097);
  for (const z of [1.739,2.141]) bar(steel,.881,.116,z,1.076,.014,.029);
  const chevron = new T.Shape([[-.08,0],[.04,-.15],[.116,-.15],[-.004,0],[.116,.15],[.04,.15]]
    .map(([x,y])=>new T.Vector2(x,y)));
  for (let i=0;i<3;i++) {
    const mark = new T.ExtrudeGeometry(chevron,{depth:.006,bevelEnabled:false});
    kit.part(ivory,mark.rotateX(Math.PI/2),.575+i*.158,.116,1.94);
  }
  for (const z of [1.84,2.04]) bolt(1.361,.114,z,.029);
  bar(seal,1.184,.121,1.94,.148,.029,.346);
  for (const z of [1.84,1.94,2.04]) bar(null,1.184,.138,z,.096,.012,.059);
  for (const z of [.724,2.804]) {
    bar(seal,.054,.102,z,.103,.047,.613);
    bar(null,.047,.127,z,.022,.011,.531);
  }
  spindle(kit,1.94);
  return kit.finishLeaf();
}

export function pressureDoor(frame,collar,hardware,paint) {
  const {hx} = collar;
  const signal = new T.MeshBasicMaterial({color:stripe,toneMapped:false});
  signal.name = 'Airlock signal';
  tunnel(frame,collar,hardware,paint,signal);
  const leaf = leafModel(hx,hardware,signal);
  const leaves = [-1,1].map(side=>{
    const half = side>0 ? leaf : leaf.clone();
    half.scale.x = side;
    half.name = 'Pod pressure door';
    stencil(half,paint(c=>{
      c.fillStyle='#fff2d7';
      c.textAlign='center';
      c.font='900 128px sans-serif';
      c.fillText(side>0 ? 'MCRN' : '01',256,149,452);
      c.font='bold 37px monospace';
      c.fillText(side>0 ? 'MOSQUITO' : 'FWD  AIRLOCK',256,213,452);
    }),hx/2,.118,2.755,1.035,side);
    frame.add(half);
    return half;
  });
  return ({arrival,blast,clear,travel})=>{
    // Amber on approach, red while clamped, white through the release.
    // Keep the passage lights green only once both leaves have cleared.
    const release = T.MathUtils.smoothstep(blast,.76,.86);
    signal.color.setHex(clear>=0 ? 0x5bffce : release>0 ? 0xfff4d9 : arrival<0 ? stripe : 0xff5126);
    for (const part of leaves) {
      // Lift off the gasket toward the collar to clear the clamp racks.
      part.position.y = doorY-.095*release;
      part.position.x = part.scale.x*(hx+.04)*travel;
      part.visible = travel<1;
    }
  };
}
