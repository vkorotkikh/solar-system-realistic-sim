export interface PanelState { mobile: boolean; desktopOpen: boolean; mobileOpen: boolean }
export function derivePanelState(state: PanelState) {
  const open = state.mobile ? state.mobileOpen : state.desktopOpen;
  return { open, modal: state.mobile && open };
}
export interface PanelControllerArgs {
  app: HTMLElement; panel: HTMLElement; viewport: HTMLElement;
  toggle: HTMLButtonElement; close: HTMLButtonElement; backdrop: HTMLElement;
  breakpoint: MediaQueryList; isMobileLayout: () => boolean; onLayoutChange: () => void;
}
function rendered(element: HTMLElement): boolean {
  if (!element.getClientRects().length || element.closest('[hidden], [inert]')) return false;
  if (getComputedStyle(element).visibility !== 'visible') return false;
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement && !parent.open && !parent.querySelector('summary')?.contains(element)) return false;
  }
  return true;
}
export function createPanelController({ app, panel, viewport, toggle, close, backdrop, breakpoint, isMobileLayout, onLayoutChange }: PanelControllerArgs) {
  const doc = panel.ownerDocument;
  const view = doc.defaultView;
  const state: PanelState = { mobile: isMobileLayout(), desktopOpen: true, mobileOpen: false };
  // Pilots start with the viewport clear. Keep their desktop choice separate
  // so a brief trip to the map or another workspace restores both layouts.
  let pilot = false, otherDesktopOpen = false;
  const toggleLabel = toggle.querySelector('span');
  const controlsLabel = toggleLabel?.textContent;
  function setPilot(active: boolean) {
    if (disposed || active === pilot) return;
    pilot = active;
    state.mobile = isMobileLayout();
    state.mobileOpen = false;
    [state.desktopOpen, otherDesktopOpen] = [otherDesktopOpen, state.desktopOpen];
    if (toggleLabel) toggleLabel.textContent = pilot ? 'Flight' : controlsLabel ?? 'Controls';
    toggle.setAttribute('aria-label', pilot ? 'Open flight controls' : 'Open simulation controls');
    apply();
  }
  let modal = false;
  let disposed = false;
  let settleTimer: number | undefined;
  panel.tabIndex = -1;
  function destination() { return !close.disabled && rendered(close) ? close : panel; }
  function focusInside() { destination().focus({ preventScroll: true }); }
  function apply(moveFocus = false) {
    if (disposed) return;
    const active = doc.activeElement;
    const next = derivePanelState(state);
    // Both surfaces must remain rendered until focus has left the one being hidden.
    app.setAttribute('data-panel-focus-transition', '');
    modal = false;
    viewport.inert = false;
    viewport.removeAttribute('aria-hidden');
    if (next.open) { panel.inert = false; panel.setAttribute('aria-hidden', 'false'); }
    if (next.modal) { panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); }
    else { panel.removeAttribute('role'); panel.removeAttribute('aria-modal'); }
    if (next.open) {
      const validPanelFocus = active instanceof HTMLElement && panel.contains(active) && rendered(active) && !active.matches(':disabled');
      if ((next.modal && !validPanelFocus) || active === toggle || moveFocus) focusInside();
    } else if (panel.contains(active) || moveFocus) {
      toggle.focus({ preventScroll: true });
    }
    app.classList.toggle('panel-is-open', next.open);
    app.classList.toggle('panel-is-closed', !next.open);
    toggle.setAttribute('aria-expanded', String(next.open));
    close.setAttribute('aria-expanded', String(next.open));
    close.setAttribute('aria-label', state.mobile ? 'Close simulation controls' : 'Collapse simulation controls');
    if (!next.open) { panel.inert = true; panel.setAttribute('aria-hidden', 'true'); }
    modal = next.modal;
    if (modal) { viewport.inert = true; viewport.setAttribute('aria-hidden', 'true'); }
    app.removeAttribute('data-panel-focus-transition');
    onLayoutChange();
  }
  function setOpen(open: boolean) {
    state.mobile = isMobileLayout();
    if (state.mobile) state.mobileOpen = open; else state.desktopOpen = open;
    apply(true);
  }
  const openPanel = () => setOpen(true);
  const closePanel = () => setOpen(false);
  const onBackdrop = () => { if (state.mobile) closePanel(); };
  const reconcileLayout = (mobile: boolean) => {
    if (state.mobile === mobile) return;
    state.mobile = mobile;
    apply();
  };
  const onLayoutSignal = () => {
    if (disposed) return;
    reconcileLayout(isMobileLayout());
    if (!view || settleTimer !== undefined) return;
    // Native zoom can deliver the resize before innerWidth settles. Recheck
    // once in the next task without waiting for the application's render frame.
    settleTimer = view.setTimeout(() => {
      settleTimer = undefined;
      if (!disposed) reconcileLayout(isMobileLayout());
    }, 0);
  };
  const onFocus = (event: FocusEvent) => { if (modal && !panel.contains(event.target as Node)) focusInside(); };
  function onKey(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape' && derivePanelState(state).open) { event.preventDefault(); closePanel(); return; }
    if (event.key !== 'Tab' || !modal) return;
    const elements = [...panel.querySelectorAll<HTMLElement>('button,input,select,textarea,summary,a[href],[tabindex]')]
      .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && rendered(element));
    if (!elements.length) { event.preventDefault(); panel.focus(); return; }
    const active = doc.activeElement;
    if (event.shiftKey && (active === elements[0] || !elements.includes(active as HTMLElement))) {
      event.preventDefault(); elements[elements.length - 1].focus();
    } else if (!event.shiftKey && (active === elements[elements.length - 1] || !elements.includes(active as HTMLElement))) {
      event.preventDefault(); elements[0].focus();
    }
  }
  toggle.addEventListener('click', openPanel); close.addEventListener('click', closePanel);
  backdrop.addEventListener('click', onBackdrop); breakpoint.addEventListener('change', onLayoutSignal);
  // Native tab zoom can resize layout before matchMedia catches up. Read the
  // actual layout width on resize and retain the query event as a fallback.
  view?.addEventListener('resize', onLayoutSignal); view?.visualViewport?.addEventListener('resize', onLayoutSignal);
  doc.addEventListener('keydown', onKey); doc.addEventListener('focusin', onFocus);
  apply();
  return { setOpen, setPilot, dispose() {
    if (disposed) return;
    setOpen(false); disposed = true; modal = false;
    if (settleTimer !== undefined) view?.clearTimeout(settleTimer);
    settleTimer = undefined;
    toggle.removeEventListener('click', openPanel); close.removeEventListener('click', closePanel);
    backdrop.removeEventListener('click', onBackdrop); breakpoint.removeEventListener('change', onLayoutSignal);
    view?.removeEventListener('resize', onLayoutSignal); view?.visualViewport?.removeEventListener('resize', onLayoutSignal);
    doc.removeEventListener('keydown', onKey); doc.removeEventListener('focusin', onFocus);
    viewport.inert = false; viewport.removeAttribute('aria-hidden');
    panel.inert = false; panel.removeAttribute('aria-hidden'); panel.removeAttribute('aria-modal'); panel.removeAttribute('role');
  } };
}
