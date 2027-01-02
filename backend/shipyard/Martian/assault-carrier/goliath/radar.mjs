const range = 18, pixels = 11, radius = range*pixels;
const turn = Math.PI*2;

function circle(ctx,x,y,r) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,turn);
}

function deck(ctx,panels,bounds,lanes,eye,s,c) {
  ctx.save();
  circle(ctx,0,0,radius);
  ctx.clip();
  // Project onto the same right and forward axes as operatorMove. Canvas Y points down.
  ctx.transform(s,-c,-c,-s,0,0);
  ctx.scale(pixels,pixels);
  ctx.translate(-eye.x,-eye.y);
  ctx.lineWidth = .24;
  ctx.strokeStyle = '#91cff89c';
  if (bounds) {
    const {minX,minY,maxX,maxY} = bounds;
    ctx.strokeRect(minX,minY,maxX-minX,maxY-minY);
  }
  if (lanes) {
    ctx.fillStyle = '#85daf867';
    ctx.fillRect(-10,-3,20,.24);
    ctx.fillStyle = '#85daf827';
    for (let x=-10;x<=10;x+=4) ctx.fillRect(x,bounds.minY,.14,-3-bounds.minY);
  }
  for (const p of panels) {
    if (p.open || p.minZ>eye.z || Math.max(Math.abs(p.x-eye.x),Math.abs(p.y-eye.y))>range+p.hx+p.hy) continue;
    const low = (p.height ?? p.maxZ)<1.85;
    ctx.fillStyle = low ? '#69bfd34d' : '#42668d79';
    ctx.strokeStyle = p.kind==='gate' ? '#ffca67' : low ? '#7ab5d383' : '#9ed9f7c2';
    let {x,y} = p;
    const rotated = p.angle || p.s;
    if (rotated) {
      ctx.save();
      ctx.translate(x,y);
      if (p.angle) ctx.rotate(p.angle);
      else ctx.transform(p.c,p.s,-p.s,p.c,0,0);
      x = y = 0;
    }
    ctx.fillRect(x-p.hx,y-p.hy,2*p.hx,2*p.hy);
    ctx.strokeRect(x-p.hx,y-p.hy,2*p.hx,2*p.hy);
    if (rotated) ctx.restore();
  }
  ctx.restore();
}

function compass(ctx,yaw) {
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = '#89d9ff69';
  for (const r of [radius/3,2*radius/3,radius]) {
    circle(ctx,0,0,r);
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i=0;i<72;i++) {
    const a = yaw+i*turn/72;
    const x = Math.cos(a), y = Math.sin(a);
    ctx.moveTo(204*x,204*y);
    const end = i%6===0 ? 220 : i%3===0 ? 215 : 210;
    ctx.lineTo(end*x,end*y);
  }
  ctx.strokeStyle = '#adeeffc2';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // Local north is −Y, also the zero of the visor heading tape.
  const x = 219*Math.cos(yaw), y = 219*Math.sin(yaw);
  circle(ctx,x,y,18);
  ctx.fillStyle = '#051628eb';
  ctx.fill();
  ctx.font = 'bold 27px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d3f5ff';
  ctx.fillText('N',x,y);
}

function viewCone(ctx) {
  const beam = ctx.createLinearGradient(0,0,0,-128);
  beam.addColorStop(0,'#43f6ff60');
  beam.addColorStop(1,'#43f6ff00');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.lineTo(-77,-128);
  ctx.lineTo(77,-128);
  ctx.fill();
}

function operator(ctx) {
  // Leave room for the three close formation markers during deployment.
  ctx.beginPath();
  ctx.moveTo(0,-13);
  ctx.lineTo(11,9);
  ctx.lineTo(0,5);
  ctx.lineTo(-11,9);
  ctx.closePath();
  ctx.strokeStyle = '#021223';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#5dfaff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#dbffff';
  ctx.stroke();
}

export function drawRadar(canvas,{eye,yaw,panels,bounds,lanes,objective,allies=[],targets=[],blocked}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.scale(canvas.width/480,canvas.height/480);
  ctx.lineJoin = 'round';
  const glass = ctx.createRadialGradient(0,0,0,0,0,226);
  glass.addColorStop(0,'#0f3a59c7');
  glass.addColorStop(.87,'#07172cd9');
  glass.addColorStop(1,'#051324a9');
  circle(ctx,0,0,226);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#82d5ff92';
  ctx.stroke();

  const s = Math.sin(yaw), c = Math.cos(yaw);
  deck(ctx,panels,bounds,lanes,eye,s,c);
  compass(ctx,yaw);
  viewCone(ctx);
  function mark(p,kind) {
    const dx = p.x-eye.x, dy = p.y-eye.y, distance = Math.hypot(dx,dy);
    if (kind!=='objective' && distance>range) return;
    // AI visibility may refer to the wing. Only the operator's own line counts.
    if (kind==='hostile' && blocked?.(eye,p)) return;
    const scale = kind==='objective' ? Math.min(pixels,(radius-13)/distance) : pixels;
    const x = scale*(s*dx-c*dy), y = -scale*(c*dx+s*dy);
    if (kind==='objective') {
      ctx.beginPath();
      ctx.moveTo(x,y-13);
      ctx.lineTo(x+13,y);
      ctx.lineTo(x,y+13);
      ctx.lineTo(x-13,y);
      ctx.closePath();
      ctx.strokeStyle = '#18212e';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#ffd365';
      ctx.lineWidth = 4.5;
      ctx.stroke();
    } else {
      const color = kind==='ally' ? '#65ffb0' : '#ff705e';
      circle(ctx,x,y,13);
      ctx.fillStyle = color+'42';
      ctx.fill();
      if (kind==='ally') {
        // Keep the square to a metre so adjacent marines stay distinct in the pod.
        ctx.beginPath();
        ctx.rect(x-pixels/2,y-pixels/2,pixels,pixels);
      } else circle(ctx,x,y,7.5);
      ctx.strokeStyle = '#051323';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  if (objective) mark(objective,'objective');
  for (const target of targets) if (target.health>0) mark(target.position,'hostile');
  for (const ally of allies) if (ally.health>0) mark(ally.position,'ally');
  operator(ctx);
  ctx.restore();
}
