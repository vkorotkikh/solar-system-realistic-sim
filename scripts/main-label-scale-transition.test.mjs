// FE-LABEL-SCALE transition-only probe. Actual main slices and actual catalog/Three;
// renderer, quadtree and other nonlabel dependencies are explicitly inert doubles.
// Current sceneAnnotations owns screen-up placement, a 40 CSS-pixel height,
// and an 8 CSS-pixel gap outside the displayed body's limb in either scale mode.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createSolarSystemCatalog } from '../src/sim/catalog';
import { createBodyIdResolver } from '../src/frontend/app/stateStore';
import { declutterLabels, labelScreenRect, updateBodyLabel } from '../src/frontend/app/sceneAnnotations';
import { THREE, ts, statements, text, fn, frameSource, labelMetrics, footprint } from './main-label.fixtures.mjs';

const { assembly, stages } = frameSource();
const scaleSource = text(fn('applyScaleMode'));
const listener = statements.find(n => ts.isExpressionStatement(n) && text(n).startsWith("dom.toggleRealisticScale.addEventListener('change',"));
assert.ok(listener, 'actual scale checkbox listener exists');
const catalog = createSolarSystemCatalog();
const selected = ['sun', 'venus', 'earth'].map(id => {
  const body = catalog.bodies.find(b => b.id === id);
  assert.ok(body && Number.isFinite(body.displayRadiusAu) && Number.isFinite(body.realRadiusAu));
  assert.notEqual(body.displayRadiusAu, body.realRadiusAu);
  return body;
});

function harness(realistic = false) {
  const noop = () => {};
  const simState = { useRealisticScale: realistic, julianDate: 2451545, focusedBodyId: 'sun' };
  const camera = new THREE.PerspectiveCamera(58, 1, .0001, 20000);
  camera.up.set(0, 0, 1); camera.position.set(10, 6, 3); camera.lookAt(0, 0, 0);
  const scene = new THREE.Scene(), solarSystemGroup = new THREE.Group(); scene.add(solarSystemGroup);
  const owned = new Set();
  const ownDisposable = item => { owned.add(item); return item; };
  const geometryCache = Object.fromEntries(['sun','planet','moon'].map(k => [k,ownDisposable(new THREE.SphereGeometry(1,8,6))]));
  // Only the retained setRadius/update/light interface is simulated; no terrain/GPU claim.
  class InertQuadtree {
    constructor(id, radius) { this.group = new THREE.Group(); this.radius = radius; this.id = id; }
    setRadius(radius) { this.radius = radius; }
    update() {}
    setLightDirection() {}
    dispose() {}
  }
  const calls = [];
  let onScaleChange;
  let runtime;
  let onControls = noop;
  let draws = [];
  const startup = { signal: new AbortController().signal };
  const toggle = { checked: realistic, addEventListener(event, handler, options) {
    assert.equal(event, 'change'); assert.equal(options.signal, startup.signal);
    assert.equal(onScaleChange, undefined); onScaleChange = handler;
  } };
  const bindings = { ...THREE, earthTree: undefined, earthNavigation: undefined, earthApproach: undefined, earthDepth: undefined, applyEarthDepth: noop, terrainSession: undefined, updateEarthSurface: noop, updateBodyLabel, labelScreenRect, declutterLabels, updateZoomStatus: noop, ownDisposable, geometryCache, simState, camera, scene, solarSystemGroup,
    isEarthMoonBody: createBodyIdResolver(catalog).isEarthMoonBody,
    bodyById: new Map(selected.map(b => [b.id,b])),
    document: { createElement: () => ({ width:0, height:0, getContext:() => null }) },
    BODY_LOCAL_SPIN_AXIS: new THREE.Vector3(0,1,0), PLANET_COLORS: {}, sunTexture:null,
    catalog: { bodies:selected }, showMoons:false, PlanetQuadtree:InertQuadtree, earthFeatures:{globe:false}, startup,
    sunCtrl: { createSunMaterial:()=>null, initSunVisuals:noop, onScaleChange:()=>calls.push(['sun']), update:noop, getWarpState:()=>null, maybeRefreshPhysics:noop },
    asteroidBeltRenderer: { setScaleMode:v=>calls.push(['asteroids',v]) },
    kuiperBeltRenderer: { setScaleMode:v=>calls.push(['kuiper',v]) },
    applyBeltVisibility:()=>calls.push(['belts']),
    focusBody:(id,immediate)=>calls.push(['focus',id,immediate]),
    timeController: { advanceLocalTime:noop, updateHud:noop }, updateModelState:noop, updateBodyRotations:noop,
    syncAsteroidBeltInputs:noop, kuiperBeltUpdater:{update:noop}, applyMetricDisplayOffsets:noop, applyMoonAltitudeDisplay:noop, applyMoonOrbitLineDisplay:noop, faceMoonTowardEarth:noop, updateEarthSatellites:noop, refreshMoonOrbitLines:noop, updateObservedField:noop,
    model:{update:noop}, updateFollowTarget:noop, flight: undefined, shipyard: undefined, viewportCamera:{applyPendingActions:noop},
    backgroundStars:{position:new THREE.Vector3()}, controls:{ target:new THREE.Vector3(), update:()=>onControls() },
    updateCameraClipPlanes:noop, refreshBodyInfoDistance:noop, refreshMoonStatus:noop, AU_KM:149597870.7,
    dom:{toggleRealisticScale:toggle,toggleLabels:{checked:true},statusZoom:null},
    renderer:{domElement:{clientHeight:900},render() {
      scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
      draws = runtime.labels.map(entry => {
        const node = runtime.bodyNodes.get(entry.bodyId), sprite = entry.sprite;
        return { id:entry.bodyId, ...labelMetrics(sprite, node, camera,
          runtime.bodyMeshes.get(entry.bodyId).userData.isQuadtree
            ? runtime.bodyMeshes.get(entry.bodyId).userData.quadtree.radius
            : runtime.bodyMeshes.get(entry.bodyId).scale.x, 900),
          delta:sprite.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse).sub(node.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse)) };
      });
    }},
  };
  const js = ts.transpileModule(`${assembly}\n${scaleSource}\n${text(listener)}\nconst frameStages=${stages};\nreturn {labels,bodyNodes,bodyMeshes,frameStages};`, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
  runtime = Function(...Object.keys(bindings),js)(...Object.values(bindings));
  assert.equal(runtime.labels.length,3);
  return { runtime, simState, calls, camera,
    setLabelsVisible(value) { bindings.dom.toggleLabels.checked = value; },
    toggle(value) { toggle.checked=value; onScaleChange(); assert.equal(simState.useRealisticScale,value); },
    frame(change=noop) { onControls=change; for(const stage of runtime.frameStages)stage.run({timestamp:100,deltaSeconds:0}); return draws; },
    radius(id) { const mesh=runtime.bodyMeshes.get(id); return mesh.userData.isQuadtree ? mesh.userData.quadtree.radius : mesh.scale.x; },
    dispose() { for(const item of owned)item.dispose(); },
  };
}
function run(realistic, exercise) { const h=harness(realistic); try { exercise(h); } finally { h.dispose(); } }
function above(draw) { assert.ok(Math.abs(draw.delta.x)<1e-12); assert.ok(draw.delta.y>0); assert.ok(Math.abs(draw.delta.z)<1e-12); }
function assertPlacement(h, draws, realistic) {
  for (const body of selected) {
    assert.equal(h.radius(body.id), realistic ? body.realRadiusAu : body.displayRadiusAu, body.id);
    const draw = draws.find(entry => entry.id === body.id);
    assert.ok(draw, body.id);
    above(draw);
    footprint(draw);
  }
}

for (const initial of [false, true]) {
  test(`checkbox preserves Sun, Venus and Earth label clearance from ${initial ? 'realistic to display' : 'display to realistic'}`, () => run(initial, h => {
    assertPlacement(h, h.frame(), initial);
    h.toggle(!initial);
    for (const body of selected) {
      assert.equal(h.radius(body.id), initial ? body.displayRadiusAu : body.realRadiusAu, body.id);
    }
    const draws = h.frame(() => { h.camera.position.set(-10, 4, 6); h.camera.lookAt(0, 0, 0); });
    assertPlacement(h, draws, !initial);
  }));
}
test('scale change preserves Sun/belt/focus notifications and changes all rendered radii', () => run(false, h => {
  h.toggle(true);
  assert.deepEqual(h.calls, [['sun'], ['asteroids', true], ['kuiper', true], ['belts'], ['focus', 'sun', true]]);
  for (const body of selected) assert.equal(h.radius(body.id), body.realRadiusAu);
}));
test('repeated unchanged display events preserve projected clearance and direction', () => run(false, h => {
  for (let i = 0; i < 3; i++) { h.toggle(false); for (const draw of h.frame()) { above(draw); footprint(draw); } }
}));
test('returning to startup display mode restores placement', () => run(false, h => {
  const first = h.frame(); h.toggle(true); h.frame(); h.toggle(false);
  const restored = h.frame();
  for (let i = 0; i < restored.length; i++) {
    above(restored[i]); footprint(restored[i]);
    assert.ok(restored[i].delta.distanceTo(first[i].delta) < 1e-12);
  }
}));
test('toggles preserve label identity, resources, hidden-label choice and catalog inputs', () => run(false, h => {
  const before = JSON.stringify(selected);
  h.frame();
  const entries = h.runtime.labels.map(({ sprite, bodyId }) => ({ bodyId, sprite, material: sprite.material, map: sprite.material.map, parent: sprite.parent }));
  h.setLabelsVisible(false);
  for (const mode of [true, false, true]) {
    h.toggle(mode); h.frame();
    for (const old of entries) {
      const entry = h.runtime.labels.find(e => e.bodyId === old.bodyId);
      assert.equal(entry.sprite, old.sprite); assert.equal(entry.sprite.material, old.material);
      assert.equal(entry.sprite.material.map, old.map); assert.equal(entry.sprite.parent, old.parent);
      assert.equal(entry.sprite.visible, false);
    }
  }
  h.setLabelsVisible(true);
  for (const draw of h.frame()) { above(draw); footprint(draw); }
  assert.equal(JSON.stringify(selected), before);
}));
