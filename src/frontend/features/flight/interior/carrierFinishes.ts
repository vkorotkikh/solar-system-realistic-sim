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

function finishMap(canvas: HTMLCanvasElement) {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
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
  // A shallow bias ripple spans multiple threads so the weave survives
  // mipmapping. Keep the longer polishing streaks on metal directional.
  const fabric = kind === 'cloth';
  const warp = Float32Array.from({length:512},(_,x) =>
    noise()*7 + (fabric ? 4*Math.sin(x*Math.PI/64) : 0));
  const ripple = Float32Array.from({length:512},(_,i) =>
    Math.sin(i*Math.PI/128)*4 + Math.sin(i*Math.PI/32)*2);
  for (let y=0; y<512; y++) {
    const streak = noise()*(kind === 'metal' ? 16 : 9);
    for (let x=0; x<512; x++) {
      const i = (y*512+x)*4;
      const strand = ((x>>2)+(y>>2))%4 < 2 ? x : y;
      const fibre = strand%4 === 0 ? 44 : strand%4 === 1 ? 16 : 0;
      const tone = fabric
        ? 259 - warp[x] - streak - fibre - noise()*34 - ripple[(x+2*y)%512]
        : 262 - warp[x] - streak - noise()*22 - ripple[(x+8*y)%512];
      image.data[i] = image.data[i+1] = image.data[i+2] = tone;
      image.data[i+3] = 255;
    }
  }
  pen.putImageData(image,0,0);
  if (fabric) {
    // Two rows of lockstitch along the binding on the 45 cm repeat.
    const fold = pen.createLinearGradient(0,0,0,512);
    fold.addColorStop(0,'#19213258');
    fold.addColorStop(.04,'#fff6da4f');
    fold.addColorStop(.09,'#fff6da00');
    fold.addColorStop(.92,'#19213200');
    fold.addColorStop(1,'#19213248');
    pen.fillStyle = fold;
    pen.fillRect(0,0,512,512);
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
      const bevel = pen.createLinearGradient(0,y,0,y+256);
      bevel.addColorStop(0,'#16222d5f');
      bevel.addColorStop(.045,'#ffffffa6');
      bevel.addColorStop(.15,'#ffffff00');
      bevel.addColorStop(.77,'#16222d00');
      bevel.addColorStop(1,'#16222d54');
      pen.fillStyle = bevel;
      pen.fillRect(0,y,512,256);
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
        pen.fillStyle = '#394550';
        pen.fillRect(x-6,y+108,12,41);
        pen.fillStyle = '#919ba3';
        pen.fillRect(x-5,y+110,10,36);
        pen.fillStyle = '#505a62';
        pen.fillRect(x-3,y+113,6,30);
        pen.fillStyle = '#dbe0e5';
        pen.fillRect(x-2,y+116,3,24);
        pen.fillStyle = '#e69360';
        pen.fillRect(x-2,y+134,5,3);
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
  return finishMap(canvas);
}

// A fine, staggered stud pattern moulded into the training belts and
// crash mats. A 12 mm pitch keeps the grip small beside a boot sole.
function rubberGrip() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const p = canvas.getContext('2d')!;
  p.fillStyle = '#c8cacc';
  p.fillRect(0,0,192,192);
  for (let row=0;row<16;row++) for (let col=0;col<=16;col++) {
    const x = col*12+(row%2)*6, y = row*12+6;
    p.beginPath();
    p.arc(x,y,4.6,0,Math.PI*2);
    p.fillStyle = '#f3f3f3';
    p.fill();
  }
  return finishMap(canvas);
}

export function carrierFinishes(decks: Group) {
  const metal = { map:surface('metal'), scale:.85, bump:.12, roughness:.42 };
  const cloth = { map:surface('cloth'), scale:.45, bump:.18, roughness:.82 };
  const lining = { map:surface('lining'), scale:1.5, bump:.32, roughness:.42 };
  const rubber = { map:rubberGrip(), scale:.192, bump:.29, roughness:.91 };
  for (const room of decks.children) {
    const hall = room.name === 'Chariot ready rooms';
    if (!room.userData.fittings && !hall) continue;
    room.traverse(part => {
      if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) return;
      const { geometry, material } = part;
      if (material.emissive.getHex() !== 0) return;
      // The ready room roof shares a batch with its structural beams.
      // Like the main shell it must let the overhead light through.
      const panel = /Cabin liner|Interior · (slate|plate|Hall overhead)$/.test(material.name);
      if (hall && !panel) return;
      part.castShadow = !hall;
      part.receiveShadow = true;
      if (geometry.hasAttribute('uv') && !part.userData.goliath) return;
      const fabric = /blanket|webbing|upholster|bolster|cushion|foam|linen|acoustic|quilt/i.test(material.name);
      const grip = /\b(mat|rubber|belt)\b/i.test(material.name);
      const finish = grip ? rubber : fabric ? cloth : panel ? lining : metal;
      if (!geometry.hasAttribute('uv')) project(geometry,finish.scale);
      material.map = finish.map;
      // Subtle fibre relief on upholstery and sharper recesses on service
      // covers. The same grain breaks up highlights on hard surfaces.
      if (fabric || grip) material.metalness = 0;
      else material.roughnessMap = material.map;
      material.roughness = Math.max(finish.roughness,material.roughness);
      material.bumpMap = material.map;
      material.bumpScale = finish.bump;
    });
  }
  return { dispose() { for (const finish of [metal,cloth,lining,rubber]) finish.map.dispose(); } };
}
