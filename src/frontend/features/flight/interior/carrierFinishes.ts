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
  for (let y=0; y<512; y++) {
    const streak = noise()*8;
    for (let x=0; x<512; x++) {
      const i = (y*512+x)*4;
      const weave = kind === 'cloth' ? ((x+(y>>2)*4)%8 < 3 || y%4 === 0 ? 36 : 0) : streak;
      const tone = 259 - weave - noise()*(kind === 'cloth' ? 38 : 23);
      image.data.set([tone,tone,tone,255],i);
    }
  }
  pen.putImageData(image,0,0);
  if (kind === 'lining') {
    for (const y of [0,256]) {
      pen.fillStyle = '#6e7680';
      pen.fillRect(0,y,512,2);
      pen.fillRect(0,y,2,256);
      pen.fillStyle = '#979ca2';
      for (const x of [10,502]) for (const h of [10,246]) {
        pen.beginPath();
        pen.arc(x,y+h,2.25,0,Math.PI*2);
        pen.fill();
      }
      pen.fillRect(22,y+11,33,2);
      pen.fillRect(22,y+15,12,2);
    }
  } else if (kind === 'metal') {
    pen.fillStyle = '#8d949b49';
    for (let i=0; i<270; i++) pen.fillRect(noise()*512,noise()*512,1+noise()*34,1);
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
      if (geometry.hasAttribute('uv')) return;
      const fabric = /blanket|webbing|upholstery|bolsters|cushion/i.test(material.name);
      const panel = /Cabin liner|Interior · (slate|plate)$/.test(material.name);
      project(geometry,fabric ? .8 : panel ? 2 : 1);
      material.map = fabric ? cloth : panel ? lining : metal;
    });
  }
  return { dispose() { metal.dispose(); cloth.dispose(); lining.dispose(); } };
}
