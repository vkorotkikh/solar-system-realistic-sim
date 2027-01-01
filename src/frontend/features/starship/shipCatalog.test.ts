import { describe, expect, it } from 'vitest';
import { fleet } from '../flight/fleetPicker';
import { scirocco } from '../flight/vehicles';
import { locate, ships } from './shipCatalog';

const by = (id: string) => ships.find(ship => ship.id === id)!;

describe('ship catalog', () => {
  it('leads with the five ships that fly and marks what each one is', () => {
    expect(ships.map(({ name, badge, flight }) => [name, badge, !!flight])).toEqual([
      ['Hyperion', 'Fiction', true], ['Pavonis', 'Fiction', true], ['Acheron', 'Fiction', true],
      ['Scirocco', 'Fiction', true], ['Kite', 'Fiction', true],
      ['Starship Block 3', 'Real', false], ['Drover Heavy', 'Concept', false],
    ]);
  });

  it('takes every Martian figure from the flight data', () => {
    for (const { ship } of fleet) {
      const { lengthM, facts, flight } = by(ship.id);
      expect(flight).toBe(ship);
      expect(lengthM).toBe(ship.lengthM);
      expect(facts).toContainEqual(['Crew', ship.crew.complement.toLocaleString('en')]);
      expect(facts).toContainEqual(['Peak acceleration', ship.maxGravityG + ' g']);
    }
    expect(by('arsia').facts).toContainEqual(['Carries', 'Kite corvette']);
    expect(by('scirocco').facts).toContainEqual(['Carries', `${scirocco.marines} marines, 3 dropships`]);
    expect(by('pavonis').facts).toHaveLength(2);
  });

  it('gives a ship either pages of ours or a model page, and a view switch only where two pages exist', () => {
    for (const ship of ships) expect(!!ship.pages).toBe(!ship.model);
    expect(ships.filter(ship => ship.pages?.explorer).map(ship => ship.id)).toEqual(['arsia', 'pavonis', 'ascraeus', 'scirocco']);
  });

  it('names the ship and view behind an explorer address', () => {
    const at = (page: string) => {
      const found = locate(new URL(page, 'https://app.test').href);
      return found && [found.ship.name, found.view];
    };
    for (const ship of ships) {
      for (const [view, page] of Object.entries(ship.pages ?? {})) expect(at(page), page).toEqual([ship.name, view]);
    }
    const precursor = by('pavonis').pages!.explorer!, hyperion = by('arsia').pages!, carrier = by('scirocco').pages!.explorer!;
    expect(at(precursor + '#wings')).toEqual(['Pavonis', 'explorer']);
    expect(at(precursor + '#acheron')).toEqual(['Acheron', 'explorer']);
    expect(at(precursor + '#acheron/section')).toEqual(['Acheron', 'cutaway']);
    expect(at(precursor + '#ascraeus/wings')).toEqual(['Acheron', 'explorer']);
    expect(at(carrier + '#section/crew')).toEqual(['Scirocco', 'cutaway']);
    expect(at(hyperion.explorer + '#stern')).toEqual(['Hyperion', 'explorer']);
    expect(at(hyperion.explorer + '#kite')).toEqual(['Kite', 'cutaway']);
    expect(at(hyperion.cutaway!.replace('#stack', '#bow'))).toEqual(['Hyperion', 'cutaway']);
    expect(at(carrier.replace('index.html', 'gallery.html'))).toBeUndefined();
  });
});
