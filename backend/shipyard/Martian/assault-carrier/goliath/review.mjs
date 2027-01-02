// Build a portable drawing board. Chromium disallows exporting canvas pixels
// from sibling file:// images, so include each JPEG once in the offline copy.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = new URL('../goliath-review.html',import.meta.url);
const output = new URL('../../../../../artifacts/goliath/',import.meta.url);
const html = readFileSync(page,'utf8').replace(/views\/goliath-[a-z-]+\.jpg/g, path =>
  'data:image/jpeg;base64,'+readFileSync(new URL(path,page),'base64'));
mkdirSync(output,{recursive:true});
const target = new URL('index.html',output);
writeFileSync(target,html);
console.log('Wrote '+fileURLToPath(target));
