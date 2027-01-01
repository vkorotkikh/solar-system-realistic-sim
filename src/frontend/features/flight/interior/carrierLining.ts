import {
  BackSide, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Shape, ShapeGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dorsalOutline, hasDorsal } from '../../../../../backend/shipyard/Martian/assault-carrier/dorsalRooms.mjs';
import { aftRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/aftHull.mjs';
import { isAftDeck } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { pressureRoom } from '../../../../../backend/shipyard/Martian/assault-carrier/interior.mjs';
import { marineHall } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import { engineeringFloor } from '../../../../../backend/shipyard/Martian/assault-carrier/engineering.mjs';
import { chariotIndex, slab, type CarrierDeck } from './carrierDeck';
import type { Obstacle } from './crew';
import { overheadMap, paintBulkhead, panelMap, treadMap } from './carrierPanels';

// The high spots of the ribs polish first. Vary the length of the
// exposed strips on each tread without filling in the grip channels.
function wornTreads() {
  const map = treadMap();
  const p = map.image.getContext('2d')!;
  for (let i=0; i<4; i++) {
    const x = (i%2)*256, y = (i>>1)*256;
    for (let row=0; row<20; row++) {
      const grain = Math.sin(31*i+row*7);
      const u = x+32+67*((row+i)%3)+12+10*grain;
      const v = y+35+10*row;
      p.fillStyle = '#bcc4cc42';
      p.fillRect(u,v,22+10*grain,1);
      p.fillStyle = '#c8d7e01c';
      p.fillRect(u+6,v+1,9,1);
    }
  }
  return map;
}

// ShapeGeometry UVs are metres. Repeat the grip surface independently of
// the full-deck occlusion map so it stays sharp beside the observer's feet.
function treadPlates(standard:ShapeGeometry) {
  const floor = document.createElement('canvas');
  const mask = document.createElement('canvas');
  const density = 32;
  floor.width = mask.width = 40 * density;
  const height = 50, bottom = 16;
  floor.height = mask.height = height * density;
  const pen = floor.getContext('2d')!, shade = mask.getContext('2d')!;
  const aoMap = new CanvasTexture(floor);
  aoMap.repeat.set(1 / 40, 1 / height);
  aoMap.offset.set(.5,bottom/height);
  const map = wornTreads();
  const material = new MeshStandardMaterial({
    map, aoMap, bumpMap:map, bumpScale:1.25, roughness:.72, metalness:.16,
  });
  const mesh = new Mesh(standard, material);
  mesh.position.z = .004;
  mesh.receiveShadow = true;
  function paint(solids: Obstacle[], geometry:ShapeGeometry) {
    mesh.geometry = geometry;
    pen.fillStyle = '#fff';
    pen.fillRect(0,0,floor.width,floor.height);
    shade.clearRect(0,0,mask.width,mask.height);
    for (const { x, y, hx, hy, angle, minZ = 0 } of solids) {
      if (minZ > .85) continue;
      shade.save();
      shade.translate(mask.width/2 + x*density,mask.height - (bottom+y)*density);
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
      material.dispose(); map.dispose(); aoMap.dispose();
    },
  };
}

// Join the pressure vessel faces into one draw. Choose a whole number of
// panel bays for each face. Short bevels take only the unmarked bays.
function wallGeometry(room:Vector2[], gate = 0) {
  // The steel jambs and header are part of the pressure shell. Stop the
  // removable liner on either side so it cannot cover an open hatch.
  const edges = room.flatMap((a,i) => {
    const b = room[(i+1) % room.length];
    if (!gate || i !== 0) return [[a,b]];
    return [[a,new Vector2(-gate,a.y)], [new Vector2(gate,b.y),b]];
  });
  const faces = edges.map(([a,b]) => {
    const width = a.distanceTo(b);
    // Keep the wall centre free of lettering behind the transfer lock.
    const bays = 2*Math.max(1,Math.min(10,Math.round(width/3.24)));
    // Fold each panel back to the gasket. Leave a continuous flat span
    // under the four-bay deck identification plate.
    const pitch = width/bays;
    // Centre the aft placards on each arm. The four-bay lift returns
    // show plain panels so the doors cannot cut through any lettering.
    const offset = room === aftRoom ? (bays > 4 ? 4 : 0) : a.x === b.x ? Math.sign(a.x) : 0;
    const profile = [0,.025,.065,pitch-.065,pitch-.025];
    const columns = bays*profile.length+1;
    const face = new PlaneGeometry(width,1,columns-1);
    const { position, uv } = face.attributes;
    for (let i=0; i<columns; i++) {
      const step = i%profile.length;
      const x = Math.floor(i/profile.length)*pitch+profile[step]-width/2;
      const u = (x/pitch+offset)/8;
      const underSign = Math.abs(u-Math.round(u))>.25;
      const inset = !underSign && (step<2 || step===profile.length-1);
      for (const j of [i,i+columns]) {
        position.setX(j,x);
        position.setZ(j,inset ? 0 : .018);
        uv.setX(j,u);
      }
    }
    face.computeVertexNormals();
    const direction = new Vector2().subVectors(a,b);
    return face.rotateX(Math.PI/2).translate(0,-.01,.5)
      .rotateZ(direction.angle()).translate((a.x+b.x)/2,(a.y+b.y)/2,0);
  });
  return mergeGeometries(faces);
}

// One recessed handhold per removable panel, with a stowed pull and
// orange witness tab. The placard occupies the middle four bays.
function accessCovers(p: CanvasRenderingContext2D) {
  const bottom = p.canvas.height;
  p.save();
  for (const bay of [0,1,6,7]) {
    const x = bay*192, y = bottom-222;
    // The raised face catches light over the recessed access strip.
    const fold = p.createLinearGradient(0,y-45,0,y+80);
    fold.addColorStop(0,'#c9e5f30d');
    fold.addColorStop(.57,'#c9e5f300');
    fold.addColorStop(1,'#090e1626');
    p.fillStyle = fold;
    p.fillRect(x+28,y-76,136,163);
    p.fillStyle = '#273441';
    p.fillRect(x+37,y,86,3);
    p.fillStyle = '#74828e';
    p.fillRect(x+37,y+3,86,1);
    p.fillStyle = '#17232e';
    p.fillRect(x+37,y+10,35,12);
    p.fillStyle = '#bc7354';
    p.fillRect(x+40,y+13,5,6);
    p.fillStyle = '#8e9fa9';
    p.fillRect(x+48,y+13,21,2);
    p.fillRect(x+48,y+17,12,2);
    const latch = x+144;
    p.beginPath();
    p.roundRect(latch,y+22,18,45,4);
    p.fillStyle = '#111b26';
    p.fill();
    p.strokeStyle = '#667685';
    p.lineWidth = 1;
    p.stroke();
    const grip = p.createLinearGradient(latch+4,0,latch+13,0);
    grip.addColorStop(0,'#8d9ba8');
    grip.addColorStop(.25,'#54606c');
    grip.addColorStop(1,'#263241');
    p.fillStyle = grip;
    p.fillRect(latch+4,y+26,10,36);
    p.fillStyle = '#d48050';
    p.fillRect(latch+4,y+54,10,3);
  }
  p.restore();
}

function serviceTrays() {
  const map = overheadMap();
  const p = map.image.getContext('2d')!;
  // A staggered pair of return-air grilles between diffuser strips.
  for (const [x,y] of [[0,0],[302,256]]) {
    p.fillStyle = '#151e29';
    p.fillRect(x+42,y+50,126,112);
    p.fillStyle = '#38444f';
    for (let row=0; row<14; row++) p.fillRect(x+45,y+54+row*7.5,120,4);
    p.fillStyle = '#222c36';
    for (const u of [84,122]) p.fillRect(x+u,y+50,4,112);
    p.fillStyle = '#677380';
    p.fillRect(x+42,y+162,126,1);
  }
  return map;
}

export function carrierLining() {
  const root = new Group();
  const wall = panelMap(1536,816);
  // A room shares one outline between its ceiling and treads. The D20
  // inspection wells cut only the floor, leaving a full overhead.
  const lining = (room:Vector2[]) => ({
    walls:wallGeometry(room), surface:new ShapeGeometry(new Shape(room)),
  });
  const main = lining(pressureRoom), aft = lining(aftRoom);
  const boardingWalls = wallGeometry(pressureRoom,marineHall.gateHalf + marineHall.gateJamb);
  const dorsal = lining([...pressureRoom.slice(0,4), ...dorsalOutline, ...pressureRoom.slice(4)]);
  const catwalks = new ShapeGeometry(engineeringFloor(pressureRoom));
  const bulkhead = new Mesh(main.walls, new MeshStandardMaterial({
    map:wall.map, bumpMap:wall.map, bumpScale:.5, roughness:.67, metalness:.18,
    emissiveMap:wall.map, emissive:0xffffff, emissiveIntensity:.19,
  }));
  bulkhead.receiveShadow = true;
  const roof = new Mesh(main.surface, new MeshBasicMaterial({map:serviceTrays(), side:BackSide}));
  const floor = treadPlates(main.surface);
  root.add(bulkhead,roof,floor.mesh);
  function show(deck:CarrierDeck, walk:boolean, solids:Obstacle[]) {
    root.visible = walk;
    if (!walk) return;
    const height = deck.height - slab;
    const room = isAftDeck(deck) ? aft : hasDorsal(deck.z) ? dorsal : main;
    root.position.z = deck.z;
    floor.paint(solids,deck.id === 'D20' ? catwalks : room.surface);
    roof.geometry = room.surface;
    roof.position.z = height - .01;
    bulkhead.geometry = chariotIndex(deck) >= 0 ? boardingWalls : room.walls;
    bulkhead.scale.z = height;
    const lounge = deck.name === 'R&R lounge';
    const quarters = deck.name.endsWith('quarters') || deck.name === 'Chow hall';
    roof.material.color.setHex(deck.id === 'D09' ? 0xadcdda : lounge ? 0xffba73 : quarters ? 0xffe6cb : 0xffffff);
    wall.map.repeat.y = paintBulkhead(wall.pen,deck,height);
    accessCovers(wall.pen);
    wall.map.needsUpdate = true;
  }
  return {
    root, show,
    dispose() {
      for (const part of [bulkhead,roof]) {
        part.material.map?.dispose();
        part.material.dispose();
      }
      for (const geometry of [main.walls,main.surface,boardingWalls,aft.walls,aft.surface,dorsal.walls,dorsal.surface,catwalks]) geometry.dispose();
      floor.dispose();
    },
  };
}
