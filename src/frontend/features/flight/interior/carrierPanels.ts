import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { CarrierDeck } from './carrierDeck';

type Pen = CanvasRenderingContext2D;

export function panelMap(width:number, height:number, repeat=1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat,repeat);
  return { pen:canvas.getContext('2d')!, map };
}

// Folded edges catch a thin highlight above the dark gasket. All panels
// share a small clipped corner, including the removable tread inserts.
function panel(p:Pen, x:number, y:number, w:number, h:number, cut:number, color:string) {
  p.beginPath();
  p.moveTo(x+cut,y);
  p.lineTo(x+w-cut,y);
  p.lineTo(x+w,y+cut);
  p.lineTo(x+w,y+h-cut);
  p.lineTo(x+w-cut,y+h);
  p.lineTo(x+cut,y+h);
  p.lineTo(x,y+h-cut);
  p.lineTo(x,y+cut);
  p.closePath();
  p.fillStyle = color;
  p.fill();
  p.strokeStyle = '#0b1019';
  p.stroke();
  p.fillStyle = '#e5f3ff44';
  p.fillRect(x+cut,y+1,w-2*cut,1);
  p.fillStyle = '#050b1388';
  p.fillRect(x+cut,y+h-2,w-2*cut,1);
}

function stud(p:Pen, x:number, y:number, radius:number) {
  p.beginPath();
  p.arc(x,y,radius,0,Math.PI*2);
  p.fillStyle = '#131b24';
  p.fill();
  p.strokeStyle = '#77838d';
  p.stroke();
  p.fillStyle = '#485463';
  p.fillRect(x-radius*.67,y-1,radius*1.34,2);
}

// A 2 m repeat has four 1 m removable plates. Keep the grip channels
// and recessed quarter-turn fasteners sharp even at standing distance.
export function treadMap() {
  const { pen:p, map } = panelMap(512,512,.5);
  p.fillStyle = '#101722';
  p.fillRect(0,0,512,512);
  for (const x of [0,256]) for (const y of [0,256]) {
    panel(p,x+2,y+2,252,252,12,x === y ? '#515b67' : '#4d5966');
    panel(p,x+21,y+21,214,214,18,'#414c58');
    for (const i of [18,238]) for (const j of [18,238]) stud(p,x+i,y+j,6);
    for (const i of [11,245]) {
      p.fillStyle = '#202833';
      p.fillRect(x+104,y+i-4,48,8);
      p.fillStyle = '#8693a0';
      p.fillRect(x+110,y+i,36,3);
    }
    for (let i=0; i<20; i++) {
      const v = y+32+i*10;
      for (const dx of [32,99,166]) {
        p.fillStyle = '#313c47';
        p.fillRect(x+dx,v,58,3);
        p.fillStyle = '#576370';
        p.fillRect(x+dx,v+3,58,1);
      }
    }
  }
  return map;
}

// Overhead service trays repeat every four metres. A segmented diffuser
// sits behind the retaining lip with a soft wash on the adjacent returns.
export function overheadMap() {
  const { pen:p, map } = panelMap(512,512,.25);
  p.fillStyle = '#0b121a';
  p.fillRect(0,0,512,512);
  for (const x of [0,302]) {
    for (const y of [0,256]) {
      panel(p,x+4,y+4,202,248,10,'#303a45');
      panel(p,x+20,y+16,170,180,12,'#222c36');
      for (const dx of [30,180]) for (const dy of [27,185]) stud(p,x+dx,y+dy,2.6);
      p.fillStyle = '#0b141d';
      p.fillRect(x+22,y+207,166,32);
      p.fillStyle = '#414e59';
      for (let i=0; i<5; i++) p.fillRect(x+26,y+210+i*6,158,2);
    }
  }
  panel(p,214,4,84,504,8,'#34404c');
  panel(p,221,27,70,458,6,'#0c141e');
  for (const y of [16,496]) for (const x of [229,283]) stud(p,x,y,4);
  p.save();
  p.fillStyle = '#9bc1d3';
  p.shadowColor = '#97d8ff';
  p.shadowBlur = 32;
  p.fillRect(232,43,48,426);
  p.fillStyle = '#effcff';
  for (let y=45; y<465; y+=71) p.fillRect(238,y,36,67);
  p.restore();
  return map;
}

// Eight bays per repeat, with the identification plate at eye height.
// The avionics and command decks have a second row of access covers.
export function paintBulkhead(p:Pen, deck:CarrierDeck, height:number) {
  const scale = 120;
  const h = Math.round(height*scale);
  const top = h - 312;
  p.save();
  p.translate(0,p.canvas.height-h);
  p.fillStyle = '#0f1722';
  p.fillRect(0,0,p.canvas.width,h);
  for (let x=0; x<p.canvas.width; x+=192) {
    panel(p,x+3,7,186,h-22,8,'#394653');
    panel(p,x+13,19,166,top-31,7,'#23303b');
    p.fillStyle = '#52626e';
    for (let y=29; y<Math.min(top-22,96); y+=7) p.fillRect(x+24,y,144,3);
    if (top>150) panel(p,x+23,113,146,top-140,8,'#36414d');
    panel(p,x+13,top,166,h-top-121,10,'#45515e');
    panel(p,x+13,h-109,166,80,7,'#242e38');
    for (const i of [24,168]) for (const y of [top+11,h-132,h-98,h-40]) stud(p,x+i,y,2.8);
    p.fillStyle = '#a74d36';
    p.fillRect(x+4,h-83,184,9);
    p.fillStyle = '#ffb688';
    p.fillRect(x+25,h-80,26,3);
    p.fillStyle = '#121b25';
    for (let i=0; i<4; i++) p.fillRect(x+41,h-64+i*6,110,3);
  }
  const y = Math.round(h - 1.7*scale);
  panel(p,395,y-49,746,98,10,'#14202a');
  p.fillStyle = '#f48049';
  p.fillRect(402,y-40,118,80);
  p.textBaseline = 'middle';
  p.font = 'bold 51px monospace';
  p.fillStyle = '#111922';
  p.fillText(deck.id,415,y+3);
  p.fillStyle = '#d6e1df';
  p.font = 'bold 47px sans-serif';
  p.fillText(deck.name.toUpperCase(),544,y+3,472);
  p.font = 'bold 27px monospace';
  p.fillStyle = '#92a6b0';
  p.fillText('MCRN',1042,y+1);
  const shadow = p.createLinearGradient(0,0,0,h);
  shadow.addColorStop(0,'#060c16df');
  shadow.addColorStop(.19,'#060c1600');
  shadow.addColorStop(.79,'#060c1600');
  shadow.addColorStop(1,'#060c16da');
  p.fillStyle = shadow;
  p.fillRect(0,0,p.canvas.width,h);
  p.restore();
  return h/p.canvas.height;
}
