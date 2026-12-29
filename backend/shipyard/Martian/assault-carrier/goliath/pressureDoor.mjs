// Looking along -Y from the Mosquito. The lock rides inside the contact
// collar, on the cabin side of the target plating and the blast effects.
import * as T from 'three';

const seal = 0x101820, recess = 0x192630, shell = 0x465865, steel = 0x90a3aa;
const oxide = 0x9e3c24, stripe = 0xe1a247, ivory = 0xe3ded0;
const { smoothstep } = T.MathUtils;

function stencil(parent,map,x,y,z,width) {
  if (!map) return;
  const surface = new T.PlaneGeometry(width,width/2).rotateX(Math.PI/2).rotateZ(Math.PI);
  const label = new T.Mesh(surface,new T.MeshBasicMaterial({map,alphaTest:.35}));
  label.position.set(x,y,z);
  parent.add(label);
}

function bulkhead(frame,hx,hardware,paint,signal) {
  const kit = hardware(signal);
  const {bar,plate,bolt} = kit;
  for (const s of [-1,1]) {
    bar(recess,s*(hx+.45),-.018,2.8,.9,.37,5.6);
    bar(shell,s*(hx+.22),-.212,1.70,.39,.036,3.36);
    for (const z of [.25,.86,1.46,2.07,2.68,3.12]) bar(seal,s*(hx+.22),-.24,z,.3,.026,.035);
  }
  bar(seal,0,.08,4.07,2*hx,.68,1.5);
  plate(shell,0,.434,4.05,3.12,1.29);
  plate(recess,0,.47,4.08,2.93,1.09);
  for (const s of [-1,1]) {
    for (let i=0;i<9;i++) bar(seal,s*1.23,.49,3.8+.067*i,.34,.035,.042);
    for (const z of [3.54,4.56]) bolt(s*1.48,.48,z);
    bar(null,s*.96,.50,4.07,.039,.018,.63);
    bar(steel,s*1.45,.346,3.365,.12,.21,.067);
    for (let i=0;i<8;i++) bar(i%2 ? recess : stripe,s*(.11+i*.18),.476,3.44,.12,.02,.073,-.56);
  }
  // Two nested tracks and a flush tread on the accessible deck surface.
  bar(steel,0,.21,.013,3.2,.41,.026);
  for (const y of [.08,.29]) bar(seal,0,y,.025,3.2,.047,.01);
  bar(oxide,0,.41,.026,3.2,.03,.01);
  const top = kit.finishLeaf();
  stencil(top,paint(c=>{
    c.textAlign='center';
    c.fillStyle='#e4ecf2';
    c.font='900 59px sans-serif';
    c.fillText('INNER LOCK',256,172);
    c.fillStyle='#ffc369';
    c.fillRect(75,195,362,5);
  }),0,.48,3.865,1.62);
  top.name='Inner lock lintel';
  frame.add(top);
}

// One machined leaf mirrored across the centreline. The viewports are
// real holes rimmed with stepped gaskets, with a darkening pane in each.
function leafModel(hx,hardware,signal) {
  const kit = hardware(signal);
  const {bar,plate,bolt} = kit;
  const mid = hx/2;
  bar(seal,mid,0,.65,hx,.12,1.29);
  bar(seal,mid,0,3.034,hx,.12,.572);
  for (const s of [-1,1]) {
    const x = mid+s*(mid-.098);
    bar(seal,x,0,2.02,.196,.12,1.46);
    bar(shell,x,.063,2.02,.161,.055,1.48);
    bar(steel,x+s*.038,.098,2.02,.012,.026,1.31);
    bar(recess,x,.092,2.02,.061,.031,1.21);
    for (const z of [1.41,2.63]) bolt(x,.103,z);
    for (const z of [1.34,2.70]) {
      bar(seal,mid+s*.535,0,z,.24,.119,.21,s*(z<2 ? 1 : -1)*.78);
      bar(shell,mid+s*.549,.064,z,.212,.055,.148,s*(z<2 ? 1 : -1)*.78);
    }
  }
  for (const z of [1.293,2.751]) {
    bar(shell,mid,.063,z,1.42,.055,.09);
    bar(steel,mid,.098,z,1.11,.017,.015);
  }
  plate(shell,mid,.10,.65,hx-.046,1.18,.095);
  plate(recess,mid,.107,.65,hx-.204,1.045,.137);
  plate(0x344752,mid,.114,.65,hx-.257,.98,.126);
  plate(shell,mid,.10,3.031,hx-.042,.49,.063);
  plate(oxide,mid,.112,3.125,hx-.18,.154,.03);
  for (let i=0;i<12;i++) bar(i%2 ? steel : seal,.3+i*.089,.118,2.925,.052,.018,.086,-.51);
  bar(oxide,mid,.12,.35,1.19,.014,.041);
  for (const x of [.13,hx-.13]) {
    for (const z of [.22,1.09,2.91]) bolt(x,.114,z);
  }
  for (const x of [.37,hx-.37]) {
    bar(seal,x,.116,.73,.088,.019,.51);
    bar(steel,x,.129,.73,.022,.009,.45);
  }
  bar(ivory,mid,.119,1.02,.48,.025,.028);
  for (const z of [.53,2.011,3.1]) {
    bar(seal,.08,.111,z,.16,.055,.27);
    bar(null,.06,.143,z,.026,.013,.159);
  }
  // A separate mesh avoids sorting the opaque shell as glass.
  const leaf = kit.finishLeaf();
  const glass = new T.Mesh(new T.PlaneGeometry(hx-.36,1.49).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x092937,transparent:true,opacity:.19,depthWrite:false}));
  glass.name='Armored viewport';
  glass.position.set(mid,.012,2.02);
  glass.renderOrder = 4;
  leaf.add(glass);
  return {leaf,glass:glass.material};
}

export function pressureDoor(frame,{hx},hardware,paint) {
  const signal = new T.MeshBasicMaterial({color:stripe,toneMapped:false});
  bulkhead(frame,hx,hardware,paint,signal);
  const {leaf,glass} = leafModel(hx,hardware,signal);
  const leaves = [-1,1].map(side=>{
    const half = side>0 ? leaf : leaf.clone();
    half.scale.x = side;
    half.name = 'Pod pressure door';
    frame.add(half);
    return half;
  });
  return ({arrival,blast,clear,travel},flash)=>{
    signal.color.setHex(clear>=0 ? 0x5bffce : arrival<0 ? stripe : 0xff5c23);
    // Electrochromic shields dim before the discharge, then clear as the
    // companion recovers. Neither the flash nor sparks spawn inside the pod.
    glass.opacity = .17+.49*smoothstep(blast,-.28,-.035)*(1-smoothstep(blast,.08,.48));
    glass.color.setRGB(.01+.23*flash,.034+.09*flash,.052+.03*flash);
    for (const part of leaves) {
      part.position.y = .257+.035*smoothstep(blast,.76,.86);
      part.position.x = part.scale.x*(hx+.04)*travel;
      part.visible = travel<1;
    }
  };
}
