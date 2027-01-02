import type { Quaternion, Vector3 } from 'three';
import type { MarsFlight } from '../marsFlight';
import { amber, bar, degrees, dim, grid, ice, label, line, mint, type Pen, ring, tau, white } from './glassPrimitives';

// Azimuthal equidistant map, +Z at the centre and −Z on the unit rim.
// Clock angle is measured clockwise from dorsal, looking along the bow.
function bowDirection(vector: Vector3, inverse: Quaternion) {
  const length = vector.length();
  if (!length || !Number.isFinite(length) || !inverse.lengthSq()) return null;
  const {x,y,z} = vector.clone().divideScalar(length).applyQuaternion(inverse);
  const radial = Math.hypot(x,y);
  const angle = Math.atan2(radial,z);
  if (!Number.isFinite(angle) || !Number.isFinite(radial)) return null;
  // The steering controller starts an exact reversal about +X (toward −Y).
  // Neither pole has a defined clock angle.
  if (radial <= 1e-12) return {x:0, y:z < 0 ? 1 : 0, offset:z < 0 ? 180 : 0, clock:null};
  const scale = angle/(Math.PI*radial);
  return {x:x*scale, y:-y*scale, offset:angle*degrees, clock:(Math.atan2(x,y)*degrees + 360)%360};
}

// Project the visible half of the local horizontal plane. The nearest
// point on its great circle lies along the body bearing at signed elevation.
// Looking straight in or out, local level coincides with the entire 90° ring.
function localLevel(body: ReturnType<typeof bowDirection>) {
  if (!body || body.clock === null) return [];
  const downX = Math.sin(body.clock/degrees), downY = -Math.cos(body.clock/degrees);
  const sine = Math.sin((body.offset-90)/degrees);
  return Array.from({length:37}, (_,i) => {
    const a = (i-18)*Math.PI/36;
    const along = sine*Math.cos(a), across = Math.sin(a);
    const radial = Math.hypot(along,across);
    const scale = radial ? Math.asin(Math.min(1,radial))/(Math.PI*radial) : 0;
    return { x:(downX*along - downY*across)*scale, y:(downY*along + downX*across)*scale };
  });
}

export function pilotReadings(f: MarsFlight) {
  const target = f.pilot?.target;
  const velocity = f.velocity.clone(), bearing = f.position.clone().negate();
  if (target) {
    velocity.sub(target.velocity);
    bearing.add(target.centre);
  }
  // Omega is already in body axes. Match nudge controls: pitch positive
  // dorsal (−X rotation), yaw starboard, roll about the bow.
  const {x,y,z} = f.attitude.omega;
  const inverse = f.attitude.orientation.clone().invert();
  const body = bowDirection(bearing,inverse);
  return {
    rates: [-x*degrees,y*degrees,z*degrees],
    aim: bowDirection(f.aim,inverse),
    velocity: bowDirection(velocity,inverse),
    body, level:localLevel(body),
    turn: f.turnRemaining*degrees,
  };
}

// Keep the full aft symbols clear of the clock graduations' labels.
const rim = 188;
const inner = 304;
const forward = '#10374a', belowLevel = '#553027';

function signedAngle(value: number) {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) < .005) return '0.00°';
  return (value > 0 ? '+' : '')+value.toFixed(2)+'°';
}

function reticle(p: Pen, {body,level}: ReturnType<typeof pilotReadings>) {
  p.save();
  p.translate(0,300);
  p.textAlign = 'center';
  // Tint the inward half of the local sky. Follow the projected great
  // circle out to the limb and close it via the side facing the body.
  ring(p,rim/2,forward);
  p.fillStyle = body?.offset === 0 ? belowLevel : forward;
  p.fill();
  if (body && body.clock !== null) {
    p.beginPath();
    for (const {x,y} of level) p.lineTo(rim*x,rim*y);
    const end = body.clock/degrees;
    p.arc(0,0,rim/2,end,end-Math.PI,true);
    p.fillStyle = belowLevel;
    p.fill();
  }
  for (let i=1; i<=6; i++) ring(p,rim*i/6,i%3 ? grid : dim);
  for (let i=0; i<180; i++) {
    const a = tau*i/180, x = Math.sin(a), y = -Math.cos(a);
    const r = i%15 === 0 ? 210 : i%5 === 0 ? 205 : 200;
    line(p,x*195,y*195,x*r,y*r,i%5 ? dim : white);
    if (i%15) continue;
    line(p,x*24,y*24,x*rim,y*rim,grid,1.5);
    if (i%45) label(p,String(i*2).padStart(3,'0'),x*238,y*238+6,18,dim);
  }
  if (body) {
    if (level.length) {
      p.beginPath();
      for (const {x,y} of level) p.lineTo(rim*x,rim*y);
      p.lineWidth = 2.5;
      p.strokeStyle = ice;
      p.stroke();
      // Short ticks on the body side of the level line remain visible
      // with the hull inverted. Space them in 30° steps along the arc.
      for (const i of [6,12,24,30]) {
        const a = level[i-1], b = level[i+1], c = level[i];
        const dx = b.x-a.x, dy = b.y-a.y;
        const length = 7/Math.hypot(dx,dy);
        line(p,rim*c.x,rim*c.y,rim*c.x+dy*length,rim*c.y-dx*length,ice);
      }
      // Keep the sight clear when level runs through the bow.
      p.fillStyle = forward;
      ring(p,22,forward);
      p.fill();
    } else ring(p,rim/2,ice,2.5);
    line(p,-272,-205,-247,-205,ice,2.5);
    label(p,'LEVEL',-206,-198,19,ice);
    bar(p,-272,-201,25,5,belowLevel);
    label(p,'EL '+signedAngle(body.offset-90),225,-198,19,ice);
  }
  label(p,'DORSAL',0,-215,19,ice);
  label(p,'VENTRAL',0,228,19,dim);
  label(p,'PORT',-247,7,19,dim);
  label(p,'STBD',247,7,19,dim);
  label(p,'30° / DIV',-224,213,19,dim);
  label(p,'180° RIM',224,213,19,dim);
  for (const sign of [-1,1]) {
    line(p,sign*24,0,sign*54,0,white,3);
    line(p,sign*24,0,sign*24,8,white,3);
  }
  bar(p,-2,-2,4,4,white);
  p.restore();
}

// Nested outlines keep coincident prograde, aim and body cues distinct.
function symbol(p: Pen, kind: 'aim' | 'velocity' | 'body', x: number, y: number, ink: string) {
  p.save();
  p.translate(x,y);
  p.lineWidth = 3;
  p.strokeStyle = ink;
  if (kind === 'aim') {
    p.rotate(Math.PI/4);
    p.strokeRect(-6,-6,12,12);
  } else if (kind === 'velocity') {
    ring(p,14,ink,3);
    line(p,0,-14,0,-23,ink,3);
    for (const s of [-1,1]) line(p,s*14,0,s*23,0,ink,3);
  } else {
    for (const i of [-1,1]) for (const j of [-1,1]) {
      line(p,i*10,j*20,i*20,j*20,ink,3);
      line(p,i*20,j*20,i*20,j*10,ink,3);
    }
  }
  p.restore();
}

function tape(p: Pen, x: number, y: number, width: number, fraction: number | null, ink: string, signed: boolean) {
  const divisions = signed ? 40 : 36;
  line(p,x,y,x+width,y,grid,3);
  for (let i=0; i<=divisions; i++) {
    const u = x + width*i/divisions;
    const major = i%(signed ? 5 : 6) === 0;
    const height = i === divisions/2 ? 13 : major ? 9 : 5;
    bar(p,u-1,y-height,2,height*2,major ? dim : grid);
  }
  if (fraction === null) return;
  const from = x+(signed ? width/2 : 0), to = x+width*fraction;
  line(p,from,y,to,y,ink,5);
  bar(p,to-2.5,y-13,5,26,ink);
}

function bodyRates(p: Pen, rates: number[], edge: number) {
  const valid = rates.every(Number.isFinite);
  const peak = valid ? Math.max(.1,...rates.map(Math.abs)) : .1;
  const base = 10**Math.floor(Math.log10(peak));
  const limit = base*(peak <= base ? 1 : peak <= 2*base ? 2 : peak <= 5*base ? 5 : 10);
  const width = edge-inner;
  p.textAlign = 'left';
  label(p,'BODY RATES',-edge,102,22,ice);
  p.textAlign = 'right';
  label(p,'DEG / S',-inner,102,21,dim);
  rates.forEach((rate,i) => {
    const row = 164+101*i;
    const value = Math.abs(rate) < .0005 ? 0 : rate;
    p.textAlign = 'left';
    label(p,['PITCH','YAW','ROLL'][i],-edge,row,26);
    p.textAlign = 'right';
    label(p,valid ? (value > 0 ? '+' : '')+value.toFixed(3) : '—',-inner,row,34,ice,230);
    tape(p,-edge,row+31,width,valid ? .5 + rate/(2*limit) : null,ice,true);
  });
  const scale = limit.toFixed(limit < 1 ? 1 : 0);
  p.textAlign = 'left';
  label(p,'−'+scale,-edge,436,20,dim);
  label(p,'ANGULAR SPEED',-edge,502,22,dim);
  p.textAlign = 'center';
  label(p,'0',-edge+width/2,436,20,dim);
  p.textAlign = 'right';
  label(p,'+'+scale,-inner,436,20,dim);
  label(p,valid ? Math.hypot(...rates).toFixed(3)+'°/s' : '—',-inner,505,32,white,280);
}

export function pilotGlass(p: Pen, f: MarsFlight) {
  const readings = pilotReadings(f);
  const {rates,aim,velocity,body,turn} = readings;
  const cues = [
    ['aim','AIM',aim,white],
    ['velocity','VELOCITY',velocity,mint],
    ['body',f.pilot?.target.name.toUpperCase() ?? 'MARS',body,amber],
  ] as const;

  const edge = Math.min(958,p.canvas.width/2-50), width = edge-inner;
  p.save();
  p.translate(p.canvas.width/2,0);
  reticle(p,readings);
  for (const y of [117,455]) {
    line(p,-edge,y,-inner,y);
    line(p,inner,y,edge,y);
  }
  bodyRates(p,rates,edge);
  p.textAlign = 'left';
  label(p,'VECTOR',inner,102,22,ice);
  p.textAlign = 'right';
  label(p,'OFF BOW',inner+width*.73,102,21,dim);
  label(p,'CLOCK',edge,102,21,dim);
  cues.forEach(([kind,name,cue,ink],i) => {
    const row = 164+101*i;
    symbol(p,kind,inner+21,row-10,ink);
    if (cue) symbol(p,kind,rim*cue.x,300+rim*cue.y,ink);
    p.textAlign = 'left';
    label(p,name,inner+63,row,26,ink,width*.73-228);
    p.textAlign = 'right';
    label(p,cue ? cue.offset.toFixed(2)+'°' : '—',inner+width*.73,row,34,ink);
    const clock = cue?.clock == null ? '—' : String(Math.round(cue.clock)%360).padStart(3,'0')+'°';
    label(p,clock,edge,row,26,dim);
    tape(p,inner,row+31,width,cue ? cue.offset/180 : null,ink,false);
  });
  p.textAlign = 'left';
  label(p,'0°',inner,436,20,dim);
  label(p,'TURN ERROR',inner,502,22,dim);
  p.textAlign = 'center';
  for (const [i,s] of ['FWD','90°','AFT'].entries()) label(p,s,inner+(i+1)*width/4,436,20,dim);
  p.textAlign = 'right';
  label(p,'180°',edge,436,20,dim);
  const manual = f.heading === 'manual' && !f.pilot?.active;
  label(p,aim && Number.isFinite(turn) ? turn.toFixed(2)+'°' : '—',manual ? inner+width*.54 : edge,505,32);
  if (manual) {
    label(p,aim && aim.offset < 180 ? signedAngle(f.rollRemaining*degrees) : '—',edge,503,26);
    p.textAlign = 'left';
    label(p,'ROLL',inner+width*.61,502,22,dim);
  }
  p.restore();
}
