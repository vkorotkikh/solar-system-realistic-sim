// The operator looks down -Y. The inner doors sit one short passage aft
// of the cutting collar, entirely on the Mosquito's side of the blast.
import * as T from 'three';

const seal = 0x101820, recess = 0x22313b, shell = 0x536572, steel = 0x93a4aa;
const oxide = 0xac4727, stripe = 0xe1a247, ivory = 0xe3ded0;
const doorY = 1.11;

function stencil(parent,map,x,y,z,width,side=1) {
  if (!map) return;
  const surface = new T.PlaneGeometry(width,width/2).rotateX(Math.PI/2).rotateZ(Math.PI);
  const label = new T.Mesh(surface,new T.MeshStandardMaterial({map,alphaTest:.35}));
  label.scale.x = side; // Undo the mirror on the lettering.
  label.position.set(x,y,z);
  label.receiveShadow = true;
  parent.add(label);
}

// Only a handspan between the seal and the cabin liner. Recess the signal
// lenses in the header, leaving the full width under the guide rail clear.
function header({bar,plate,bolt},hx,h) {
  const z = h+.13;
  bar(seal,0,1.346,z,2*hx,.272,.26);
  bar(recess,0,1.507,h+.008,2*hx,.066,.016);
  plate(shell,0,1.5,z,2*hx-.05,.216,.048);
  plate(seal,0,1.52,z,1.11,.166,.039);
  for (const s of [-1,1]) {
    bar(steel,s*1.03,1.502,z,.85,.019,.13);
    bar(seal,s*1.03,1.512,z,.827,.013,.109);
    bar(null,s*.893,1.521,z,.48,.013,.052);
    for (let i=0;i<4;i++) bar(stripe,s*(1.2+.06*i),1.521,z,.031,.012,.083,-s*.52);
    bolt(s*1.507,1.503,z,.024);
  }
}

// Lined throat from the ship face of the collar to the cabin. Keep the
// physical deckhead after the leaves stow, including above the torn hull.
function tunnel(frame,{hx,hy,height,clearance:h},hardware,paint,signal) {
  const kit = hardware(signal);
  const {bar} = kit;
  const depth = doorY-hy, mid = hy+depth/2;
  for (const s of [-1,1]) {
    bar(seal,s*(hx+.47),mid,height/2,.86,depth+.1,height);
    bar(seal,s*(hx+.048),doorY,h/2,.096,.135,h);
    for (let i=0;i<3;i++) {
      const z = h*(i+.5)/3;
      bar(shell,s*(hx+.05),mid,z,.066,depth-.16,h/3-.037);
      bar(recess,s*(hx+.026),mid,z,.035,depth-.25,h/3-.15);
      for (const dy of [-.26,.26]) bar(steel,s*(hx+.012),mid+dy,z,.024,.034,h/3-.22);
    }
    for (const y of [hy+.04,doorY-.115]) {
      bar(steel,s*(hx+.033),y,h/2,.055,.06,h);
      for (const z of [.33,h/2,h-.33]) bar(null,s*(hx+.012),y,z,.024,.039,.325);
    }
  }
  const end = 1.49;
  bar(seal,0,(end-hy)/2,(height+h+.026)/2,2*hx+.14,end+hy,height-h-.026);
  for (const y of [hy+.04,mid,doorY-.115]) {
    bar(shell,0,y,h+.027,2*hx+.11,.13,.044);
    bar(null,0,y,h+.006,1.64,.041,.012);
  }
  // The sill laps the pod floor by 20 mm ahead of its warning stripe.
  bar(recess,0,(1.34-hy)/2,.009,2*hx,1.34+hy,.018);
  for (const y of [doorY-.08,doorY+.05]) bar(steel,0,y,.018,2*hx,.036,.008);
  bar(seal,0,doorY+.14,.019,2*hx,.141,.006);
  for (const s of [-1,1]) {
    bar(shell,0,doorY+.14+s*.04,.022,2*hx,.024,.005);
    bar(steel,s*(hx-.14),doorY+.14,.024,.22,.112,.005);
    bar(null,s*(hx-.14),doorY+.14,.026,.12,.055,.005);
  }
  for (const y of [hy+.085,mid,doorY-.19]) {
    bar(shell,0,y,.019,2*hx,.134,.01);
    for (const s of [-1,1]) {
      bar(null,s*(hx-.14),y,.024,.12,.055,.006);
      for (let i=-1;i<=1;i++) bar(seal,s*.73,y+.034*i,.024,1.19,.017,.004);
    }
  }
  header(kit,hx,h);
  const top = kit.finishLeaf();
  top.name = 'Forward airlock';
  stencil(top,paint(c=>{
    c.fillStyle='#e4ecf2';
    c.textAlign='center';
    c.font='900 68px sans-serif';
    c.fillText('AIRLOCK',256,153);
    for (const x of [40,452]) c.fillRect(x,107,20,43);
  }),0,1.523,h+.13,1.034);
  frame.add(top);
}

// Split cam. The stepped flanges catch the overhead light. Each spindle
// half and its lamps travel with the corresponding leaf.
function spindle({part,bar,bolt},z) {
  for (const [r,front,color] of [[.355,.129,seal],[.332,.142,steel],[.317,.151,recess],
    [.221,.157,seal],[.19,.165,oxide],[.149,.175,steel],[.123,.18,recess]]) {
    part(color,new T.CylinderGeometry(r-.005,r,.02,32,1,false,0,Math.PI),0,front-.02,z);
  }
  for (let i=0;i<8;i++) {
    const angle = (i+.5)*Math.PI/8;
    bolt(.281*Math.sin(angle),.141,z+.281*Math.cos(angle),.016);
  }
  const arc = new T.TorusGeometry(.238,.008,6,32,Math.PI-.19);
  part(null,arc.rotateZ(-Math.PI/2+.095).rotateX(Math.PI/2),0,.146,z);
  bar(seal,.009,.156,z,.018,.055,.667);
  bar(steel,.059,.177,z,.047,.021,.133);
  for (const dz of [-.042,0,.042]) bar(recess,.059,.188,z+dz,.031,.005,.013);
}

// The lock dogs ride in twin guides. Each one is pinned into a carrier
// with a three-lamp indicator on the outboard end.
function dogs(kit,z) {
  const {plate,bar,bolt,part} = kit;
  plate(seal,.802,.107,z,1.471,.604,.11);
  plate(0x42525b,.805,.116,z,1.362,.511,.083);
  for (const s of [-1,1]) {
    bar(recess,.879,.118,z+s*.176,1.073,.018,.058);
    bar(steel,.839,.131,z+s*.176,.935,.024,.026);
    for (const x of [.438,1.055]) bar(shell,x,.139,z+s*.176,.07,.028,.077);
    bolt(1.371,.118,z+s*.092,.023);
  }
  const chevron = new T.Shape([[-.062,0],[.029,-.106],[.085,-.106],[-.006,0],[.085,.106],[.029,.106]]
    .map(([x,y])=>new T.Vector2(x,y)));
  for (let i=0;i<3;i++) {
    const mark = new T.ExtrudeGeometry(chevron,{depth:.006,bevelEnabled:false});
    part(ivory,mark.rotateX(Math.PI/2),.556+i*.167,.121,z);
  }
  plate(recess,1.18,.141,z,.19,.274,.024);
  bar(seal,1.18,.145,z,.149,.026,.245);
  for (const dz of [-.071,0,.071]) bar(null,1.18,.158,z+dz,.102,.013,.038);
  spindle(kit,z);
}

// A continuous slab laps under both the jamb and the centre gasket, even
// while the leaves lift clear of their seats immediately before travel.
function leafModel({hx,clearance:h},hardware,signal) {
  const kit = hardware(signal);
  const {bar,plate,bolt} = kit;
  const mid = hx/2;
  bar(seal,mid,0,h/2,hx+.02,.12,h+.016);
  plate(shell,mid,.089,h/2,hx-.055,h-.086,.082);
  plate(recess,mid,.096,h/2,hx-.22,h-.23,.144);
  for (const x of [.076,hx-.076]) {
    bar(steel,x,.095,h/2,.022,.018,h-.406);
    for (const z of [.282,.803,1.345,1.88,h-.282]) bolt(x,.104,z,.017);
  }
  // Upper identification panel and a reinforced, ribbed kick plate.
  plate(seal,mid,.105,h-.427,1.279,.584,.089);
  plate(oxide,mid,.118,h-.427,1.216,.526,.08);
  for (const x of [.247,hx-.247]) bolt(x,.118,h-.427,.019);
  plate(seal,mid,.102,.606,1.267,.902,.111);
  plate(shell,mid,.112,.606,1.209,.841,.098);
  for (const x of [.385,.663,.937,1.215]) {
    plate(recess,x,.119,.556,.14,.438,.05);
    bar(steel,x,.12,.545,.021,.014,.285);
  }
  bar(oxide,mid,.116,.274,1.012,.012,.043);
  bar(seal,mid,.116,.905,1.073,.011,.091);
  for (let i=0;i<10;i++) bar(stripe,.35+i*.1,.122,.905,.047,.007,.077,-.54);
  for (const z of [.604,h-.434]) {
    bar(seal,.054,.102,z,.103,.047,.488);
    bar(null,.047,.127,z,.022,.011,.409);
  }
  dogs(kit,h-1.085);
  return kit.finishLeaf();
}

export function pressureDoor(frame,collar,hardware,paint) {
  const {hx,clearance} = collar;
  const signal = new T.MeshBasicMaterial({color:stripe,toneMapped:false});
  signal.name = 'Airlock signal';
  tunnel(frame,collar,hardware,paint,signal);
  const leaf = leafModel(collar,hardware,signal);
  const leaves = [-1,1].map(side=>{
    const half = side>0 ? leaf : leaf.clone();
    half.scale.x = side;
    half.name = 'Pod pressure door';
    stencil(half,paint(c=>{
      c.fillStyle='#fff2d7';
      c.textAlign='center';
      c.font='900 105px sans-serif';
      c.fillText(side>0 ? 'MCRN' : '01',256,149,425);
      c.font='bold 29px monospace';
      c.fillText(side>0 ? 'MOSQUITO' : 'FWD  AIRLOCK',256,195,425);
      c.fillRect(51,37,410,6);
      for (let i=0;i<3;i++) c.fillRect(51+i*18,174,11,21);
      c.fillRect(403,185,58,10);
    }),hx/2,.121,clearance-.427,1.117,side);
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
