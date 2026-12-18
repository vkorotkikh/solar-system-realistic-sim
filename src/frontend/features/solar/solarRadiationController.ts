import { fetchSolarRadiation } from './solarRadiationClient';
import { mountSolarRadiationPanel } from './solarRadiationPanel';

// The corona and its rendering worker have a separate polling and failure policy.
// Here we only sample when an inspector can be read, including while paused.
export function createSolarRadiationController(
  disclosure: HTMLDetailsElement, content: HTMLElement, controls: HTMLElement,
  origin: string, getEpoch: () => number,
) {
  const doc = disclosure.ownerDocument;
  let mu = 1;
  let displayedEpoch: number | undefined;
  let next: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  let disposed = false;
  const panel = mountSolarRadiationPanel(content, angle => {
    mu = angle;
    restart(220);
  });

  function visible() {
    return !disposed && disclosure.open && !doc.hidden && !disclosure.closest('[hidden], [inert]');
  }

  async function refresh() {
    if (!visible()) return;
    const epoch = getEpoch();
    if (epoch === displayedEpoch) {
      next = setTimeout(refresh, 500);
      return;
    }
    const owner = new AbortController();
    request = owner;
    const deadline = setTimeout(() => owner.abort(), 5500);
    try {
      const snapshot = await fetchSolarRadiation(origin, epoch, mu, owner.signal);
      if (request !== owner || !visible()) return;
      panel.show(snapshot);
      displayedEpoch = epoch;
    } catch {
      if (request === owner && visible()) {
        displayedEpoch = undefined;
        panel.unavailable();
      }
    } finally {
      clearTimeout(deadline);
      if (request === owner && visible()) {
        request = undefined;
        next = setTimeout(refresh, displayedEpoch === undefined ? 10000 : 3000);
      }
    }
  }

  function restart(delay = 0) {
    clearTimeout(next);
    request?.abort();
    request = undefined;
    displayedEpoch = undefined;
    if (visible()) {
      panel.pending();
      next = setTimeout(refresh, delay);
    }
  }

  const sync = () => restart();
  // The workspace can move the open disclosure into a tab panel after startup.
  // Ignore sibling controls and the result rows the inspector itself hides.
  const observer = new MutationObserver(changes => {
    if (changes.some(change => change.target.contains(disclosure))) sync();
  });
  observer.observe(controls, { subtree: true, attributes: true, attributeFilter: ['hidden', 'inert'] });
  disclosure.addEventListener('toggle', sync);
  doc.addEventListener('visibilitychange', sync);
  sync();
  return {
    dispose() {
      disposed = true;
      observer.disconnect();
      disclosure.removeEventListener('toggle', sync);
      doc.removeEventListener('visibilitychange', sync);
      restart();
      panel.dispose();
    },
  };
}
