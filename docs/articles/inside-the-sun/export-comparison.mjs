// Bundle the original captures into one HTML file that works offline without a checkout.
import { readFileSync, writeFileSync } from 'node:fs';

const source = readFileSync(new URL('compare.html', import.meta.url), 'utf8');
const directory = new URL('../../../records/audits/2026-12-17-sun-model-cf6935d-evidence/', import.meta.url);
const images = {};
for (const view of ['moving', 'mature', 'zoom', 'wide', 'disc', 'close', 'arc']) {
  for (const version of ['main', 'revised']) {
    const name = version + '-' + view + '.png';
    images[name] = readFileSync(new URL(name, directory), 'base64');
  }
}
const output = source.replace('const embedded = {};', 'const embedded = ' + JSON.stringify(images) + ';');
if (source === output) throw new Error('Missing comparison image map');
writeFileSync(process.argv[2] || 'sun-comparison.html', output, { flag: 'wx' });
