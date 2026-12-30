import {
  BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial,
  RepeatWrapping, SRGBColorSpace,
} from 'three';

// Metre-scale finish maps for the cabin meshes. Project each triangle onto
// its dominant plane so adjacent panels keep the same scale after batching.
function project(geometry: BufferGeometry, scale: number) {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i=0; i<p.count; i+=3) {
    const x = Math.abs(n.getX(i)+n.getX(i+1)+n.getX(i+2));
    const y = Math.abs(n.getY(i)+n.getY(i+1)+n.getY(i+2));
    const z = Math.abs(n.getZ(i)+n.getZ(i+1)+n.getZ(i+2));
    for (let j=i; j<i+3; j++) {
      uv[2*j] = (x>y && x>z ? p.getY(j) : p.getX(j))/scale;
      uv[2*j+1] = (z>=Math.max(x,y) ? p.getY(j) : p.getZ(j))/scale;
    }
  }
  geometry.setAttribute('uv',new BufferAttribute(uv,2));
}

function surface(kind:'metal'|'cloth'|'lining') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  const image = pen.createImageData(512,512);
  let seed = 172;
  function noise() {
    seed = Math.imul(seed,1664525)+1013904223 >>> 0;
    return seed / 4294967296;
  }
  // The warp and weft alternate in pairs. Vary the thread tension on
  // a wider pitch so the cloth still reads after mipmapping.
  const fabric = kind === 'cloth';
  const warp = Float32Array.from({length:512},(_,x) =>
    noise()*7 + (fabric ? 4*Math.sin(x*Math.PI/64) : 0));
  for (let y=0; y<512; y++) {
    const streak = noise()*9;
    for (let x=0; x<512; x++) {
      const i = (y*512+x)*4;
      const strand = ((x>>2)+(y>>2))%4 < 2 ? x : y;
      const fibre = strand%4 === 0 ? 44 : strand%4 === 1 ? 16 : 0;
      const tone = fabric
        ? 259 - warp[x] - streak - fibre - noise()*34
        : 262 - warp[x] - streak - noise()*22;
      image.data[i] = image.data[i+1] = image.data[i+2] = tone;
      image.data[i+3] = 255;
    }
  }
  pen.putImageData(image,0,0);
  if (fabric) {
    // Two rows of lockstitch along the binding on the 45 cm repeat.
    pen.fillStyle = '#4c51584d';
    pen.fillRect(0,0,512,3);
    for (const y of [6,506]) {
      pen.fillStyle = '#5559693a';
      pen.fillRect(0,y,512,2);
      pen.fillStyle = '#fff9e3c4';
      for (let x=0; x<512; x+=8) pen.fillRect(x,y,5,1.5);
    }
  } else if (kind === 'lining') {
    for (const y of [0,256]) {
      // A folded return, quarter-turn fasteners and two flush catches.
      pen.lineWidth = 3;
      pen.strokeStyle = '#555e67';
      pen.strokeRect(0,y,512,256);
      pen.lineWidth = 2;
      for (const inset of [5,7]) {
        pen.strokeStyle = inset === 5 ? '#a6b0b8' : '#fff';
        pen.beginPath();
        pen.roundRect(inset,y+inset,512-2*inset,256-2*inset,9);
        pen.stroke();
      }
      for (const x of [16,496]) for (const h of [16,240]) {
        pen.fillStyle = '#656f76';
        pen.beginPath();
        pen.arc(x,y+h,4,0,Math.PI*2);
        pen.fill();
        pen.fillStyle = '#c6cbd0';
        pen.fillRect(x-2.5,y+h-1,5,2);
      }
      for (const x of [16,496]) {
        pen.fillStyle = '#919ba3';
        pen.fillRect(x-5,y+110,10,36);
        pen.fillStyle = '#505a62';
        pen.fillRect(x-3,y+113,6,30);
        pen.fillStyle = '#dbe0e5';
        pen.fillRect(x-2,y+116,3,24);
      }
      pen.fillStyle = '#808891';
      pen.fillRect(30,y+14,38,3);
      pen.fillRect(30,y+20,20,2);
      pen.fillStyle = '#e69360';
      pen.fillRect(73,y+14,9,3);
    }
  } else {
    // Short runs of parallel scuffing break up the brushed finish.
    for (let i=0; i<76; i++) {
      pen.save();
      pen.translate(32+noise()*448,32+noise()*448);
      pen.rotate((noise()-.5)*1.65);
      for (let j=0; j<4; j++) {
        const x = noise()*9, y = noise()*7, length = 2+noise()*20;
        pen.fillStyle = '#63707b44';
        pen.fillRect(x,y,length,.75);
        pen.fillStyle = '#ffffffce';
        pen.fillRect(x,y+1,length,.6);
      }
      pen.restore();
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
}

export function carrierFinishes(decks: Group) {
  const metal = surface('metal'), cloth = surface('cloth'), lining = surface('lining');
  for (const room of decks.children) {
    if (!room.userData.fittings) continue;
    room.traverse(part => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
      const { geometry, material } = part;
      if (material.emissive.getHex() !== 0) return;
      part.castShadow = part.receiveShadow = true;
      if (geometry.hasAttribute('uv') && !part.userData.goliath) return;
      const fabric = /blanket|webbing|upholster|bolster|cushion|foam|linen|acoustic|quilt/i.test(material.name);
      const panel = /Cabin liner|Interior · (slate|plate)$/.test(material.name);
      if (!geometry.hasAttribute('uv')) project(geometry,fabric ? .45 : panel ? 1.5 : .85);
      material.map = fabric ? cloth : panel ? lining : metal;
      // Subtle fibre relief on upholstery and sharper recesses on service
      // covers. The same grain breaks up highlights on hard surfaces.
      if (fabric) {
        material.metalness = 0;
        material.roughness = Math.max(.82,material.roughness);
      } else {
        material.roughnessMap = material.map;
        material.roughness = Math.max(.42,material.roughness);
      }
      material.bumpMap = material.map;
      material.bumpScale = fabric ? .13 : panel ? .32 : .08;
    });
  }
  return { dispose() { metal.dispose(); cloth.dispose(); lining.dispose(); } };
}
