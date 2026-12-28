import { createShipyard } from '../../../src/frontend/features/starship/shipyard';

// Stands in for main.ts, which connects the layer to the tab strip and the flight controller.
const calls: string[] = [];
const backendOrigin = new URLSearchParams(location.search).get('backend') ?? import.meta.env.VITE_BACKEND_ORIGIN;
const lifetime = new AbortController();
const shipyard = createShipyard({
  shell: document.getElementById('viewport-shell')!, backendOrigin, signal: lifetime.signal,
  fly: ship => calls.push('fly ' + ship.id),
  onInspect: open => calls.push('inspect ' + open),
});
shipyard.setActive(true);

const api = { shipyard, calls, abort: () => lifetime.abort() };
declare global { interface Window { __shipyard: typeof api } }
window.__shipyard = api;
