import { DAY_MILLISECONDS } from '../../../constants';
import { FIELD_COLORS, FIELD_RAMP, SHELL_HEIGHT_KM, fieldOpacity, type FieldRange } from '../geomagnetism/fieldShell';
import { LINE_COLORS } from '../geomagnetism/fieldLineLayer';
import { magnetopauseNose } from '../geomagnetism/magnetopause';
import type { Ts05Drivers } from '../geomagnetism/tsyganenko05';
import { STORMS, kpLabel, stormLevel } from './storms';
import type { SpaceWeatherSample, SpaceWeatherTimeline } from './timeline';
import './spaceWeather.css';

const THREE_HOURS_MS = DAY_MILLISECONDS / 8;
const CHART_DAYS = 8;
const CHART_BARS = CHART_DAYS * 8;
const CHART_HEIGHT = 72;
const barTop = (kp: number) => CHART_HEIGHT * (1 - kp / 9);

/** Kp from three days before this UTC day to four days after it. Hours without a measurement are undefined. */
export function kpWindow(timeline: Pick<SpaceWeatherTimeline, 'kpAt'>, unixMs: number) {
  const startMs = (Math.floor(unixMs / DAY_MILLISECONDS) - 3) * DAY_MILLISECONDS;
  return {
    startMs,
    now: Math.floor((unixMs - startMs) / THREE_HOURS_MS),
    bars: Array.from({ length: CHART_BARS }, (_, i) => timeline.kpAt(startMs + i * THREE_HOURS_MS)),
  };
}

export function describePlace({ latitudeDeg, longitudeDeg }: { latitudeDeg: number; longitudeDeg: number }): string {
  const place = (degrees: number, positive: string, negative: string) =>
    `${Math.abs(Math.round(degrees))}° ${degrees < 0 ? negative : positive}`;
  return `${place(latitudeDeg, 'N', 'S')}, ${place(longitudeDeg, 'E', 'W')}`;
}

const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDay = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const thousands = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });

export interface SpaceWeatherPanelActions {
  onStorm(unixMs: number): void;
  onShell(shown: boolean): void;
  onLines(shown: boolean): void;
}

export function mountSpaceWeatherPanel(container: HTMLElement, actions: SpaceWeatherPanelActions, hasShell: boolean) {
  const doc = container.ownerDocument;
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }
  function shape(tag: string, attributes: Record<string, string | number>) {
    const node = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }

  const status = element('p');
  status.setAttribute('role', 'status');
  const heading = element('p', 'space-weather__now');
  const interval = element('p');
  const facts = element('dl');
  function fact(label: string) {
    const value = element('dd');
    facts.append(element('div', '', element('dt', '', label), value));
    return value;
  }
  const values = {
    ap3h: fact('Storm strength, ap'), ap: fact('Daily mean, Ap'),
    f107: fact('Solar radio flux, day before'), f107A: fact('81-day mean flux'),
  };

  const chart = shape('svg', { viewBox: `0 -2 ${CHART_BARS} ${CHART_HEIGHT + 4}`, preserveAspectRatio: 'none', role: 'img' });
  chart.setAttribute('class', 'space-weather__chart');
  const marker = shape('rect', { y: -2, width: 1, height: CHART_HEIGHT + 4, class: 'space-weather__marker' });
  const threshold = shape('line', { x1: 0, x2: CHART_BARS, y1: barTop(14 / 3), y2: barTop(14 / 3), class: 'space-weather__threshold' });
  const bars = Array.from({ length: CHART_BARS }, (_, x) => shape('rect', { x: x + 0.1, width: 0.8 }));
  chart.append(marker, ...bars, threshold);
  const ticks = element('div', 'space-weather__ticks');
  ticks.setAttribute('aria-hidden', 'true');
  const tickLabels = Array.from({ length: CHART_DAYS / 2 }, () => element('span'));
  ticks.append(...tickLabels);
  const figure = element('figure', '', chart, ticks,
    element('figcaption', '', 'Kp every three hours, 0 to 9. Bars above the dashed line are storms.'));

  const storms = element('select');
  storms.id = 'space-weather-storm';
  storms.append(...STORMS.map(({ name, peakUtc }) => {
    const option = element('option', '', name);
    option.value = peakUtc;
    return option;
  }));
  const label = element('label', '', 'Storms on record');
  label.htmlFor = storms.id;
  const go = element('button', 'button button--secondary', 'Go to this storm');
  go.id = 'space-weather-go';
  go.type = 'button';
  // The middle of the interval, clear of rounding at its edge.
  go.addEventListener('click', () => actions.onStorm(Date.parse(storms.value) + THREE_HOURS_MS / 2));
  const record = element('div', 'space-weather__record', heading, interval, figure, facts,
    element('div', 'field-stack', label, storms, go));
  const coverage = element('p');

  function toggle(id: string, title: string, note: string, changed: (shown: boolean) => void) {
    const input = element('input');
    input.id = id;
    input.type = 'checkbox';
    input.addEventListener('change', () => changed(input.checked));
    const track = element('span', 'switch-track', element('span'));
    track.setAttribute('aria-hidden', 'true');
    return { input, control: element('label', 'switch-control', input, track, element('span', 'switch-copy', title, element('small', 'switch-note', note))) };
  }
  const { input: shell, control: shellControl } = toggle('toggle-field-shell', 'Field strength around Earth',
    `The IGRF-14 field ${SHELL_HEIGHT_KM} km up, where low satellites fly. Lines are ${thousands.format(FIELD_RAMP.contour)} nT apart. Storms are not added to it.`,
    shown => actions.onShell(shown));
  const { input: lines, control: linesControl } = toggle('toggle-field-lines', 'Field lines in the solar wind',
    'The same field with the currents around Earth, squeezed on the day side and stretched into a tail. Zoom out to about 30 Earth radii.',
    shown => { linesLegend.hidden = true; actions.onLines(shown); });
  const key = (name: string, color: readonly number[]) => {
    const swatch = element('span', 'space-weather__swatch');
    swatch.style.background = `rgb(${color.join(', ')})`;
    return element('span', 'space-weather__key', swatch, name);
  };
  const linesText = element('p');
  const linesLegend = element('div', 'space-weather__legend',
    element('div', 'range-context', key('Both ends on Earth', LINE_COLORS.closed), key('Open to space', LINE_COLORS.open)), linesText);
  linesLegend.hidden = true;
  const linesStatus = element('p');
  linesStatus.setAttribute('role', 'status');
  const ramp = element('div', 'space-weather__ramp');
  // The shader's own ramp, sampled at its contours.
  ramp.style.background = `linear-gradient(90deg, ${Array.from({ length: 10 }, (_, i) => {
    const color = FIELD_COLORS.weak.map((value, c) => Math.round(value + (FIELD_COLORS.strong[c] - value) * i / 9));
    return `rgba(${color.join(', ')}, ${fieldOpacity(FIELD_RAMP.weak + i * FIELD_RAMP.contour).toFixed(3)})`;
  }).join(', ')})`;
  const extremes = element('p');
  const legend = element('div', 'space-weather__legend', ramp,
    element('div', 'range-context', element('span', '', `${thousands.format(FIELD_RAMP.weak)} nT, weak`),
      element('span', '', `${thousands.format(FIELD_RAMP.strong)} nT, strong`)),
    extremes);
  legend.hidden = true;
  const fieldStatus = element('p');
  fieldStatus.setAttribute('role', 'status');
  const field = element('div', 'space-weather__field', element('h3', 'eyebrow', 'Earth’s magnetic field'),
    shellControl,
    fieldStatus, legend, linesControl, linesStatus, linesLegend);
  field.hidden = !hasShell;

  container.replaceChildren(element('div', 'space-weather', status, record, coverage, field));
  record.hidden = true;
  status.textContent = 'Loading the storm record…';

  function write(node: Element, text: string) {
    if (node.textContent !== text) node.textContent = text;
  }

  return {
    ready(timeline: SpaceWeatherTimeline) {
      status.className = 'visually-hidden';
      status.textContent = 'Storm record ready.';
      record.hidden = false;
      coverage.textContent = `Measured from ${fullDay.format(timeline.firstDayMs)} to ${fullDay.format(timeline.lastDayMs)}. `
        + 'Kp: GFZ Potsdam, CC BY 4.0. Flux: DRAO Penticton. Both through CelesTrak. Not a forecast.';
    },
    unavailable() { status.textContent = 'The storm record could not be loaded. Close and reopen this section to try again.'; },
    show(sample: SpaceWeatherSample, timeline: SpaceWeatherTimeline, unixMs: number) {
      const measured = sample.source === 'measured';
      const { g, name } = stormLevel(sample.kp);
      heading.dataset.storm = String(measured ? g : 0);
      write(heading, measured ? `Kp ${kpLabel(sample.kp)} · ${name}${g ? ` (G${g})` : ''}` : 'No measurements for this date');
      const start = Math.floor(unixMs / THREE_HOURS_MS) * THREE_HOURS_MS;
      const hour = new Date(start).getUTCHours();
      write(interval, `${fullDay.format(start)}, ${hour} to ${hour + 3} h UTC`
        + (measured ? '' : '. The values are typical for this part of the solar cycle and contain no storms.'));
      write(values.ap3h, sample.ap3h.toFixed(0));
      write(values.ap, sample.ap.toFixed(0));
      write(values.f107, `${sample.f107.toFixed(0)} sfu`);
      write(values.f107A, `${sample.f107A.toFixed(0)} sfu`);
      const view = kpWindow(timeline, unixMs);
      marker.setAttribute('x', String(view.now));
      let peak = -1;
      view.bars.forEach((kp, i) => {
        const top = barTop(kp ?? 0);
        // Leave a hairline at Kp 0, so a measured calm differs from a gap.
        bars[i].setAttribute('y', String(kp === undefined ? CHART_HEIGHT : Math.min(top, CHART_HEIGHT - 1)));
        bars[i].setAttribute('height', String(kp === undefined ? 0 : Math.max(1, CHART_HEIGHT - top)));
        bars[i].setAttribute('class', `space-weather__bar space-weather__bar--${Math.min(3, Math.ceil(stormLevel(kp ?? 0).g / 2))}`);
        if (kp !== undefined && kp > peak) peak = kp;
      });
      tickLabels.forEach((node, i) => write(node, day.format(view.startMs + 2 * i * DAY_MILLISECONDS)));
      const last = view.startMs + (CHART_DAYS - 1) * DAY_MILLISECONDS;
      chart.setAttribute('aria-label', `Kp from ${day.format(view.startMs)} to ${day.format(last)}. `
        + (peak < 0 ? 'No measurements.' : `Highest: ${kpLabel(peak)}.`));
    },
    get shellShown() { return shell.checked; },
    get linesShown() { return lines.checked; },
    linesUnavailable() {
      lines.checked = false;
      linesLegend.hidden = true;
      linesStatus.textContent = 'The field lines could not be drawn. Switch them on again to retry.';
    },
    /** `wind` is the measured solar wind, or undefined where only Kp is known. */
    showLines(wind: Ts05Drivers | undefined, kp: number) {
      linesStatus.textContent = '';
      linesLegend.hidden = false;
      write(linesText, wind
        ? `From the solar wind that NASA’s Wind spacecraft measured: ${wind.pressure.toFixed(0)} nPa of pressure and ${wind.bz.toFixed(0).replace('-', '−')} nT north to south. The sunward edge is ${magnetopauseNose(wind.pressure).toFixed(1)} Earth radii out. TS05 model.`
        : `From Kp alone, so every storm above Kp 6− looks the same. T89 model, level ${kpLabel(Math.min(6, Math.round(kp)))}. May 10 to 12, 2024 uses measured solar wind.`);
    },
    fieldUnavailable() {
      shell.checked = false;
      fieldStatus.textContent = 'The field model could not be loaded. Switch it on again to retry.';
    },
    showField(range: FieldRange | undefined, year: number, covered: boolean) {
      legend.hidden = !range;
      if (!range) return;
      fieldStatus.textContent = '';
      const text = (word: string, at: FieldRange['weakest']) => `${word}: ${thousands.format(at.nT)} nT at ${describePlace(at)}`;
      write(extremes, `${text('Weakest', range.weakest)}. ${text('Strongest', range.strongest)}. `
        + (covered ? `Model year ${year.toFixed(1)}.` : `The model covers 1900 to 2030, so this is ${year.toFixed(0)}.`));
    },
    dispose() { container.replaceChildren(); },
  };
}
