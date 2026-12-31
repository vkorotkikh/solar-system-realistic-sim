// The offline viewer uses the flight meshes and the same interlocks and integrator.
// A local Mars-only field keeps the preview independent of ephemeris downloads.
import { Group, MathUtils, PointLight, Vector3 } from 'three';
import { J2000_JD } from '../../../../src/constants.ts';
import { MarsFlight, ship } from '../../../../src/frontend/features/flight/marsFlight.ts';
import { isDoorPart, rigDoors } from '../../../../src/frontend/features/flight/doorRig.ts';
import { createBerth } from '../../../../src/frontend/features/flight/interior/hangar.ts';
import { levels, floorZ, liftLanding, pitch } from '../../../../src/frontend/features/flight/interior/cutter.ts';
import { createFlyingKite, placeKiteAtBay } from '../../../../src/frontend/features/flight/interior/kitePose.ts';

export function bayPreview(hull, meshes, controls, redraw) {
  const $ = id => document.getElementById(id);
  const slides = meshes.filter(isDoorPart).map(rigDoors);
  const group = new Group();
  group.position.z = ship.hangar.centreZM;
  hull.add(group);
  const light = new PointLight(0xd9eeff, 2.1, 95, 0);
  light.position.set(-8, -30, 17);
  group.add(light);
  let berth, cutter, flight, animation, lastOpening = 0;
  let cut = true;
  const stop = $('kite-stop');
  $('kite-mass').textContent = '≈ ' + (ship.corvette.massKg / 1000).toLocaleString('en-US') + ' t';
  $('kite-length').textContent = ship.corvette.lengthM + ' m';
  $('kite-beam').textContent = ship.corvette.beamM + ' m';
  const deckNumber = index => String(index+1).padStart(2,'0');
  levels.forEach(([label], index) => stop.add(new Option(deckNumber(index)+' · '+label, index)));
  function inspect() {
    cutter.setCutaway(cut);
    const active = cut && stop.value !== '' ? Number(stop.value) : null;
    cutter.select(active);
    $('kite-lift').textContent = 'Lift at D' + deckNumber(liftLanding(active));
    stop.disabled = !cut;
    $('picked').hidden = true;
    $('section').textContent = cut ? 'Show hull' : 'Show cutaway';
    redraw();
  }
  stop.onchange = inspect;
  $('section').onclick = () => { cut = !cut; inspect(); };
  function pickDeck(point) {
    if (!cut) return;
    const z = cutter.root.worldToLocal(point).z;
    const index = levels.length - 1 - Math.floor((z - floorZ(0) + .22) / pitch);
    if (!levels[index]) return;
    stop.value = String(index);
    inspect();
    return stop.selectedOptions[0].text;
  }
  function moveDoors(opening) {
    if (lastOpening === opening) return;
    for (const slide of slides) slide(opening);
    lastOpening = opening;
  }
  function reset(mode, open) {
    cancelAnimationFrame(animation);
    flight = undefined;
    $('preview').textContent = 'Preview launch';
    $('doors').disabled = false;
    $('bay-state').textContent = 'Rear hangar';
    const solo = mode === 'kite';
    const docked = mode === 'hangar' && open;
    moveDoors(docked ? 1 : 0);
    group.visible = solo || docked;
    if (!group.visible) return;
    if (!cutter) {
      cutter = createFlyingKite();
      berth = createBerth();
      group.add(cutter.root, berth.root);
    }
    berth.root.visible = !solo;
    berth.update(0, 0, false);
    light.visible = !solo;
    cutter.root.position.set(0,0,0);
    cutter.root.quaternion.identity();
    cutter.updateJets();
    if (solo) inspect();
    else { cutter.setCutaway(false); cutter.select(null); }
  }

  function play(open) {
    reset('hangar', true);
    $('preview').textContent = 'Reset bay';
    $('doors').disabled = true;
    const mars = { name:'Mars', centre:new Vector3(), mu:4.28284e13, radius:3389500 };
    flight = new MarsFlight(J2000_JD, () => [mars]);
    const bay = flight.bay;
    flight.operateBay('vent');
    flight.advance(bay.ventSeconds);
    flight.operateBay('open');
    if (open) flight.advance(12);
    moveDoors(bay.doors);
    let last = performance.now(), pan = 0, tilt = 0;
    const up = new Vector3(0,1,0);
    const across = new Vector3(1,0,0);
    function step(now) {
      const dt = MathUtils.clamp((now - last) / 1000, 0, .5);
      last = now;
      if (bay.can('deploy', flight.baySafe)) flight.operateBay('deploy');
      if (bay.can('launch', flight.baySafe)) flight.operateBay('launch');
      flight.advance(dt * (bay.operation === 'open' ? 5 : 10));
      moveDoors(bay.doors);
      berth.update(bay.release, bay.y, bay.launched);
      placeKiteAtBay(cutter.root, flight);
      cutter.updateJets(flight);
      const distance = Math.max(0, -cutter.root.position.y);
      const detail = bay.launched ? ' · ' + distance.toFixed(1) + ' m out'
        : bay.pitch ? ' · ' + MathUtils.radToDeg(bay.pitch).toFixed(1) + '°' : '';
      $('bay-state').textContent = bay.status + detail;
      // Look up through the opening as the bow turns toward us. Sweep to
      // the side as it clears the sill, preserving manual orbit and zoom.
      const next = MathUtils.smoothstep(distance, 5, 100);
      const angle = bay.pitch * .16;
      const eye = controls.object.position.sub(controls.target)
        .applyAxisAngle(across, angle - tilt).applyAxisAngle(up, (next - pan) * 1.03);
      const padding = controls.object.aspect < 1.3 ? .45 : .12;
      eye.multiplyScalar((1 + padding * next) / (1 + padding * pan));
      controls.target.z = distance * .77;
      eye.add(controls.target);
      controls.update();
      pan = next;
      tilt = angle;
      redraw();
      if (distance < 144) animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }
  return { group, reset, play, pickDeck, get playing() { return !!flight; } };
}
