import {
  BufferGeometry,
  Color,
  Line,
  LineBasicMaterial,
  Vector3,
  type Material,
  type Object3D,
  type Group
} from 'three';
import { selectTransfer, type TransferSelection } from '../features/trajectory/directTransfer';
import { nonzeroVector, solvedLeg, twoBodyState, type SolvedLeg } from '../features/trajectory/tripTrack';
import { disposeThreeMaterial } from './textureManager';

const ROUTE_SEGMENTS = 90;
const MAX_REFINEMENT_DEPTH = 16;

interface Endpoints {
  startPosition: Vector3;
  endPosition: Vector3;
}

interface RouteLeg extends Partial<Endpoints> {
  fromId?: string;
  toId?: string;
}

interface RouteLike {
  bodyRoute: string[];
  legs: RouteLeg[];
}

interface RouteNode extends Object3D {
  geometry?: BufferGeometry;
  material?: Material | Material[] | null;
}

interface StatusElementLike {
  textContent: string | null;
}

interface ClearRouteVisualizationArgs {
  routeGroup: Group;
  simState: { route: unknown; transfer?: TransferSelection };
  statusRouteElement: StatusElementLike;
}

interface PlotRouteArgs extends ClearRouteVisualizationArgs {
  route: RouteLike;
  bodyById: Map<string, { name?: string }>;
  buildTransferCurvePoints: (leg: Endpoints, segments: number) => Vector3[];
}

interface Drawing {
  points: Vector3[];
  sampleJds?: number[];
}

function hasEndpoints(leg: RouteLeg): leg is Endpoints {
  return nonzeroVector(leg?.startPosition) && nonzeroVector(leg.endPosition);
}

function drawable(point: Vector3): boolean {
  if (!nonzeroVector(point)) return false;
  // Reject radii that would overflow or collapse to zero in the GPU buffer.
  const radius = Math.fround(point.length());
  return Number.isFinite(radius) && radius > 0;
}

// Keep the original equal-time samples. Near perihelion adjacent positions can
// skip more than half a turn, so bisect in time until each chord turns forward
// by less than 90° in the actual orbit plane.
function refineSolvedArc(leg: SolvedLeg, samples: Vector3[]): Drawing | null {
  if (samples.length !== ROUTE_SEGMENTS + 1) return null;
  const h = new Vector3().crossVectors(leg.startPosition, leg.departureVelocityApprox);
  const cross = new Vector3();
  const duration = leg.arrivalJd - leg.departureJd;
  const points = [samples[0]];
  const sampleJds = [leg.departureJd];

  function append(a: Vector3, t0: number, b: Vector3, t1: number, depth: number): boolean {
    const jd0 = leg.departureJd + t0;
    const jd1 = leg.departureJd + t1;
    if (jd1 <= jd0) return false;
    if (a.dot(b) > 0 && cross.crossVectors(a, b).dot(h) > 0) {
      points.push(b);
      sampleJds.push(jd1);
      return true;
    }

    const mid = (t0 + t1) / 2;
    const midJd = leg.departureJd + mid;
    if (depth >= MAX_REFINEMENT_DEPTH || midJd <= jd0 || midJd >= jd1) return false;
    let point: Vector3;
    try {
      point = twoBodyState(leg.startPosition, leg.departureVelocityApprox, mid).position;
    } catch {
      return false;
    }
    return drawable(point)
      && append(a, t0, point, mid, depth + 1)
      && append(point, mid, b, t1, depth + 1);
  }

  for (let i = 1; i <= ROUTE_SEGMENTS; i++) {
    const t0 = duration * ((i - 1) / ROUTE_SEGMENTS);
    const t1 = duration * (i / ROUTE_SEGMENTS);
    if (!append(samples[i - 1], t0, samples[i], t1, 0)) return null;
  }
  return { points, sampleJds };
}

function drawingFor(leg: RouteLeg, buildCurve: PlotRouteArgs['buildTransferCurvePoints']): Drawing | null {
  if (!hasEndpoints(leg)) return null;
  const points = buildCurve(leg, ROUTE_SEGMENTS);
  if (points.length < 2 || !points.every(drawable)) return null;
  const solved = solvedLeg(leg);
  return solved ? refineSolvedArc(solved, points) : { points };
}

function disposeRouteVisualizationResources(routeGroup: Group): void {
  for (const child of routeGroup.children) {
    child.traverse((node) => {
      const routeNode = node as RouteNode;
      if (routeNode.geometry && typeof routeNode.geometry.dispose === 'function') {
        routeNode.geometry.dispose();
      }
      disposeThreeMaterial(routeNode.material);
    });
  }
}

export function clearRouteVisualization({ routeGroup, simState, statusRouteElement }: ClearRouteVisualizationArgs): void {
  disposeRouteVisualizationResources(routeGroup);
  routeGroup.clear();
  simState.route = null;
  simState.transfer = { kind: 'empty' };
  statusRouteElement.textContent = 'Route: none';
}

export function plotRoute({
  routeGroup,
  route,
  bodyById,
  simState,
  statusRouteElement,
  buildTransferCurvePoints
}: PlotRouteArgs): string {
  disposeRouteVisualizationResources(routeGroup);
  routeGroup.clear();

  let unavailable = route.legs.length === 0;
  let illustrative = false;
  route.legs.forEach((leg: RouteLeg, index: number) => {
    const drawing = drawingFor(leg, buildTransferCurvePoints);
    if (!drawing) {
      unavailable = true;
      return;
    }
    const geometry = new BufferGeometry().setFromPoints(drawing.points);

    const material = new LineBasicMaterial({
      color: new Color(index % 2 === 0 ? '#ffcc85' : '#e98c5a'),
      linewidth: 1.5,
      transparent: true,
      opacity: 0.95
    });

    const line = new Line(geometry, material);
    if (drawing.sampleJds) line.userData.sampleJds = drawing.sampleJds;
    else illustrative = true;
    line.frustumCulled = false;
    routeGroup.add(line);
  });

  simState.route = route;
  simState.transfer = selectTransfer(route, !unavailable);
  const suffix = unavailable ? ' · Path unavailable' : illustrative ? ' · Illustrative path' : '';
  const routeNames = route.bodyRoute.map((bodyId: string) => bodyById.get(bodyId)?.name ?? bodyId).join(' -> ');
  statusRouteElement.textContent = `Route: ${routeNames}${suffix}`;
  return suffix;
}
