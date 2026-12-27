import type { Object3D } from 'three';
import { DAY_SECONDS } from '../../satellites/physics/constants';
import type { SpacecraftModel } from '../../satellites/models/spacecraftModel';
import type { Facing } from '../craft/modelHull';
import { impactCraftFor } from '../craft/impactCraft';
import type { Vec3 } from '../hull/hull';
import type { MotionChange } from '../spacecraftMotion';
import { ImpactBench } from './impactBench';
import { createImpactMarks, type ImpactMarks } from './impactMarks';
import { cabinReadout, millimetres, riskReadout, strikeReadout } from './impactReadout';

/** Sizes the slider steps through, cm: the limits of real shields lie between them. */
const SIZES_CM = [0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.3, 1.6, 2, 3, 5];
const DENSITY_GCM3: Readonly<Record<string, number>> = { aluminium: 2.8, steel: 7.9, meteoroid: 1 };

type Options = {
  signal: AbortSignal;
  /** Called when the page should read the figures out again at once. */
  changed: () => void;
  /** Turns the camera to look at the craft from outside a wall, along its outward normal in body axes. */
  lookFrom: (normal: Vec3) => void;
};

interface Bench {
  bench: ImpactBench;
  marks: ImpactMarks;
  jd: number;
  /** Hits whose push the craft has not been given yet. */
  owed: MotionChange[];
}

/**
 * The impact part of the satellite panel: aim a particle at a module of the
 * craft in view, fire, and read what it did. It needs only the elements with
 * `impact-` ids and the craft's 3D model, so another page can host it.
 */
export function createImpactPanel(options: Options) {
  const { signal, changed } = options;
  const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const section = element('impact-section');
  const message = element('impact-message');
  const moduleSelect = element<HTMLSelectElement>('impact-module');
  const from = element<HTMLSelectElement>('impact-from');
  const kind = element<HTMLSelectElement>('impact-kind');
  const speed = element<HTMLSelectElement>('impact-speed');
  const size = element<HTMLInputElement>('impact-size');
  const fire = element<HTMLButtonElement>('impact-fire');
  const look = element<HTMLButtonElement>('impact-look');
  const hatches = element<HTMLButtonElement>('impact-hatches');
  const patch = element<HTMLButtonElement>('impact-patch');
  const clear = element<HTMLButtonElement>('impact-clear');
  const welcome = message.textContent ?? '';
  const benches = new Map<string, Bench>();
  let shownId = '';
  let current: Bench | null = null;
  let inView = false;

  const text = (id: string, value: string): void => {
    const node = element(id);
    if (node.textContent !== value) node.textContent = value;
  };

  function writeSize(): void {
    const label = millimetres(SIZES_CM[Number(size.value)]);
    text('impact-size-value', label);
    size.setAttribute('aria-valuetext', label);
  }

  function writeLast(): void {
    const strike = current?.bench.last ?? null;
    element('impact-last').hidden = !strike;
    if (!current || !strike) return;
    const { bench } = current;
    const name = bench.figures(strike.compartmentId).name;
    const said = strikeReadout(strike, bench.shieldOf(strike), name, bench.motionOf(strike).velocityMS);
    message.textContent = strike.damage.wall === 'holed' && !inView
      ? `${said.headline} Follow the 3D model to slow the clock and watch the leak.` : said.headline;
    text('impact-shield', said.shield);
    text('impact-bumper', said.bumper);
    text('impact-wall', said.wall);
    text('impact-limit', said.limit);
    text('impact-push', said.push);
  }

  function writeCabin(): void {
    if (!current) return;
    const { bench } = current;
    const figures = bench.figures(moduleSelect.value);
    const said = cabinReadout(figures);
    text('impact-hits', said.hits);
    text('impact-holes', said.holes);
    text('impact-pressure', said.pressure);
    text('impact-falling', said.falling);
    text('impact-reserve', said.reserve);
    text('impact-risk', riskReadout(bench.craft.publishedRiskPerYr(moduleSelect.value)));
    look.disabled = !inView || !bench.last;
    clear.disabled = patch.disabled = hatches.disabled = figures.hitsInAll === 0;
    if (figures.openHoles === 0) patch.disabled = true;
    hatches.setAttribute('aria-pressed', String(figures.sealedOff));
    const label = figures.sealedOff ? 'Open its hatches' : 'Shut its hatches';
    if (hatches.textContent !== label) hatches.textContent = label;
  }

  fire.addEventListener('click', () => {
    if (!current) return;
    const { bench, owed } = current;
    const strike = bench.fire({
      moduleId: moduleSelect.value, from: from.value as Facing, diameterCm: SIZES_CM[Number(size.value)],
      speedKmS: Number(speed.value), densityGcm3: DENSITY_GCM3[kind.value] ?? 2.8
    });
    if (strike) {
      owed.push(bench.motionOf(strike));
      writeLast();
    } else {
      message.textContent = `${bench.figures(moduleSelect.value).name} is hidden behind other parts from that side. Try another side.`;
    }
    changed();
  }, { signal });
  size.addEventListener('input', writeSize, { signal });
  moduleSelect.addEventListener('change', changed, { signal });
  look.addEventListener('click', () => {
    const strike = current?.bench.last;
    if (current && strike) options.lookFrom(current.bench.normalOf(strike));
  }, { signal });
  hatches.addEventListener('click', () => {
    if (!current) return;
    current.bench.sealOff(moduleSelect.value, !current.bench.figures(moduleSelect.value).sealedOff);
    changed();
  }, { signal });
  patch.addEventListener('click', () => {
    current?.bench.patch(moduleSelect.value);
    changed();
  }, { signal });
  clear.addEventListener('click', () => {
    if (!current) return;
    current.bench.clear();
    current.owed.length = 0;
    message.textContent = welcome;
    writeLast();
    changed();
  }, { signal });
  writeSize();

  return {
    /** Shows the panel for a craft that has a hull to hit, and hides it for one that has none. */
    show(id: string, model: SpacecraftModel, jd: number, following: boolean): void {
      inView = following;
      if (id !== shownId) {
        shownId = id;
        const craft = impactCraftFor(model);
        current = craft ? benches.get(id) ?? { bench: new ImpactBench(craft, model), marks: createImpactMarks(), jd, owed: [] } : null;
        section.hidden = !current;
        if (current) {
          benches.set(id, current);
          moduleSelect.replaceChildren(...current.bench.modules.map((entry) => new Option(entry.name, entry.id)));
          text('impact-risk-source', current.bench.craft.riskSource);
          message.textContent = welcome;
          writeLast();
        }
      }
      writeCabin();
    },
    /**
     * Once a frame: carries every craft's leaks to `jd`, hands its pushes to
     * `push`, and keeps its marks on `bodyOf` its model as drawn. A clock
     * that has gone back leaves the damage as it was.
     */
    update(jd: number, push: (id: string, change: MotionChange, goesOn: boolean) => void, bodyOf: (id: string) => Object3D | null): void {
      for (const [id, entry] of benches) {
        const { bench, marks, owed } = entry;
        const seconds = (jd - entry.jd) * DAY_SECONDS;
        entry.jd = jd;
        for (const change of owed.splice(0)) push(id, change, false);
        const leaked = bench.advance(seconds);
        if (leaked) push(id, leaked, true);
        const body = bench.strikes.length ? bodyOf(id) : null;
        if (!body) {
          marks.group.removeFromParent();
          continue;
        }
        if (marks.group.parent !== body) body.add(marks.group);
        marks.show(bench.strikes.map((strike) => ({
          pointM: strike.pointM, normal: bench.normalOf(strike), holed: strike.damage.wall === 'holed', leaking: bench.leaksAt(strike)
        })));
      }
    },
    /** Forgets every craft and its damage. */
    reset(): void {
      for (const { marks } of benches.values()) marks.dispose();
      benches.clear();
      current = null;
      shownId = '';
      section.hidden = true;
    }
  };
}
