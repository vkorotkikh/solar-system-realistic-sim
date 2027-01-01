import { createShipyard } from '../../../src/frontend/features/starship/shipyard';

// Stands in for main.ts, which connects the layer to the tab strip and the flight controller.
const calls: string[] = [];
const launches: object[] = [];
const backendOrigin = new URLSearchParams(location.search).get('backend') ?? import.meta.env.VITE_BACKEND_ORIGIN;
const lifetime = new AbortController();
const shipyard = createShipyard({
  shell: document.getElementById('viewport-shell')!, backendOrigin, signal: lifetime.signal,
  fly({ vehicle, ...destination }) {
    calls.push('fly ' + vehicle.id);
    launches.push({ id: vehicle.id, ...destination });
  },
});
shipyard.setActive(true);

const api = { shipyard, calls, launches, abort: () => lifetime.abort() };
declare global { interface Window { __shipyard: typeof api } }
window.__shipyard = api;
