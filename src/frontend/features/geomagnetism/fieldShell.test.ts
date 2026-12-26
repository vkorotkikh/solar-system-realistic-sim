import { expect, it } from 'vitest';
import { parseDateInputToJulian } from '../../../constants';
import { FieldShell, SHELL_HEIGHT_KM } from './fieldShell';
import { mainField } from './igrf';
import { igrf14 } from './igrf14';

it('puts the weak field over South America in the axes of Earth’s mesh', () => {
  const shell = new FieldShell();
  const range = shell.setField(mainField(igrf14, parseDateInputToJulian('2026-12-24')!));
  // On a quarter-degree grid the minimum is 18,850 nT at 23° S 60° W. The mesh samples every 2.5 degrees.
  expect(range.weakest.nT).toBeGreaterThan(18_849);
  expect(range.weakest.nT).toBeLessThan(18_900);
  expect(Math.abs(range.weakest.latitudeDeg + 23)).toBeLessThan(2.5);
  expect(Math.abs(range.weakest.longitudeDeg + 60)).toBeLessThan(2.5);
  expect(range.strongest.latitudeDeg).toBeLessThan(-45); // south of Australia
  expect(range.strongest.longitudeDeg).toBeGreaterThan(90);

  const position = shell.mesh.geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 97) {
    const radius = Math.hypot(position.getX(i), position.getY(i), position.getZ(i));
    expect(radius).toBeGreaterThan(6_356.7 + SHELL_HEIGHT_KM);
    expect(radius).toBeLessThan(6_378.2 + SHELL_HEIGHT_KM);
  }
  shell.dispose();
});
