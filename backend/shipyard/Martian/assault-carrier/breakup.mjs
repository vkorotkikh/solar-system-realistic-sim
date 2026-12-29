import { createHullCuts } from './breakupCut.mjs';
import { launchFragment } from './breakupMotion.mjs';
import { tornRim } from './breakupRim.mjs';
import { tornPieces } from './breakupShards.mjs';

const maxFragments = 48;
const maxPerHit = 16;

// Keep each effect's stream independent so enabling a flash or repairing
// another ship cannot change the replayed debris.
export function impactRandom(seed) {
  return () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
}

export function createBreakup(group, damage) {
  const cuts = createHullCuts();
  const fragments = new Set();
  const byId = new Map(), rims = new Map();
  let bindings, last;

  function release(fragment) {
    fragments.delete(fragment);
    fragment.mesh.removeFromParent();
    // A fragment owns its copy of the faces, but borrows the ship's paint.
    fragment.mesh.geometry.dispose();
  }

  function clearRim(part) {
    const rim = rims.get(part).mesh;
    if (rim) {
      rim.removeFromParent();
      rim.geometry.dispose();
      rim.material.dispose();
    }
    rims.delete(part);
  }

  function updateRims(history) {
    const contacts = new Set();
    for (const hit of history) {
      if (hit.entryPartId) contacts.add(byId.get(hit.entryPartId));
      if (hit.exitPartId) contacts.add(byId.get(hit.exitPartId));
    }
    for (const [part, rim] of rims) {
      if (!contacts.has(part) || part.health !== rim.health) clearRim(part);
    }
    for (const part of contacts) {
      if (!part?.health || rims.has(part)) continue;
      const mesh = tornRim(part,impactRandom(17));
      if (mesh) group.add(mesh);
      rims.set(part,{mesh,health:part.health});
    }
  }

  function reset() {
    for (const part of rims.keys()) clearRim(part);
    for (const fragment of fragments) release(fragment);
    cuts.reset();
    byId.clear();
    bindings = last = undefined;
  }

  function impact(hit, animate) {
    const random = impactRandom(hit.id);
    let budget = animate ? maxPerHit : 0;
    for (const { id, health, point } of hit.parts) {
      const part = byId.get(id);
      if (!part) continue;
      const lost = cuts.cut(part,health,point,hit.direction);
      if (!lost.length || !budget) continue;
      const pieces = tornPieces(lost,Math.min(budget, health ? 7 : 12),random);
      budget -= pieces.length;
      for (const mesh of pieces) {
        if (fragments.size >= maxFragments) release(fragments.values().next().value);
        mesh.name = 'Torn fragment · ' + part.name;
        mesh.raycast = () => {};
        group.add(mesh);
        fragments.add({
          mesh, age:0, life:4 + 2.5*random(), move:launchFragment(mesh,hit,point,random),
        });
      }
    }
  }

  function bind(history) {
    bindings = damage.parts;
    for (const part of bindings) byId.set(part.id,part);
    // Restore damage older than the bounded trace history. Use the most
    // recent contact on the part to keep its remaining surface on the ray.
    if (history[0].id === 1) return;
    const before = new Map();
    for (const hit of history) for (const {id,health,loss} of hit.parts) {
      if (!before.has(id)) before.set(id,health+loss);
    }
    for (const part of bindings) {
      const health = before.get(part.id) ?? part.health;
      if (health < 1) cuts.cut(part,health,part.lastHit?.point ?? part.center,part.lastHit?.direction);
    }
  }

  function update(history, dt, reduced, paused) {
    const prior = history.indexOf(last);
    if (last && (bindings !== damage.parts || prior < 0)) reset();
    if (!history.length) return false;
    if (last !== history.at(-1)) {
      cuts.batch(() => {
        if (!last) bind(history);
        for (let i = last ? prior+1 : 0; i < history.length; ++i) {
          // Rebinding a model must not relaunch previously ejected metal.
          impact(history[i],!reduced && i > prior && i >= history.length-3);
        }
      });
      updateRims(history);
      last = history.at(-1);
    }

    for (const [part,{mesh}] of rims) if (mesh) mesh.visible = !part.launched;
    for (const fragment of fragments) {
      if (!paused) fragment.age += dt;
      if (reduced || fragment.age >= fragment.life) release(fragment);
      else if (!paused && dt) fragment.move(fragment.age);
    }
    return !paused && fragments.size > 0;
  }

  function cutSurface(id) {
    const part = byId.get(id);
    return part && (part.health < 1 || part.launched);
  }

  return { update, detach:cuts.reset, cutSurface, setActive:cuts.setActive };
}
