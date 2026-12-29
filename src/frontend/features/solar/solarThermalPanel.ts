import { julianDateToDate } from '../../../constants';
import { PULSE_REPLAY_SECONDS_PER_SEC } from '../../app/timeController';
import type { ThermalEvent } from './solarThermalClient';
import type { ThermalFrame } from './solarThermalStream';
import './solarThermalPanel.css';

interface PanelOptions {
  container: HTMLElement;
  onReplay: (event: ThermalEvent) => void;
}

// The simulation delivers a frame even while paused. Leave unchanged nodes alone.
function setText(node: HTMLElement, text: string, spoken = text) {
  if (node.textContent === text) return;
  node.textContent = text;
  if (spoken !== text) node.setAttribute('aria-label', spoken);
  else node.removeAttribute('aria-label');
}

function showPower(node: HTMLElement, watts: number | null) {
  if (watts === null || !Number.isFinite(watts)) return setText(node, '—');
  if (watts === 0) return setText(node, '0 W', '0 watts');
  const [base, exponent] = watts.toExponential(2).split('e');
  const power = String(Number(exponent)).replace(/[-0-9]/g, c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]);
  setText(node, `${base}×10${power} W`, `${base} times ten to the power of ${Number(exponent)} watts`);
}

export function createSolarThermalPanel({ container, onReplay }: PanelOptions) {
  const doc = container.ownerDocument;
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  const panel = element('div', '', 'solar-thermal');
  const status = element('p', 'Loading heat pulses…', 'solar-thermal__status');
  status.tabIndex = -1;
  const metrics = element('dl');
  function metric(name: string) {
    const row = element('div');
    const value = element('dd', '—');
    row.append(element('dt', name), value);
    metrics.append(row);
    return value;
  }
  const hottest = metric('Hottest loop');
  const xray = metric('Soft X-ray power');
  const euv = metric('EUV power');

  const start = element('p', 'No pulse to replay');
  start.id = 'solar-thermal-start';
  const help = element('p',
    `Centers the region and runs the clock from pulse start at ${PULSE_REPLAY_SECONDS_PER_SEC}× real time.`);
  help.id = 'solar-thermal-help';
  const button = element('button', 'Replay pulse', 'button button--secondary');
  button.id = 'solar-thermal-replay';
  button.type = 'button';
  button.disabled = true;
  button.setAttribute('aria-describedby', `${start.id} ${help.id}`);
  let replay: ThermalEvent | null = null;
  function play() {
    if (replay) onReplay(replay);
  }
  button.addEventListener('click', play);
  panel.append(
    element('h3', 'Synthetic heat pulses', 'eyebrow'),
    status, metrics,
    element('p', 'Power at emission covers only these regions, including their background.'),
    start, button, help,
  );
  container.replaceChildren(panel);

  return {
    update(frame: ThermalFrame) {
      let heating = 0;
      let temperature = 0;
      let xrayW = 0;
      let euvW = 0;
      const active = frame.status === 'ready' ? frame.active : [];
      for (const { event, sample } of active) {
        if (sample.age_s <= event.duration_s) heating++;
        temperature = Math.max(temperature, sample.temperature_k);
        xrayW += sample.xray_w;
        euvW += sample.euv_w;
      }
      // Counts and readings can change every frame. Keep them out of live regions.
      setText(status, frame.status === 'loading' ? 'Loading heat pulses…'
        : frame.status === 'unavailable' ? 'Heat pulses unavailable'
        : !active.length ? 'No active pulses'
        : `${heating} heating · ${active.length - heating} cooling`);
      const mk = (temperature / 1e6).toFixed(2);
      if (active.length) setText(hottest, `${mk} MK`, `${mk} million kelvin`);
      else setText(hottest, '—');
      showPower(xray, active.length ? xrayW : null);
      showPower(euv, active.length ? euvW : null);

      // A skipped pulse can still be replayed while the next window loads.
      if (frame.replay === replay) return;
      replay = frame.replay;
      if (!replay && doc.activeElement === button) status.focus();
      button.disabled = !replay;
      const iso = replay && julianDateToDate(replay.start_jd_tdb).toISOString();
      setText(start, iso ? `Replay · ${iso.slice(0, 19).replace('T', ' ')} UTC` : 'No pulse to replay');
    },
    dispose() {
      button.removeEventListener('click', play);
      replay = null;
      container.replaceChildren();
    },
  };
}
