// Open-topped training partitions. Work in the frame of each wall, with
// u along its length, v through it and z measured from the deck.
import * as T from 'three';
import {panels} from './houseLayout.mjs';
import {buildSigns} from './houseSigns.mjs';
import {plywood} from './plywood.mjs';

const foot = .15, cap = .10, jamb = .10;
const graphite = 0x32383e, edge = 0x646d73, rubber = 0x191c20;
const orange = 0xe66d27, ivory = 0xebe5ce;

function hardware(geometry,finish,parts) {
  const mesh = new T.InstancedMesh(geometry,finish,parts.length);
  const matrix = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color();
  parts.forEach(([tint,x,y,z,w,d,h,angle=0],i)=>{
    mesh.setMatrixAt(i,matrix.makeRotationZ(angle).scale(scale.set(w,d,h)).setPosition(x,y,z));
    mesh.setColorAt(i,color.setHex(tint));
  });
  mesh.receiveShadow = true;
  return mesh;
}

export function buildPanels(parent) {
  const frame = [], studs = [];
  const position = [], uv = [], colors = [], index = [];
  let seed = 41;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  for (const {x,y,hx,hy,height} of panels) {
    const across = hx>hy, half = Math.max(hx,hy), depth = 2*Math.min(hx,hy);
    const top = height-cap, low = height<2;
    function box(color,u,z,w,h,d=depth) {
      frame.push(across ? [color,x+u,y,z,w,d,h] : [color,x,y+u,z,d,w,h]);
    }

    // The dark core closes the narrow joints between the sheets. A bright
    // sill distinguishes low screens from full-height partitions.
    box(rubber,0,height/2,2*half-.02,height-.02,depth-.022);
    box(rubber,0,.045,2*half,.09);
    box(graphite,0,.12,2*half,.06,depth-.003);
    box(graphite,0,top+.05,2*half,cap,depth-.003);
    box(low ? orange : edge,0,top+.06,2*(half-jamb),low ? .056 : .014);
    for (const side of [-1,1]) {
      const u = side*(half-jamb/2);
      box(graphite,u,(foot+top)/2,jamb-.002,top-foot,depth-.004);
      box(edge,u+side*.035,(foot+top)/2,.014,top-foot,depth-.002);
      // Wrap the ends in paired, high-visibility collars. Keep the door
      // openings clear up to the ceiling, including during jumps.
      for (const z of [.28,top-.13]) {
        box(orange,u,z,jamb,.14);
        box(ivory,u,z+.094,jamb,.021);
      }
    }

    const span = 2*(half-jamb), count = Math.ceil(span/1.22);
    const width = span/count;
    for (let bottom=foot;bottom<top;bottom+=2.44) {
      const end = Math.min(top,bottom+2.44);
      for (let i=0;i<count;i++) {
        const left = -span/2+i*width, right = left+width;
        // Grain runs up the sheet. Change the cut and shade on each side
        // and bake the falloff above the skirting into the vertex colors.
        for (const side of [-1,1]) {
          const v = side*(depth/2-.004);
          const turn = (across ? 0 : Math.PI/2)+(side>0 ? Math.PI : 0);
          // Only the heads are exposed. Leave the through-bolts unmodelled.
          const head = side*(depth/2-.0015);
          for (const u of [left+.04,right-.04]) {
            for (const z of [bottom+.05,(bottom+end)/2,end-.05]) {
              const px = across ? x+u : x-head, py = across ? y+head : y+u;
              studs.push([graphite,px,py,z,.018,1,.018,turn]);
            }
          }
          const u0 = random(), v0 = random(), tint = .89+random()*.21;
          const flip = random()<.5 ? -1 : 1;
          const start = position.length/3;
          const rows = [[bottom+.004,bottom===foot ? .43 : .88],
            [bottom+.13,bottom===foot ? .77 : 1],[end-.08,1],[end-.004,.82]];
          for (const [z,shade] of rows) {
            for (const u of side<0 ? [left+.004,right-.004] : [right-.004,left+.004]) {
              if (across) position.push(x+u,y+v,z);
              else position.push(x-v,y+u,z);
              uv.push(u0+flip*u/1.22,v0+z/2.44);
              const value = shade*tint;
              colors.push(value,value,value);
            }
          }
          for (let row=0;row<rows.length-1;row++) {
            const n = start+2*row;
            index.push(n,n+1,n+2,n+2,n+1,n+3);
          }
        }
      }
    }
  }

  const faces = new T.BufferGeometry();
  faces.setAttribute('position',new T.Float32BufferAttribute(position,3));
  faces.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  faces.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  faces.setIndex(index);
  faces.computeVertexNormals();
  const wood = plywood();
  wood.vertexColors = true;
  const sheets = new T.Mesh(faces,wood);
  sheets.name = 'Plywood sheets';
  sheets.receiveShadow = true;
  // Only the solid framing needs a shadow pass. The core fills the faces.
  const finish = new T.MeshStandardMaterial({roughness:.52,metalness:.34});
  const rails = hardware(new T.BoxGeometry(),finish,frame);
  rails.name = 'Partition frames';
  rails.castShadow = true;
  const heads = hardware(new T.CircleGeometry(.5,6).rotateX(Math.PI/2),finish,studs);
  heads.name = 'Panel fasteners';
  parent.add(sheets,rails,heads);
  buildSigns(parent);
}
