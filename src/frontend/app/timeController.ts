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
}

export interface TimeController {
  bindUi: () => void;
  /** Sets the simulation to a date, as the Now button does for the present. */
  jumpTo: (julianDate: number) => void;
  /** Set the clock to now and notify, as Now does, without rewriting the planner's dates. */
  jumpToNow: () => void;
  /** Seek for a physics replay without changing the mission planner dates. */
  replayPulse: (jdTdb: number) => void;
  /** Set a preset and return a restore callback. Manual changes take precedence. */
  useTemporaryRate: (rate: number, unit: TimeScaleUnit) => () => void;
  advanceLocalTime: (deltaSeconds: number) => void;
  updateHud: () => void;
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

export const PULSE_REPLAY_SECONDS_PER_SEC = 20;
const replayRate = PULSE_REPLAY_SECONDS_PER_SEC / 86_400;

export type TimeScaleUnit = 'days' | 'hours';

/**
 * Speeds the slider offers, slowest first, in days per second. The slider's
 * value is an index into this list. In days: whole days per second, ±12 h/s
 * and in hours: whole hours per second up to a day per second. Both units
 * include real time and ±20 s/s for following short heat pulses in either direction.
 */
export function timeScaleStops(min: number, max: number, unit: TimeScaleUnit = 'days'): number[] {
  const stops = [-replayRate, REAL_TIME_DAYS_PER_SEC, replayRate];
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
  if (Math.abs(rate) === replayRate) return `${sign}${Math.sign(rate) * PULSE_REPLAY_SECONDS_PER_SEC} s/s`;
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
  let lastClockDate = simState.julianDate;
  let remainderDays = 0;

  function setClockDate(julianDate: number, remainder = 0) {
    simState.julianDate = julianDate;
    lastClockDate = julianDate;
    remainderDays = remainder;
  }

  /** Point the slider at the stop nearest the current speed and label its ends. */
  function showStops(current = simState.timeScaleDaysPerSec): number {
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

  function jumpTo(julianDate: number) {
    setClockDate(julianDate);
    if (dom.plannerDate) {
      dom.plannerDate.value = formatJulianAsDate(simState.julianDate);
    }
    if (dom.plannerArrivalDate) {
      dom.plannerArrivalDate.value = formatJulianAsDate(simState.julianDate + plannerArrivalOffsetDays);
    }
    onTimeJump?.();
  }

  function jumpToNow() {
    setClockDate(currentJulianDate());
    onTimeJump?.();
  }

  function replayPulse(jdTdb: number) {
    if (!Number.isFinite(jdTdb)) return;
    setClockDate(jdTdb);
    simState.timeScaleDaysPerSec = replayRate;
    simState.timeScaleDirty = true;
    showStops();
    onTimeJump?.();
  }

  function setTimeScale(next: number) {
    if (next === simState.timeScaleDaysPerSec) return;
    simState.timeScaleDaysPerSec = next;
    simState.timeScaleDirty = true;
  }

  function setRate(rate: number, newUnit: TimeScaleUnit) {
    unit = newUnit;
    if (dom.timeScaleUnit) dom.timeScaleUnit.checked = unit === 'hours';
    stops = timeScaleStops(minTimeScale, maxTimeScale, unit);
    setTimeScale(showStops(rate));
  }

  function useTemporaryRate(rate: number, newUnit: TimeScaleUnit) {
    const original = simState.timeScaleDaysPerSec;
    const oldUnit = unit;
    setRate(rate, newUnit);
    const applied = simState.timeScaleDaysPerSec;
    return () => {
      if (unit === newUnit && simState.timeScaleDaysPerSec === applied) setRate(original, oldUnit);
    };
  }

  function bindUi() {
    dom.nowTime?.addEventListener('click', () => jumpTo(currentJulianDate()), { signal });
    showStops();
    const slider = dom.timeScale;
    slider?.addEventListener('input', () => {
      const nextTimeScale = stops[Number(slider.value)];
      if (nextTimeScale === undefined) return;
      slider.setAttribute('aria-valuetext', rateLabel(nextTimeScale, unit));
      setTimeScale(nextTimeScale);
    }, { signal });

    const unitSwitch = dom.timeScaleUnit;
    unitSwitch?.addEventListener('change', () => {
      // The slider can only sit on a stop, so the speed moves to the nearest one the new unit has.
      setRate(simState.timeScaleDaysPerSec, unitSwitch.checked ? 'hours' : 'days');
    }, { signal });
  }

  function advanceLocalTime(deltaSeconds: number) {
    const start = simState.julianDate;
    if (start !== lastClockDate) remainderDays = 0; // External epoch change.
    if (simState.paused || deltaSeconds === 0 || simState.timeScaleDaysPerSec === 0) return;
    // Near the present, adjacent Julian dates are about 40 µs apart. Carry
    // the rounding error forward so frame rate cannot bias the clock.
    const step = deltaSeconds * simState.timeScaleDaysPerSec + remainderDays;
    const next = start + step;
    setClockDate(next, step - (next - start));
  }

  function updateHud() {
    const rate = rateLabel(simState.timeScaleDaysPerSec, unit);
    if (dom.timeScaleValue && dom.timeScaleValue.textContent !== rate) dom.timeScaleValue.textContent = rate;
    // The header says what the clock is doing instead of calling the simulation live (H2.10).
    const session = simState.paused ? 'Paused' : `Simulation · ${rate}`;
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
    replayPulse,
    useTemporaryRate,
    advanceLocalTime,
    updateHud
  };
}
