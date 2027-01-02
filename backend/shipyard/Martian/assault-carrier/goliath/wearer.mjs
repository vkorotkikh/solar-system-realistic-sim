import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial } from 'three';

// Millimetres relative to the operator's 2.048 m eye line. A continuous
// surface carries the cheekbones, orbital hollows, nose, lips and chin.
const {smoothstep} = MathUtils;
const bell = (v,r) => Math.exp(-v*v/(r*r));
const jaw = z => 73-12*smoothstep(-z,24,96)-32*smoothstep(-z,80,110);
const mouth = x => -64+.017*x-.53*bell(x,4)+.32*bell(Math.abs(x)-7,5)
  - .9*smoothstep(Math.abs(x),11,26);
const nostril = (x,z) => bell(x-10.5,4.2)*bell(z+44-.2*(x-10.5),1.9);

function profile(x,z) {
  const h = z-mouth(x);
  x = Math.abs(x);
  const face = 149-48*(x/jaw(z))**2.35-16*smoothstep(z,30,91)-14*smoothstep(-z,73,110)
    + 7*bell(x-25,26)*bell(z-15-.12*x,10) - 8*bell(x-31,19)*bell(z-1,12)
    + 8*bell(x-41,20)*bell(z+25,19) - 4*bell(x-45,16)*bell(z+54,17)
    + 3.5*bell(x,30)*bell(z+58,19) - 1.35*bell(x-22+.42*(z+50),4)*bell(z+54,15);
  // Blend the bridge into a rounded tip, with a recessed nostril under each wing.
  const nose = 13*bell(x,9.7)*bell(z+24,26)*smoothstep(z,-48,-34)
    + 17.6*bell(x*x,108)*bell(z+37.8,9.2)
    + 11.5*bell(x-14.8,6.1)*bell(z+40,6.6) - 1.5*bell(x-21,3.1)*bell(z+42,6)
    - 2.6*nostril(x,z) + 3.3*bell(x,4)*bell(z+45,4)
    - 1.3*bell(x,3.6)*bell(z+54,6);
  const lips = (4.2*bell(h-2.9,3.7)+5.45*bell(h+4.2,4.2)-1.25*bell(h,1.6))
    *bell(x,21)*(1-smoothstep(x,16,28)) - 1.5*bell(x-25,4)*bell(h,3);
  const chin = 12.3*bell(x,33)*bell(z+94,13)-2.8*bell(x,19)*bell(z+78,5)
    - .6*bell(x,4)*bell(z+91,7);
  return face+nose+lips+chin;
}

// Bake light from inside the helmet. The external shadow map treats the
// pressure glass as solid, and the interior lamps move with the head.
function skin(x,z) {
  const dx = (profile(x+1,z)-profile(x-1,z))/2;
  const dz = (profile(x,z+1)-profile(x,z-1))/2;
  const n = Math.hypot(dx,dz,1);
  const key = Math.max(0,.12+(.56*dx+.52-.61*dz)/n)*(1-.57*smoothstep(x,-7,37));
  const fill = Math.max(0,(-.81*dx+.18+.16*dz)/n);
  const a = Math.abs(x), h = z-mouth(x);
  const rim = (1-smoothstep(a/jaw(z),.55,.99))*(1-smoothstep(z,22,66))
    *(1-smoothstep(-z,73,109));
  const goggleShadow = bell(z+8+.82*a,11)*(1-smoothstep(a,38,57));
  const lips = bell(h+.4,6)*(1-smoothstep(a,11,25));
  const stubble = smoothstep(-z,51-.32*a,66-.36*a)*(1-.92*bell(a,26)*bell(h,11));
  const grain = Math.sin(987*Math.sin(43.58*x+12.954*z));
  const hairline = 48+4*bell(a-27,17)-18*smoothstep(a,34,63)+grain*.8;
  const crop = smoothstep(z,hairline-4,hairline+5);
  const tone = new Color(0xc68c6d).lerp(new Color(0xbd6e55),.6*bell(a-33,25)*bell(z+35,17))
    .lerp(new Color(0x504644),.54*stubble).lerp(new Color(0x231e1c),crop)
    .lerp(new Color(0xa55f55),lips);
  tone.multiplyScalar(.116+.88*key);
  tone.add(new Color(0x414c57).multiplyScalar(fill**1.6));
  const sheen = .11*bell(x+3,4)*bell(z+35,3) + .085*bell(x+6,10)*bell(h+3,1.7);
  tone.add(new Color(0xffddc8).multiplyScalar(sheen*key));
  const salt = 1+grain*(.02+.052*stubble+.2*crop);
  const seam = bell(h,.86)*(1-smoothstep(a,17,28));
  tone.multiplyScalar(salt*rim*(1-.58*goggleShadow)*(1-.87*seam));
  return tone.lerp(new Color(0x211214),smoothstep(nostril(a,z),.12,.84));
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
  // Space rows more closely at the nostrils and bend them along the
  // mouth so both lips meet on one surface even at grazing angles.
  const rows = [-108];
  for (const [end,steps] of [[-76,11],[-70,3],[-66,3],[-62,6],[-55,5],
    [-39,15],[-21,9],[18,10],[68,12]]) {
    const start = rows.at(-1);
    for (let i=1;i<=steps;i++) rows.push(MathUtils.lerp(start,end,i/steps));
  }
  patch(76,rows.length-1,(u,v)=>{
    const h = rows[Math.round(v*(rows.length-1))];
    const x = jaw(h)*u*(.65+.35*u*u);
    const z = h+(mouth(x)+64)*bell(h+64,10);
    return [x,z,profile(x,z),skin(x,z)];
  });
  goggles(patch);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new Float32BufferAttribute(color,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  head.add(new Mesh(geometry,new MeshBasicMaterial({name:'Goliath wearer',vertexColors:true})));
}
