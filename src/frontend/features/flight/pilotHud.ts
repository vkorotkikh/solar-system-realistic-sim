import type { PerspectiveCamera, Vector3 } from 'three';
import type { MarsFlight } from './marsFlight';
import { createPilotHolo } from './pilotHolo';
import { pilotTelemetry, speedLabel } from './pilotTelemetry';
import { pilotReference } from './pilotAssist';
import { createCourseScope } from './courseScope';
import type { CourseForecast } from './courseTypes';
import { courseWarning } from './courseMonitor';
import { lensPath } from './courseLens';
import { pilotDirections, projectPilotCue } from './pilotProjection';
import markup from './pilotHud.svg?raw';
import './pilotHud.css';

function attr(node: Element, key: string, value: string) {
  if (node.getAttribute(key) !== value) node.setAttribute(key, value);
}
function place(node: Element, x: number, y: number, scale = 1) {
  attr(node, 'transform', `translate(${x} ${y}) scale(${scale})`);
}
function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value;
}
function show(node: Element, visible: boolean) {
  attr(node, 'display', visible ? 'inline' : 'none');
}
function signedG(value: number, precision = 2) {
  const magnitude = Math.abs(value).toFixed(precision);
  if (Number(magnitude) === 0) return '0.00 g';
  return (value < 0 ? '-' : '+') + magnitude + ' g';
}

export function createPilotHud(
  canvas: HTMLCanvasElement, camera: PerspectiveCamera, look: { readonly yaw: number; readonly pitch: number },
) {
  const shell = canvas.parentElement!;
  const toolbar = shell.querySelector<HTMLElement>('.viewport-toolbar')!;
  canvas.insertAdjacentHTML('afterend', markup);
  const hud = shell.querySelector<SVGSVGElement>('#pilot-hud')!;
  const parts = new Map(Array.from(hud.querySelectorAll<SVGElement>('[id]'), node => [node.id, node]));
  const part = (id: string) => parts.get(id)!;
  let axial = 0, limit = '';
  const motionDescription = document.getElementById('pilot-motion-description')!;
  let active = false;
  const instruments = shell.querySelector<HTMLElement>('#pilot-instruments')!;
  const scopeHost = instruments.querySelector<HTMLElement>('#pilot-scope')!;
  const advisory = instruments.querySelector<HTMLElement>('#pilot-advisory')!;
  const risk = instruments.querySelector<HTMLElement>('#pilot-risk')!;
  const action = instruments.querySelector<HTMLElement>('#pilot-action')!;
  const announcement = instruments.querySelector<HTMLElement>('#pilot-announcement')!;
  const projected = document.querySelector<HTMLInputElement>('#flight-course')!;
  const flightRate = document.querySelector<HTMLSelectElement>('#flight-rate')!;
  const scope = createCourseScope(scopeHost);
  const shortcuts = instruments.querySelector<HTMLElement>('#pilot-shortcuts')!;
  const power = instruments.querySelector<HTMLElement>('#pilot-power')!;
  const actual = power.querySelector<HTMLElement>('#pilot-g')!;
  const demand = power.querySelector<HTMLElement>('#pilot-demand')!;
  const gauge = power.querySelector<HTMLElement>('#pilot-g-bar')!;
  const hull = instruments.querySelector<HTMLElement>('#pilot-holo')!;
  const holo = createPilotHolo(hull);
  let description: string | null = null;

  function hide() {
    hud.style.display = 'none';
    instruments.hidden = true;
    write(announcement, '');
  }

  function setActive(next: boolean) {
    if (active === next) return;
    active = next;
    shell.toggleAttribute('data-pilot', active);
    if (active) {
      description = canvas.getAttribute('aria-describedby');
      canvas.setAttribute('aria-describedby', 'pilot-keys');
    } else {
      hide();
      if (canvas.getAttribute('aria-describedby') === 'pilot-keys') {
        if (description) canvas.setAttribute('aria-describedby', description);
        else canvas.removeAttribute('aria-describedby');
      }
    }
  }

  function bearing(bow: Vector3) {
    const horizontal = Math.hypot(bow.x, bow.y);
    const toDegrees = 180 / Math.PI;
    const lon = horizontal > 1e-6 ? String((Math.round(Math.atan2(bow.y, bow.x) * toDegrees) + 360) % 360).padStart(3, '0') + '°' : '—';
    const lat = Math.round(Math.atan2(bow.z, horizontal) * toDegrees);
    write(part('pilot-bearing'), 'λ ' + lon + '   /   β ' + (lat > 0 ? '+' : '') + lat + '°');
  }

  function render(f: MarsFlight, mars: Vector3, paused: boolean, report: CourseForecast | null, defence = 1) {
    // On short screens the canvas is a scrolling row. Use its CSS box, never
    // the backing buffer or the center of the whole viewport.
    const { offsetLeft: x, offsetTop: y, clientWidth: w, clientHeight: h } = canvas;
    const top = Math.max(0, toolbar.offsetTop + toolbar.offsetHeight - y);
    const cx = w / 2, cy = h / 2;
    if (!w || !h || cy <= top || cy >= h) {
      hide();
      return;
    }
    const style = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    attr(hud, 'style', style);
    instruments.hidden = !!f.impact;
    attr(instruments, 'style', style);
    // Leave the full lower edge to navigation, including a wrapped second row.
    // offsetTop ignores the translations a pilot can save for either group.
    const controlsTop = shortcuts.offsetTop ? shortcuts.offsetTop - 8 : h - 60;
    const stacked = w >= 910 && controlsTop - cy >= 210;
    const landscape = w >= 680 && h < 458;
    power.toggleAttribute('data-compact', !stacked);
    power.toggleAttribute('data-landscape', landscape);
    power.style.bottom = (h - controlsTop) + 'px';
    const bottom = stacked || landscape ? controlsTop : controlsTop - power.offsetHeight - 8;
    write(demand, signedG(f.demand));
    const capacity = axial < 0 ? f.brakeMaxG : f.vehicle.maxGravityG;
    gauge.style.width = (100 * Math.abs(axial) / capacity).toFixed(2) + '%';
    const room = Math.min(cy - top, bottom - cy);
    const full = w >= 650 && room >= 185;
    const wide = w >= 740 && room >= 220;
    const small = w < 420 || room < 115;
    const age = report ? f.elapsed - report.elapsed : 0;
    const note = report && courseWarning(report, age);
    const reference = pilotReference(f, report);
    const nav = pilotTelemetry(f, reference);
    const name = reference.name;
    const distanceTitle = nav.local ? 'ALTITUDE' : 'RANGE';
    const label = nav.frame + ' · ' + distanceTitle + ' ' + nav.distance.amount + ' ' + nav.distance.unit;
    const motion = nav.speed.amount + ' ' + nav.speed.unit;
    const spoken = label + ', ' + nav.trend + ' ' + nav.rate + ', across ' + nav.crossing
      + ', speed ' + motion + ', drift from bow ' + nav.drift + ', lateral ' + nav.lateral
      + ', momentum ' + nav.momentum + (nav.manualTurn ? ', turn to aim ' + nav.manualTurn : '');
    write(motionDescription, spoken);
    attr(hud, 'data-regime', nav.local ? 'local' : 'transit');
    const sideScope = w >= 680 && cy - top >= 164;
    const compactScope = !sideScope && cy - top >= 130 && w >= 286;
    const compass = !note && w >= 880 && cy - top >= 175;
    const showScope = !f.impact && (sideScope || compactScope);
    // Short phones can fit the warning between the hologram and the sight
    // when the throttle and navigation occupy most of the lower half.
    const highWarning = note && w < 560 && bottom - cy < 100;
    const holoRoom = cy - top - (highWarning ? 140 : 46);
    const holoWidth = Math.round(Math.min(258, w * .34, Math.max(86, holoRoom * 1.36)));
    const holoHeight = Math.round(holoWidth * 174 / 258);
    scopeHost.hidden = !showScope;
    if (showScope) {
      const width = Math.min(302, Math.floor((w - holoWidth) / 2 - (sideScope ? 42 : 12)), Math.floor((cy - top - 40) * 1.6));
      scopeHost.style.width = width + 'px';
      scopeHost.style.left = (sideScope ? Math.max(16, w * .026) : 6) + 'px';
      scopeHost.style.top = (top + 10) + 'px';
      scope.render(f, report);
    }
    hull.style.width = holoWidth + 'px';
    hull.style.top = (top + 8) + 'px';
    if (!f.impact) holo.render(f, camera, reference, defence);
    advisory.hidden = !note;
    const sideWarning = w >= 910 || (w >= 560 && h < 458);
    if (note && report) {
      advisory.style.top = sideWarning ? (top + 16) + 'px' : 'auto';
      advisory.style.bottom = sideWarning ? 'auto' : (highWarning ? cy + 38 : h - bottom) + 'px';
      advisory.style.left = sideWarning ? 'auto' : '50%';
      advisory.style.right = sideWarning ? '2.6%' : 'auto';
      advisory.style.maxWidth = sideWarning ? Math.floor((w - holoWidth) / 2 - w * .04) + 'px' : '94%';
      advisory.style.transform = sideWarning ? 'none' : 'translateX(-50%)';
      attr(advisory, 'data-risk', report.hazard?.kind ?? 'proximity');
      action.toggleAttribute('data-alternative', !!report.alternative);
      write(risk, note.title);
      write(action, note.action);
      advisory.toggleAttribute('data-route', !!report.alternative);
    }
    const highWarp = !paused && Number(flightRate.value) >= 600;
    write(announcement, note?.announcement ?? (!report ? 'Course unavailable' : highWarp ? 'High warp. Alerts may be late.' : ''));
    const cramped = cy - top < 142 && !showScope;
    const statusY = cramped ? top + 22 : Math.min(cy - 34, top + holoHeight + 24);
    if (cramped) attr(part('pilot-status'), 'text-anchor', 'start');
    else attr(part('pilot-status'), 'text-anchor', 'middle');
    const looking = Math.abs(look.yaw) + Math.abs(look.pitch) > 1e-6;
    hud.toggleAttribute('data-free-look', looking);
    place(part('pilot-gaze'), cx, cy);
    show(part('pilot-gaze'), looking);
    const lookLabel = part('pilot-look-label');
    if (looking) {
      const degrees = (r: number) => Math.round(Math.abs(r * 180 / Math.PI));
      const yaw = degrees(look.yaw), pitch = degrees(look.pitch);
      const horizontal = yaw === 180 ? 'AFT 180°' : yaw ? (look.yaw < 0 ? 'L ' : 'R ') + yaw + '°' : '';
      const vertical = pitch ? (look.pitch < 0 ? 'DN ' : 'UP ') + pitch + '°' : '';
      const direction = [horizontal, vertical].filter(Boolean).join('  ·  ') || 'FWD';
      write(lookLabel, 'LOOK  ' + direction + (w >= 510 ? '  /  F CENTER' : ''));
    }
    show(lookLabel, looking);
    const scale = Math.min(1, Math.max(.44, h / 475), w / 580);
    const readoutScale = Math.min(1, w / 954, Math.max(.76, (cy - top - 88) / 122));
    const left = Math.max(16, w * .026) + 107 * readoutScale;
    const pad = full ? left + 107 * readoutScale + 23 : 25;
    const bounds = { width: w, height: h, left: 25, right: w - pad,
      top: cramped ? cy - 15 : Math.min(statusY + 25, cy - 20), bottom: Math.max(cy + 14, bottom - (room >= 132 ? 92 : 22)) };

    const course = part('pilot-course');
    const draw = !!report && projected.checked;
    show(course, draw);
    if (draw) {
      const track = lensPath(report.path, f.position, report.reference.velocity, age, camera, bounds);
      course.toggleAttribute('data-risk', !!report.hazard);
      attr(part('pilot-track'), 'd', track.line);
      const visible = track.line.includes('L');
      const state = report.alternative ? 'DASHED GREEN · ESCAPE ROUTE'
        : visible ? 'PREDICTED TRACK' : 'TRACK OFF SCREEN · SEE 3D';
      write(part('pilot-path-state'), state);
      attr(part('pilot-path-state'), 'color', report.alternative ? '#a2ff92' : report.hazard ? '#ff927a' : '#80eaff');
      const alt = report.alternative && lensPath(report.alternative.path, f.position, report.reference.velocity, age, camera, bounds);
      attr(part('pilot-bypass'), 'd', alt?.line ?? '');
      attr(part('pilot-bypass-gates'), 'd', alt?.gates ?? '');
    }

    const pathLabel = draw && room >= 162 && !(note && !sideWarning) && w >= 320;
    show(part('pilot-path-state'), pathLabel);
    place(part('pilot-path-state'), cx, bottom - 98, w < 500 ? .9 : 1);
    const compact = !full && !highWarning && w >= 285 && cy - statusY >= 146;
    show(part('pilot-telemetry'), full || compact);
    show(part('pilot-detail'), full);
    show(part('pilot-compact'), compact);
    attr(part('pilot-telemetry'), 'aria-label', nav.local ? 'Relative velocity and altitude' : 'Relative velocity and range');
    show(part('pilot-longitude'), compass);
    if (compass) {
      place(part('pilot-longitude'), w - left, top + 46);
      bearing(f.bow);
    }
    show(part('pilot-info'), room >= 132 && w >= 300 && !(note && !sideWarning) && !cramped);
    if (full) {
      place(part('pilot-telemetry'), w - left, cy, readoutScale);
      write(part('pilot-speed-title'), 'VEL  /  ' + nav.frame);
      write(part('pilot-speed'), nav.speed.amount);
      write(part('pilot-speed-unit'), nav.speed.unit);
      write(part('pilot-drift'), nav.drift);
      write(part('pilot-lateral'), nav.lateral);
      write(part('pilot-distance-title'), distanceTitle);
      write(part('pilot-altitude'), nav.distance.amount);
      write(part('pilot-alt-unit'), nav.distance.unit);
      write(part('pilot-trend'), nav.trend);
      write(part('pilot-rate'), nav.rate);
      write(part('pilot-across'), nav.crossing);
    } else if (compact) {
      place(part('pilot-telemetry'), cx, statusY + 40, Math.min(w / 370, 1));
      write(part('pilot-compact-primary'), nav.frame + '  /  ' + motion + '  ·  DRIFT ' + nav.drift);
      write(part('pilot-compact-secondary'), distanceTitle + ' ' + nav.distance.amount + ' ' + nav.distance.unit
        + '  ·  ' + nav.trend + ' ' + nav.rate);
    }
    const baseline = bottom - 49;
    const mode = f.route ? (f.elapsed < f.route.start ? 'AVOID  /  BURN IN ' + Math.ceil(f.route.start - f.elapsed) + ' S'
      : 'AVOID  /  CUTOFF IN ' + Math.ceil(f.route.end - f.elapsed) + ' S') : f.pilot?.active ? f.pilot.phase.toUpperCase()
      : f.brakesSelected ? 'SHOULDER BRAKES'
      : f.heading === 'retrograde' && f.turnRemaining > .03 ? 'TURNING RETROGRADE' : f.heading.toUpperCase();
    place(part('pilot-legend'), cx, baseline);
    write(part('pilot-mode'), mode);
    write(part('pilot-reference'), (nav.local ? 'LOCAL' : 'TRANSIT') + '  /  ' + nav.frame
      + (w > 540 ? '    ·    Δv RESERVE ' + speedLabel(f.remainingDv) : ''));
    show(part('pilot-tank'), wide);
    if (wide) {
      const fuel = f.propellant / f.vehicle.propellantKg;
      place(part('pilot-tank'), w - left, baseline);
      write(part('pilot-fuel'), fuel > 0 && fuel < .01 ? '<1%' : Math.round(100 * fuel) + '%');
      attr(part('pilot-fuel-bar'), 'd', 'M-55 24h' + (110 * fuel));
    }

    const directions = pilotDirections(f, camera, mars, reference);
    // Show the opposite of actual travel while braking. Only display this
    // symbol in the field of view, never as a competing edge command.
    const retro = directions.velocity && projectPilotCue(directions.velocity.clone().negate(), camera, bounds);
    show(part('pilot-retro'), retro?.kind === 'visible');
    if (retro?.kind === 'visible') place(part('pilot-retro'), retro.x, retro.y, scale);
    const bow = projectPilotCue(f.bow, camera, bounds);
    const vel = directions.velocity && projectPilotCue(directions.velocity, camera, bounds);
    let link = '';
    if (vel && bow?.kind === 'visible' && vel.kind !== 'aft' && vel.degrees < 90) {
      const dx = vel.x - bow.x, dy = vel.y - bow.y, length = Math.hypot(dx, dy);
      if (length > 74 * scale) {
        const a = 40 * scale / length, b = 1 - 22 * scale / length;
        link = 'M' + (bow.x + dx * a) + ' ' + (bow.y + dy * a) + 'L' + (bow.x + dx * b) + ' ' + (bow.y + dy * b);
      }
    }
    attr(part('pilot-vector-link'), 'd', link);
    const aft: string[] = [];
    const placed: {x: number; y: number}[] = [];
    function cue(id: string, label: string, direction: Vector3 | null) {
      const group = part(id);
      const point = direction && projectPilotCue(direction, camera, bounds);
      if (point?.kind === 'aft') aft.push(label);
      if (!point || point.kind === 'aft') return show(group, false);
      const edge = point.kind === 'edge';
      const arrow = group.querySelector('use')!;
      const caption = group.querySelector('text')!;
      const neighbors = placed.filter(p => Math.hypot(point.x - p.x, point.y - p.y) < 38).length;
      const crowded = neighbors > 0;
      show(group, true);
      place(group, point.x, point.y);
      const symbol = group.querySelector('path')!;
      show(symbol, !edge);
      show(arrow, edge);
      attr(symbol, 'transform', `scale(${scale})`);
      attr(arrow, 'transform', `rotate(${point.angle * 180 / Math.PI}) scale(${scale})`);
      const side = point.x > cx ? -1 : 1;
      const rear = Math.round(point.degrees) > 90;
      const shortEdge = edge && w < 380 && room < 55;
      const title = label + (rear ? (looking ? ' BEHIND' : ' AFT') : '')
        + ((small && !edge) || shortEdge ? '' : '  ' + Math.round(point.degrees) + '°');
      write(caption, edge || id === 'pilot-body' ? title : id === 'pilot-goal' ? 'GOAL' : '');
      // Reserve the gaze and flight sight while arranging nearby labels.
      const nearBow = Math.abs(point.x - cx) < 54 * scale + title.length * 9 + 28
        && Math.abs(point.y - cy) < 29 * scale + 10;
      // On phones keep stacked edge captions in their own rows. A long name
      // otherwise jumps to the center row and masks its neighboring cue.
      if (nearBow && !(small && edge)) {
        attr(caption, 'text-anchor', 'middle');
        // Keep long off-axis labels clear of both the telemetry and the look angle.
        const margin = title.length * 4.8;
        const labelX = Math.max(margin, Math.min(w - margin - (full ? pad - 14 : 0), point.x));
        const below = crowded || cramped;
        const offset = (33 * scale + 9) * (below ? 1 : -1) + (below && looking && !cramped ? 20 : 0);
        place(caption, labelX - point.x, cy - point.y + offset);
      } else {
        attr(caption, 'text-anchor', side < 0 ? 'end' : 'start');
        // In a braking turn the future track can cross the velocity
        // arrow horizontally. Leave a clear row for the projected gates.
        const onTrack = draw && edge && Math.abs(point.y - cy) < 38 && !cramped;
        const row = neighbors === 0 ? (onTrack ? -20 : 5)
          : neighbors === 1 ? (w < 380 && edge && !shortEdge ? 46 : 28) : neighbors === 2 ? (onTrack ? -41 : -18) : 48;
        // At a steep viewing angle, leave the status and course legend clear.
        const labelY = looking && edge && room >= 180
          ? Math.max(statusY + 40, Math.min(bottom - 124, point.y)) : point.y;
        place(caption, side * 24, row + labelY - point.y);
      }
      placed.push(point);
    }
    cue('pilot-bow', 'BOW', f.impact ? null : f.bow);
    cue('pilot-body', name.toUpperCase(), directions.body);
    cue('pilot-velocity', 'VEL', directions.velocity);
    const goal = f.pilot?.active && f.pilot.goal;
    cue('pilot-aim', goal || f.route ? 'BURN' : 'AIM', nav.steering ? directions.aim : null);
    cue('pilot-goal', 'GOAL', goal && goal.lengthSq() ? goal : null);
    cue('pilot-divert', 'AVOID', draw ? report.alternative?.direction ?? null : null);
    const roll = f.rollRemaining * 180 / Math.PI;
    const rollLabel = !f.impact && Math.abs(roll) >= .05
      ? 'ROLL ' + (roll > 0 ? 'R ' : 'L ') + Math.abs(roll).toFixed(1) + '°' : '';
    const turnLabel = nav.manualTurn ? nav.manualTurn + ' TO AIM' : '';
    const clearance = pathLabel ? 118 : room >= 132 ? 84 : 14;
    const steeringY = Math.min(cy + 82, bottom - clearance);
    const steeringLabel = part('pilot-roll');
    attr(steeringLabel, 'text-anchor', landscape ? 'start' : 'middle');
    place(steeringLabel, cx, steeringY);
    write(steeringLabel, [turnLabel, rollLabel].filter(Boolean).join('  ·  '));
    if (looking) {
      // Keep projected bearings fixed. Only the caption may move around the sight.
      const nearLabel = (x: number, y: number) => Math.abs(x - cx) < (w < 510 ? 90 : 150)
        && Math.abs(y - (cy + 40)) < 24;
      const occupied = placed.some(p => nearLabel(p.x, p.y))
        || ((turnLabel || rollLabel) && nearLabel(cx, steeringY))
        || (retro?.kind === 'visible' && nearLabel(retro.x, retro.y));
      const offset = cramped ? 26 : occupied && cy - statusY >= 70 ? -33 : 44;
      place(lookLabel, cx, cy + offset, small ? .86 : 1);
    }
    const warning = !f.propellant ? 'TANKS EMPTY' : f.driveLocked ? 'DRIVE LOCKED' : limit.toUpperCase();
    const speedNote = highWarp ? 'HIGH WARP · ALERTS MAY BE LATE' : '';
    const status = [paused ? 'PAUSED' : '', warning, aft.length ? aft.join(' + ') + (looking ? ' BEHIND VIEW' : ' AFT') : '',
      !report ? 'COURSE UNAVAILABLE' : !note ? speedNote : ''].filter(Boolean);
    place(part('pilot-status'), cramped ? 16 : cx, statusY);
    const statusText = f.impact ? 'IMPACT · ' + f.impact.toUpperCase() : status.join('  ·  ');
    write(part('pilot-status'), statusText);
    if (statusText.length * 10 > w - 28) {
      attr(part('pilot-status'), 'textLength', String(Math.max(10, w - 28)));
      attr(part('pilot-status'), 'lengthAdjust', 'spacingAndGlyphs');
    } else part('pilot-status').removeAttribute('textLength');
  }

  return {
    setActive, render,
    engine(g: number, precision: number, restriction: string) {
      axial = g;
      write(actual, signedG(g, precision));
      limit = restriction;
    },
    dispose() { setActive(false); scope.dispose(); holo.dispose(); hud.remove(); },
  };
}
