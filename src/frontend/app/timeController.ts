interface TimeControllerDom {
  nowTime?: HTMLElement | null;
  plannerDate?: HTMLInputElement | null;
  plannerArrivalDate?: HTMLInputElement | null;
  timeScale?: HTMLInputElement | null;
  timeScaleValue?: HTMLElement | null;
  /** Checked: the slider runs in hours per second. */
  timeScaleUnit?: HTMLInputElement | null;
  /** Holds the slider's end labels as its first and last child. */
  timeScaleContext?: HTMLElement | null;
  timeDate?: HTMLElement | null;
  sessionLabel?: HTMLElement | null;
}

interface TimeControllerState {
  julianDate: number;
  timeScaleDaysPerSec: number;
  timeScaleDirty: boolean;
  paused?: boolean;
  /** The slider's speed, kept while a flight sets the clock. The drawn Sun carries on at it. */
  sunTimeScaleDaysPerSec?: number;
}

export interface TimeController {
  bindUi: () => void;
  /** Sets the simulation to a date, as the Now button does for the present. */
  jumpTo: (julianDate: number, options?: { keepPlannerDates: boolean }) => void;
  /** Set the clock to now and notify, as Now does, without rewriting the planner's dates. */
  jumpToNow: () => void;
  setFlightRate: (multiple: number | null) => void;
  advanceLocalTime: (deltaSeconds: number, foregroundSeconds?: number) => void;
  /** `sunRate`: the drawn Sun's own speed in days per second, when it differs from the clock's. */
  updateHud: (sunRate?: number | null) => void;
}

interface CreateTimeControllerArgs {
  dom: TimeControllerDom;
  simState: TimeControllerState;
  minTimeScale: number;
  maxTimeScale: number;
  currentJulianDate: () => number;
  formatJulianAsDate: (julianDate: number) => string;
  plannerArrivalOffsetDays?: number;
  onTimeJump?: () => void;
  signal?: AbortSignal;
}

/** One simulated second per real second. */
export const REAL_TIME_DAYS_PER_SEC = 1 / 86_400;

export type TimeScaleUnit = 'days' | 'hours';

/**
 * Speeds the slider offers, slowest first, in days per second. The slider's
 * value is an index into this list. In days: whole days per second, ±12 h/s
 * and real time. In hours: whole hours per second up to a day per second, and
 * real time. The real-time stop is the only one slow enough for solar physics
 * polls to share a 0.01-day epoch step (PR #32, docs/solar-render-delivery.md).
 */
export function timeScaleStops(min: number, max: number, unit: TimeScaleUnit = 'days'): number[] {
  const stops = [REAL_TIME_DAYS_PER_SEC];
  if (unit === 'hours') {
    for (let hours = -24; hours <= 24; hours++) stops.push(hours / 24);
  } else {
    stops.push(-0.5, 0.5);
    for (let days = Math.ceil(min); days <= max; days++) stops.push(days);
  }
  return stops.filter(rate => rate >= min && rate <= max).sort((a, b) => a - b);
}

function rateLabel(rate: number, unit: TimeScaleUnit): string {
  if (rate === REAL_TIME_DAYS_PER_SEC) return 'Real time';
  const sign = rate > 0 ? '+' : '';
  if (unit === 'hours' || (rate !== 0 && Math.abs(rate) < 1)) return `${sign}${Number((rate * 24).toFixed(1))} h/s`;
  return `${sign}${rate.toFixed(1)} d/s`;
}

export function createTimeController({
  dom,
  simState,
  minTimeScale,
  maxTimeScale,
  currentJulianDate,
  formatJulianAsDate,
  plannerArrivalOffsetDays = 240,
  onTimeJump,
  signal
}: CreateTimeControllerArgs): TimeController {
  let unit: TimeScaleUnit = 'days';
  let stops = timeScaleStops(minTimeScale, maxTimeScale, unit);
  let flightRate: number | null = null;
  let flightRemainderDays = 0;

  /** One simulation clock drives the ship, planets, HUD and worker. Preserve the user's slider for the Sun. */
  function setFlightRate(multiple: number | null) {
    if (multiple !== null && (!Number.isFinite(multiple) || multiple < 1 || multiple > 3600)) {
      throw new RangeError('Flight clock outside 1× to 3,600×');
    }
    if (multiple === flightRate) return;
    flightRemainderDays = 0;
    const sliderRate = simState.sunTimeScaleDaysPerSec ?? simState.timeScaleDaysPerSec;
    flightRate = multiple;
    simState.timeScaleDaysPerSec = multiple === null ? sliderRate : multiple * REAL_TIME_DAYS_PER_SEC;
    simState.sunTimeScaleDaysPerSec = multiple === null ? undefined : sliderRate;
    simState.timeScaleDirty = true;
    if (dom.timeScale) dom.timeScale.disabled = multiple !== null;
    if (dom.timeScaleUnit) dom.timeScaleUnit.disabled = multiple !== null;
    updateHud();
  }

  /** Point the slider at the stop nearest the current speed and label its ends. */
  function showStops(): number {
    const current = simState.timeScaleDaysPerSec;
    const nearest = stops.reduce((best, rate, i) => Math.abs(rate - current) < Math.abs(stops[best] - current) ? i : best, 0);
    const slider = dom.timeScale;
    if (slider) {
      slider.min = '0';
      slider.max = `${stops.length - 1}`;
      slider.value = `${nearest}`;
      slider.setAttribute('aria-valuetext', rateLabel(stops[nearest], unit));
    }
    const edge = (rate: number) => unit === 'hours' ? `${Math.abs(Math.round(rate * 24))} h` : `${Math.abs(rate)}`;
    const [first, last] = [dom.timeScaleContext?.firstElementChild, dom.timeScaleContext?.lastElementChild];
    if (first) first.textContent = `\u2212${edge(stops[0])} reverse`;
    if (last) last.textContent = `+${edge(stops[stops.length - 1])} forward`;
    return stops[nearest];
  }

  function jumpTo(julianDate: number, { keepPlannerDates = false } = {}) {
    simState.julianDate = julianDate;
    if (!keepPlannerDates && dom.plannerDate) {
      dom.plannerDate.value = formatJulianAsDate(simState.julianDate);
    }
    if (!keepPlannerDates && dom.plannerArrivalDate) {
      dom.plannerArrivalDate.value = formatJulianAsDate(simState.julianDate + plannerArrivalOffsetDays);
    }
    flightRemainderDays = 0;
    updateHud();
    onTimeJump?.();
  }

  function jumpToNow() {
    jumpTo(currentJulianDate(), { keepPlannerDates: true });
  }

  function bindUi() {
    dom.nowTime?.addEventListener('click', () => jumpTo(currentJulianDate()), { signal });

    const setTimeScale = (next: number) => {
      if (next === simState.timeScaleDaysPerSec) return;
      simState.timeScaleDaysPerSec = next;
      simState.timeScaleDirty = true;
    };
    showStops();
    const slider = dom.timeScale;
    slider?.addEventListener('input', () => {
      if (flightRate !== null) return;
      const nextTimeScale = stops[Number(slider.value)];
      if (nextTimeScale === undefined) return;
      slider.setAttribute('aria-valuetext', rateLabel(nextTimeScale, unit));
      setTimeScale(nextTimeScale);
    }, { signal });

    const unitSwitch = dom.timeScaleUnit;
    unitSwitch?.addEventListener('change', () => {
      if (flightRate !== null) return;
      unit = unitSwitch.checked ? 'hours' : 'days';
      stops = timeScaleStops(minTimeScale, maxTimeScale, unit);
      // The slider can only sit on a stop, so the speed moves to the nearest one the new unit has.
      setTimeScale(showStops());
    }, { signal });
  }

  function advanceLocalTime(deltaSeconds: number, foregroundSeconds = deltaSeconds) {
    if (simState.paused) return;
    if (flightRate === null) {
      simState.julianDate += deltaSeconds * simState.timeScaleDaysPerSec;
      return;
    }
    // Flight substeps the shared simulation time. Keep ordinary slow frames
    // intact, but bound work after a debugger stop or foreground stall.
    const step = Math.min(1, foregroundSeconds) * simState.timeScaleDaysPerSec + flightRemainderDays;
    // A modern Julian date has ~40 microseconds between representable values.
    // Carry the lost fraction so repeated 1× and 10× steps don't bias the clock.
    const before = simState.julianDate;
    simState.julianDate += step;
    flightRemainderDays = step - (simState.julianDate - before);
  }

  function updateHud(sunRate: number | null = null) {
    const rate = flightRate === null ? rateLabel(simState.timeScaleDaysPerSec, unit) : 'Flight ' + flightRate + '×';
    if (dom.timeScaleValue && dom.timeScaleValue.textContent !== rate) dom.timeScaleValue.textContent = rate;
    // The header says what the clock is doing instead of calling the simulation live (H2.10).
    const sun = sunRate === null ? '' : ` · Sun ${rateLabel(sunRate, unit)}`;
    const session = simState.paused ? 'Paused' : `Simulation · ${rate}${sun}`;
    if (dom.sessionLabel && dom.sessionLabel.textContent !== session) dom.sessionLabel.textContent = session;
    if (dom.timeDate) {
      const formattedDate = formatJulianAsDate(simState.julianDate);
      if (dom.timeDate.textContent !== formattedDate) dom.timeDate.textContent = formattedDate;
      if ('dateTime' in dom.timeDate && dom.timeDate.dateTime !== formattedDate) {
        (dom.timeDate as HTMLTimeElement).dateTime = formattedDate;
      }
    }
  }

  return {
    bindUi,
    jumpTo,
    jumpToNow,
    setFlightRate,
    advanceLocalTime,
    updateHud
  };
}
