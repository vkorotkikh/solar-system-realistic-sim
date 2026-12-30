// Regression: ISSUE-001 — the gallery sent all states to the same default model.
// Found by /qa on 2026-12-30
// Report: .gstack/qa-reports/run-20261230T191546Z/qa-report-precursor-2026-12-30.md
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('gallery links preserve the pictured state and use the built viewer', () => {
  const html = readFileSync(new URL('gallery.html',import.meta.url),'utf8');
  const cards = html.split('<article>').slice(1);
  for (const [name,target] of Object.entries({
    'survey-alternate':'?state=1#survey', 'hauler-tool':'?state=2#hauler',
    touchdown:'?state=1#arcadia', unloading:'?state=2#arcadia',
    'carrier-bay':'?bay#carrier', 'utility-bay':'?bay#utility',
    'works-alternate':'?state=1#works',
  })) {
    const card = cards.find(text=>text.includes('views/'+name+'.jpg'));
    assert.ok(card?.includes('href="index.html'+target+'"'),name);
  }
});
