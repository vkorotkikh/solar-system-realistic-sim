import { julianDateToDate } from '../../../constants';
import type { RadiationSnapshot } from './solarRadiationClient';
import './solarRadiationPanel.css';

// The last displayed digit of a bound must never round the ceiling down.
function scientific(fractionDigits: number) {
  const digits = {
    notation: 'scientific', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits,
  } as const;
  const upperDigits = { ...digits, roundingMode: 'ceil' } as const;
  return { nearest: new Intl.NumberFormat('en', digits), ceiling: new Intl.NumberFormat('en', upperDigits) };
}

const thermal = scientific(2);
const reference = scientific(1);

export function mountSolarRadiationPanel(container: HTMLElement, onMu: (mu: number) => void) {
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
    const node = container.ownerDocument.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function quantity(tag: 'td' | 'dd', unit = '', format = thermal) {
    const cell = element(tag);
    // Let a narrow cell wrap before ×10, keeping the exponent with its base.
    const coefficient = element('span');
    const scale = element('span');
    cell.append(coefficient, scale);
    function set(value: number, bound = false) {
      const [mantissa, exponent] = (bound ? format.ceiling : format.nearest).format(value).split('E');
      const base = value === 0 ? '0' : mantissa;
      const power = exponent.replace(/[-0-9]/g, c => c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]);
      const text = (bound ? '≤ ' : '') + base;
      const suffix = (exponent === '0' ? '' : '×10' + power) + unit;
      if (coefficient.textContent === text && scale.textContent === suffix) return;
      coefficient.textContent = text;
      scale.textContent = suffix;
      const spoken = exponent === '0' ? base : `${base} times ten to the power of ${exponent}`;
      cell.setAttribute('aria-label', (bound ? 'At most ' : '') + spoken + unit);
    }
    return { cell, set };
  }

  const panel = element('div', '', 'radiation');
  const introduction = element('div');
  introduction.append(
    element('h3', 'Synthetic thermal continuum', 'eyebrow'),
    element('p', 'Active regions only, modeled as a point source. No spectral lines, forecast or dose estimate.'),
  );

  const controls = element('div');
  const heading = element('div', '', 'control-heading');
  const slider = element('input', '', 'range-control');
  slider.id = 'solar-radiation-mu';
  slider.type = 'range';
  slider.min = '-1';
  slider.max = '1';
  slider.step = '0.01';
  const label = element('label', 'Sun elevation');
  label.htmlFor = slider.id;
  const readout = element('output');
  readout.setAttribute('for', slider.id);
  readout.setAttribute('aria-hidden', 'true'); // aria-valuetext announces both values.
  heading.append(label, readout);
  const scale = element('div', '', 'range-context');
  scale.setAttribute('aria-hidden', 'true');
  scale.append(element('span', 'Night'), element('span', 'Horizon'), element('span', 'Zenith'));
  controls.append(heading, slider, scale, element('p',
    'All three worlds use the same elevation. μ is the cosine of the angle from overhead.', 'radiation__angle'));

  function incidence(mu: number) {
    const degrees = Math.asin(mu) * 180 / Math.PI;
    const angle = `${Number(degrees.toFixed(1))}°`;
    slider.value = String(mu);
    readout.textContent = `${angle} · μ = ${mu.toFixed(2)}`;
    slider.setAttribute('aria-valuetext', `${angle}, cosine of the zenith angle ${mu.toFixed(2)} on all three worlds`);
  }
  incidence(1);

  const status = element('p');
  status.setAttribute('role', 'status');
  const results = element('div', '', 'radiation__results');
  const epoch = element('time');
  const julian = element('p');
  const legend = element('div');
  const irradiance = element('h3', 'Direct irradiance', 'eyebrow');
  irradiance.append(element('span', ' (W/m²)'));
  legend.append(
    irradiance, epoch, julian, element('p', 'Soft X-ray 0.1–0.8 nm · EUV 10–91.2 nm'),
  );
  results.append(legend);

  function beamTable(caption: HTMLTableCaptionElement, firstColumn: string, unit: 'W' | 'mW') {
    const table = element('table');
    const format = unit === 'mW' ? reference : thermal;
    const factor = unit === 'mW' ? 1000 : 1;
    const head = element('thead');
    const headers = element('tr');
    for (const title of [firstColumn, 'Beam-normal', 'Surface']) {
      const header = element('th', title);
      header.scope = 'col';
      headers.append(header);
    }
    head.append(headers);
    const body = element('tbody');
    table.append(caption, head, body);

    function addRow(title: string) {
      const row = element('tr');
      const header = element('th', title);
      header.scope = 'row';
      const normal = quantity('td', '', format);
      const surface = quantity('td', '', format);
      row.append(header, normal.cell, surface.cell);
      body.append(row);
      return (band: RadiationSnapshot['receivers'][number]['euv']) => {
        normal.set(band.normal_w_m2 * factor);
        surface.set(band.upper_w_m2 * factor, band.kind === 'upper_bound' && band.upper_w_m2 > 0);
      };
    }
    return { table, addRow };
  }

  function receiverTable(name: string) {
    const caption = element('caption');
    const geometry = element('span');
    const line = element('div', '', 'radiation__caption');
    line.append(element('strong', name), geometry);
    caption.append(line);
    const { table, addRow } = beamTable(caption, 'Band', 'W');
    results.append(table);
    return { geometry, xray: addRow('Soft X-ray'), euv: addRow('EUV') };
  }

  const tables = {
    earth: receiverTable('Earth'),
    moon: receiverTable('Moon · airless'),
    mars: receiverTable('Mars'),
  };
  results.append(element('p', 'Beam-normal values apply above any atmosphere, facing the Sun. '
    + 'Surface values apply to level ground. ≤ marks upper bounds for nominal atmospheres. '
    + 'Each delay is the light travel time from the Sun.'));

  const source = element('div', '', 'radiation__source');
  const activity = element('p');
  const budget = element('dl');
  const rows = [
    ['xray_w', 'Soft X-ray power', ' W'],
    ['euv_w', 'EUV power', ' W'],
    ['magnetic_j', 'Magnetic energy', ' J'],
    ['injected_j', 'Injected heat', ' J'],
    ['thermal_excess_j', 'Stored excess', ' J'],
    ['radiated_j', 'Radiated loss', ' J'],
    ['conducted_j', 'Conducted loss', ' J'],
  ] as const;
  const values = rows.map(([key, title, unit]) => {
    const row = element('div');
    const value = quantity('dd', unit);
    row.append(element('dt', title), value.cell);
    budget.append(row);
    return { key, value };
  });
  source.append(
    element('h3', 'Solar source at reception', 'eyebrow'), activity, budget,
    element('p', 'Injected heat equals stored excess plus losses over the lives of the current active regions.'),
  );
  results.append(source);

  const comparison = element('div', '', 'radiation__comparison');
  const caption = element('caption', 'Full-disk daily EUV', 'eyebrow');
  caption.append(element('span', ' (mW/m²)'));
  const daily = beamTable(caption, 'World', 'mW');
  const dailyRows = {
    earth: daily.addRow('Earth'),
    moon: daily.addRow('Moon'),
    mars: daily.addRow('Mars'),
  };
  // See docs/solar-euv-reference.md for the held-out comparison at 1 AU.
  comparison.append(
    daily.table,
    element('p', 'Do not add this reference to the continuum. The FISM2 fit for 10–91.2 nm uses a synthetic '
      + 'solar cycle with no live data or flare timing. Surface values use the same Sun angle.'),
    element('p', 'In 2020–25 the mean absolute difference from the FISM2 model at 1 AU was 0.28 mW/m².'),
  );
  results.append(comparison);
  panel.append(introduction, controls, status, results);
  container.replaceChildren(panel);

  function state(message: string) {
    results.hidden = message !== '';
    status.className = message ? '' : 'visually-hidden';
    const text = message || 'Radiation data ready.';
    if (status.textContent !== text) status.textContent = text;
  }
  function pending() { state('Loading radiation data…'); }
  function input() {
    const mu = Number(slider.value);
    incidence(mu);
    pending();
    onMu(mu);
  }
  pending();
  slider.addEventListener('input', input);

  return {
    pending,
    unavailable() { state('Radiation data unavailable for this simulation time.'); },
    show(snapshot: RadiationSnapshot) {
      if (Number(slider.value) !== snapshot.mu) incidence(snapshot.mu);
      const iso = julianDateToDate(snapshot.epoch_jd_tdb).toISOString();
      epoch.dateTime = iso;
      epoch.textContent = `Received ${iso.slice(0, 19).replace('T', ' ')} UTC`;
      julian.textContent = `JD ${snapshot.epoch_jd_tdb.toFixed(6)} TDB`;
      comparison.hidden = snapshot.receivers.some(receiver => !receiver.daily_euv);
      for (const receiver of snapshot.receivers) {
        const { xray, euv, geometry } = tables[receiver.body];
        geometry.textContent = `${receiver.distance_au.toFixed(4)} AU · ${receiver.light_time_s.toFixed(1)} s delay`;
        xray(receiver.xray);
        euv(receiver.euv);
        if (receiver.daily_euv) dailyRows[receiver.body](receiver.daily_euv);
      }
      const sun = snapshot.source;
      const peak = (sun.temperature_k / 1e6).toFixed(2);
      activity.textContent = sun.active_regions === 0 ? 'No active regions'
        : `${sun.active_regions} region${sun.active_regions === 1 ? '' : 's'} · hottest loop ${peak} MK`;
      for (const { key, value } of values) value.set(sun[key]);
      state('');
    },
    dispose() {
      slider.removeEventListener('input', input);
      container.replaceChildren();
    },
  };
}
