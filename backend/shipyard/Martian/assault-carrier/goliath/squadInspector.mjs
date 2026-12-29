// Live overhead replay of the current step. Read simulation objects without
// advancing their clocks, choosing destinations, or granting new sightings.
const friendly = '#82e6e3', hostile = '#ffa174', white = '#eaf3f8', quiet = '#90aaba';
const id = n => String(n+1).padStart(2,'0');

export function squadInspector() {
  const panel = document.createElement('canvas');
  panel.id = 'squad-inspector';
  panel.width = 1120;
  panel.height = 1024;
  panel.style.cssText = 'position:fixed;left:50%;top:50%;translate:-50% -50%;width:min(94vw,78vh,620px);height:auto;pointer-events:none;z-index:2;border:1px solid #72828e90;border-radius:8px;background:#05111bf2';
  panel.setAttribute('role','img');
  panel.setAttribute('aria-label','Live squad view. Numbered defenders, their goals, cover and recent shots.');
  const button = document.getElementById('diagnostics');
  panel.hidden = true;
  button.setAttribute('aria-pressed','false');
  document.body.append(panel);
  const ctx = panel.getContext('2d');
  ctx.scale(2,2);
  let lastPlan, travel, shots, x, y, clock, lastDraw;
  const traces = [];
  const label = (value,x,y,color=white,size=12) => {
    ctx.fillStyle = color;
    ctx.font = '600 '+size+'px ui-monospace,monospace';
    ctx.fillText(value,x,y);
  };
  function draw(plan,eye,yaw,drill,wing) {
    ctx.clearRect(0,0,560,512);
    const {minX,minY,maxX,maxY} = plan.bounds;
    const scale = Math.min(236/(maxX-minX),398/(maxY-minY));
    // Facing the entry, positive X is to the left of the player.
    const X = x => 141+((minX+maxX)/2-x)*scale;
    const Y = y => 262+(y-(minY+maxY)/2)*scale;
    const line = (a,b,color,width=1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(X(a.x),Y(a.y));
      ctx.lineTo(X(b.x),Y(b.y));
      ctx.stroke();
    };
    const unit = (p,color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(X(p.x),Y(p.y),4.6,0,Math.PI*2);
      ctx.fill();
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
    ctx.setLineDash([3,3]);
    for (const t of drill.targets) {
      const goal = t.refuge ?? t.goal;
      if (goal && t.health) line(t.position,goal,'#e6ae7a94');
    }
    ctx.setLineDash([]);
    for (const shot of traces) line(shot.position,shot.end,shot.color,1.5);
    for (const t of drill.targets) {
      if (!t.health) continue;
      unit(t.position,hostile);
      label(id(t.id),X(t.position.x)+6,Y(t.position.y)+4,white,11);
    }
    if (wing.health) unit(wing.position,friendly);
    line(eye,{x:eye.x+Math.cos(yaw)*4,y:eye.y+Math.sin(yaw)*4},white,2);
    unit(eye,white);
    label('NOMAD',272,74);
    label('GOLIATH 2',272,99,friendly);
    label(Math.ceil(drill.health)+'%',425,74);
    label(Math.ceil(wing.health)+'%',425,99,friendly);
    label(shots+' RD',479,99,friendly);
    label('UNN   ROLE       PAIR  COVER    SEES',272,141,quiet);
    for (const t of drill.targets) {
      const row = 167+t.id*32;
      label(id(t.id),272,row,hostile);
      if (!t.health) { label('DOWN',315,row,quiet); continue; }
      label((t.breaking ? 'moving' : t.role).toUpperCase(),315,row);
      label(t.partner==null ? '–' : id(t.partner),412,row,quiet);
      label(t.sheltered ? 'YES' : '–',454,row,t.sheltered ? friendly : quiet);
      label(t.visible ? t.wing ? 'ALLY' : 'YOU' : '–',508,row,t.visible ? hostile : quiet);
    }
    label('COVER    Chest behind a barrier',272,440,quiet);
    label('DASHES   Intended destination',272,461,quiet);
    label('SOLID    Recent rifle fire',272,482,quiet);
    label('LIVE   '+drill.elapsed.toFixed(1)+' s',24,489,friendly);
  }
  return {
    get visible() { return !panel.hidden; },
    toggle() {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-pressed',String(!panel.hidden));
      lastDraw = -1;
    },
    update({dt,plan,eye,yaw,drill,wing,events}) {
      if (lastPlan!==plan) {
        lastPlan = plan;
        shots = travel = clock = 0;
        lastDraw = -1;
        ({x,y} = wing.position);
        traces.length = 0;
      }
      clock += dt;
      travel += Math.hypot(x-wing.position.x,y-wing.position.y);
      ({x,y} = wing.position);
      while (traces.length && traces[0].expiry<=clock) traces.shift();
      for (const e of events) {
        if (e.wing && e.type==='shot') shots++;
        if (!panel.hidden && e.end && (e.type==='hostile' || e.type==='shot')) {
          traces.push({expiry:clock+.22,position:e.position,end:e.end,
            color:e.type==='hostile' ? hostile : e.wing ? friendly : white});
        }
      }
      if (panel.hidden || clock-lastDraw<.06 && !drill.over) return;
      lastDraw = clock;
      panel.dataset.wingShots = String(shots);
      panel.dataset.wingTravel = travel.toFixed(1);
      draw(plan,eye,yaw,drill,wing);
    },
    dispose() { panel.remove(); },
  };
}
