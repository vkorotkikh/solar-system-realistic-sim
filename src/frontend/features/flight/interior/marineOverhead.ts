import {
  BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4,
  MeshStandardMaterial, type BufferGeometry,
} from 'three';
import { slab, type CarrierDeck } from './carrierDeck';

// Lift-out diffusers sit in the four-metre service grid painted by
// overheadMap. One set of rails serves every standard-height Marine deck.
// The rails span the crossing and stop short of the two chamfers in
// the pressure shell.
export function marineOverhead() {
  const root = new Group();
  const parts: InstancedMesh<BufferGeometry, MeshStandardMaterial>[] = [];

  function fit() {
    const steel = 0x64717e, anodized = 0x303c48, alloy = 0x98a5ad, rubber = 0x141b22;
    const oxide = 0xbf5527, insulation = 0x69392a;
    const paint = new MeshStandardMaterial({ metalness:.49, roughness:.46 });
    type Part = [number, Matrix4];
    const plates:Part[] = [], leads:Part[] = [];
    const plate = (color:number,x:number,y:number,z:number,w:number,d:number,h:number) =>
      plates.push([color,new Matrix4().makeScale(w,d,h).setPosition(x,y,z)]);
    const line = (color:number,x:number,y:number,z:number,r:number,length:number) =>
      leads.push([color,new Matrix4().makeScale(r,length,r).setPosition(x,y,z)]);

    for (const side of [-1,1]) {
      // Recessed service runs, paired supply and return beneath the
      // transverse frames. Use the same clamp spacing at each junction.
      for (const offset of [4,8,12,16]) {
        const x = side*offset;
        plate(rubber,x,0,-.024,.31,28.6,.026);
        for (const t of [-1,1]) {
          line(t<0 ? steel : insulation,x+t*.056,0,-.084,.039,28.62);
          plate(anodized,x+t*.145,0,-.053,.029,28.6,.093);
        }
        for (let y=-14; y<=14; y+=2) {
          plate(steel,x,y,-.08,.362,.084,.143);
          plate(y%4 ? alloy : oxide,x,y,-.154,.21,.07,.014);
        }
      }
      for (const offset of [2,6,10,14]) {
        for (let y=-10; y<=10; y+=4) {
          const x = side*offset;
          // Divide the centre rails at the D10 shutter cassettes, which
          // straddle the diffusers at |y| = 2.5 m.
          const runs = Math.abs(y)===2 ? [[1.26,2.16],[3.24,1.16]] : [[Math.abs(y),3.64]];
          for (const t of [-1,1]) {
            for (const [at,length] of runs) {
              plate(anodized,x+.25*t,Math.sign(y)*at,-.052,.069,length,.08);
              plate(alloy,x+.217*t,Math.sign(y)*at,-.091,.016,length-.06,.021);
            }
            plate(steel,x,y+t*1.748,-.071,.602,.121,.116);
            plate(rubber,x,y+t*1.748,-.134,.302,.084,.012);
            plate(oxide,x+side*.096,y+t*1.748,-.143,.067,.054,.01);
          }
        }
      }
    }
    for (let y=-12; y<=12; y+=4) {
      const span = y===12 ? 33.6 : 36;
      plate(anodized,0,y,-.036,span,.216,.048);
      for (const t of [-1,1]) plate(steel,0,y+t*.092,-.061,span,.025,.049);
    }
    const color = new Color();
    function install(geometry:BufferGeometry, fittings:Part[]) {
      const mesh = new InstancedMesh(geometry,paint,fittings.length);
      fittings.forEach(([hex,matrix],i) => {
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color.setHex(hex));
      });
      root.add(mesh);
      parts.push(mesh);
    }
    install(new BoxGeometry(),plates);
    install(new CylinderGeometry(1,1,1,10,1,true),leads);
  }
  return {
    root,
    show(deck:CarrierDeck,walk:boolean) {
      root.visible = walk && ['D10','D11','D12','D13'].includes(deck.id);
      if (!root.visible) return;
      if (!parts.length) fit();
      root.position.z = deck.z + deck.height - slab;
    },
    dispose() {
      parts[0]?.material.dispose();
      for (const mesh of parts) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
    },
  };
}
