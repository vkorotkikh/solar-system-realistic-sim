import { Group } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addHull } from './hull.mjs';
import { addDrives } from './drives.mjs';
import { addBay } from './bay.mjs';
import { addBattery } from './battery.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };

// All components are drawn in the flight body frame. Only the GLB exporter
// changes axes. Repeated equipment shares local geometry after batching.
export function makeScirocco() {
  const ship = new Group();
  ship.name = 'Scirocco';
  ship.userData.lengthM = layout.lengthM;
  addHull(ship);
  addDrives(ship);
  addBay(ship);
  addBattery(ship);
  const repeats = new Map();
  for (const group of ship.children) {
    const family = /^(Drive|Dropship) \d+$/.exec(group.name)?.[1];
    const source = repeats.get(family);
    if (source) {
      group.clear();
      for (const mesh of source.children) {
        const copy = mesh.clone();
        copy.name = group.name + ' · ' + copy.material.name;
        group.add(copy);
      }
    } else {
      batch(group, 20, 24);
      if (family) repeats.set(family, group);
    }
  }
  return ship;
}

// Keep the troop compartments out of the flight download. The inspector
// assembles them on the same stations when the first cut is opened.
/** @param {(decks: Group) => void} [beforeBatch] Inspect individual solids for crew collisions. */
export function makeDecks(beforeBatch) {
  const decks = new Group();
  addInterior(decks);
  beforeBatch?.(decks);
  for (const group of decks.children) batch(group);
  return decks;
}
