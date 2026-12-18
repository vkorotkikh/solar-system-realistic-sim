import { describe, expect, it, vi } from 'vitest';
import type { RadiationSnapshot } from './solarRadiationClient';
import { mountSolarRadiationPanel } from './solarRadiationPanel';

// Exercise the DOM bindings in the Node suite. Browser tests cover actual focus and layout.
class ElementStub extends EventTarget {
  ownerDocument = { createElement: (tag: string) => new ElementStub(tag) };
  children: ElementStub[] = [];
  attributes = new Map<string, string>();
  hidden = false;
  value = '';
  textContent = '';
  constructor(readonly tag: string) { super(); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  append(...nodes: ElementStub[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: ElementStub[]) { this.children = nodes; }
  all(tag: string): ElementStub[] {
    return this.hidden ? [] : [
      ...(this.tag === tag ? [this] : []), ...this.children.flatMap(child => child.all(tag)),
    ];
  }
  text(): string {
    return this.hidden ? '' : this.textContent + this.children.map(child => child.text()).join('');
  }
}

function snapshot(mu: number): RadiationSnapshot {
  const epoch = 2_451_545;
  function receiver(body: 'earth' | 'mars' | 'moon', distance: number) {
    const light = distance * 499.004783836;
    function band(normal: number, transmission: number) {
      return {
        normal_w_m2: normal, upper_w_m2: Math.max(mu, 0) * normal * transmission,
        transmission_upper: transmission, kind: body === 'moon' ? 'airless' as const : 'upper_bound' as const,
      };
    }
    return {
      body, distance_au: distance, light_time_s: light, emission_jd_tdb: epoch - light / 86_400,
      xray: band(1.231e-8, body === 'moon' ? 1 : body === 'mars' ? 1e-6 : 1e-30),
      euv: band(2e-4, body === 'moon' ? 1 : 1e-30),
    };
  }
  return {
    model: 'synthetic-thermal-continuum-v1', epoch_jd_tdb: epoch, mu,
    source: {
      active_regions: 4, temperature_k: 1.2e6, xray_w: 5e15, euv_w: 2e19,
      magnetic_j: 6e23, injected_j: 3e22, thermal_excess_j: 2e22, radiated_j: 1e22, conducted_j: 0,
    },
    receivers: [receiver('mars', 1.5), receiver('earth', 1), receiver('moon', 1.001)],
  };
}

function withDailyEuv(mu: number) {
  const day = snapshot(mu);
  for (const receiver of day.receivers) {
    const normal = 0.00341 / receiver.distance_au ** 2;
    receiver.daily_euv = {
      ...receiver.euv, normal_w_m2: normal,
      upper_w_m2: normal * Math.max(mu, 0) * receiver.euv.transmission_upper,
    };
  }
  return day;
}

function mount() {
  const root = new ElementStub('div');
  const onMu = vi.fn();
  const panel = mountSolarRadiationPanel(root as unknown as HTMLElement, onMu);
  return { root, panel, onMu, slider: root.all('input')[0] };
}

describe('solar radiation inspector', () => {
  it('keeps the same slider through updates and removes its handler on disposal', () => {
    const { root, panel, slider, onMu } = mount();
    expect(slider.value).toBe('1');
    expect(slider.attributes.get('aria-valuetext')).toContain('90°');
    expect(onMu).not.toHaveBeenCalled();
    slider.value = '0.5';
    slider.dispatchEvent(new Event('input'));
    expect(onMu).toHaveBeenCalledExactlyOnceWith(0.5);
    expect(slider.attributes.get('aria-valuetext')).toContain('30°');
    panel.show(snapshot(0.5));
    expect(root.all('input')[0]).toBe(slider);
    panel.dispose();
    slider.dispatchEvent(new Event('input'));
    expect(onMu).toHaveBeenCalledTimes(1);
    expect(root.children).toEqual([]);
  });

  it('labels the synthetic source, time, bands, units, energy and light delay', () => {
    const { root, panel } = mount();
    panel.show(snapshot(1));
    for (const label of [
      'Synthetic thermal continuum', 'forecast', 'dose', '0.1–0.8 nm', '10–91.2 nm',
      '2000-01-01 11:58:55 UTC', 'JD 2451545.000000 TDB', 'W/m²', '499.0 s', 'Injected heat', '1.20 MK',
    ]) expect(root.text()).toContain(label);
    expect(root.all('table')).toHaveLength(3);
    for (const table of root.all('table')) {
      expect(table.all('th').map(th => th.text())).toEqual(['Band', 'Beam-normal', 'Surface', 'Soft X-ray', 'EUV']);
    }
  });

  it('rounds atmospheric bounds upwards and keeps projected lunar irradiance distinct', () => {
    const { root, panel } = mount();
    panel.show(snapshot(1));
    const [earth, moon, mars] = root.all('table');
    expect(earth.text()).toContain('Earth');
    expect(earth.all('td')[1].text()).toBe('≤ 1.24×10⁻³⁸');
    expect(mars.all('td')[1].text()).toBe('≤ 1.24×10⁻¹⁴');
    expect(moon.text()).toContain('airless');
    expect(moon.text()).not.toContain('≤');
    panel.show(snapshot(0.5));
    expect(moon.all('td')[2].text()).toBe('2.00×10⁻⁴');
    expect(moon.all('td')[3].text()).toBe('1.00×10⁻⁴');
  });

  it.each([0, -1])('shows zero direct surface flux only, at or below the horizon (μ = %s)', mu => {
    const { root, panel } = mount();
    panel.show(snapshot(mu));
    for (const table of root.all('table')) {
      expect(table.all('td').map(td => td.text())).toEqual(['1.23×10⁻⁸', '0', '2.00×10⁻⁴', '0']);
    }
  });

  it('distinguishes a tiny upper bound from an unlit source and labels the bound for speech', () => {
    const { root, panel } = mount();
    const day = snapshot(1);
    day.receivers[1].xray.upper_w_m2 = Number.MIN_VALUE;
    panel.show(day);
    const bound = root.all('table')[0].all('td')[1];
    expect(bound.text()).toBe('≤ 5.00×10⁻³²⁴');
    expect(bound.attributes.get('aria-label')).toBe('At most 5.00 times ten to the power of -324');
    day.receivers[1].xray.normal_w_m2 = 0;
    day.receivers[1].xray.upper_w_m2 = 0;
    panel.show(day);
    expect(bound.text()).toBe('0');
    expect(bound.attributes.get('aria-label')).toBe('0');
  });

  it('keeps the daily EUV fit separate and applies the same projection in milliwatts', () => {
    const { root, panel } = mount();
    panel.show(snapshot(0.5));
    const continuum = root.all('table').map(table => table.text());
    expect(root.text()).not.toContain('FISM2');
    panel.show(withDailyEuv(0.5));
    expect(root.all('table').slice(0, 3).map(table => table.text())).toEqual(continuum);
    const daily = root.all('table')[3];
    expect(daily.all('caption')[0].text()).toBe('Full-disk daily EUV (mW/m²)');
    expect(daily.all('th').map(th => th.text())).toEqual(['World', 'Beam-normal', 'Surface', 'Earth', 'Moon', 'Mars']);
    expect(daily.all('td').map(td => td.text())).toEqual([
      '3.4', '≤ 1.8×10⁻³⁰', '3.4', '1.7', '1.5', '≤ 7.6×10⁻³¹',
    ]);
    for (const label of ['FISM2', 'Do not add', 'flare timing', '0.28 mW/m²']) expect(root.text()).toContain(label);
    panel.show(withDailyEuv(-1));
    expect(daily.all('td').map(td => td.text())).toEqual(['3.4', '0', '3.4', '0', '1.5', '0']);
  });

  it('drops the daily comparison on incomplete or older responses', () => {
    const { root, panel } = mount();
    const day = withDailyEuv(1);
    panel.show(day);
    expect(root.all('table')).toHaveLength(4);
    delete day.receivers[1].daily_euv;
    panel.show(day);
    expect(root.all('table')).toHaveLength(3);
    expect(root.text()).not.toContain('FISM2');
    panel.show(withDailyEuv(1));
    panel.show(snapshot(1));
    expect(root.all('table')).toHaveLength(3);
    expect(root.text()).not.toContain('FISM2');
  });

  it('hides stale readings on input, while waiting and after failure, then recovers', () => {
    const { root, panel, slider } = mount();
    panel.show(snapshot(1));
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(root.all('table')).toEqual([]);
    panel.pending();
    expect(root.text()).toContain('Loading');
    panel.unavailable();
    expect(root.text()).toContain('unavailable');
    expect(root.text()).not.toContain('UTC');
    expect(root.all('table')).toEqual([]);
    panel.show(snapshot(0));
    expect(root.text()).not.toContain('unavailable');
    expect(root.all('table')).toHaveLength(3);
  });
});
