import { describe, expect, it, vi } from 'vitest';
import { createWorkspaceNavigation, workspaceUrl, type WorkspaceView } from './workspaceNavigation';

function rig(href = 'https://example.test/sim/?flags=a&flags=b#trip', { earth = true } = {}) {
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
  // One camera, as on the page. Every view reads and writes the same pose.
  let pose = 'Sun';
  const calls: string[] = [];
  const view = (name: WorkspaceView) => ({
    capture: () => pose,
    enter: vi.fn((resume?: string, fromSolar?: boolean) => {
      calls.push('enter ' + name);
      pose = resume ?? (fromSolar ? pose : name + ' default');
    }),
    leave: vi.fn(() => { calls.push('leave ' + name); }),
  });
  const views = { solar: view('solar'), starship: view('starship'), ...(earth && { earth: view('earth') }) };
  const change = vi.fn();
  const navigation = createWorkspaceNavigation(views, browser, change);
  function restore(index: number) {
    location.href = entries[index].href;
    browser.history.state = entries[index].state;
    navigation.restore();
  }
  return {
    views, calls, change, entries, location, navigation, restore, browser,
    get pose() { return pose; }, set pose(value) { pose = value; },
  };
}

describe('workspace history', () => {
  it('changes only the tab query, respecting a mounted path, repeated parameters and fragment', () => {
    const initial = 'https://example.test/sub/from/?flag=one&flag=two#location';
    const earth = workspaceUrl(initial, 'earth');
    expect(earth.href).toBe('https://example.test/sub/from/?flag=one&flag=two&tab=earth#location');
    const starship = workspaceUrl(earth.href, 'starship');
    expect(starship.href).toBe('https://example.test/sub/from/?flag=one&flag=two&tab=starship#location');
    expect(workspaceUrl(starship.href, 'solar').href).toBe(initial);
  });

  it.each(['starship', 'earth', 'solar', 'unknown', 'constructor'])('opens a direct ?tab=%s link without a push', tab => {
    const { navigation, entries, change } = rig('https://example.test/sub/?tab=' + tab);
    navigation.restore();
    const known = tab === 'starship' || tab === 'earth';
    expect(navigation.active).toBe(known ? tab : 'solar');
    expect(change.mock.calls).toEqual(known ? [[tab]] : []);
    navigation.select(navigation.active);
    expect(entries).toHaveLength(1);
  });

  it('keeps Starship and falls back to Solar System when Earth is off', () => {
    const { navigation } = rig('https://example.test/?tab=earth', { earth: false });
    navigation.restore();
    expect(navigation.active).toBe('solar');
    navigation.select('starship');
    expect(navigation.active).toBe('starship');
  });

  it('hands the camera back to Solar System between two other views', () => {
    const r = rig();
    r.pose = 'Mars';
    r.navigation.select('starship');
    r.pose = 'aft';
    r.calls.length = 0;
    r.navigation.select('earth');
    expect(r.calls).toEqual(['leave starship', 'enter solar', 'enter earth']);
    expect(r.views.solar.enter).toHaveBeenLastCalledWith('Mars', false);
    // Only a visitor who was looking at the Solar scene carries that framing into Earth.
    expect(r.views.earth!.enter).toHaveBeenLastCalledWith(undefined, false);
    r.navigation.select('solar');
    expect(r.pose).toBe('Mars');
    r.navigation.select('earth');
    expect(r.views.earth!.enter).toHaveBeenLastCalledWith('earth default', true);
  });

  it('caches a pose per entry without serializing it or growing history on traversal', () => {
    const r = rig();
    const { navigation, entries, restore, change } = r;
    navigation.restore();
    navigation.select('earth');
    r.pose = 'Tibet';
    navigation.select('starship');
    r.pose = 'aft';
    navigation.select('solar');
    r.pose = 'Mars';
    navigation.select('earth');
    expect(r.pose).toBe('Tibet');
    expect(entries[4].state).toEqual({ workspaceEntry: 4, source: 'test' });
    r.pose = 'Andes';
    restore(3);
    expect(r.pose).toBe('Mars');
    restore(2);
    expect(r.pose).toBe('aft');
    restore(1);
    expect(r.pose).toBe('Tibet');
    restore(0);
    expect(r.pose).toBe('Sun');
    restore(4);
    expect(r.pose).toBe('Andes');
    expect(entries).toHaveLength(5);
    expect(change.mock.calls.flat()).toEqual([
      'earth', 'starship', 'solar', 'earth', 'solar', 'starship', 'earth', 'solar', 'earth',
    ]);
  });

  it('forgets the poses of entries that a new selection after Back discards', () => {
    const r = rig();
    r.navigation.select('earth');
    r.pose = 'Tibet';
    r.navigation.select('solar');
    r.navigation.select('earth');
    r.pose = 'Andes';
    r.restore(2);
    r.restore(1);
    expect(r.pose).toBe('Tibet');
    // The browser would drop entries 2 and 3 here. Their keys must not resurface.
    r.navigation.select('starship');
    expect(r.entries.at(-1)!.state).toMatchObject({ workspaceEntry: 4 });
    r.restore(3);
    expect(r.pose).toBe('Tibet');
  });

  it.each(['solar', 'starship'] as const)('returns to %s after a failed entry without pushing it', from => {
    const r = rig();
    r.pose = 'Mars';
    r.navigation.select(from);
    r.pose = 'left here';
    const count = r.entries.length;
    r.change.mockClear();
    r.views.earth!.enter.mockImplementationOnce(() => { throw new Error('body unavailable'); });
    expect(() => r.navigation.select('earth')).toThrow('body unavailable');
    expect(r.navigation.active).toBe(from);
    expect(r.pose).toBe('left here');
    expect(r.views.earth!.leave).toHaveBeenCalledOnce();
    expect(r.entries).toHaveLength(count);
    expect(r.change).not.toHaveBeenCalled();
    r.navigation.select('earth');
    expect(r.navigation.active).toBe('earth');
  });

  it('reports the view it opened when the browser refuses the history entry', () => {
    const r = rig();
    r.browser.history.pushState = () => { throw new Error('too many entries'); };
    expect(() => r.navigation.select('starship')).toThrow('too many entries');
    expect(r.navigation.active).toBe('starship');
    expect(r.change).toHaveBeenCalledWith('starship');
  });
});
