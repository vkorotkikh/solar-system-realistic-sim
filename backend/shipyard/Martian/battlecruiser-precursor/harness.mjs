import { Group } from 'three';
import { block, drum } from './forms.mjs';
import { fit } from './machinery.mjs';

const sides = [-1, 1];

// The shared instrument rack bolts to the flat forecastle of Pavonis.
// Acheron sinks it into the keel of the lower bow, ahead of the belly turret.
export function addHarness(root) {
  const tray = instrumentRack();
  tray.position.set(0, -4, 414);
  root.add(tray);
}

export function addKeelHarness(root) {
  const tray = instrumentRack(false);
  tray.position.set(0, -30.8, 381.5);
  root.add(tray);
}

// Everything on the rack looks down or ahead. Its tanks and cables are inside.
function instrumentRack(withHatches = true) {
  const tray = new Group();
  block(tray, 'black', 0, -.26, 17.5, 35.9, 1.02, 35);
  for (const z of [1, 10, 16, 28.5, 34.4]) block(tray, 'slate', 0, -.98, z, 34.9, .61, .48);
  for (const s of sides) {
    // Raised rails protect the instruments without enclosing the rack.
    block(tray, 'slate', s*17.54, -1.34, 17.5, 1.1, 2.95, 34.9);
    block(tray, 'steel', s*18.08, -2.55, 17.5, .85, 1.36, 34.75);
    block(tray, 'oxide', s*18.55, -2.2, 17.5, .16, .4, 34.75);
    dome(tray, s*13.5, 24.5, 2.3);
    dome(tray, s*6.2, 31.4, 1.5);
    panel(tray, 'array', s*8.4, 8.6, 14.6, 12);
    // On Acheron the aft chin guns occupy these two bays.
    if (withHatches) panel(tray, 'hatch', s*6.4, 22.3, 7, 8.4);
    panel(tray, 'panel', s*13.4, 31.7, 7, 4.6);
  }
  return tray;
}

// Hang a bay fitting on the underside of the tray.
function panel(tray, kind, x, z, w, l) {
  const bay = new Group();
  bay.position.set(x, -.75, z);
  bay.rotation.z = Math.PI;
  tray.add(bay);
  fit(bay, kind, w, l);
}

// Tracking camera behind a sliding hood.
function dome(tray, x, z, r) {
  for (const [finish, q, y, h, top] of [['steel',r,-1.2,1,r], ['oxide',r*.94,-1.8,.2,r*.94], ['plate',r*.5,-2.4,1.1,r*.88], ['black',r*.42,-3,.2,r*.42]]) {
    drum(tray, finish, x, y, z, q, h, 12, top).rotation.x = -Math.PI/2;
  }
}
