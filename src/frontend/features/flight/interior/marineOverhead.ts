import {
  BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4,
  MeshStandardMaterial, type BufferGeometry,
} from 'three';
import { slab, type CarrierDeck } from './carrierDeck';

// Lift-out diffusers sit in the four-metre service grid painted by
// overheadMap. One set of rails serves every standard-height Marine deck.
// The centre bay stays open over the lift, with solid corner returns
// stopping short of the two chamfers in the pressure shell.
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
      // Split the combs at the centreline and leave the lift landing clear.
      for (let y=-12; y<=12; y+=4) {
        const edge = y===12 ? 16.8 : 18;
        const start = y===0 ? 2.4 : 0;
        const centre = side*(edge+start)/2;
        plate(anodized,centre,y,-.036,edge-start,.216,.048);
        for (const t of [-1,1]) plate(steel,centre,y+t*.092,-.061,edge-start,.025,.049);
      }
      for (const offset of [2,6,10,14]) {
        for (let y=-10; y<=10; y+=4) {
          if (offset===2 && Math.abs(y)===2) continue;
          const x = side*offset;
          for (const t of [-1,1]) {
            plate(anodized,x+.25*t,y,-.052,.069,3.64,.08);
            plate(alloy,x+.217*t,y,-.091,.016,3.58,.021);
            plate(steel,x,y+t*1.748,-.071,.602,.121,.116);
            plate(rubber,x,y+t*1.748,-.134,.302,.084,.012);
            plate(oxide,x+side*.096,y+t*1.748,-.143,.067,.054,.01);
          }
        }
      }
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
