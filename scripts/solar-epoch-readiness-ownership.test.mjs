// FE-EPOCH-RANGE: readiness is advisory; callback reentry cannot replace request ownership.
// Report: agent-notes/CONSOLIDATED_MARKDOWN_ISSUE_AUDIT_2026-10-24.md
// Actual clients/controller; scoped call-through observation and owned transport/timers only.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { SolarPhysicsClient } from '../src/frontend/features/solar/solarPhysicsClient.ts';
import { JD, OUTSIDE, deferred, fixture, flush, payload, response } from './solar-epoch.fixtures.mjs';

for (const [preparedJd, actualJd, expectedCount] of [[OUTSIDE, JD, 2], [JD, OUTSIDE, 1]]) {
  test(`review: prepared admission for ${preparedJd} cannot govern actual epoch ${actualJd}`, async () => {
    await fixture({ controller: false }, async f => {
      await f.refresh();
      const prepared = f.client.epochRangeReadiness(preparedJd);
      await f.client.maybeRefresh(actualJd, false, prepared);
      assert.equal(f.physics.length, expectedCount, 'recompute admission for actual JD/current tuple');
      if (actualJd === JD) assert.equal(f.retained(), JD);
      else assert.equal(f.status().epochRangeBlocked.baseUrl, 'http://owned-a.invalid');
    });
  });
}

for (const useController of [false, true]) test(`review: readiness callback replacement remains owner (controller=${useController})`, async () => {
  await fixture({ controller: useController, holdRealtime: useController }, async f => {
    await f.refresh(); f.state.julianDate = JD; await f.advance(1);
    const body = deferred(); f.setHandler(() => body.promise);
    let hookCalls = 0;
    f.hooks.onBase = () => {
      f.hooks.onBase = null; hookCalls++;
      f.state.julianDate = JD + 1;
      f.start(true);
    };
    f.start(true); await flush();
    assert.equal(hookCalls, 1);
    body.resolve(response(payload(JD + 1))); await flush();
    assert.equal(f.retained(), JD + 1, 'outer caller cannot retire the callback-owned replacement');
    assert.equal(f.physics.length, 2, 'no superseded outer transport');
    assert.equal(f.status().inFlight, false);
    assert.equal(f.status().lastFailure, null);
  });
});

for (const useController of [false, true]) test(`review: readiness callback disposal stays retired (controller=${useController})`, async () => {
  await fixture({ controller: useController, holdRealtime: useController }, async f => {
    await f.refresh(); f.state.julianDate = JD; await f.advance(1);
    const publicationCount = f.publications.length;
    let hookCalls = 0;
    f.hooks.onBase = () => { f.hooks.onBase = null; hookCalls++; f.dispose(); };
    const original = SolarPhysicsClient.prototype.maybeRefresh;
    let callsAfterDisposal = 0;
    SolarPhysicsClient.prototype.maybeRefresh = function (...args) {
      if (this.disposed) callsAfterDisposal++;
      return original.apply(this, args);
    };
    try {
      f.start(true);
      await flush();
    } finally {
      SolarPhysicsClient.prototype.maybeRefresh = original;
    }
    assert.equal(hookCalls, 1);
    assert.equal(f.physics.length, 1);
    assert.equal(f.status().disposed, true);
    assert.equal(f.status().inFlight, false, 'disposal cannot be undone during readiness');
    assert.equal(callsAfterDisposal, 0, 'no wrapper client call after disposal');
    assert.equal(f.publications.length, publicationCount, 'no wrapper publication after disposal');
  });
});

test('review: changed-base callback may retire the tuple before outer readiness returns', async () => {
  await fixture({ controller: true, holdRealtime: true }, async f => {
    await f.refresh(); f.state.julianDate = JD; await f.advance(1);
    const body = deferred(); f.setHandler(() => body.promise);
    f.hooks.onBase = () => {
      f.hooks.onBase = null;
      f.setBase('http://owned-b.invalid');
      f.state.julianDate = JD + 1;
      f.start(true);
    };
    let outerError;
    try { f.start(true); } catch (error) { outerError = error; }
    body.resolve(response(payload(JD + 1))); await flush();
    assert.equal(outerError, undefined, 'tuple disappearance cannot throw during readiness');
    assert.equal(f.physics.length, 2, 'only the changed-base replacement is dispatched');
    assert.equal(new URL(f.physics[1].url).origin, 'http://owned-b.invalid');
    assert.equal(f.retained(), JD + 1);
    assert.equal(f.status().inFlight, false);
    assert.equal(f.status().epochRangeBlocked, null);
  });
});
