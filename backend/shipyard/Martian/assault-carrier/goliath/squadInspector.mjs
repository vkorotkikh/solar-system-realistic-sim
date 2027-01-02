import { panels } from './houseLayout.mjs';
import { blocked as houseBlocked } from './houseTrace.mjs';
import { hall } from './houseView.mjs';
import { sheltered } from './firingPosts.mjs';
import { defenderInSight } from './squadRadio.mjs';

const bounds = {minX:hall.min.x,minY:hall.min.y,maxX:hall.max.x,maxY:hall.max.y};
const house = {title:'CQB training',bounds,panels};
const lanes = {title:'Firing lanes',bounds,panels:[]};
const solo = [];
const friendly = '#82e6e3', hostile = '#ffa174', white = '#eaf3f8', quiet = '#90aaba';
const id = n => String(n+1).padStart(2,'0');
const percent = value => Math.ceil(value)+'%';
const meters = value => value.toFixed(1)+' m';

// Read simulation objects without advancing their clocks or granting new
// sightings. Only the end-of-exercise view includes the entire opposition.
export function squadInspector() {
  const panel = document.createElement('canvas');
  panel.id = 'squad-inspector';
  panel.width = 1120;
  panel.height = 1024;
  panel.style.cssText = 'position:fixed;left:50%;top:50%;translate:-50% -50%;width:min(94vw,78vh,620px);height:auto;pointer-events:none;z-index:2;border:1px solid #72828e90;border-radius:8px;background:#05111bf2';
  panel.setAttribute('role','img');
  const button = document.getElementById('diagnostics');
  panel.hidden = true;
  button.setAttribute('aria-pressed','false');
  document.body.append(panel);
  const ctx = panel.getContext('2d');
  ctx.scale(2,2);
  let lastDrill, lastTime, travel, x, y, clock, lastDraw, ended;
  const traces = [], shots = [];
  const label = (value,x,y,color=white,size=12) => {
    ctx.fillStyle = color;
    ctx.font = '600 '+size+'px ui-monospace,monospace';
    ctx.fillText(value,x,y);
  };

  function draw(plan,blocked,eye,yaw,drill,members) {
    ctx.clearRect(0,0,560,512);
    const {minX,minY,maxX,maxY} = plan.bounds;
    const scale = Math.min(232/(maxX-minX),398/(maxY-minY));
    // Facing the entry, positive X is to the left of the player.
    const X = x => 137+((minX+maxX)/2-x)*scale;
    const Y = y => 254+(y-(minY+maxY)/2)*scale;
    const line = (a,b,color,width=1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(X(a.x),Y(a.y));
      ctx.lineTo(X(b.x),Y(b.y));
      ctx.stroke();
    };
    const marks = [];
    const unit = (p,color,name) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(X(p.x),Y(p.y),4,0,Math.PI*2);
      ctx.fill();
      marks.push({x:X(p.x),y:Y(p.y),color,name});
    };
    label('SQUAD VIEW',19,28,white,15);
    label(plan.title.toUpperCase(),164,28,quiet);
    label('F2   CLOSE',460,28,friendly);
    ctx.fillStyle = '#0f202d';
    ctx.fillRect(X(maxX),Y(minY),(maxX-minX)*scale,(maxY-minY)*scale);
    for (const p of plan.panels) {
      if (p.open) continue;
      ctx.fillStyle = p.kind==='gate' ? '#ffbb50' : p.height<1.85 ? '#416073' : '#738697';
      ctx.fillRect(X(p.x+p.hx),Y(p.y-p.hy),2*p.hx*scale,2*p.hy*scale);
    }
    if (plan===lanes) {
      line({x:-10,y:-3},{x:10,y:-3},friendly);
      for (let x=-10;x<=10;x+=4) line({x,y:-3},{x,y:minY},'#416073');
    }
    if (plan.exit) label('LIFT',X(plan.exit.x)-14,Y(plan.exit.y)+4,'#ffcf75');
    const contacts = drill.targets.filter(t=>drill.over || plan===lanes ||
      (t.health>0 && defenderInSight(eye,t.position,blocked)));
    ctx.setLineDash([3,3]);
    for (const t of contacts) {
      const goal = t.refuge ?? t.goal;
      if (goal && t.health && !blocked?.(eye,goal)) line(t.position,goal,'#e6ae7a94');
    }
    ctx.setLineDash([]);
    for (const shot of traces) {
      if (shot.type==='hostile' && !contacts.includes(drill.targets[shot.targetId])) continue;
      if (blocked?.(eye,shot.position) || blocked?.(eye,shot.end)) continue;
      line(shot.position,shot.end,shot.type==='hostile' ? hostile : shot.wing ? friendly : white,1.5);
    }
    for (const t of contacts) unit(t.position,t.health ? hostile : quiet,id(t.id));
    for (const [i,member] of members.entries()) {
      if (member.health || drill.over) unit(member.position,member.health ? friendly : quiet,'G'+(i+2));
    }
    line(eye,{x:eye.x+Math.cos(yaw)*4,y:eye.y+Math.sin(yaw)*4},white,2);
    unit(eye,white);
    // At the breach a single line of labels can hide the next Marine.
    const tags = [];
    for (const mark of marks) {
      if (!mark.name) continue;
      const side = mark.x<137 ? -14 : 14;
      const options = [[side,0],[-side,0],[0,-13],[0,13],[side,-13],[side,13],[-side,-13],[-side,13]];
      for (const [dx,dy] of options) {
        const x = mark.x+dx, y = mark.y+dy;
        if (x<11 || x>258 || marks.some(m=>Math.abs(m.x-x)<12 && Math.abs(m.y-y)<10) ||
            tags.some(t=>Math.abs(t.x-x)<17 && Math.abs(t.y-y)<13)) continue;
        tags.push({x,y});
        ctx.fillStyle = '#05111be6';
        ctx.fillRect(x-8,y-6,16,12);
        label(mark.name,x-7,y+4,mark.color,11);
        break;
      }
    }

    const mission = members.length>0;
    label('NOMAD',272,66);
    if (plan===lanes) {
      label(drill.weapon.toUpperCase(),380,66);
      label(drill.ammo+' RD',476,66);
      label('TARGETS DOWN',272,92,quiet);
      label(drill.kills,380,92,friendly);
    } else {
      label('HP '+percent(drill.health),380,66);
      label('ARMOR '+percent(drill.armor),464,66);
    }
    for (const [i,member] of members.entries()) {
      const row = 89+i*23, color = member.health ? friendly : quiet;
      label('GOLIATH '+(i+2),272,row,color);
      label(member.health ? 'HP '+percent(member.health) : 'DOWN',380,row,color);
      label(shots[i]+' FIRED',464,row,color);
    }

    const retreat = contacts.some(t=>t.health && t.role==='fallback');
    const hold = contacts.some(t=>t.health && t.role==='hold');
    const status = drill.over ? (drill.health ? 'AREA CLEAR' : 'OPERATOR DOWN') :
      plan===lanes ? 'TARGET TRACKING' : retreat ? 'FALLING BACK TO LIFT' :
      hold ? 'HOLDING THE LIFT' : contacts.length ? 'IN SIGHT' : 'NO VISUAL CONTACT';
    ctx.fillStyle = '#142835';
    ctx.fillRect(268,153,276,26);
    label(status,275,171,retreat || hold ? hostile : white);
    if (plan===lanes) {
      label('ID     RANGE     HEIGHT    INTEGRITY',272,203,quiet);
      for (const [i,t] of contacts.entries()) {
        const row = 228+i*30;
        label(id(t.id),272,row,t.health ? hostile : quiet);
        label(meters(eye.distanceTo(t.position)),322,row);
        label(meters(t.position.z),394,row);
        label(t.health ? percent(t.health) : 'RESET',468,row);
      }
      label('RANGE    Distance from visor',272,440,quiet);
      label('HEIGHT   Above the floor',272,461,quiet);
    } else {
      label(mission ? 'UNN' : 'ID',272,203,quiet);
      label('ROLE',308,203,quiet);
      label(mission ? 'PAIR' : 'HP',396,203,quiet);
      label('COVER',449,203,quiet);
      label('SEES',508,203,quiet);
      for (const [i,t] of contacts.entries()) {
        const row = 228+i*26;
        label(id(t.id),272,row,t.health ? hostile : quiet);
        if (!t.health) { label('DOWN',308,row,quiet); continue; }
        const role = t.role==='fallback' ? 'FALL BACK' : t.breaking ? 'RELOCATE' : t.role.toUpperCase();
        label(role,308,row,t.role==='fallback' || t.role==='hold' ? hostile : white);
        const pair = t.partner!=null && contacts.includes(drill.targets[t.partner]);
        label(mission ? (pair ? id(t.partner) : '–') : percent(t.health),396,row,quiet);
        const cover = mission ? t.sheltered : sheltered(t.position,eye,houseBlocked);
        label(cover ? 'YES' : '–',449,row,cover ? friendly : quiet);
        const seen = t.wing ? 'G'+(2+(t.wingIndex ?? 0)) : 'YOU';
        label(t.visible ? seen : '–',508,row,t.visible ? hostile : quiet);
      }
      label('COVER    Chest behind a barrier',272,440,quiet);
      label('DASHES   Intended destination',272,461,quiet);
    }
    label(drill.over ? 'F2       Return to results' : 'SOLID    Recent fire',272,482,quiet);
    const phase = drill.over ? 'FINAL' : drill.playing ? 'LIVE' : 'READY';
    label(phase+(plan===lanes ? '' : '   '+drill.elapsed.toFixed(1)+' s'),24,482,friendly);
    const roster = members.map((m,i)=>'Goliath '+(i+2)+' '+(m.health ? percent(m.health) : 'down'));
    panel.setAttribute('aria-label',[plan.title,phase,status,...roster].join('. '));
  }

  return {
    get visible() { return !panel.hidden; },
    toggle() {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-pressed',String(!panel.hidden));
      lastDraw = -1;
    },
    update({dt,mode,plan,field,eye,yaw,drill,wing,events=[]}) {
      const members = wing?.members ?? (wing ? [wing] : solo);
      if (lastDrill!==drill || lastTime>drill.elapsed) {
        lastDrill = drill;
        shots.length = members.length;
        shots.fill(0);
        travel = clock = 0;
        lastDraw = -1;
        ended = false;
        if (wing) ({x,y} = wing.position);
        traces.length = 0;
      }
      lastTime = drill.elapsed;
      if (!drill.over) clock += dt;
      if (wing) {
        travel += Math.hypot(x-wing.position.x,y-wing.position.y);
        ({x,y} = wing.position);
      }
      while (traces.length && traces[0].expiry<=clock) traces.shift();
      for (const e of events) {
        if (e.wing && e.type==='shot') {
          const index = members.length===1 ? e.wingIndex ?? 0 : e.wingIndex;
          if (Number.isInteger(index) && members[index]) shots[index]++;
        }
        if ((!panel.hidden || drill.over) && e.end && (e.type==='hostile' || e.type==='shot')) {
          traces.push({...e,expiry:clock+.22});
        }
      }
      if (panel.hidden || (drill.over ? ended && lastDraw>=0 : clock-lastDraw<.06)) return;
      lastDraw = clock;
      ended = drill.over;
      panel.dataset.wingShots = String(shots.reduce((sum,n)=>sum+n,0));
      panel.dataset.wingTravel = travel.toFixed(1);
      panel.dataset.phase = drill.over ? 'final' : 'live';
      const map = plan ?? (mode==='lanes' ? lanes : house);
      const blocked = drill.over || map===lanes ? null : field?.blocked ?? houseBlocked;
      draw(map,blocked,eye,yaw,drill,members);
    },
    dispose() { panel.remove(); },
  };
}
