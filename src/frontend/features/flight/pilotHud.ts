import type { PerspectiveCamera, Vector3 } from 'three';
import type { MarsFlight } from './marsFlight';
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
function labels(group: Element, count: number) {
  return Array.from({ length: count }, () =>
    group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'text')));
}

// Move the scale behind a fixed index. Choose a decade that keeps the labels
// compact both in parking orbit and during a multi-AU transfer.
function tape(group: Element, side: number) {
  const marks = group.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  const numbers = labels(group, 6);
  return (value: number) => {
    if (!Number.isFinite(value)) return show(group, false);
    show(group, true);
    const step = 10 ** (Math.floor(Math.log10(Math.max(1, value) * 1.02)) - 1);
    const base = Math.floor(value / step);
    let path = '';
    numbers.forEach((number, i) => {
      const tick = base + i - 2;
      const y = Math.round((value / step - tick) * 52);
      const visible = tick >= 0 && Math.abs(y) <= 124 && Math.abs(y) > 62;
      show(number, visible);
      if (visible) {
        place(number, 26 * side, y + 5);
        write(number, (tick * step).toFixed(step < 1 ? 1 : 0));
      }
      if (tick < 0) return;
      for (let j = 0; j < 4; j++) {
        const at = y - j * 13;
        if (Math.abs(at) > 128 || Math.abs(at) < 25) continue;
        path += `M${side * 67} ${at}h${-side * (j ? 6 : 14)}`;
      }
    });
    attr(marks, 'd', path);
  };
}

export function createPilotHud(canvas: HTMLCanvasElement, strip: HTMLElement, camera: PerspectiveCamera) {
  const shell = canvas.parentElement!;
  const toolbar = shell.querySelector<HTMLElement>('.viewport-toolbar')!;
  canvas.insertAdjacentHTML('afterend', markup);
  const hud = shell.querySelector<SVGSVGElement>('#pilot-hud')!;
  const parts = new Map(Array.from(hud.querySelectorAll<SVGElement>('[id]'), node => [node.id, node]));
  const part = (id: string) => parts.get(id)!;
  const longitude = labels(part('pilot-degrees'), 7);
  const speedTape = tape(part('pilot-speed-ticks'), 1);
  const altitudeTape = tape(part('pilot-alt-ticks'), -1);
  let name = '', speed = 0, altitude = 0, radial = '', drive = '', axial = 0, limit = '';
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

  // Ecliptic J2000 longitude of the actual bow. In a north-up view increasing
  // longitude is to the left. There is no defined longitude at either pole.
  function bearing(bow: Vector3) {
    const valid = Math.hypot(bow.x, bow.y) > 1e-6;
    show(part('pilot-longitude'), valid);
    if (!valid) return;
    const angle = (Math.atan2(bow.y, bow.x) * 180 / Math.PI + 360) % 360;
    const degree = (n: number) => String((n + 360) % 360).padStart(3, '0');
    write(part('pilot-bearing'), degree(Math.round(angle)) + '°');
    let marks = '';
    longitude.forEach((label, i) => {
      const tick = (Math.floor(angle / 10) - 3 + i) * 10;
      const x = Math.round((angle - tick) * 6);
      show(label, Math.abs(x) <= 157);
      place(label, x, 24);
      write(label, degree(tick));
      for (let j = 0; j < 5; j++) {
        const at = x - j * 12;
        if (Math.abs(at) <= 168) marks += `M${at} -2v${j ? 5 : 11}`;
      }
    });
    attr(part('pilot-graduations'), 'd', marks);
  }

  function render(f: MarsFlight, mars: Vector3, paused: boolean, report: CourseForecast | null) {
    // On short screens the canvas is a scrolling row. Use its CSS box, never
    // the backing buffer or the center of the whole viewport.
    const { offsetLeft: x, offsetTop: y, clientWidth: w, clientHeight: h } = canvas;
    const top = Math.max(0, toolbar.offsetTop + toolbar.offsetHeight - y);
    const bottom = Math.min(h, strip.offsetTop - y);
    const cx = w / 2, cy = h / 2;
    if (!w || !h || cy <= top || cy >= bottom) {
      hide();
      return;
    }
    const style = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    attr(hud, 'style', style);
    const room = Math.min(cy - top, bottom - cy);
    const full = w >= 650 && room >= 185;
    const wide = w >= 740 && room >= 220;
    const small = w < 420 || room < 115;
    const age = report ? f.elapsed - report.elapsed : 0;
    const note = report && courseWarning(report, age);
    // The strip keeps the navigation reference. During a local hazard the
    // visor and chart instead share the encountered body and its velocity.
    if (report && report.reference.name !== name) {
      const here = pilotReference(f, report);
      const offset = f.position.clone().sub(here.centre);
      const relative = f.velocity.clone().sub(here.velocity);
      name = here.name;
      altitude = offset.length() - here.radius;
      speed = relative.length();
      radial = (relative.dot(offset.normalize()) / 1000).toFixed(3) + ' km/s';
    }
    const sideScope = w >= 735 && cy - top >= 190;
    const compactScope = !sideScope && cy - top >= 153 && w >= 300;
    const mini = compactScope && cy - top < 185;
    const compass = !note && !compactScope && w >= 330 && cy - top >= 175 && room >= 105;
    const showScope = !f.impact && (sideScope || compactScope);
    instruments.hidden = !!f.impact;
    attr(instruments, 'style', style);
    scopeHost.hidden = !showScope;
    if (showScope) {
      const width = sideScope ? Math.min(248, Math.floor((w - 342) / 2), Math.floor((cy - top - 70) * 248 / 152)) : mini ? 160 : 195;
      const inset = sideScope ? Math.max(16, w * .026) : cx - width / 2;
      attr(scopeHost, 'style', 'width:' + width + 'px;left:' + inset + 'px;top:' + (top + 12) + 'px');
      scope.render(f, report);
    }
    advisory.hidden = !note;
    if (note && report) {
      // In portrait the warning replaces the duplicate radial readout below
      // the bow. Keep the scope, projected escape and flight strip visible.
      const y = compactScope ? bottom - 83 : top + 8;
      const offset = sideScope && w < 1010 ? Math.min(86, (1010 - w) / 3) : 0;
      attr(advisory, 'style', 'top:' + y + 'px;left:' + (cx + offset) + 'px');
      attr(advisory, 'data-risk', report.hazard?.kind ?? 'proximity');
      action.toggleAttribute('data-alternative', !!report.alternative);
      write(risk, note.title);
      write(action, note.action);
      advisory.toggleAttribute('data-route', !!report.alternative);
    }
    const highWarp = !paused && Number(flightRate.value) >= 600;
    write(announcement, note?.announcement ?? (!report ? 'Course unavailable' : highWarp ? 'High warp. Alerts may be late.' : ''));
    const cramped = !!note && cy - top < 148;
    const statusY = cramped ? bottom - 12 : top + (mini ? 123 : compactScope ? 153 : note ? 102 : compass ? (full ? 139 : 110) : 19);
    const scale = Math.min(1, Math.max(.44, h / 475), w / 580);
    const left = Math.max(95, w * .125);
    const pad = full ? left + 94 : 25;
    const bounds = { width: w, height: h, left: pad, right: w - pad,
      top: cramped ? cy - 15 : Math.min(statusY + 25, cy - 20), bottom: bottom - (room >= 132 ? 92 : 22) };

    const reference = pilotReference(f, report);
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

    show(part('pilot-path-state'), draw && room >= 162 && !(compactScope && note) && w >= 320);
    place(part('pilot-path-state'), cx, bottom - 98, w < 500 ? .9 : 1);
    const rim = Math.min(1, w / 760, h / 490);
    show(part('visor-rim'), room > 90);
    place(part('visor-rim'), 0, 0, rim);
    attr(part('visor-tr'), 'transform', `translate(${w / rim} 0) scale(-1 1)`);
    attr(part('visor-bl'), 'transform', `translate(0 ${h / rim}) scale(1 -1)`);
    attr(part('visor-br'), 'transform', `translate(${w / rim} ${h / rim}) scale(-1 -1)`);
    show(part('pilot-tapes'), full);
    if (compass) {
      place(part('pilot-longitude'), cx, top + (full ? 65 : 47), full ? 1 : .82);
      bearing(f.bow);
    } else show(part('pilot-longitude'), false);
    show(part('pilot-info'), room >= 132 && w >= 300 && !(compactScope && note) && !cramped);
    if (full) {
      place(part('pilot-left'), left, cy);
      place(part('pilot-right'), w - left, cy);
      const distance = altitude / 1000;
      const unit = distance >= 1e6 ? 1e6 : distance >= 1e4 ? 1e3 : 1;
      const rate = speed >= 1e6 ? 1e6 : 1000;
      speedTape(speed / rate);
      altitudeTape(distance / unit);
      write(part('pilot-speed'), Number.isFinite(speed) ? (speed / rate).toFixed(3) : '—');
      write(part('pilot-altitude'), Number.isFinite(distance) ? (distance / unit).toFixed(1) : '—');
      write(part('pilot-speed-unit'), rate === 1000 ? 'km/s' : 'Mm/s');
      write(part('pilot-alt-unit'), unit === 1 ? 'km' : unit === 1e3 ? 'Mm' : 'Gm');
    }
    const baseline = bottom - 49;
    const mode = f.pilot?.active ? f.pilot.phase.toUpperCase()
      : f.brakesSelected ? 'SHOULDER BRAKES'
      : f.heading === 'retrograde' && f.turnRemaining > .03 ? 'TURNING RETROGRADE' : f.heading.toUpperCase();
    place(part('pilot-legend'), cx, baseline);
    write(part('pilot-mode'), mode);
    write(part('pilot-reference'), name.toUpperCase() + '  /  RADIAL ' + radial);
    show(part('pilot-power'), wide);
    show(part('pilot-tank'), wide);
    if (wide) {
      const fuel = f.propellant / f.vehicle.propellantKg;
      place(part('pilot-power'), left, baseline);
      place(part('pilot-tank'), w - left, baseline);
      write(part('pilot-g'), drive);
      write(part('pilot-fuel'), fuel > 0 && fuel < .01 ? '<1%' : Math.round(100 * fuel) + '%');
      attr(part('pilot-g-bar'), 'd', 'M-55 24h' + (110 * Math.abs(axial) / (axial < 0 ? f.brakeMaxG : f.vehicle.maxGravityG)));
      attr(part('pilot-fuel-bar'), 'd', 'M-55 24h' + (110 * fuel));
    }

    const directions = pilotDirections(f, camera, mars, reference);
    const aft: string[] = [];
    const placed: {x: number; y: number}[] = [];
    function cue(id: string, label: string, direction: Vector3 | null) {
      const group = part(id);
      const point = direction && projectPilotCue(direction, camera, bounds);
      if (point?.kind === 'aft') aft.push(label);
      if (!point || point.kind === 'aft' || (id === 'pilot-aim' && point.degrees < .1)) return show(group, false);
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
      const title = label + (rear ? ' AFT' : '') + (small && !edge ? '' : '  ' + Math.round(point.degrees) + '°');
      write(caption, edge || id === 'pilot-body' ? title : id === 'pilot-goal' ? 'GOAL' : '');
      // Keep labels off the wings even when a body is almost dead ahead.
      const nearBow = Math.abs(point.x - cx) < 54 * scale + title.length * 9 + 28
        && Math.abs(point.y - cy) < 29 * scale + 10;
      if (nearBow) {
        attr(caption, 'text-anchor', 'middle');
        const margin = title.length * 4.8;
        const labelX = Math.max(margin, Math.min(w - margin, point.x));
        place(caption, labelX - point.x, cy - point.y + (crowded || cramped ? 1 : -1) * (33 * scale + 9));
      } else {
        attr(caption, 'text-anchor', side < 0 ? 'end' : 'start');
        // In a braking turn the future track can cross the velocity
        // arrow horizontally. Leave a clear row for the projected gates.
        const onTrack = draw && edge && Math.abs(point.y - cy) < 38 && !cramped;
        const row = neighbors === 0 ? (onTrack ? -20 : 5)
          : neighbors === 1 ? 28 : neighbors === 2 ? (onTrack ? -41 : -18) : 48;
        place(caption, side * 24, row);
      }
      placed.push(point);
    }
    place(part('pilot-bow'), cx, cy, scale);
    show(part('pilot-bow'), !f.impact);
    cue('pilot-body', name.toUpperCase(), directions.body);
    cue('pilot-velocity', 'VEL', directions.velocity);
    const goal = f.pilot?.active && f.pilot.goal;
    cue('pilot-aim', goal ? 'BURN' : 'AIM', directions.aim);
    cue('pilot-goal', 'GOAL', goal && goal.lengthSq() ? goal : null);
    cue('pilot-divert', 'AVOID', draw ? report.alternative?.direction ?? null : null);
    const roll = f.rollRemaining * 180 / Math.PI;
    place(part('pilot-roll'), cx, cy + Math.min(82, room - (room >= 132 ? 84 : 14)));
    write(part('pilot-roll'), !f.impact && Math.abs(roll) >= .05
      ? 'ROLL ' + (roll > 0 ? 'R ' : 'L ') + Math.abs(roll).toFixed(1) + '°' : '');
    const warning = !f.propellant ? 'TANKS EMPTY' : f.driveLocked ? 'DRIVE LOCKED' : limit.toUpperCase();
    const speedNote = highWarp ? 'HIGH WARP · ALERTS MAY BE LATE' : '';
    const status = [paused ? 'PAUSED' : '', warning, aft.length ? aft.join(' + ') + ' AFT' : '',
      !report ? 'COURSE UNAVAILABLE' : !note ? speedNote : ''].filter(Boolean);
    place(part('pilot-status'), cx, statusY);
    const statusText = f.impact ? 'IMPACT · ' + f.impact.toUpperCase() : status.join('  ·  ');
    write(part('pilot-status'), statusText);
    if (statusText.length * 10 > w - 28) {
      attr(part('pilot-status'), 'textLength', String(Math.max(10, w - 28)));
      attr(part('pilot-status'), 'lengthAdjust', 'spacingAndGlyphs');
    } else part('pilot-status').removeAttribute('textLength');
  }

  return {
    setActive, render,
    navigation(body: string, mps: number, metres: number, rangeRate: string) {
      name = body;
      speed = mps;
      altitude = metres;
      radial = rangeRate;
    },
    engine(g: number, delivered: string, restriction: string) { axial = g; drive = delivered; limit = restriction; },
    dispose() { setActive(false); scope.dispose(); hud.remove(); },
  };
}
