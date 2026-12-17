import type { SolarSystemModel } from '../../sim/solarSystemModel';
import type { SimulationStateStore } from './stateStore';

interface BodyNameLike {
  name: string;
  orbit?: { aAu?: number } | null;
}

// Inclusive TDB bounds in backend/trajectory/contracts.py.
const PLANNING_START_JD = 2_447_892.5;
const PLANNING_END_JD = 2_469_807.5;

/**
 * Porkchop grid for two Sun-orbiting bodies. The flight-time axis reaches 1.6
 * Hohmann flight times, so the cheap slow transfer to an outer planet is inside
 * it: a fixed 900 days put Saturn's best on the grid edge at 26.6 km/s, against
 * 16.5 km/s at 2,230 days. The backend allows a 3,650-day axis and 2,000 points.
 * Shorten both axes near 2050, returning null if a two-by-two grid cannot fit.
 */
export function porkchopSearchGrid(
  fromAu: number | undefined,
  toAu: number | undefined,
  departureJd: number
) {
  const tofMinDays = 70;
  const daysLeft = PLANNING_END_JD - departureJd;
  // Reserve one step on each axis so the scan compares at least two departure
  // dates and two flight times. Use the backend minima if normal steps won't fit.
  const shortWindow = daysLeft < tofMinDays + 10 + 20;
  const departureStepDays = shortWindow ? 0.5 : 10;
  const minTofStepDays = shortWindow ? 5 : 20;
  const departureSteps = Math.floor((daysLeft - tofMinDays - minTofStepDays) / departureStepDays);
  if (!Number.isFinite(departureJd) || departureJd < PLANNING_START_JD || departureSteps < 1) return null;
  const departureWindowDays = Math.min(220, departureSteps * departureStepDays);
  const hohmannDays = fromAu && toAu ? 0.5 * 365.25 * ((fromAu + toAu) / 2) ** 1.5 : 0;
  const tofMaxDays = Math.min(
    Math.max(900, 1.6 * hohmannDays),
    tofMinDays + 3_650,
    daysLeft - departureWindowDays
  );
  // Round up to a multiple of the departure step, keeping at most 81 flight times.
  const tofStepDays = Math.max(
    minTofStepDays,
    departureStepDays * Math.ceil((tofMaxDays - tofMinDays) / (80 * departureStepDays))
  );
  return { departureWindowDays, departureStepDays, tofMinDays, tofMaxDays, tofStepDays };
}

interface RouteLegLike {
  fromId?: string;
  toId?: string;
  deltaVDepartureKmS?: number;
  deltaVArrivalKmS?: number;
  pathLengthAu?: number;
  tofDays?: number;
}

interface RouteLike {
  bodyRoute: string[];
  legs: RouteLegLike[];
  assists: unknown[];
  objective: string;
  totalAssistGainKmS: number;
  totalDeltaVKmS: number;
  totalPathLengthAu: number;
  totalTimeDays: number;
  turnDeficitPenalty: number;
}

interface MissionRecommendation {
  outbound?: RouteLike | null;
  return?: RouteLike | null;
  payloadClosure?: {
    returnedPayloadKg?: number;
  } | null;
  risk?: {
    failureProbability?: number;
  } | null;
  verification?: {
    valid?: boolean;
    reasons?: string[];
  } | null;
  objectiveBreakdown?: {
    propellantUsedKg?: number;
  } | null;
  missionScore?: number;
  trajectorySearch?: {
    outbound?: PlannerSearchStatus | null;
    return?: PlannerSearchStatus | null;
  } | null;
}

interface PlannerSearchStatus {
  truncated?: boolean;
  terminationReason?: string;
  configuredFrontierCompleted?: boolean;
  topologySpaceExhaustive?: boolean;
  searchSpaceExhaustive?: boolean;
  optimalityGuaranteed?: boolean;
}

interface LambertResult {
  solution?: RouteLegLike | null;
  ephemerisProvider?: string | null;
}

interface PorkchopBestPoint {
  departureJd: number;
  arrivalJd: number;
  totalDeltaVKmS: number;
}

interface PorkchopWindowResult {
  best?: PorkchopBestPoint | null;
  count: number;
  ephemerisProvider?: string | null;
  configuredGridCompleted?: boolean;
  truncated?: boolean;
  terminationReason?: string;
}

interface PlannerResult {
  best?: RouteLike | null;
  source?: string;
  degraded?: boolean;
  fallbackReason?: string;
  search?: PlannerSearchStatus | null;
}

interface MissionPlannerResult {
  recommendation?: MissionRecommendation | null;
  missionSearch?: {
    truncated?: boolean;
    terminationReason?: string;
    configuredCandidatesCompleted?: boolean;
  } | null;
}

interface PlannerDomBindings {
  plannerFrom: HTMLSelectElement;
  plannerTo: HTMLSelectElement;
  plannerDate: HTMLInputElement;
  plannerArrivalDate: HTMLInputElement;
  plannerEphemeris: HTMLSelectElement;
  plannerPayloadMass: HTMLInputElement;
  plannerPrograde: HTMLInputElement;
  plannerAssists: HTMLInputElement | HTMLSelectElement;
  plannerObjective: HTMLSelectElement;
  plannerOutput: { textContent: string | null };
  planDirect: HTMLButtonElement;
  planOptimal: HTMLButtonElement;
  planLambert: HTMLButtonElement;
  planPorkchop: HTMLButtonElement;
  planMission: HTMLButtonElement;
  clearRoute: HTMLButtonElement;
}

interface PlannerOptions {
  fromId: string;
  toId: string;
  departureJd: number;
  ephemerisProvider: string;
  prograde: boolean;
}

interface PlannerServices {
  describeRoute: (route: RouteLike, bodyById: Map<string, BodyNameLike>) => string;
  planInterplanetaryRoute: (
    model: SolarSystemModel,
    bodyById: Map<string, BodyNameLike>,
    options: {
      fromId: string;
      toId: string;
      departureJd: number;
      objective: string;
      maxAssists: number;
      ephemerisProvider: string;
      prograde: boolean;
    }
  ) => Promise<PlannerResult>;
  planMissionProfile: (options: {
    fromId: string;
    targetId: string;
    returnId: string;
    departureJd: number;
    objective: string;
    maxAssists: number;
    ephemerisProvider: string;
    prograde: boolean;
    payloadMassKg: number;
  }) => Promise<MissionPlannerResult>;
  scanPorkchopWindow: (options: {
    fromId: string;
    toId: string;
    departureStartJd: number;
    departureEndJd: number;
    departureStepDays: number;
    tofMinDays: number;
    tofMaxDays: number;
    tofStepDays: number;
    ephemerisProvider: string;
    prograde: boolean;
  }) => Promise<PorkchopWindowResult>;
  solveLambertTransfer: (options: {
    fromId: string;
    toId: string;
    departureJd: number;
    arrivalJd: number;
    ephemerisProvider: string;
    prograde: boolean;
  }) => Promise<LambertResult>;
}

interface RouteApi {
  plotRoute: (route: RouteLike) => void;
  clearRouteVisualization: () => void;
}

interface DateUtils {
  formatJulianAsDate: (julianDate: number) => string;
  parseDateInputToJulian: (value: string) => number | null;
}

interface CreatePlannerControllerArgs {
  dom: PlannerDomBindings;
  simState: SimulationStateStore;
  model: SolarSystemModel;
  plannerBodyIds: string[];
  bodyById: Map<string, BodyNameLike>;
  planners: PlannerServices;
  routeApi: RouteApi;
  dateUtils: DateUtils;
}

interface StructuredPlannerError extends Error {
  status?: number;
  code?: string | number;
  retryable?: boolean;
  retryAfter?: string | null;
}

export function formatPlannerFailure(error: unknown, operation: string): string {
  if (!(error instanceof Error)) return `${operation} request failed.`;

  const structured = error as StructuredPlannerError;
  // DOMException.code is numeric, including on a native fetch abort.
  const code = typeof structured.code === 'string' ? structured.code : '';
  const status = structured.status;
  const retryHint = structured.retryAfter ? ` Retry after ${structured.retryAfter}.` : '';

  if (
    code.includes('no_feasible_route') ||
    code.includes('no_feasible_recommendation') ||
    code.includes('no_lambert_solution')
  ) {
    return `No feasible route was found in the configured search domain. ${error.message}`.trim();
  }
  if (code.includes('saturated')) {
    return `Trajectory capacity is currently occupied.${retryHint}`;
  }
  if (code.includes('rate_limit') || status === 429) {
    return `Trajectory request rate limit reached.${retryHint}`;
  }
  if (code.includes('deadline') || code.includes('timeout') || status === 504) {
    return `${operation} reached its execution deadline. Narrow the search or try again.`;
  }
  // A 4xx rejects this request; an ephemeris code on it is not a provider outage.
  if (status === 400 || status === 404 || status === 422) {
    return `${operation} request is invalid: ${error.message}`;
  }
  if (
    code.includes('provider') ||
    code.includes('ephemeris') ||
    code.includes('upstream') ||
    code.includes('circuit')
  ) {
    return `The selected ephemeris provider is unavailable. ${error.message}${retryHint}`.trim();
  }
  if (code.includes('budget_exhausted')) {
    return `${operation} exhausted its bounded compute budget before finding a verified result.`;
  }
  if (status === 413) {
    return `${operation} request is too large. Reduce the assist pool or search range.`;
  }
  if (status === 503) {
    return `${operation} is temporarily unavailable.${retryHint}`;
  }
  if (error.name === 'AbortError') {
    return `${operation} was cancelled after reaching the browser deadline.`;
  }
  return `${operation} request failed: ${error.message}`;
}

function describeSearchStatus(result: PlannerResult): string[] {
  const lines: string[] = [];
  if (result.degraded) {
    lines.push('Mode: bounded offline fallback (backend unreachable; local ephemerides only)');
  }

  const search = result.search;
  if (!search) return lines;
  if (search.truncated) {
    lines.push(`Search status: partial (${search.terminationReason ?? 'bounded limit reached'})`);
  } else if (
    search.terminationReason === 'assisted_routes_disabled_without_lambert_endpoint_velocities'
  ) {
    lines.push(`Search status: ${search.terminationReason}`);
  } else if (search.configuredFrontierCompleted) {
    const scope = search.searchSpaceExhaustive ? 'configured domain exhausted' : 'configured frontier completed';
    lines.push(`Search status: ${scope}`);
  }
  if (search.optimalityGuaranteed === false) {
    lines.push('Optimality: heuristic; not guaranteed');
  }
  return lines;
}

export function createPlannerController({
  dom,
  simState,
  model,
  plannerBodyIds,
  bodyById,
  planners,
  routeApi,
  dateUtils
}: CreatePlannerControllerArgs) {
  const {
    describeRoute,
    planInterplanetaryRoute,
    planMissionProfile,
    scanPorkchopWindow,
    solveLambertTransfer
  } = planners;
  const { formatJulianAsDate, parseDateInputToJulian } = dateUtils;
  const { plotRoute, clearRouteVisualization } = routeApi;
  let plannerRequestSequence = 0;

  function beginPlannerRequest(): number {
    plannerRequestSequence += 1;
    return plannerRequestSequence;
  }

  function ownsPlannerRequest(requestSequence: number): boolean {
    return requestSequence === plannerRequestSequence;
  }

  function fillPlannerSelects(): void {
    dom.plannerFrom.innerHTML = '';
    dom.plannerTo.innerHTML = '';

    for (const bodyId of plannerBodyIds) {
      const body = bodyById.get(bodyId);
      if (!body) continue;
      const optionFrom = document.createElement('option');
      const optionTo = document.createElement('option');

      optionFrom.value = bodyId;
      optionTo.value = bodyId;
      optionFrom.textContent = body.name;
      optionTo.textContent = body.name;

      dom.plannerFrom.appendChild(optionFrom);
      dom.plannerTo.appendChild(optionTo);
    }

    dom.plannerFrom.value = 'earth';
    dom.plannerTo.value = 'mars';
    dom.plannerDate.value = formatJulianAsDate(simState.julianDate);
    dom.plannerArrivalDate.value = formatJulianAsDate(simState.julianDate + 240);
    dom.plannerEphemeris.value = 'auto';
    dom.plannerPayloadMass.value = '6500';
    dom.plannerPrograde.checked = true;
  }

  function buildRouteFromLambert(solution: RouteLegLike, objective = 'min_distance'): RouteLike {
    const totalDeltaVKmS = Number(solution.deltaVDepartureKmS) + Number(solution.deltaVArrivalKmS);
    const fromId = solution.fromId ?? '';
    const toId = solution.toId ?? '';
    return {
      bodyRoute: [fromId, toId],
      legs: [solution],
      assists: [],
      objective,
      totalAssistGainKmS: 0,
      totalDeltaVKmS,
      totalPathLengthAu: Number(solution.pathLengthAu ?? 0),
      totalTimeDays: Number(solution.tofDays ?? 0),
      turnDeficitPenalty: 0
    };
  }

  function plannerCommonOptions(): PlannerOptions {
    const fromId = dom.plannerFrom.value;
    const toId = dom.plannerTo.value;
    const departureJd = parseDateInputToJulian(dom.plannerDate.value) ?? simState.julianDate;
    const ephemerisProvider = dom.plannerEphemeris.value || 'auto';
    const prograde = Boolean(dom.plannerPrograde.checked);
    return { fromId, toId, departureJd, ephemerisProvider, prograde };
  }

  function formatMissionSummary(
    recommendation: MissionRecommendation,
    missionSearch?: MissionPlannerResult['missionSearch']
  ): string {
    const outbound = recommendation?.outbound;
    const inbound = recommendation?.return;
    const closure = recommendation?.payloadClosure ?? {};
    const risk = recommendation?.risk ?? {};
    const verify = recommendation?.verification ?? {};
    const objective = recommendation?.objectiveBreakdown ?? {};
    const trajectorySearches = [
      recommendation?.trajectorySearch?.outbound,
      recommendation?.trajectorySearch?.return
    ].filter((search): search is PlannerSearchStatus => search != null);
    const truncatedSearches = trajectorySearches.filter((search) => search.truncated);
    const trajectoryStatus = truncatedSearches.length
      ? `Trajectory search: partial (${truncatedSearches
          .map((search) => search.terminationReason ?? 'bounded limit reached')
          .join(', ')})`
      : trajectorySearches.length
        ? 'Trajectory search: configured frontiers completed; heuristic optimality only'
        : null;
    const missionCandidateStatus = missionSearch?.truncated
      ? `Mission candidate search: partial (${missionSearch.terminationReason ?? 'bounded limit reached'})`
      : null;

    return [
      'Mission recommendation ready.',
      `Outbound route: ${(outbound?.bodyRoute ?? []).join(' -> ')}`,
      `Return route: ${(inbound?.bodyRoute ?? []).join(' -> ')}`,
      `Returned payload: ${(closure.returnedPayloadKg ?? 0).toFixed(1)} kg`,
      `Propellant used: ${(objective.propellantUsedKg ?? 0).toFixed(1)} kg`,
      `Risk failure probability: ${((risk.failureProbability ?? 0) * 100).toFixed(2)}%`,
      `Verifier: ${verify.valid ? 'PASS' : `FAIL (${(verify.reasons ?? []).join(', ') || 'unknown'})`}`,
      `Mission score: ${(recommendation.missionScore ?? 0).toFixed(2)}`,
      trajectoryStatus,
      missionCandidateStatus
    ].filter((line): line is string => line != null).join('\n');
  }

  async function runPlanner({ directOnly }: { directOnly: boolean }): Promise<void> {
    const requestSequence = beginPlannerRequest();
    const {
      fromId,
      toId,
      departureJd,
      ephemerisProvider,
      prograde
    } = plannerCommonOptions();

    if (fromId === toId) {
      dom.plannerOutput.textContent = 'Select different departure and destination bodies.';
      return;
    }

    const maxAssists = directOnly ? 0 : Number(dom.plannerAssists.value);
    const objective = directOnly ? 'min_distance' : dom.plannerObjective.value;

    dom.plannerOutput.textContent = 'Planning route...';

    let result: PlannerResult | null = null;
    try {
      result = await planInterplanetaryRoute(model, bodyById, {
        fromId,
        toId,
        departureJd,
        objective,
        maxAssists,
        ephemerisProvider,
        prograde
      });
      if (!ownsPlannerRequest(requestSequence)) return;
    } catch (error) {
      if (!ownsPlannerRequest(requestSequence)) return;
      dom.plannerOutput.textContent = formatPlannerFailure(error, 'Planner');
      clearRouteVisualization();
      return;
    }

    if (!result.best) {
      dom.plannerOutput.textContent = 'Planner could not find a route with current settings.';
      clearRouteVisualization();
      return;
    }

    plotRoute(result.best);
    const solver = result.source === 'backend' ? 'Backend trajectory solver' : 'Local fallback solver';
    dom.plannerOutput.textContent = [
      describeRoute(result.best, bodyById),
      `Solver: ${solver}`,
      ...describeSearchStatus(result)
    ].join('\n');
  }

  async function runLambertPlanner(): Promise<void> {
    const requestSequence = beginPlannerRequest();
    const {
      fromId,
      toId,
      departureJd,
      ephemerisProvider,
      prograde
    } = plannerCommonOptions();
    const arrivalJd = parseDateInputToJulian(dom.plannerArrivalDate.value);

    if (fromId === toId) {
      dom.plannerOutput.textContent = 'Select different departure and destination bodies.';
      return;
    }
    if (arrivalJd == null || !Number.isFinite(arrivalJd) || arrivalJd <= departureJd) {
      dom.plannerOutput.textContent = 'Lambert mode requires an arrival date after departure date.';
      return;
    }

    dom.plannerOutput.textContent = 'Solving Lambert transfer...';
    try {
      const result = await solveLambertTransfer({
        fromId,
        toId,
        departureJd,
        arrivalJd,
        ephemerisProvider,
        prograde
      });
      if (!ownsPlannerRequest(requestSequence)) return;

      if (!result.solution) {
        dom.plannerOutput.textContent = 'Lambert solver did not return a solution.';
        clearRouteVisualization();
        return;
      }

      const route = buildRouteFromLambert(result.solution, 'min_distance');
      plotRoute(route);
      dom.plannerOutput.textContent =
        `${describeRoute(route, bodyById)}\nSolver: Lambert (${result.ephemerisProvider ?? ephemerisProvider})`;
    } catch (error) {
      if (!ownsPlannerRequest(requestSequence)) return;
      dom.plannerOutput.textContent = formatPlannerFailure(error, 'Lambert');
      clearRouteVisualization();
    }
  }

  async function runPorkchopPlanner(): Promise<void> {
    const requestSequence = beginPlannerRequest();
    const {
      fromId,
      toId,
      departureJd,
      ephemerisProvider,
      prograde
    } = plannerCommonOptions();

    if (fromId === toId) {
      dom.plannerOutput.textContent = 'Select different departure and destination bodies.';
      return;
    }

    const grid = porkchopSearchGrid(
      bodyById.get(fromId)?.orbit?.aAu, bodyById.get(toId)?.orbit?.aAu, departureJd
    );
    if (!grid) {
      dom.plannerOutput.textContent =
        'Porkchop scans need a departure on or after 1990-01-01 and at least 75.5 days before 2050-01-01 TDB.';
      return;
    }
    dom.plannerOutput.textContent = 'Scanning porkchop window...';
    // The backend samples the flight time from the minimum upwards in whole steps.
    const longestTofDays = grid.tofMinDays
      + Math.floor((grid.tofMaxDays - grid.tofMinDays) / grid.tofStepDays + 1e-12) * grid.tofStepDays;
    try {
      const window = await scanPorkchopWindow({
        fromId,
        toId,
        departureStartJd: departureJd,
        departureEndJd: departureJd + grid.departureWindowDays,
        departureStepDays: grid.departureStepDays,
        tofMinDays: grid.tofMinDays,
        tofMaxDays: grid.tofMaxDays,
        tofStepDays: grid.tofStepDays,
        ephemerisProvider,
        prograde
      });
      if (!ownsPlannerRequest(requestSequence)) return;

      if (!window.best) {
        dom.plannerOutput.textContent = 'Porkchop scan found no feasible transfer in this window.';
        clearRouteVisualization();
        return;
      }

      const lambert = await solveLambertTransfer({
        fromId,
        toId,
        departureJd: window.best.departureJd,
        arrivalJd: window.best.arrivalJd,
        ephemerisProvider,
        prograde
      });
      if (!ownsPlannerRequest(requestSequence)) return;
      if (!lambert.solution) {
        dom.plannerOutput.textContent = 'Porkchop best point could not be reconstructed as a Lambert arc.';
        clearRouteVisualization();
        return;
      }

      const route = buildRouteFromLambert(lambert.solution, 'min_distance');
      plotRoute(route);
      dom.plannerDate.value = formatJulianAsDate(window.best.departureJd);
      dom.plannerArrivalDate.value = formatJulianAsDate(window.best.arrivalJd);
      dom.plannerOutput.textContent = [
        describeRoute(route, bodyById),
        window.truncated
          ? `Porkchop search: partial (${window.terminationReason ?? 'bounded limit reached'})`
          : window.configuredGridCompleted
            ? 'Porkchop search: configured grid completed'
            : null,
        `Searched: departures over ${grid.departureWindowDays} days every ${grid.departureStepDays} d; `
          + `flight times ${grid.tofMinDays} to ${longestTofDays} d every ${grid.tofStepDays} d`,
        window.best.arrivalJd - window.best.departureJd > longestTofDays - grid.tofStepDays / 2
          ? 'Best is at the longest flight time searched: a longer flight may need less delta-v.'
          : null,
        `Porkchop points scanned: ${window.count}`,
        `Best total delta-v: ${window.best.totalDeltaVKmS.toFixed(2)} km/s`,
        `Solver: Porkchop + Lambert (${window.ephemerisProvider ?? ephemerisProvider})`
      ].filter((line): line is string => line != null).join('\n');
    } catch (error) {
      if (!ownsPlannerRequest(requestSequence)) return;
      dom.plannerOutput.textContent = formatPlannerFailure(error, 'Porkchop scan');
      clearRouteVisualization();
    }
  }

  async function runMissionPlanner(): Promise<void> {
    const requestSequence = beginPlannerRequest();
    const {
      fromId,
      toId,
      departureJd,
      ephemerisProvider,
      prograde
    } = plannerCommonOptions();
    const payloadMassKg = Math.max(100, Number(dom.plannerPayloadMass.value) || 6500);
    const objective = dom.plannerObjective.value;
    const maxAssists = Number(dom.plannerAssists.value);

    if (fromId === toId) {
      dom.plannerOutput.textContent = 'Select different departure and destination bodies.';
      return;
    }

    dom.plannerOutput.textContent = 'Planning mission profile...';
    try {
      const result = await planMissionProfile({
        fromId,
        targetId: toId,
        returnId: fromId,
        departureJd,
        objective,
        maxAssists,
        ephemerisProvider,
        prograde,
        payloadMassKg
      });
      if (!ownsPlannerRequest(requestSequence)) return;

      const recommendation = result?.recommendation;
      if (!recommendation?.outbound) {
        dom.plannerOutput.textContent = 'Mission planner returned no feasible recommendation.';
        clearRouteVisualization();
        return;
      }

      plotRoute(recommendation.outbound);
      dom.plannerOutput.textContent = `${formatMissionSummary(recommendation, result?.missionSearch)}\nSolver: MissionPlannerAgent`;
    } catch (error) {
      if (!ownsPlannerRequest(requestSequence)) return;
      dom.plannerOutput.textContent = formatPlannerFailure(error, 'Mission planner');
      clearRouteVisualization();
    }
  }

  /** Aborting `signal` removes every listener this adds. */
  function bindPlannerUi(signal?: AbortSignal): void {
    dom.planDirect.addEventListener('click', () => runPlanner({ directOnly: true }), { signal });
    dom.planOptimal.addEventListener('click', () => runPlanner({ directOnly: false }), { signal });
    dom.planLambert.addEventListener('click', () => runLambertPlanner(), { signal });
    dom.planPorkchop.addEventListener('click', () => runPorkchopPlanner(), { signal });
    dom.planMission.addEventListener('click', () => runMissionPlanner(), { signal });

    dom.clearRoute.addEventListener('click', () => {
      beginPlannerRequest();
      clearRouteVisualization();
      dom.plannerOutput.textContent = 'No plotted route.';
    }, { signal });
  }

  return {
    fillPlannerSelects,
    bindPlannerUi,
    runPlanner,
    runLambertPlanner,
    runPorkchopPlanner,
    runMissionPlanner
  };
}
