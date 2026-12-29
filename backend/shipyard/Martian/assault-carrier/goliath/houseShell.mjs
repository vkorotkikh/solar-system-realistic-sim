// CQB conversion of the range deck. Bake the paint and soft contact shadows
// into one sheet in world metres. The moving actors use the shared shadow map.
import { panels } from './houseLayout.mjs';

export function houseDeck(ctx,pool) {
  const scale = ctx.canvas.width/24;
  ctx.scale(scale,-scale);
  ctx.translate(12,-12);
  let seed = 827;
  const random = () => (seed=seed*16807%2147483647)/2147483647;

  // Large, lightly worn anti-slip tiles with a recessed joint.
  ctx.fillStyle = '#242b2e';
  ctx.fillRect(-12,-38,24,50);
  for (let x=-12;x<12;x+=3) for (let y=-38;y<12;y+=2.5) {
    ctx.fillStyle = ['#555e61','#50595c','#535b5e'][Math.floor(3*random())];
    ctx.fillRect(x+.01,y+.01,2.98,2.48);
    ctx.fillStyle = '#ffffff24';
    ctx.fillRect(x+.01,y+.01,2.98,.016);
    ctx.fillStyle = '#2c3639';
    for (const i of [.09,2.91]) for (const j of [.09,2.41]) {
      ctx.fillRect(x+i-.02,y+j-.02,.04,.04);
    }
  }
  for (let x=-8;x<=8;x+=4) for (let y=-35.5;y<12;y+=5) {
    pool(ctx,x,y,2.6,3.1,'#b0d1e633');
  }

  // Perimeter strip and a short marshalling box at the insertion point.
  ctx.strokeStyle = '#de8848';
  ctx.lineWidth = .09;
  ctx.strokeRect(-10.4,-36.4,20.8,46.8);
  for (const s of [-1,1]) {
    for (let y=-36;y<10;y+=.5) {
      ctx.fillStyle = '#c9c6b2';
      ctx.fillRect(s*10.55,y,s*(y%5 ? .10 : .38),.055);
    }
    ctx.strokeStyle = '#dad9c5';
    ctx.beginPath();
    ctx.moveTo(s*2.2,9.6);
    ctx.lineTo(s*2.2,6.2);
    ctx.lineTo(s*.8,6.2);
    ctx.stroke();
    for (const y of [6.65,7.05]) {
      ctx.beginPath();
      ctx.moveTo(s*1.75,y);
      ctx.lineTo(s*1.45,y-.17);
      ctx.lineTo(s*1.15,y);
      ctx.stroke();
    }
  }

  // Scuffs are part of the deck finish and extend across the paint.
  for (let i=0;i<35000;i++) {
    ctx.fillStyle = random()<.5 ? '#ffffff0d' : '#15171b1b';
    ctx.fillRect(random()*24-12,random()*50-38,.012+random()*.026,.016+random()**7*.22);
  }

  // Build up a tapered dark band around each solid, including low cover.
  ctx.fillStyle = '#03090f09';
  for (const {x,y,hx,hy} of panels) for (let i=1;i<=32;i++) {
    const r = .004*i+.0004*i*i;
    ctx.beginPath();
    ctx.roundRect(x-hx-r,y-hy-r,2*(hx+r),2*(hy+r),r);
    ctx.fill();
  }
}

// Replace the catch louvers with a glazed observation booth. Fold it into
// the compartment's existing steel, luminous strips and halo draw calls.
export function observation(steel,lamps,halos) {
  const frame = 0x384552, edge = 0x6e7a86, shadow = 0x161d23;
  for (let x=-10;x<=10;x+=4) {
    steel.push([frame,x,-37.94,2.3,3.95,.12,4.56],
      [shadow,x,-37.83,.42,3.95,.24,.84],
      [frame,x,-37.92,8.64,3.95,.15,3.68],
      [edge,x,-37.84,3.68,3.95,.12,.055],
      [0xac5130,x,-37.84,3.36,3.95,.12,.44],
      [shadow,x,-37.82,1.82,2.93,.16,1.25],
      [shadow,x,-37.81,9.51,3.22,.21,.24]);
    for (let i=0;i<7;i++) steel.push([frame,x,-37.73,1.31+i*.17,2.83,.09,.11,.38]);
    lamps.push([0xbadce2,x,-37.69,9.49,2.87,.06,.065]);
    halos.push([0x477188,x,-37.61,9.36,3.52,1.52,1,-Math.PI/2]);
  }
  for (let x=-12;x<=12;x+=4) {
    steel.push([edge,x,-37.73,5.2,.24,.45,10.4],
      [frame,x,-37.51,5.2,.12,.08,10.4]);
    lamps.push([0xff8c4d,x,-37.45,1.8,.06,.08,1.22]);
    halos.push([0x9e5025,x,-37.4,1.8,.86,1.87,1,-Math.PI/2]);
  }
  for (const z of [4.6,6.8]) steel.push([frame,0,-37.69,z,24,.58,.22]);
  for (let x=-11;x<=11;x+=2) {
    steel.push([shadow,x,-37.81,5.7,1.95,.22,2.04],
      [0x204456,x,-37.67,5.7,1.84,.08,1.92]);
    lamps.push([0xacdcea,x,-37.62,6.46,1.27,.04,.048]);
    halos.push([0x4787a5,x,-37.59,6.29,1.86,1.6,1,-Math.PI/2]);
  }
}
