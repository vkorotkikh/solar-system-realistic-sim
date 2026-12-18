import { describe, expect, it, vi } from 'vitest';
import type { ThermalEvent } from './solarThermalClient';
import { createSolarThermalPanel } from './solarThermalPanel';

// Keep these binding tests in the Node suite. The browser spec exercises real keyboard input.
function mount() {
  class Node extends EventTarget {
    children: Node[] = [];
    attributes = new Map<string, string>();
    id = '';
    textContent = '';
    disabled = false;
    constructor(readonly tag: string) { super(); }
    get ownerDocument() { return doc; }
    append(...nodes: Node[]) { this.children.push(...nodes); }
    replaceChildren(...nodes: Node[]) { this.children = nodes; }
    setAttribute(name: string, value: string) { this.attributes.set(name, value); }
    removeAttribute(name: string) { this.attributes.delete(name); }
    focus() { doc.activeElement = this; }
    all(tag: string): Node[] {
      return this.tag === tag ? [this] : this.children.flatMap(node => node.all(tag));
    }
  }
  const doc = { createElement: (tag: string) => new Node(tag), activeElement: null as Node | null };
  const root = new Node('div');
  const onReplay = vi.fn();
  const panel = createSolarThermalPanel({ container: root as unknown as HTMLElement, onReplay });
  const [status] = root.all('p');
  const [button] = root.all('button');
  const start = root.all('p').find(node => node.id === 'solar-thermal-start')!;
  const metrics = () => root.all('dd').map(node => node.textContent);
  return { root, panel, status, button, start, metrics, onReplay };
}

const pulse: ThermalEvent = {
  event_id: 'ar-019@2451539', start_jd_tdb: 2451545, duration_s: 200, energy_j: 1e22,
  positive: [1, 0, 0], negative: [0, 1, 0], rotation_rad_day: 0.25, samples: [],
};
const sample = { age_s: 200, temperature_k: 4.25e6, xray_w: 3e15, euv_w: 2e20, thermal_excess_j: 1e21 };
const active = [{ event: pulse, sample }];
const next = { ...pulse, event_id: 'ar-019@2451569', start_jd_tdb: 2451575 };

describe('solar thermal panel', () => {
  it('sums both bands and reports the hottest loop across heating and cooling regions', () => {
    const { panel, status, metrics, root } = mount();
    const cooling = {
      event: { ...pulse, event_id: 'ar-021@2451538', start_jd_tdb: pulse.start_jd_tdb - 1 / 86_400 },
      sample: { ...sample, age_s: 201, temperature_k: 2e6, xray_w: 1e15, euv_w: 4e19 },
    };
    panel.update({ status: 'ready', active: [...active, cooling], replay: pulse });
    expect(status.textContent).toBe('1 heating · 1 cooling');
    expect(metrics()).toEqual(['4.25 MK', '4.00×10¹⁵ W', '2.40×10²⁰ W']);
    expect(root.all('dd')[1].attributes.get('aria-label')).toBe('4.00 times ten to the power of 15 watts');
    panel.update({ status: 'ready', active: [cooling], replay: pulse });
    expect(status.textContent).toBe('0 heating · 1 cooling');
    expect(metrics()).toEqual(['2.00 MK', '1.00×10¹⁵ W', '4.00×10¹⁹ W']);
  });

  it('keeps a skipped pulse available during a gap and removes stale data when leaving coverage', () => {
    const { root, panel, button, metrics, start, status, onReplay } = mount();
    expect(status.textContent).toContain('Loading');
    expect(button.disabled).toBe(true);
    panel.update({ status: 'ready', active, replay: pulse });
    button.focus();
    panel.update({ status: 'loading', active: [], replay: pulse });
    expect(metrics()).toEqual(['—', '—', '—']);
    expect(root.all('dd').some(node => node.attributes.has('aria-label'))).toBe(false);
    expect(button.disabled).toBe(false);
    expect(start.textContent).toContain('2000-01-01 11:58:55 UTC');
    button.dispatchEvent(new Event('click'));
    expect(onReplay).toHaveBeenCalledExactlyOnceWith(pulse);
    panel.update({ status: 'unavailable', active: [], replay: null });
    expect(status.textContent).toContain('unavailable');
    expect(start.textContent).not.toContain('UTC');
    expect(button.disabled).toBe(true);
    expect(root.ownerDocument.activeElement).toBe(status);
    button.dispatchEvent(new Event('click'));
    expect(onReplay).toHaveBeenCalledTimes(1);
  });

  it('allows replay before heating, updates the target in place and detaches on disposal', () => {
    const { root, panel, button, status, start, onReplay } = mount();
    panel.update({ status: 'ready', active: [], replay: null });
    expect(status.textContent).toBe('No active pulses');
    expect(button.disabled).toBe(true);
    panel.update({ status: 'ready', active: [], replay: pulse });
    panel.update({ status: 'ready', active: [], replay: next });
    expect(start.textContent).toContain('2000-01-31');
    expect(root.all('button')[0]).toBe(button);
    button.dispatchEvent(new Event('click'));
    expect(onReplay).toHaveBeenCalledExactlyOnceWith(next);
    panel.dispose();
    expect(root.children).toEqual([]);
    button.dispatchEvent(new Event('click'));
    expect(onReplay).toHaveBeenCalledTimes(1);
  });
});
