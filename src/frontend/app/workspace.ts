import './workspace.css';
import { createWorkspaceNavigation, type WorkspaceAdapter, type WorkspaceView } from './workspaceNavigation';

export interface WorkspaceViewAdapter extends WorkspaceAdapter {
  /** Elements for this view's drawer panel. Ones already on the page return to their place on dispose. */
  content: readonly HTMLElement[];
  /** Id of help text for the canvas, beside the camera keys. */
  help?: string;
  /** Called once the panels have changed over and focus has left the outgoing one. */
  show?(active: boolean): void;
}

export interface WorkspaceOptions {
  canvas: HTMLCanvasElement;
  views: { solar: WorkspaceAdapter; starship: WorkspaceViewAdapter; earth?: WorkspaceViewAdapter };
  /**
   * Reports the active view after every change, including a direct link on startup.
   * It runs before focus moves, so anything it hides gives up focus to the tab strip.
   */
  change?(view: WorkspaceView): void;
}

const labels: Record<WorkspaceView, string> = { solar: 'Solar System', starship: 'Starship', earth: 'Earth' };

/** One tab strip, one drawer and one history listener for the views that share the scene and the clock. */
export function createWorkspace({ canvas, views, change }: WorkspaceOptions) {
  const doc = canvas.ownerDocument;
  const view = doc.defaultView!;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const shell = doc.getElementById('viewport-shell');
  const toolbar = shell?.querySelector<HTMLElement>('.viewport-toolbar');
  const menu = toolbar?.querySelector('#panel-toggle');
  const hint = shell?.querySelector<HTMLElement>('.interaction-hint');
  const sections = doc.getElementById('control-sections');
  const controls = doc.getElementById('control-panel');
  const credits = doc.getElementById('data-credits');
  const date = doc.getElementById('time-date');
  const solarLabel = canvas.getAttribute('aria-label') ?? 'Solar system visualization';
  const solarHelp = canvas.getAttribute('aria-describedby') ?? 'camera-keyboard-help camera-follow-help';
  const solarTitle = shell?.getAttribute('aria-label') ?? 'Interactive solar system visualization';
  let nav: ReturnType<typeof createWorkspaceNavigation> | undefined;
  let request: ((next?: WorkspaceView) => void) | undefined;
  let teardown: (() => void) | undefined;

  function start() {
    if (teardown || signal.aborted || !shell || !toolbar || !menu || !sections || !controls || !credits || !date) return;

    const tablist = doc.createElement('div');
    tablist.className = 'workspace-tabs';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'View');
    const anchors = new Map<Comment, HTMLElement>();
    function makeTab(id: WorkspaceView, content: Iterable<HTMLElement>, adapter?: WorkspaceViewAdapter) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.id = id + '-tab';
      button.textContent = labels[id];
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', id + '-panel');
      tablist.append(button);
      const panel = doc.createElement('div');
      panel.id = id + '-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      // Retain the existing controls, event handlers and open disclosure states.
      for (const node of content) {
        if (node.isConnected) {
          const anchor = doc.createComment(node.id);
          node.before(anchor);
          anchors.set(anchor, node);
        }
        panel.append(node);
      }
      return { id, button, panel, adapter, scroll: 0, outerScroll: 0 };
    }
    // The Time disclosure and credits remain outside every panel.
    const own = new Set([views.starship, views.earth].flatMap(adapter => adapter?.content ?? []));
    const tools = [...sections.querySelectorAll<HTMLElement>(':scope > details')]
      .filter(tool => !tool.contains(date) && !own.has(tool));
    const solar = makeTab('solar', tools);
    const starship = makeTab('starship', views.starship.content, views.starship);
    const earth = views.earth && makeTab('earth', views.earth.content, views.earth);
    const tabs = earth ? [solar, starship, earth] : [solar, starship];
    let shown: typeof tabs[number] = solar;
    let origin: Element | null = null;
    menu.after(tablist);
    credits.before(solar.panel, starship.panel);
    if (earth) sections.prepend(earth.panel);

    const message = doc.createElement('div');
    message.className = 'workspace-note workspace-message';
    message.setAttribute('role', 'status');
    shell.append(message);

    function rove(target: HTMLButtonElement) {
      for (const { button } of tabs) button.tabIndex = target === button ? 0 : -1;
    }
    const show = (id: WorkspaceView) => {
      const outgoing = shown;
      const selected = shown = tabs.find(tab => tab.id === id)!;
      outgoing.scroll = sections.scrollTop;
      outgoing.outerScroll = controls.scrollTop;
      const name = id === 'solar' ? undefined : labels[id];
      canvas.dataset.workspace = shell.dataset.workspace = controls.dataset.workspace = id;
      shell.setAttribute('aria-label', name ? `Interactive ${name} visualization` : solarTitle);
      canvas.setAttribute('aria-label', name ? `${name} visualization` : solarLabel);
      canvas.setAttribute('aria-describedby', name
        ? ['camera-keyboard-help', selected.adapter?.help].filter(Boolean).join(' ') : solarHelp);
      rove(selected.button);
      for (const { button } of tabs) button.setAttribute('aria-selected', String(button === selected.button));
      change?.(id);
      const focused = doc.activeElement;
      // Closing the ship's decks leaves focus on the page itself.
      const lost = focused === doc.body && origin !== null && origin !== focused;
      if (lost || tablist.contains(focused) || focused?.closest('[hidden]') || (outgoing !== selected && outgoing.panel.contains(focused))) {
        const destination = shell.inert ? doc.getElementById('panel-close') : selected.button;
        destination?.focus({ preventScroll: true });
      }
      for (const { panel, adapter } of tabs) {
        const current = panel === selected.panel;
        panel.hidden = panel.inert = !current;
        adapter?.show?.(current);
      }
      sections.scrollTop = selected.scroll;
      controls.scrollTop = selected.outerScroll;
      if (doc.activeElement && controls.contains(doc.activeElement)) {
        doc.activeElement.scrollIntoView({ block: 'nearest' });
      }
    };
    const history = nav = createWorkspaceNavigation(views, view, show);
    let deferred: (() => void) | undefined;
    request = next => {
      // A direct link or traversal may arrive while the canvas is collapsed.
      // Only the most recent intent may take ownership once the lens has an aspect.
      if (layout && (!canvas.clientWidth || !canvas.clientHeight)) {
        deferred = () => request?.(next);
        return;
      }
      deferred = undefined;
      message.textContent = '';
      origin = doc.activeElement;
      const before = history.active;
      try {
        if (next === undefined) history.restore();
        else history.select(next);
      } catch (error) {
        console.warn('[workspace] View change failed', error);
        const label = labels[history.active];
        message.textContent = history.active === before ? `That view could not open. ${label} is still open.`
          : `${label} is open. Browser history is unavailable.`;
      }
    };
    const layout = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      if (!canvas.clientWidth || !canvas.clientHeight || signal.aborted) return;
      deferred?.();
      // Wrapped tabs and enlarged text need room above the help and camera controls.
      const bottom = toolbar.offsetTop + toolbar.offsetHeight + 8;
      shell.toggleAttribute('data-wrapped-toolbar', toolbar.offsetHeight > 70);
      const tools = bottom + (view.innerWidth <= 1100 && hint?.offsetHeight ? hint.offsetHeight + 8 : 0);
      shell.style.setProperty('--workspace-toolbar-bottom', bottom + 'px');
      shell.style.setProperty('--workspace-tools-top', tools + 'px');
    });
    layout?.observe(canvas);
    layout?.observe(toolbar);
    if (hint) layout?.observe(hint);
    tabs.forEach(({ id, button }, index) => {
      button.addEventListener('click', () => request?.(id), { signal });
      button.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        // Native buttons already activate on Enter and Space.
        let target: number;
        if (event.key === 'Home') target = 0;
        else if (event.key === 'End') target = -1;
        else if (event.key === 'ArrowLeft') target = index - 1;
        else if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
        else return;
        event.preventDefault();
        const next = tabs.at(target)!.button;
        rove(next);
        next.focus();
      }, { signal });
    });
    tablist.addEventListener('focusout', event => {
      if (!tablist.contains(event.relatedTarget as Node | null)) rove(shown.button);
    }, { signal });
    view.addEventListener('popstate', () => request?.(), { signal });
    teardown = () => {
      layout?.disconnect();
      shell.style.removeProperty('--workspace-toolbar-bottom');
      shell.style.removeProperty('--workspace-tools-top');
      shell.removeAttribute('data-wrapped-toolbar');
      // Unwrapping the controls also detaches the focused field. Move focus first.
      if (tabs.some(({ panel }) => panel.contains(doc.activeElement)) || tablist.contains(doc.activeElement)) {
        if (shell.inert) doc.getElementById('panel-close')?.focus();
        else canvas.focus({ preventScroll: true });
      }
      for (const { adapter } of tabs) adapter?.show?.(false);
      for (const [anchor, node] of anchors) anchor.replaceWith(node);
      for (const { panel } of tabs) panel.remove();
      tablist.remove();
      message.remove();
      delete canvas.dataset.workspace;
      delete shell.dataset.workspace;
      delete controls.dataset.workspace;
      shell.setAttribute('aria-label', solarTitle);
      canvas.setAttribute('aria-label', solarLabel);
      canvas.setAttribute('aria-describedby', solarHelp);
    };
    show('solar');
    request();
  }
  return {
    get active() { return nav?.active ?? 'solar'; },
    /** Open a view as if its tab were pressed. */
    select(next: WorkspaceView) { request?.(next); },
    start,
    dispose() {
      lifetime.abort();
      request = undefined;
      teardown?.();
      teardown = undefined;
    },
  };
}
