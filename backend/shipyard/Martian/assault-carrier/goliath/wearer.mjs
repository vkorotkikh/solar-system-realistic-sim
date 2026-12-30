import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial } from 'three';

// Millimetres relative to the operator's 2.048 m eye line. A continuous
// surface carries the cheekbones, orbital hollows, nose and chin.
const {smoothstep} = MathUtils;
const bell = (v,r) => Math.exp(-v*v/(r*r));
const jaw = z => 73-11*smoothstep(-z,28,96)-37*smoothstep(-z,91,110);
const mouth = x => -63-.7*bell(x,4)-1.9*smoothstep(x,8,26);

function profile(x,z) {
  x = Math.abs(x);
  const nose = smoothstep(z,-50,-38)*(1-smoothstep(z,-26,26));
  const lips = z-mouth(x);
  return 150-43*(x/jaw(z))**2.6-16*smoothstep(z,30,91)-14*smoothstep(-z,70,110)
    + 8*bell(x-25,26)*bell(z-15-.12*x,10) - 8*bell(x-31,19)*bell(z-1,12)
    - 1.15*bell(x-6,2.6)*bell(z-21,9)
    + 10*bell(x-42,19)*bell(z+24,18) - 8.5*bell(x-44,13)*bell(z+52,15)
    + 3*bell(x-44,15)*bell(z+70,14)
    + 14*nose*bell(x,11.5) + 13*bell(x,11)*bell(z+36,7.5)
    + 11*bell(x-15,6.4)*bell(z+41,6.1) - 1.65*bell(x-21,2.8)*bell(z+43,5)
    - 3.3*bell(x-11,4.7)*bell(z+44-.26*(x-11),2.6)
    + 3*bell(x,3.3)*bell(z+46,4) - 2*bell(x,3.2)*bell(z+54,6)
    - 2.25*bell(x-23+.47*(z+51),3)*bell(z+54,15)
    + (4*bell(lips-3,3.6)+6.7*bell(lips+5,4))*bell(x,22)
    + 12*bell(x,34)*bell(z+93,14) - 2.8*bell(x,19)*bell(z+78,4)
    - 1.45*bell(x,3.6)*bell(z+89,6);
}

// Bake light from inside the helmet. The external shadow map treats the
// pressure glass as solid, and the interior lamps move with the head.
function skin(x,z) {
  const dx = (profile(x+1,z)-profile(x-1,z))/2;
  const dz = (profile(x,z+1)-profile(x,z-1))/2;
  const n = Math.hypot(dx,dz,1);
  const key = Math.max(0,(.68*dx+.52-.68*dz)/n)*(1-.69*smoothstep(x,-7,28));
  const fill = Math.max(0,(-.88*dx+.2+.25*dz)/n);
  const a = Math.abs(x);
  const rim = (1-smoothstep(a/jaw(z),.59,.97))*(1-smoothstep(z,23,68))
    *(1-smoothstep(-z,66,109));
  const sockets = bell(a-30,20)*bell(z-3,13);
  const stubble = smoothstep(-z,55-.42*a,65-.38*a)*(1-.85*bell(a,25)*bell(z+64,10));
  const nostril = Math.hypot((a-11)/5,(z+44-.26*(a-11))/2.4);
  const lips = bell(z-mouth(a),7)*bell(a,21);
  const grain = Math.sin(987*Math.sin(43.58*x+12.954*z));
  const hairline = 49+4*bell(a-29,15)-18*smoothstep(a,38,61)+grain*1.6;
  const crop = smoothstep(z,hairline-2,hairline+3);
  const tone = new Color(0xc38c6d).lerp(new Color(0x91473f),lips)
    .lerp(new Color(0x4f4644),.77*stubble).lerp(new Color(0x231e1c),crop);
  tone.multiplyScalar(.074+.94*key);
  tone.add(new Color(0x536c7c).multiplyScalar(fill**1.6));
  const salt = 1+grain*(.025+.15*stubble+.32*crop);
  tone.multiplyScalar(salt*rim*(1-.74*sockets)*(1-.72*bell(nostril,1.6)));
  return tone.lerp(new Color(0x1d0f0f),1-smoothstep(nostril,.6,1.14));
}

// The one-piece mirror sweeps down to a point over each cheek. Stations
// run from the nose to the left temple. The last pair gives the width
// and drop of the hard guard outside the lower edge.
const lens = [
  [0,-4,14,0,-2.6],[5,-6,14.5,0,-3.3],[16,-18,15.5,-.8,-4],
  [28,-30,17,-1,-3.5],[37,-34,20,2.5,-5.5],[42,-26,22,4,-4.5],
  [52,-8,25,7,-7],[58,2,27,7,-2],[61,11,28,6,0],
  [64,21,29,4,.5],[65,27,29.5,3,1],
];
const lensDepth = (x,z) => 169-.0084*x*x-.002*z*z;

// Bake long reflections of the cabin lamps into the polished copper
// coating so the goggles and face share a single opaque instance.
function mirror(x,z,v) {
  const t = x+.06*z+.0018*x*z;
  const finish = new Color(0x592018).lerp(new Color(0x221519),smoothstep(t,-9,45));
  finish.add(new Color(0xc7441e).multiplyScalar(.5*bell(t+33,19)+.18*bell(t-9,14)));
  finish.add(new Color(0xff884c).multiplyScalar(.82*bell(t+39,5)+.54*bell(t+23,2.3)));
  finish.add(new Color(0xffd4a4).multiplyScalar(.92*bell(t+41,1.7)+.26*bell(t+30,1.5)));
  finish.add(new Color(0x8593a2).multiplyScalar(.2*bell(t-49,12)+.44*bell(t-54,2)));
  const shade = .4+.6*smoothstep(v,0,.65)-.27*smoothstep(v,.86,1);
  return finish.multiplyScalar(shade*(1-.65*smoothstep(Math.abs(x),55,66)));
}

function goggles(patch) {
  const span = lens.length-1;
  patch(span*10,12,(u,v)=>{
    const t = span*Math.abs(u), i = Math.min(span-1,Math.floor(t));
    const [a,low,high] = lens[i].map((p,j)=>MathUtils.lerp(p,lens[i+1][j],t-i));
    const x = Math.sign(u)*a, z = MathUtils.lerp(low,high,v);
    return [x,z,lensDepth(x,z),mirror(x,z,v)];
  });

  // Closed rim. Sweep from the skin up to the hard bevel, then fold
  // a thin rolled lip over the copper to hide its cut edge.
  const half = lens.map(([x,z,,dx,dz])=>[x,z,dx,dz]);
  for (const [x,,z] of lens.slice().reverse()) half.push([x,z,x/24,2.5]);
  const edge = half.concat(half.slice(1,-1).reverse().map(([x,z,dx,dz])=>[-x,z,-dx,dz]));
  const rim = [
    [1,null,0x101015],[1,1.3,0x15191d],[.89,3.2,0x545961],
    [.78,3.7,0x222831],[.38,3.7,0x101215],[.24,3.2,0x3f454d],
    [.1,1.2,0x0d0e11],[0,.7,0x131519],[-.12,-.7,0x181517],
  ];
  patch(edge.length,rim.length-1,(u,v)=>{
    const [a,h,dx,dz] = edge[Math.round((u+1)*edge.length/2)%edge.length];
    const [r,rise,tint] = rim[Math.round(v*(rim.length-1))];
    const x = a+r*dx, z = h+r*dz;
    const depth = rise===null ? profile(x,z)-1 : lensDepth(x,z)+rise;
    return [x,z,depth,new Color(tint).multiplyScalar(.55+.6*smoothstep(z,-34,28))];
  });

  // The narrow brow clip leaves the mirror uninterrupted below it.
  patch(6,5,(u,v)=>{
    const [w,z,rise,tint] = [
      [5,11.8,.4,0x11151b],[5,12.4,4,0x0c0e12],[6,14,5,0x373e42],
      [6,16,5,0x20242b],[5,17.8,4,0x676e75],[5,18.2,-14,0x171b21],
    ][Math.round(v*5)];
    const x = u*w;
    return [x,z,lensDepth(x,z)+rise-u*u,new Color(tint)];
  });

  // Keep the temples tucked into the helmet liner. The retention webbing
  // rises behind each guard as it turns towards the back of the head.
  for (const side of [-1,1]) patch(6,4,(u,v)=>{
    const t = (1+side*u)/2;
    const x = side*(65+8*t), z = 4+22*t+23*v;
    const tint = [0x12151a,0x484e55,0x191c20,0x111317,0x373b42][Math.round(v*4)];
    return [x,z,128-39*t,new Color(tint)];
  });
}

export function wearer(head) {
  const position = [], color = [], index = [];
  function patch(width,height,sample) {
    for (let j=0;j<=height;j++) for (let i=0;i<=width;i++) {
      const [x,z,depth,tint] = sample(2*i/width-1,j/height);
      const p = position.length/3;
      position.push(x/1000,-depth/1000,2.048+z/1000);
      color.push(tint.r,tint.g,tint.b);
      if (i && j) index.push(p-width-2,p-width-1,p, p-width-2,p,p-1);
    }
  }
  // Concentrate the skin grid around the nose and alar creases.
  patch(76,76,(u,v)=>{
    const h = -108+176*v, z = h-.62*(h+44)*bell(h+44,14);
    const x = jaw(z)*u*(.72+.28*u*u);
    return [x,z,profile(x,z),skin(x,z)];
  });
  goggles(patch);
  patch(18,8,(u,v)=>{
    const x = 27.5*u, z = mouth(Math.abs(x))+(v-.5)*15*(1-u*u);
    const tint = [1,1.04,1.47,1.15,.16,.49,.7,.9,1][Math.round(v*8)];
    return [x,z,profile(x,z)+1.15,skin(x,z).multiplyScalar(tint)];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new Float32BufferAttribute(color,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  head.add(new Mesh(geometry,new MeshBasicMaterial({name:'Goliath wearer',vertexColors:true})));
}
