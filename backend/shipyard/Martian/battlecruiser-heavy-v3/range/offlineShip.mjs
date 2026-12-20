import { readFileSync } from 'node:fs';

// Read the JSON without evaluating any of the offline page's scripts.
export function readOfflineShip(page = 'index.html') {
  const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
  const marker = page === 'views/shipyard.html' ? 'window.DATA = ' : 'window.shipData=';
  const start = html.indexOf(marker);
  const end = html.indexOf(';</script>', start);
  if (start < 0 || end < 0) throw new Error(`Missing embedded ship data in ${page}`);
  return JSON.parse(html.slice(start + marker.length, end));
}
