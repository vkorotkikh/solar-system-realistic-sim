import { describe, expect, it, vi } from 'vitest';
import { createWorkspaceNavigation, earthReadout, workspaceUrl } from './earthWorkspace';

function rig(href = 'https://example.test/sim/?flags=a&flags=b#trip') {
  const location = { href };
  const entries: { href: string; state: object }[] = [{ href, state: { source: 'test' } }];
  const browser = {
    location,
    history: {
      state: entries[0].state,
      pushState(state: object, _title: string, url?: string | URL | null) {
        location.href = String(url);
        this.state = state;
        entries.push({ href: location.href, state });
      },
    },
  };
  const enter = vi.fn(), leave = vi.fn();
  let pose = 'Sun';
  const capture = () => pose;
  const navigation = createWorkspaceNavigation({ enter, leave, capture, captureSolar: capture, reset() {} }, browser);
  function restore(index: number) {
    location.href = entries[index].href;
    browser.history.state = entries[index].state;
    navigation.restore();
  }
  return { enter, leave, entries, location, navigation, restore, setPose(value: string) { pose = value; } };
}

describe('Earth workspace history', () => {
  it('changes only the tab query, respecting a mounted path, repeated parameters and fragment', () => {
    const initial = 'https://example.test/sub/from/?flag=one&flag=two#location';
    const url = workspaceUrl(initial, true);
    expect(url.href).toBe('https://example.test/sub/from/?flag=one&flag=two&tab=earth#location');
    expect(workspaceUrl(url.href, false).href).toBe(initial);
  });

  it('opens direct links without pushes and treats an unknown tab as Solar System', () => {
    for (const tab of ['earth', 'unknown', 'solar']) {
      const { navigation, entries } = rig('https://example.test/sub/?tab=' + tab);
      navigation.restore();
      expect(navigation.active).toBe(tab === 'earth');
      navigation.select(navigation.active);
      expect(entries).toHaveLength(1);
    }
  });

  it('caches independent Earth and Solar poses without serializing them or growing history on traversal', () => {
    const { enter, leave, entries, navigation, restore, setPose } = rig();
    navigation.restore();
    navigation.select(true);
    setPose('Tibet');
    navigation.select(false);
    setPose('Mars');
    navigation.select(true);
    expect(enter).toHaveBeenLastCalledWith('Tibet', false);
    expect(entries[3].state).toEqual({ earthWorkspaceEntry: 3, source: 'test' });
    setPose('Andes');
    restore(2);
    expect(leave).toHaveBeenLastCalledWith('Mars');
    setPose('Mars');
    restore(1);
    expect(enter).toHaveBeenLastCalledWith('Tibet', true);
    restore(0);
    expect(leave).toHaveBeenLastCalledWith('Sun');
    restore(3);
    expect(enter).toHaveBeenLastCalledWith('Andes', true);
    expect(entries).toHaveLength(4);
    expect(navigation.generation).toBe(7);
  });

  it('restores Solar after a failed camera handoff without pushing an unusable entry', () => {
    const { enter, leave, navigation, entries } = rig();
    enter.mockImplementationOnce(() => { throw new Error('body unavailable'); });
    expect(() => navigation.select(true)).toThrow('body unavailable');
    expect(navigation.active).toBe(false);
    expect(leave).toHaveBeenCalledWith('Sun');
    expect(entries).toHaveLength(1);
    navigation.select(true);
    expect(navigation.active).toBe(true);
  });
});

it('labels eye position, ellipsoid height, sample spacing and clearance independently', () => {
  expect(earthReadout({
    earthCamera: 'free', earthLatitudeDeg: '-12.25', earthLongitudeDeg: '179.99999',
    earthHeightKm: '5.21', earthFloorKm: '0.1', earthSpacingKm: '0.46', earthClearanceKm: '0.12',
  })).toEqual({
    mode: 'Free flight', location: '12.2500° S · 180.0000° E',
    altitude: '5.21 km', floor: '100.0 m', spacing: '460.0 m', clearance: '120.0 m',
  });
  expect(earthReadout({ earthLatitudeDeg: '0', earthLongitudeDeg: '0' }).location).toBe('0.0000° N · 0.0000° E');
  expect(earthReadout({ earthSpacingKm: 'Infinity' }).spacing).toBe('—');
  expect(earthReadout({}).location).toBe('—');
});
