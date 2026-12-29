import {
  BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Shape, ShapeGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pressureRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/interior.mjs';
import { engineeringFloor } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { slab, type CarrierDeck } from './carrierDeck';
import type { Obstacle } from './crew';
import { overheadMap, paintBulkhead, panelMap, treadMap } from './carrierPanels';

// ShapeGeometry UVs are metres. Repeat the grip surface independently of
// the full-deck occlusion map so it stays sharp beside the observer's feet.
function treadPlates() {
  const floor = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const density = 32;
  floor.width = mask.width = 40 * density;
  floor.height = mask.height = 30 * density;
  const pen = floor.getContext('2d')!, shade = mask.getContext('2d')!;
  const aoMap = new CanvasTexture(floor);
  aoMap.repeat.set(1 / 40, 1 / 30);
  aoMap.offset.set(.5,.5);
  const map = treadMap();
  const material = new MeshStandardMaterial({
    map, aoMap, bumpMap:map, bumpScale:1.25, roughness:.72, metalness:.16,
  });
  const standard = new ShapeGeometry(new Shape(pressureRoom));
  const catwalks = new ShapeGeometry(engineeringFloor(pressureRoom));
  const mesh = new Mesh(standard, material);
  mesh.position.z = .004;
  mesh.receiveShadow = true;
  function paint(solids: Obstacle[], engineering: boolean) {
    mesh.geometry = engineering ? catwalks : standard;
    pen.fillStyle = '#fff';
    pen.fillRect(0,0,floor.width,floor.height);
    shade.clearRect(0,0,mask.width,mask.height);
    for (const { x, y, hx, hy, angle, minZ = 0 } of solids) {
      if (minZ > .85) continue;
      shade.save();
      shade.translate(mask.width/2 + x*density,mask.height/2 - y*density);
      shade.rotate(-angle);
      shade.globalAlpha = minZ > .15 ? .42 : 1;
      shade.fillRect(-hx*density,-hy*density,2*hx*density,2*hy*density);
      shade.restore();
    }
    // Broad ambient falloff plus a narrow contact band at the sole plate.
    pen.save();
    pen.globalAlpha = .86;
    for (const radius of [2,10]) {
      pen.filter = 'blur(' + radius + 'px)';
      pen.drawImage(mask,0,0);
    }
    pen.restore();
    aoMap.needsUpdate = true;
  }
  return {
    mesh, paint,
    dispose() {
      standard.dispose(); catwalks.dispose(); material.dispose(); map.dispose(); aoMap.dispose();
    },
  };
}

// Join the pressure vessel faces into one draw. Choose a whole number of
// panel bays for each face. Short bevels take only the unmarked bays.
function wallGeometry() {
  const faces = pressureRoom.map((a,i) => {
    const b = pressureRoom[(i+1) % pressureRoom.length];
    const width = a.distanceTo(b);
    // Keep the wall centre free of lettering behind the transfer lock.
    const bays = 2*Math.min(10,Math.round(width/3.24));
    const face = new PlaneGeometry(width,1);
    const uv = face.attributes.uv;
    for (let j=0; j<uv.count; j++) uv.setX(j,(uv.getX(j)-.5)*bays/8);
    const direction = new Vector2().subVectors(a,b);
    return face.rotateX(Math.PI/2).translate(0,-.01,.5)
      .rotateZ(direction.angle()).translate((a.x+b.x)/2,(a.y+b.y)/2,0);
  });
  return mergeGeometries(faces);
}

export function carrierLining() {
  const root = new Group();
  const wall = panelMap(1536,816);
  const bulkhead = new Mesh(wallGeometry(), new MeshStandardMaterial({
    map:wall.map, roughness:.67, metalness:.18,
    emissiveMap:wall.map, emissive:0xffffff, emissiveIntensity:.19,
  }));
  bulkhead.receiveShadow = true;
  const roof = new Mesh(new ShapeGeometry(new Shape(pressureRoom)),
    new MeshBasicMaterial({map:overheadMap(), side:BackSide}));
  const floor = treadPlates();
  root.add(bulkhead,roof,floor.mesh);
  function show(deck:CarrierDeck, walk:boolean, solids:Obstacle[]) {
    root.visible = walk;
    if (!walk) return;
    const height = deck.height - slab;
    root.position.z = deck.z;
    floor.paint(solids,deck.id === 'D20');
    roof.position.z = height - .01;
    bulkhead.scale.z = height;
    const lounge = deck.name === 'R&R lounge';
    const quarters = deck.name.endsWith('quarters') || deck.name === 'Chow hall';
    roof.material.color.setHex(deck.id === 'D09' ? 0xadcdda : lounge ? 0xffba73 : quarters ? 0xffe6cb : 0xffffff);
    wall.map.repeat.y = paintBulkhead(wall.pen,deck,height);
    wall.map.needsUpdate = true;
  }
  return {
    root, show,
    dispose() {
      for (const part of [bulkhead,roof]) {
        part.material.map?.dispose();
        part.material.dispose();
        part.geometry.dispose();
      }
      floor.dispose();
    },
  };
}
