import type { Vector3 } from 'three';
import type { MarsFlight } from '../marsFlight';
import { missionTime } from '../missionTime';
import {
  amber, bar, dark, dim, distance, grid, ice, label, line, mint, red, ring, speed, tau, white, type Pen,
} from './glassPrimitives';

function relativeState(f: MarsFlight, frame: 'command' | 'flight') {
  // A stopped director retains both its reference and the history in that frame.
  const pilot = frame === 'flight' ? f.pilot : null;
  const body = pilot?.target ?? f.navBody('Mars');
  const position = f.position.clone(), velocity = f.velocity.clone();
  if (body) {
    position.sub(body.centre);
    velocity.sub(body.velocity);
  }
  return { body, position, velocity, trail: pilot?.trail ?? f.trail };
}

// Build the osculating ellipse in 3D before projecting it. Sampling eccentric
// anomaly keeps even a nearly parabolic ellipse bounded by the fitted scale.
function coast(position: Vector3, velocity: Vector3, mu: number, radius: number) {
  if (!(mu > 0 && velocity.length() < Math.SQRT2*Math.sqrt(mu/position.length()))) return;
  const normal = position.clone().cross(velocity);
  const radial = position.clone().normalize();
  const e = velocity.clone().cross(normal).divideScalar(mu).sub(radial);
  const eccentricity = e.length();
  const periapsis = normal.lengthSq() / (mu*(1+eccentricity));
  if (!(eccentricity < 1 && periapsis > radius)) return;
  const a = periapsis/(1-eccentricity);
  const major = (eccentricity > 1e-10 ? e : radial).setLength(a);
  const minor = normal.cross(major).setLength(a*Math.sqrt(1-eccentricity**2));
  const period = tau*a*Math.sqrt(a/mu);
  return { major, minor, eccentricity, apoapsis: a*(1+eccentricity), period };
}

function disc(p: Pen, radius: number, mars: boolean) {
  if (radius < 4) {
    // The body is unresolved at interplanetary scales. Mark its centre.
    line(p,-9,0,9,0,dim,3);
    line(p,0,-9,0,9,dim,3);
    return;
  }
  const shade = p.createRadialGradient(-radius*.36,-radius*.4,0,0,0,radius);
  shade.addColorStop(0,mars ? '#8b4633' : '#285573');
  shade.addColorStop(1,mars ? '#291f25' : '#102435');
  ring(p,radius,mars ? '#c98059' : ice,3);
  p.fillStyle = shade;
  p.fill();
  if (radius < 30) return;
  p.beginPath();
  p.moveTo(0,-radius);
  p.lineTo(0,radius);
  for (let i=-5; i<=5; i++) {
    const angle = tau*i/24, x = radius*Math.cos(angle), y = radius*Math.sin(angle);
    p.moveTo(-x,y);
    p.lineTo(x,y);
    if (i>0) {
      p.moveTo(y,0);
      p.ellipse(0,0,y,radius,0,0,tau);
    }
  }
  p.strokeStyle = mars ? '#eb9e6966' : '#86dbe960';
  p.lineWidth = 1.7;
  p.stroke();
}

function reticle(p: Pen, name: string, scale: number) {
  ring(p,340,grid,3);
  ring(p,160,grid);
  ring(p,320,grid);
  p.save();
  for (let i=0; i<120; i++) {
    if (i%10 === 0) line(p,0,0,0,-320);
    bar(p,-1,-340,2,i%10 === 0 ? 19 : i%5 === 0 ? 13 : 6,i%10 === 0 ? ice : dim);
    p.rotate(tau/120);
  }
  p.restore();
  p.textAlign = 'center';
  label(p,'+Y',0,-352,27,ice);
  label(p,'−Y',0,374,27,dim);
  label(p,'+X',363,10,27,ice);
  label(p,'−X',-363,10,27,dim);
  p.textAlign = 'left';
  label(p,name.toUpperCase(),-374,-348,29);
  // Choose a 1 / 2 / 5 reference length in metres that fits the corner.
  const span = 155/scale, step = 10**Math.floor(Math.log10(span));
  const metres = step*(span >= 5*step ? 5 : span >= 2*step ? 2 : 1);
  const end = -370+metres*scale;
  line(p,-370,365,end,365,white,3);
  for (const x of [-370,end]) line(p,x,354,x,371,white,3);
  label(p,distance(metres).replace(/\.0+ /,' '),-370,343,26,white);
}

function shipSymbol(p: Pen, angle: number | null, impact = false) {
  const color = impact ? red : white;
  ring(p,14,color,4);
  bar(p,-4,-4,8,8,color);
  if (angle === null || impact) return;
  p.rotate(angle);
  line(p,18,0,49,0,mint,4);
  line(p,40,-9,51,0,mint,4);
  line(p,40,9,51,0,mint,4);
}

export function orbitalPlot(p: Pen, f: MarsFlight, frame: 'command' | 'flight') {
  const { body, position, velocity, trail } = relativeState(f,frame);
  bar(p,0,0,768,768,dark);
  const radius = body?.radius ?? f.marsRadius;
  if (!(radius > 0 && Number.isFinite(radius+position.lengthSq()))) return;
  const orbit = !f.impact && body ? coast(position,velocity,body.mu,radius) : undefined;
  const scale = 266/Math.max(radius,Math.hypot(position.x,position.y),orbit?.apoapsis ?? 0);
  p.save();
  p.translate(384,384);
  reticle(p,body?.name ?? 'Mars',scale);
  p.beginPath();
  p.arc(0,0,320,0,tau);
  p.clip();
  disc(p,radius*scale,!body || body.name === 'Mars');
  if (orbit) {
    const { major, minor, eccentricity } = orbit;
    p.beginPath();
    for (let i=0; i<=180; i++) {
      const a = i*tau/180, u = Math.cos(a)-eccentricity, v = Math.sin(a);
      p.lineTo(scale*(major.x*u+minor.x*v),-scale*(major.y*u+minor.y*v));
    }
    p.setLineDash([14,8]);
    p.strokeStyle = amber;
    p.lineWidth = 4;
    p.stroke();
    p.setLineDash([]);
  }
  const x = position.x*scale, y = -position.y*scale;
  p.beginPath();
  for (const point of trail) {
    if (Number.isFinite(point.x+point.y)) p.lineTo(point.x*scale,-point.y*scale);
  }
  p.lineTo(x,y);
  p.strokeStyle = ice;
  p.lineWidth = 5;
  p.stroke();
  for (const drop of f.dropships) {
    if (!drop) continue;
    const point = drop.position.clone();
    if (body) point.sub(body.centre);
    if (!Number.isFinite(point.x+point.y)) continue;
    bar(p,point.x*scale-6,-point.y*scale-6,12,12,drop.impact ? red : amber);
  }
  p.translate(x,y);
  const projected = Math.hypot(velocity.x,velocity.y);
  shipSymbol(p,projected > 0 && Number.isFinite(projected) ? Math.atan2(-velocity.y,velocity.x) : null,!!f.impact);
  p.restore();
  // Both figures describe exactly the coast drawn on this plot. When the
  // trajectory intersects the body or is open there is no complete orbit.
  if (orbit) return { apoapsisAltitude:orbit.apoapsis-radius, period:orbit.period };
}

function signed(value: number, format: (n: number) => string) {
  const magnitude = format(Math.abs(value));
  return /[1-9]/.test(magnitude) ? (value < 0 ? '−' : '+')+magnitude : magnitude;
}

function speedScale(p: Pen, x: number, width: number, ratio: number) {
  // Relative speed in units of escape speed. Circular speed is 1/√2 on this scale.
  const pitch = width/1.25;
  line(p,x,397,x+width,397,dim);
  for (let i=0; i<=50; i++) bar(p,x+i*width/50-1,397,2,i%10 ? 8 : 17,dim);
  p.textAlign = 'center';
  label(p,'0',x,441,19,dim);
  label(p,'V / ESC',x+.25*pitch,441,19,ice);
  label(p,'0.5',x+.5*pitch,441,19,dim);
  label(p,'1.25',x+width,441,19,dim);
  for (const [fraction, key, color] of [[Math.SQRT1_2,'CIRC',mint],[1,'ESC',amber]] as const) {
    const mark = x+pitch*fraction;
    line(p,mark,387,mark,417,color,3);
    label(p,key,mark,441,20,color);
  }
  if (Number.isFinite(ratio)) {
    const mark = x+pitch*Math.min(1.25,ratio);
    p.beginPath();
    p.moveTo(mark-10,376);
    p.lineTo(mark+10,376);
    p.lineTo(mark,394);
    p.fillStyle = ice;
    p.fill();
    if (ratio>1.25) label(p,'›',mark+18,395,31,ice);
  }
}

export function navigationGlass(p: Pen, f: MarsFlight, plot: HTMLCanvasElement, orbit: ReturnType<typeof orbitalPlot>) {
  const n = f.navigation, peri = n.periapsisAltitude;
  const { position, velocity } = relativeState(f,'flight');
  const open = n.speed >= n.escapeSpeed, passed = open && n.radialSpeed > 0;
  const valid = Number.isFinite(n.speed+n.escapeSpeed) && Number.isFinite(peri) && n.escapeSpeed > 0;
  const crossing = valid && !passed && peri !== null && peri <= 0;
  const status = f.impact ? 'IMPACT' : !valid ? 'UNAVAILABLE' : crossing ? 'SURFACE CROSSING' : open ? 'OPEN' : 'BOUND';
  const mid = p.canvas.width/2, w = Math.min(688,mid-320);
  const left = mid-270-w, right = mid+270;
  p.save();
  p.drawImage(plot,mid-230,70,460,460);
  for (const x of [left,right]) {
    line(p,x,111,x+w,111);
    line(p,x,211,x+w,211);
    line(p,x,467,x+w,467);
  }
  p.textAlign = 'left';
  label(p,'RELATIVE STATE',left,96,22,ice);
  label(p,'TWO-BODY COAST',right,96,22,amber);
  p.textAlign = 'right';
  label(p,'XY PROJECTION',left+w,96,20,dim);
  label(p,status,right+w,96,22,f.impact || crossing ? red : !valid ? dim : open ? amber : mint);

  function reading(x: number, name: string, value: string, color = white) {
    label(p,name,x,148,20,dim);
    label(p,value,x,190,34,color);
  }
  reading(left+w,'RELATIVE SPEED',speed(n.speed),ice);
  reading(right+w,passed && valid ? 'PAST PERIAPSIS' : 'PERIAPSIS ALTITUDE',peri === null ? '—' : distance(peri),crossing ? red : white);
  p.textAlign = 'left';
  reading(left,'ALTITUDE',distance(n.altitude));
  reading(right,'CENTRE RANGE',distance(n.range));

  p.textAlign = 'right';
  label(p,'POSITION',left+w*.5,253,20,dim);
  label(p,'VELOCITY',left+w,253,20,dim);
  (['x','y','z'] as const).forEach((axis,i) => {
    const y = 306+i*60;
    label(p,axis.toUpperCase(),left+20,y,22,dim);
    label(p,signed(position[axis],distance),left+w*.5,y,26);
    label(p,signed(velocity[axis],speed),left+w,y,26,ice);
  });
  function rate(y: number, name: string, value: string, color = white) {
    p.textAlign = 'left';
    label(p,name,right,y,20,dim);
    p.textAlign = 'right';
    label(p,value,right+w,y,26,color);
  }
  rate(255,'RADIAL SPEED',signed(n.radialSpeed,speed));
  rate(302,'TRANSVERSE SPEED',speed(n.transverseSpeed));
  rate(349,'ESCAPE SPEED',n.escapeSpeed > 0 ? speed(n.escapeSpeed) : '—',amber);
  if (valid) speedScale(p,right+16,w-44,n.speed/n.escapeSpeed);

  p.textAlign = 'left';
  p.save();
  p.translate(left+10,505);
  p.scale(.6,.6);
  shipSymbol(p,0);
  p.restore();
  label(p,'VELOCITY',left+50,512,19,mint);
  bar(p,left+w*.285,498,13,13,amber);
  label(p,'DROPSHIP',left+w*.285+24,512,19);
  const track = left+w*.53, coast = left+w*.78;
  line(p,track,504,track+34,504,ice,4);
  label(p,'TRACK',track+44,512,19);
  p.setLineDash([9,5]);
  line(p,coast,504,coast+34,504,amber,4);
  label(p,'COAST',coast+44,512,19);

  label(p,'APOAPSIS ALTITUDE',right,495,20,dim);
  label(p,orbit ? distance(orbit.apoapsisAltitude) : '—',right,527,26,amber,w*.52);
  p.textAlign = 'right';
  label(p,'PERIOD',right+w,495,20,dim);
  const period = orbit?.period;
  const duration = period && Number.isFinite(period)
    ? period < 360000 ? missionTime(period) : (period/86400).toFixed(2)+' d' : '—';
  label(p,duration,right+w,527,26,white,w*.45);
  p.restore();
}
