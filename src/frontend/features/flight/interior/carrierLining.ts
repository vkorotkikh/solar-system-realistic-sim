import {
  BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping,
  Shape, ShapeGeometry, SRGBColorSpace,
} from 'three';
import { pressureRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/interior.mjs';
import { slab, type CarrierDeck } from './carrierDeck';

// Service panels and wayfinding on the inside faces of the pressure hull.
// Two tiled maps keep the fixtures legible up close without individual meshes.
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
  root.add(roof);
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
  function show(deck:CarrierDeck, walk:boolean) {
    root.visible = walk;
    if (!walk) return;
    const height = deck.height - slab;
    root.position.z = deck.z;
    roof.position.z = height - .01;
    for (const face of faces) {
      face.scale.y = height;
      face.position.z = height / 2;
    }
    const bridge = deck.name === 'Bridge';
    ceiling.material.color.setHex(bridge ? 0xff634b : 0xffffff);
    wall.material.color.setHex(bridge ? 0xd79a98 : 0xffffff);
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
    }
  };
}
