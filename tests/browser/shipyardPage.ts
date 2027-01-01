import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const template = readFileSync(new URL('../../backend/shipyard/viewer_template.html', import.meta.url), 'utf8');
const three = new URL('../../node_modules/three/', import.meta.url);

// Match shipyard.viewer.render and the app's optional embed marker.
export function shipyardPage(data: object, options?: { embed?: boolean }): string {
  const title = `${(data as { name: string }).name}: ship solids`
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#x27;');
  // Python's json.dumps escapes non-ASCII as UTF-16 code units.
  const json = JSON.stringify(data)
    .replace(/[\x7f-\uffff]/g, char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'))
    .replaceAll('<', '\\u003c');
  const [prefix, suffix] = template
    .replace('/*__SHIP_DETAIL__*/', 'const detailLayer = null;')
    .split('/*__DATA__*/');
  const html = `${prefix.replace('__TITLE__', () => title)}window.DATA = ${json};${suffix}`;
  return options?.embed ? html.replace('<body>', '<body data-embed>') : html;
}

export async function serveThree(page: Page): Promise<void> {
  const map = template.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  if (!map) throw new Error('Missing import map in viewer_template.html');
  const { imports } = JSON.parse(map[1]);
  const version = imports.three.match(/\/three@([^/]+)\//)?.[1];
  const installed = JSON.parse(readFileSync(new URL('package.json', three), 'utf8')).version;
  expect(version, `viewer_template.html loads three@${version}; node_modules has ${installed}: the specs would test a version the page does not load`).toBe(installed);
  const cdn = `https://cdn.jsdelivr.net/npm/three@${version}/`;
  expect(imports.three).toBe(`${cdn}build/three.module.js`);
  expect(imports['three/addons/']).toBe(`${cdn}examples/jsm/`);
  await page.route(`${cdn}**`, async (route) => {
    const file = route.request().url().slice(cdn.length);
    if (!file.startsWith('build/') && !file.startsWith('examples/jsm/')) return route.abort();
    await route.fulfill({
      path: fileURLToPath(new URL(file, three)),
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
}
