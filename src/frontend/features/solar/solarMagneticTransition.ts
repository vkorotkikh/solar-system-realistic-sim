import type { BufferGeometry, Group, Line, LineBasicMaterial, Object3D } from 'three';
import { solarBlendProgress } from './solarFeatureBlending';
import { applySolarGeometryFrame, type SolarFrameContext } from './solarFrame';
import { createMagneticFieldLines, disposeMagneticFieldGroup, updateMagneticFieldLines } from './solarMagnetics';
import type { SolarPhysicsStatePayload } from './solarPhysicsClient';

type Pfss = SolarPhysicsStatePayload['pfss_field_lines'];
interface Solution {
  signature: string;
  activity: number;
  frame?: SolarFrameContext;
  pfss?: Pfss;
}
interface Field {
  solution: Solution;
  group: Group;
}

function retire(field: Field | null) {
  if (!field) return;
  field.group.removeFromParent();
  disposeMagneticFieldGroup(field.group);
}

/**
 * PFSS traces have no stable correspondence between solutions. Cross-fade
 * whole fields, carrying each from its own epoch. Keep at most two groups
 * and a single unbuilt replacement, even when seeks outpace the animation.
 */
export function createSolarMagneticTransition(node: Object3D, getRadiusAu: () => number, durationMs: number) {
  let outgoing: Field | null = null;
  let incoming: Field | null = null;
  let pending: Solution | null = null;
  let startMs = 0;

  function mount(solution: Solution): Field {
    const group = createMagneticFieldLines(getRadiusAu(), solution.activity, {
      physicsState: solution.pfss ? { pfss_field_lines: solution.pfss } : null
    });
    group.userData.bodyId = 'sun-magnetic-field';
    group.userData.solarLayer = 'pfss';
    group.userData.solarGeometrySource = solution.pfss ? 'backend_synthetic_uncalibrated' : 'procedural';
    node.add(group);
    return { solution, group };
  }

  function setTarget(activity: number, frame: SolarFrameContext | undefined, data: Pfss, nowMs: number) {
    // Only admitted synthetic lines may reach the renderer. A different
    // solution can arrive at the same epoch without a reliable solution ID.
    const pfss = frame ? data : undefined;
    const signature = pfss
      ? `pfss:${frame?.jdTdb}:${JSON.stringify(pfss.lines)}`
      : `analytic:${Math.round(activity * 12)}`;
    pending = null;
    if (signature === incoming?.solution.signature) return;
    if (outgoing && outgoing.solution.signature === signature) {
      // smoothstep(1 - t) = 1 - smoothstep(t). Reverse in place without
      // rebuilding either endpoint or changing their current opacities.
      [incoming, outgoing] = [outgoing, incoming];
      startMs = nowMs - (durationMs - (nowMs - startMs));
      return;
    }
    pending = { signature, activity, frame, pfss };
  }

  function update(jd: number, timeSec: number, activity: number, enabled: boolean, skipBlend: boolean) {
    const nowMs = timeSec * 1000;
    const instant = !enabled || skipBlend;
    let alpha = outgoing && !instant ? solarBlendProgress(startMs, nowMs, durationMs) : 1;
    if (outgoing && alpha === 1) {
      retire(outgoing);
      outgoing = null;
    }
    // Replacing an invisible arrival is safe. Once both fields contribute,
    // let the fade finish before allocating the newest requested solution.
    if (pending && (!outgoing || alpha === 0)) {
      if (instant || outgoing) retire(incoming);
      else outgoing = incoming;
      incoming = mount(pending);
      pending = null;
      startMs = nowMs;
      alpha = outgoing ? 0 : 1;
    }

    function draw({ group, solution }: Field, weight: number) {
      applySolarGeometryFrame(group, solution.frame ?? { inputFrame: 'IAU_SUN', jdTdb: jd }, jd);
      group.visible = enabled;
      if (!enabled) return;
      // Recompute the ordinary pulse from baseOpacity before applying the
      // blend, so repeated draws at a frozen time never compound its weight.
      updateMagneticFieldLines(group, timeSec, activity);
      if (weight < 1) {
        for (const line of group.children as Line<BufferGeometry, LineBasicMaterial>[]) {
          line.material.opacity *= weight;
        }
      }
    }
    if (outgoing) draw(outgoing, 1 - alpha);
    if (incoming) draw(incoming, alpha);
  }

  function rescale() {
    // Display height is nonlinear. Reproject both solutions without touching
    // their start time, pulse seeds or a newer queued solution.
    if (outgoing) {
      retire(outgoing);
      outgoing = mount(outgoing.solution);
    }
    if (incoming) {
      retire(incoming);
      incoming = mount(incoming.solution);
    }
  }

  function dispose() {
    retire(outgoing);
    retire(incoming);
    outgoing = incoming = pending = null;
  }

  return { setTarget, update, rescale, dispose, get group() { return incoming?.group ?? null; } };
}
