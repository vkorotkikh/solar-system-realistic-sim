import { instruments, headingDegrees } from './instruments.ts';

// Slim helmet edge guides leave a clear window for the projected sight.
const rim = `
  <svg class="visor-rim" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <g id="hud-rim-half">
        <path d="M-4 13 150 28 178 46 530 71 575 71 612 37 798 37 M-4 20 144 34 172 51 504 76"/>
        <path d="M-4 148 307 171 390 259 419 259 475 312 551 322 M-4 742 367 717 426 666 528 656"/>
        <path d="M125 900 328 792 609 824 706 774H800 M384 794 507 807"/>
        <path d="M0 450H65L84 438H119 M362 175l32 35m-19-34 29 32" />
      </g>
    </defs>
    <use href="#hud-rim-half"/><use href="#hud-rim-half" transform="translate(1600 0) scale(-1 1)"/>
  </svg>
  <div class="visor-integrity">
    <i><b id="hud-level"></b></i>
    <span id="hud-owner"></span><span id="hud-system"></span>
  </div>`;

const weapons = { wrist:'Wrist MG', rifle:'Rifle', missile:'Missile pack' };
const two = n => String(n).padStart(2,'0');

// Report the physical pose, so a blocked lean doesn't signal a clear sightline.
export function posture(crouch,lean,sprint=0,slide=0) {
  const stance = slide>0 ? 'Sliding' : crouch>=.5 ? 'Crouched' : sprint>0 ? 'Sprinting' : 'Standing';
  return stance+(lean<-.1 ? ' · Lean left' : lean>.1 ? ' · Lean right' : '');
}

// The lower banks are indicators on the glass. Their active state follows
// physical movement and weapon selection even with the controls off-screen.
function indicator(name,path) {
  return `<svg class="lamp-${name}" viewBox="-20 -20 40 40" aria-hidden="true">
    <circle r="16"/><circle r="19" stroke-dasharray="14 3 1 3 6 3"/><path d="${path}"/></svg>`;
}

function text(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

// Suit armor absorbs fire before the marine takes damage. Use the same
// symbols and readouts in both combat exercises, including chase view.
export const vitals = `
  <div class="hud-vitals">
    <div id="house-marine">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 1h6v6h6v6h-6v6H7v-6H1V7h6Z"/></svg>
      <span>Marine <span class="hud-full">health</span><span class="hud-short">HP</span></span>
      <i><i id="house-gauge"></i></i><b id="house-health"></b>
    </div>
    <div id="mission-shell">
      <svg viewBox="0 0 20 22" aria-hidden="true"><path d="M10 1 18 4V11Q17 17 10 21Q3 17 2 11V4Z M4 7l6 3 6-3"/></svg>
      <span>Suit armor</span>
      <i><i id="mission-plates"></i></i><b id="mission-armor"></b>
    </div>
  </div>`;

export function meter(row,label,bar,value) {
  const level = Number.isFinite(value) ? Math.ceil(Math.max(0,Math.min(100,value))) : 0;
  if (label.textContent===String(level)) return;
  label.textContent = level;
  bar.style.width = level+'%';
  row.classList.toggle('critical',level<=25);
}

export function trackVitals(el) {
  let previousHealth = 100;
  const impact = {until:0,threat:0};
  return ({health,armor,time,playing,over,events=[]}) => {
    meter(el.marine,el.health,el.gauge,health);
    meter(el.shell,el.armor,el.plates,armor);
    // A miss later in the same burst must not erase a damaging bearing.
    if (!playing || over) impact.until = impact.threat = 0;
    else for (const event of events) {
      if (event.type!=='hostile' || event.wing) continue;
      impact.threat = time+.7;
      if (!(event.damage>0)) continue;
      impact.until = time+.7;
      impact.source = event.position;
      impact.wounded = health<previousHealth;
      impact.message = impact.wounded ? 'Marine hit' : armor>0 ? 'Armor hit' : 'Armor depleted';
    }
    previousHealth = health;
    return impact;
  };
}

// Track by drone ID so that a missing contact never inherits a neighbour's
// health readout. Projected coordinates and radii refer to the camera image.
function plotContacts(layer) {
  const labels = new Map();
  return (targets,sightX,sightY) => {
    for (const [id,tag] of labels) {
      if (!targets.some(t => t.id === id && t.health > 0)) {
        tag.remove();
        labels.delete(id);
      }
    }
    const w = innerWidth, h = innerHeight;
    const edge = Math.min(44,Math.max(24,.04*h+3));
    for (const {x,y,health,id,distance,radius} of targets) {
      if (health <= 0) continue;
      let tag = labels.get(id);
      if (!tag) {
        tag = document.createElement('div');
        tag.dataset.target = id;
        tag.innerHTML = '<span></span><i></i>';
        layer.append(tag);
        labels.set(id,tag);
      }
      const dx = x*w, dy = y*h, r = radius*h;
      const underSight = Math.hypot(dx-sightX*w,dy-sightY*h) <= r;
      tag.classList.toggle('tracked',underSight);
      const left = Math.max(edge,Math.min(w-edge,dx));
      // Switch to the lower rim as the drone crosses the brow of the visor.
      const top = dy-r < 76 ? Math.max(82,dy+r+32) : dy-r-8;
      tag.style.transform = 'translate('+Math.round(left)+'px,'+Math.round(top)+'px) translate(-50%,-100%)';
      text(tag.firstChild, distance.toFixed(1) + ' m');
      if (tag.dataset.health !== String(health)) {
        tag.dataset.health = health;
        tag.lastChild.style.width = health + '%';
        tag.classList.toggle('damaged',health < 100);
      }
    }
  };
}

export function createVisor(host) {
  const hud = document.createElement('div');
  hud.className = 'goliath-hud';
  hud.innerHTML = `
${instruments}${rim}    <div class="visor-mark"><svg aria-hidden="true" viewBox="0 0 30 36" fill="currentColor">
      <path d="M15 0 30 29 15 21 0 29zm0 9-7 12 7-4 7 4zM5 30l10-6 10 6-10-2zm0 4 10-5 10 5-10-2z" fill-rule="evenodd"/>
    </svg>Goliath <span>Mk II</span></div>
    <div class="visor-score">
      <span id="hud-time"></span> Kills <b id="hud-kills"></b>
    </div>
    <div class="visor-instrument visor-motion">
      <div class="visor-bank">
        ${indicator('speed','M-10 5A11 11 0 0 1 10 5M-3 4l11-11-6 13z')}
        ${indicator('boots','M-9-8v10a9 9 0 0 0 18 0v-10h-5v10a4 4 0 0 1-8 0v-10zM-9-3h5M4-3h5')}
        ${indicator('jets','M-5-8H5L8 1H-8ZM-4 4v5M0 4v8M4 4v5')}
      </div>
      <div class="visor-line"><b id="hud-speed"></b> m/s <span class="visor-height">Alt <b id="hud-altitude"></b> m</span></div>
      <div class="visor-gauge"><i id="hud-tank"></i></div>
      <div class="visor-line"><span id="hud-boots"></span><span id="hud-jets"></span><span id="hud-fuel"></span></div>
      <div id="hud-posture"></div>
    </div>
    <div class="visor-instrument visor-loadout">
      <div class="visor-bank">
        ${indicator('wrist','M-8 7v-11l2-3 2 3V7ZM-2 7V-8l2-3 2 3V7ZM4 7V-4l2-3 2 3V7ZM-8 10H8')}
        ${indicator('rifle','M-11 3V-3H-6L-4-5H6V0H0L1 5H-3L-4 1H-7ZM6-3H12')}
        ${indicator('missile','M-4 6V-4L0-11L4-4V6ZM-4 0L-8 6V9L-4 7M4 0L8 6V9L4 7M0 8V12')}
      </div>
      <div class="visor-line">
        <div class="visor-weapon"><span id="hud-weapon"></span><div id="hud-spares" role="status"></div></div>
        <b id="hud-ammo"></b> / <span id="hud-capacity"></span>
      </div>
      <div class="visor-gauge"><i id="hud-feed"></i></div>
      <div id="hud-reload"><span id="hud-stage" role="status"></span><span id="hud-countdown" aria-hidden="true"></span></div>
    </div>
    <div class="visor-pitch" aria-hidden="true"><i id="hud-scale"></i><span id="hud-angle"></span></div>
    <div class="visor-contacts" aria-hidden="true"></div>
    <div id="hud-track" hidden>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d="M23 3H3V23M77 3H97V23M97 77V97H77M3 77V97H23"/>
        <circle r="46" cx="50" cy="50" pathLength="1" stroke-dasharray="1" transform="rotate(-90 50 50)"/>
      </svg>
    </div>
    <div id="hud-lock" role="status" hidden></div>
    <svg id="hud-reticle" class="visor-reticle" viewBox="-36 -36 72 72" aria-hidden="true">
      <path d="M-31 0h19 M31 0h-19 M0 12v13"/>
      <circle r="1.85" fill="currentColor"/>
      <path class="visor-arc" d="M-12 -13a18 18 0 0 0 -4 21 M12 -13a18 18 0 0 1 4 21"/>
      <path id="hud-hit" d="M-20-20l12 12M20-20l-12 12M20 20l-12-12M-20 20l12-12"/>
    </svg>`;
  host.append(hud);
  const plot = plotContacts(hud.querySelector('.visor-contacts'));
  const readout = {};
  for (const node of hud.querySelectorAll('[id]')) readout[node.id.slice(4)] = node;

  return {
    update({weapon,armor,health,ammo,capacity,rifleSpares,reloading,reloadRequested=false,reloadProgress=0,reloadStage='',kills,speed,altitude=0,
      fuel,boost,boots,aim,lowReady=false,aimX=0,aimY=0,hit,seeker,targets,time,pitch,yaw=-Math.PI/2,crouch,lean,sprint,slide}) {
      hud.classList.toggle('low-ready',lowReady);
      const mode = aim ? 'visor' : 'chase';
      if (hud.dataset.view !== mode) hud.dataset.view = mode;
      if (hud.dataset.armament !== weapon) hud.dataset.armament = weapon;
      text(readout.weapon,weapons[weapon]);
      const level = Math.ceil(armor ?? health ?? fuel);
      const system = armor!=null ? 'Armor' : health!=null ? 'Health' : 'Fuel';
      text(readout.owner,armor!=null ? 'Suit ' : health!=null ? 'Marine ' : '');
      text(readout.system,system+'  '+level+'%');
      readout.level.style.width = level+'%';
      hud.classList.toggle('caution',level<=25);
      hud.classList.toggle('suit-damaged',armor!=null && level<=25);
      const rifle = weapon === 'rifle';
      text(readout.spares,rifle ? rifleSpares + (rifleSpares === 1 ? ' spare mag' : ' spare mags') : '');
      text(readout.ammo,two(ammo));
      text(readout.capacity,two(capacity));
      hud.classList.toggle('reloading',reloading > 0);
      readout.feed.style.width = 100*(reloading > 0 ? reloadProgress : ammo/capacity) + '%';
      const stage = reloadStage ? ' · ' + reloadStage : '';
      let message = '';
      if (reloading > 0) message = 'Reload' + stage;
      else if (rifle && !rifleSpares) {
        message = reloadRequested ? 'No spares · Reset' : ammo ? 'Last magazine' : 'Switch or Reset';
      } else if (reloadRequested && ammo===capacity) message = 'Magazine full';
      text(readout.stage,message);
      text(readout.countdown,reloading > 0 ? ' ' + (Math.ceil(reloading*10)/10).toFixed(1) + ' s' : '');
      text(readout.kills,two(kills));
      text(readout.time,two(Math.floor(time/60))+':'+two(Math.floor(time%60)));
      text(readout.speed,speed.toFixed(1));
      text(readout.altitude,altitude.toFixed(1));
      text(readout.boots,boots ? 'Mag boots' : 'Boots off');
      text(readout.jets,boost ? 'Boost' : 'Fuel');
      text(readout.fuel,Math.ceil(fuel)+'%');
      text(readout.posture,posture(crouch,lean,sprint,slide));
      readout.tank.style.width = fuel+'%';
      readout.propellant.style.height = fuel+'%';
      hud.classList.toggle('walking',speed > .05);
      hud.classList.toggle('magnetic',boots);
      hud.classList.toggle('boosting',boost);
      hud.classList.toggle('reserve',fuel < 15);
      hud.classList.toggle('low',ammo <= capacity*.2);
      readout.hit.style.opacity = hit;
      const bearing = headingDegrees(yaw);
      text(readout.heading,bearing.text);
      readout.bearing.setAttribute('stroke-dashoffset',bearing.ticks);
      const degrees = pitch*180/Math.PI;
      text(readout.angle,Math.round(degrees)+'°');
      readout.scale.style.transform = 'translateY('+(degrees%10)*4+'px)';
      const sightX = (1+aimX)/2, sightY = (1-aimY)/2;
      readout.reticle.style.left = sightX*100 + '%';
      readout.reticle.style.top = sightY*100 + '%';
      plot(targets,sightX,sightY);
      const seeking = weapon==='missile';
      readout.lock.hidden = !seeking;
      const contact = seeking && targets.find(t => t.id===seeker.target?.id);
      readout.track.hidden = !contact;
      if (seeking) {
        // A locked drone can leave a narrow viewport before it leaves the
        // seeker's cone. Only the brackets depend on the projected contact.
        const complete = !!seeker.target && seeker.progress===1;
        const cue = !seeker.enabled ? 'Manual' : !seeker.target ? 'Seeking'
          : (complete ? 'Locked ' : 'Tracking ') + two(seeker.target.id+1) + (contact ? '' : ' · Off screen');
        text(readout.lock,cue);
        readout.lock.classList.toggle('ready',complete);
        if (contact) {
          const box = readout.track;
          box.style.left = contact.x*100+'%';
          box.style.top = contact.y*100+'%';
          box.style.width = Math.max(36,contact.radius*innerHeight*2.5) + 15*(1-seeker.progress)+'px';
          box.classList.toggle('ready',complete);
          box.querySelector('circle').style.strokeDashoffset = 1-seeker.progress;
        }
      }
    },
    dispose() { hud.remove(); },
  };
}
