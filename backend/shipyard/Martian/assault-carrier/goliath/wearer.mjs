import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial } from 'three';

// Millimetres relative to the operator's 2.048 m eye line. A continuous
// surface carries the cheekbones, orbital hollows, nose and chin.
const {smoothstep} = MathUtils;
const bell = (v,r) => Math.exp(-v*v/(r*r));
const jaw = z => 73-19*smoothstep(-z,28,94)-37*smoothstep(-z,89,111);
const mouth = x => -64-.9*bell(x,4)-2.6*smoothstep(x,8,25);

function profile(x,z) {
  x = Math.abs(x);
  const nose = smoothstep(z,-50,-38)*(1-smoothstep(z,-26,26));
  const lips = z-mouth(x);
  return 150-43*(x/jaw(z))**2.6-16*smoothstep(z,30,91)-14*smoothstep(-z,70,110)
    + 8*bell(x-25,26)*bell(z-15-.12*x,10) - 12*bell(x-31,19)*bell(z-1,12)
    + 5*bell(x-31,13)*bell(z,6) + 1.15*bell(x-32,16)*bell(z+8,3)
    - 1.15*bell(x-6,2.6)*bell(z-21,9)
    + 8*bell(x-39,18)*bell(z+21,17) - 6*bell(x-44,12)*bell(z+48,20)
    + 16*nose*bell(x,11) + 10*bell(x,12)*bell(z+37,9)
    + 10*bell(x-13,6)*bell(z+41,6) - 2*bell(x,3)*bell(z+54,7)
    - 1.65*bell(x-23+.42*(z+51),3.7)*bell(z+54,15)
    + (4*bell(lips-3,3.6)+5*bell(lips+4,3.6))*bell(x,20)
    + 10*bell(x,26)*bell(z+93,13) - 2.4*bell(x,16)*bell(z+77,4);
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
  const rim = (1-smoothstep(a/jaw(z),.53,.93))*(1-smoothstep(z,16,64))
    *(1-smoothstep(-z,52,104));
  const sockets = bell(a-30,20)*bell(z-3,13);
  const stubble = smoothstep(-z,40,78);
  const nose = bell(a-9,9)*bell(z+45,4.2);
  const lips = bell(z-mouth(a),6)*bell(a,21);
  const grain = Math.sin(987*Math.sin(43.58*x+12.954*z));
  const tone = new Color(0xc38c6d).lerp(new Color(0x91473f),lips)
    .lerp(new Color(0x5f5252),.7*stubble);
  tone.multiplyScalar(.074+.94*key);
  tone.add(new Color(0x536c7c).multiplyScalar(fill**1.6));
  const salt = 1+grain*(.035+.04*stubble);
  return tone.multiplyScalar(salt*rim*(1-.74*sockets)*(1-.82*nose));
}

export function wearer(head) {
  const position = [], color = [], index = [];
  function patch(width,height,sample) {
    for (let j=0;j<=height;j++) for (let i=0;i<=width;i++) {
      const [x,z,rise,tint] = sample(2*i/width-1,j/height);
      const p = position.length/3;
      position.push(x/1000,-(profile(x,z)+rise)/1000,2.048+z/1000);
      color.push(tint.r,tint.g,tint.b);
      if (i && j) index.push(p-width-2,p-width-1,p, p-width-2,p,p-1);
    }
  }
  patch(42,43,(u,v)=>{
    const z = -108+176*v, x = jaw(z)*u;
    return [x,z,0,skin(x,z)];
  });
  for (const side of [-1,1]) {
    // The lids mask the iris above and below. Keep both reflections on
    // the same side of the corneas, toward the port lamp.
    function eye(u,v) {
      const span = 1-u*u;
      const x = 32*side+14*u;
      const z = (v-.46)*7.8*span**.83+side*u-.54-.68*side*u*span;
      return [x,z,.82+1.9*span];
    }
    patch(24,9,(u,v)=>{
      const [x,z,d] = eye(u,v);
      const r = Math.hypot(14*u,z);
      const iris = new Color(0x715139).multiplyScalar(.2+1.1*bell(r-4,1.15));
      iris.lerp(new Color(0x0e0e0e),1-smoothstep(r,2.2,3.3));
      iris.lerp(new Color(0xaf9e92),smoothstep(r,5.6,6.4));
      iris.multiplyScalar((1-u*u)*(.76-.7*v));
      iris.add(new Color(0xb4e6ff).multiplyScalar(bell(14*u+2.1,.87)*bell(z-1.5,.7)));
      return [x,z,d+.82*(1-u*u)*v*(1-v),iris];
    });
    for (const lid of [0,1]) {
      const contour = lid ? [.12,.29,1.22,1.01,.51,.75,1] : [1,.82,.76,1.26,1.37,.94,.41];
      patch(14,6,(u,v)=>{
        const [x,z,d] = eye(u,lid);
        const h = z+(v+lid-1)*(1+(lid ? 5 : 6)*(1-u*u));
        return [x,h,d*(1-Math.abs(v-lid+1)*.81),skin(x,h).multiplyScalar(MathUtils.lerp(1,contour[Math.round(v*6)],1-u**4))];
      });
    }
    patch(18,4,(u,v)=>{
      const x = side*32+23*u;
      const z = 15+3.8*u*side-4*u*u+(v-.5)*(8-3*u*u-2.8*u*side)+.57*side+.19*Math.sin(x*4);
      const coverage = (1-u**4)*(1-(2*v-1)**4);
      return [x,z,.85,skin(x,z).multiplyScalar(1-.86*coverage)];
    });
    patch(10,3,(u,v)=>{
      const x = 10*side+4.2*u, z = -44.7+1.1*side*u+3.6*(v-.5)*(1-u*u);
      return [x,z,1.2,new Color(0x180e0d).lerp(skin(x,z),u**4)];
    });
  }
  patch(18,8,(u,v)=>{
    const x = 26*u, z = mouth(Math.abs(x))+(v-.5)*12*(1-u*u);
    const tint = [1,1.04,1.47,1.15,.16,.49,.7,.9,1][Math.round(v*8)];
    return [x,z,1.15,skin(x,z).multiplyScalar(tint)];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new Float32BufferAttribute(color,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  head.add(new Mesh(geometry,new MeshBasicMaterial({name:'Goliath wearer',vertexColors:true})));
}
