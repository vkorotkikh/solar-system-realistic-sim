import {
  BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping,
  MeshStandardMaterial, Shape, ShapeGeometry, SRGBColorSpace,
} from 'three';
import { pressureRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/interior.mjs';
import { engineeringFloor } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { slab, type CarrierDeck } from './carrierDeck';
import type { Obstacle } from './crew';

// Rubberized panels with recessed tie-downs. Bake two soft contact shadows
// from the actual fittings at entry, so a walk needs no extra shadow passes.
function treadPlates() {
  const floor = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const density = 40;
  floor.width = mask.width = 40 * density;
  floor.height = mask.height = 30 * density;
  const pen = floor.getContext('2d')!, shade = mask.getContext('2d')!;
  const map = new CanvasTexture(floor);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.repeat.set(1 / 40, 1 / 30);
  map.offset.set(.5,.5);
  const material = new MeshStandardMaterial({ map, roughness:.78, metalness:.12 });
  const standard = new ShapeGeometry(new Shape(pressureRoom));
  const catwalks = new ShapeGeometry(engineeringFloor(pressureRoom));
  const mesh = new Mesh(standard, material);
  mesh.position.z = .004;
  mesh.receiveShadow = true;
  function paint(solids: Obstacle[], engineering: boolean) {
    mesh.geometry = engineering ? catwalks : standard;
    pen.fillStyle = '#1e2630';
    pen.fillRect(0,0,floor.width,floor.height);
    for (let y = 0; y < floor.height; y += density) {
      for (let x = 0; x < floor.width; x += density * 2) {
        pen.fillStyle = '#727c88';
        pen.fillRect(x+1,y+1,79,39);
        pen.fillStyle = (x/80 + y/40) % 3 ? '#444f5e' : '#414c5a';
        pen.fillRect(x+1,y+2,79,38);
        pen.fillStyle = '#202730';
        for (const dx of [5,74]) for (const dy of [5,34]) pen.fillRect(x+dx,y+dy,2,2);
        pen.fillStyle = '#39434e';
        for (let dx = 14; dx < 70; dx += 4) pen.fillRect(x+dx,y+7,1,26);
      }
    }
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
    pen.save();
    pen.globalAlpha = .68;
    for (const radius of [3,13]) {
      pen.filter = 'blur(' + radius + 'px)';
      pen.drawImage(mask,0,0);
    }
    pen.restore();
    map.needsUpdate = true;
  }
  return { mesh, paint, dispose() { standard.dispose(); catwalks.dispose(); material.dispose(); map.dispose(); } };
}

// Service panels and wayfinding on the inside faces of the pressure hull.
// Tiled maps keep the fixtures legible up close without individual meshes.
export function carrierLining() {
  const root = new Group();
  const plane = new PlaneGeometry();
  function finish(width:number, height:number, rx:number, ry:number) {
    const paper = document.createElement('canvas');
    paper.width = width;
    paper.height = height;
    const map = new CanvasTexture(paper);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(rx,ry);
    const material = new MeshBasicMaterial({map});
    return { pen:paper.getContext('2d')!, map, material };
  }
  // ShapeGeometry uses deck coordinates as UVs. Repeat once per 5 m.
  const ceiling = finish(256,256,.2,.2);
  ceiling.material.side = BackSide;
  const wall = finish(1024,256,2,1);
  const roof = new Mesh(new ShapeGeometry(new Shape(pressureRoom)),ceiling.material);
  const floor = treadPlates();
  root.add(roof, floor.mesh);
  const c = ceiling.pen;
  c.fillStyle = '#0c131c';
  c.fillRect(0,0,256,256);
  for (let x = 0; x < 256; x += 128) {
    c.fillStyle = '#26313c';
    c.fillRect(x+3,3,122,250);
    c.fillStyle = '#131b24';
    c.fillRect(x+24,27,79,202);
    c.fillStyle = '#202932';
    c.fillRect(x+27,30,73,196);
    for (let y = 44; y < 210; y += 8) c.fillRect(x+4,y,12,4);
  }
  c.fillStyle = '#bdd9e6';
  c.shadowColor = '#89bdde';
  c.shadowBlur = 12;
  c.fillRect(118,44,20,168);
  c.fillStyle = '#effbff';
  c.fillRect(122,44,12,168);
  // Only the MCRN panel fits the short bevels at a legible scale.
  const bevel = new PlaneGeometry();
  const uv = bevel.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i,uv.getX(i) / 8);
  const faces = pressureRoom.map((a, i) => {
    const b = pressureRoom[(i + 1) % pressureRoom.length];
    const side = new Mesh(a.x !== b.x && a.y !== b.y ? bevel : plane,wall.material);
    side.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
    side.rotateZ(a.clone().sub(b).angle());
    side.rotateX(Math.PI/2);
    side.translateZ(.01);
    side.scale.x = a.distanceTo(b);
    root.add(side);
    return side;
  });
  const p = wall.pen;
  p.fillStyle = '#18202c';
  p.fillRect(0,0,1024,256);
  for (let x = 0; x < 1024; x += 128) {
    p.fillStyle = '#394456';
    p.fillRect(x+2,2,124,252);
    p.fillStyle = '#202b38';
    p.fillRect(x+10,18,108,23);
    for (let y = 22; y < 40; y += 5) {
      p.fillStyle = '#425367';
      p.fillRect(x+16,y,96,2);
    }
    p.fillStyle = '#293442';
    p.fillRect(x+14,208,100,37);
    p.fillStyle = '#c34f35';
    p.fillRect(x+2,187,124,9);
    p.fillStyle = '#ffb181';
    p.fillRect(x+8,191,18,2);
  }
  p.fillStyle = '#b3bec7';
  p.font = 'bold 56px sans-serif';
  p.fillText('MCRN',38,150);
  function show(deck:CarrierDeck, walk:boolean, solids:Obstacle[]) {
    root.visible = walk;
    if (!walk) return;
    const height = deck.height - slab;
    root.position.z = deck.z;
    floor.paint(solids,deck.id === 'D20');
    roof.position.z = height - .01;
    for (const face of faces) {
      face.scale.y = height;
      face.position.z = height / 2;
    }
    const bridge = deck.name === 'Bridge';
    const lounge = deck.name === 'R&R lounge';
    ceiling.material.color.setHex(bridge ? 0xff634b : lounge ? 0xffba73 : 0xffffff);
    wall.material.color.setHex(bridge ? 0xd79a98 : lounge ? 0xb79e95 : 0xffffff);
    p.fillStyle = '#121c29';
    p.fillRect(266,88,620,78);
    p.fillStyle = '#ff8c56';
    p.fillText(deck.id,284,146);
    p.fillStyle = '#d2dfea';
    p.fillText(deck.name.toUpperCase(),424,146,438);
    wall.map.needsUpdate = true;
  }
  return {
    root, show,
    dispose() {
      for (const {map,material} of [wall,ceiling]) { map.dispose(); material.dispose(); }
      plane.dispose();
      bevel.dispose();
      roof.geometry.dispose();
      floor.dispose();
    }
  };
}
