import { Group, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { hullScale } from './scale.mjs';
import { outerFrames } from './structure.mjs';
import { addHull } from './hull.mjs';
import { addDrives } from './drives.mjs';
import { batchSkiff } from './skiffPDC.mjs';
import { addBay } from './bay.mjs';
import { addBattery } from './battery.mjs';
import { carrierDecks } from './deckTour.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };

// All components are drawn in the flight body frame. Only the GLB exporter
// changes axes. Repeated equipment shares local geometry after batching.
export function makeScirocco() {
  const ship = new Group();
  ship.name = 'Scirocco';
  ship.userData.lengthM = layout.lengthM;
  ship.userData.dryMassT = layout.dryMassT;
  addHull(ship);
  outerFrames(ship);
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
        if (copy.isMesh) copy.name = group.name + ' · ' + copy.material.name;
        group.add(copy);
      }
    } else {
      if (family === 'Dropship') batchSkiff(group);
      else batch(group, 20, 24);
      if (family) repeats.set(family, group);
    }
  }
  ship.scale.setScalar(hullScale);
  for (const group of ship.children) {
    if (group.name.startsWith('Dropship ')) group.scale.setScalar(1 / hullScale);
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
  for (const group of decks.children) {
    if (!group.userData.fittings) {
      batch(group);
      continue;
    }
    // Split before batching so a walk renders just one deck. Reuse geometry
    // for matching barracks and cabins while retaining individual colliders.
    const floors = new Map(), templates = new Map();
    const center = new Vector3();
    const parts = group.children.slice();
    group.clear();
    for (const part of parts) {
      const geo = part.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      part.updateMatrix();
      const z = geo.boundingBox.getCenter(center).applyMatrix4(part.matrix).z;
      const deck = carrierDecks.find(d => z >= d.z - .001);
      if (!floors.has(deck)) {
        const floor = new Group();
        floor.name = deck.id;
        floor.userData.deck = deck.id;
        floors.set(deck, floor);
      }
      floors.get(deck).add(part);
    }
    for (const [deck, floor] of floors) {
      const first = templates.get(deck.name);
      if (first) {
        floor.clear();
        for (const mesh of first.children) floor.add(mesh.clone());
        floor.position.z = deck.z - first.userData.station;
      } else {
        // The armor over the watch lifts off for the floor plan only.
        const panels = floor.children.filter(part => part.userData.canopy);
        let canopy;
        if (panels.length) {
          canopy = new Group();
          canopy.name = 'CIC overhead armor';
          canopy.userData.canopy = true;
          canopy.add(...panels);
          batch(canopy);
        }
        batch(floor);
        if (canopy) floor.add(canopy);
        floor.userData.station = deck.z;
        templates.set(deck.name, floor);
      }
      group.add(floor);
    }
  }
  return decks;
}
