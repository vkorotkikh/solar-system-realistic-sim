// Extract the real label code once per suite. The direction and scale tests also
// execute the page's body assembly and render stages with their own scene doubles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const ts = require('typescript');
export const THREE = require('three');
const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const sf = ts.createSourceFile('main.ts', source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
const main = sf.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'startSimulation');
assert.ok(main?.body, 'actual startSimulation body exists');
export const statements = main.body.statements;
export const text = n => { assert.ok(n); return source.slice(n.getStart(sf), n.getEnd()); };
export const variable = name => statements.find(n => ts.isVariableStatement(n) && n.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name));
export const fn = name => statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);

const radiusSource = text(fn('bodyBaseRadiusAu'));
const labelSource = [variable('labelWorldPosition'), fn('updateLabels')].map(text).join('\n');
export const updateSource = [radiusSource, labelSource].join('\n');

export function frameSource() {
  const begin = statements.indexOf(variable('bodyNodes'));
  const end = statements.indexOf(fn('createBodyNode'));
  assert.ok(begin >= 0 && end > begin);
  const bodySource = statements.slice(begin, end + 1).map(text).join('\n');
  const lifecycle = variable('frameLifecycle').declarationList.declarations[0].initializer;
  assert.ok(ts.isCallExpression(lifecycle) && ts.isObjectLiteralExpression(lifecycle.arguments[0]));
  const stages = lifecycle.arguments[0].properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(sf) === 'stages');
  assert.ok(stages && ts.isArrayLiteralExpression(stages.initializer));
  const assembly = statements.find(n => ts.isForOfStatement(n) && text(n).includes('createBodyNode(body);') && text(n).includes('solarSystemGroup.add(bodyNodes.get(body.id));'));
  assert.ok(assembly, 'actual body assembly loop exists');
  return {
    assembly: [radiusSource, bodySource, labelSource, text(assembly)].join('\n'),
    stages: text(stages.initializer),
  };
}

export function labelMetrics(sprite, node, camera, radius, viewportHeight) {
  const center = sprite.getWorldPosition(new THREE.Vector3());
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const top = center.clone().addScaledVector(up, sprite.scale.y / 2).project(camera);
  const bottom = center.clone().addScaledVector(up, -sprite.scale.y / 2).project(camera);
  // The gap is measured from the sphere's limb, d*tan(asin(r/d)) in the centre's depth plane, not from r.
  const bodyCenter = node.getWorldPosition(new THREE.Vector3());
  const depth = -bodyCenter.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const bodyTop = bodyCenter.addScaledVector(up, depth * Math.tan(Math.asin(radius / depth))).project(camera);
  return { pixelHeight: (top.y - bottom.y) * viewportHeight / 2,
    gapPixels: (bottom.y - bodyTop.y) * viewportHeight / 2,
    aspect: sprite.scale.x / sprite.scale.y };
}

export function footprint(draw) {
  assert.ok(Math.abs(draw.pixelHeight - 40) < 1e-8, `label height=${draw.pixelHeight} CSS px`);
  assert.ok(Math.abs(draw.gapPixels - 8) < 1e-8, `body clearance=${draw.gapPixels} CSS px`);
  assert.equal(draw.aspect, 4);
}
