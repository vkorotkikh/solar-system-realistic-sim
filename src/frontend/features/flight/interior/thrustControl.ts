import type { MarsFlight } from '../marsFlight';

/** A second press on Cut must never ignite the drive. Both interiors keep
 * the same controls through a guided coast, ignition and handover. */
export function thrustControl(dialog: HTMLDialogElement, flight: MarsFlight, burn: (g: number) => void) {
  const canvas = dialog.querySelector<HTMLCanvasElement>('#aboard-canvas')!;
  const start = dialog.querySelector<HTMLButtonElement>('#aboard-thrust')!;
  const cut = document.createElement('button');
  cut.type = 'button';
  cut.id = 'aboard-cut';
  cut.className = 'button';
  start.after(cut);

  function update() {
    const active = !!(flight.route || flight.pilot?.active || flight.demand);
    const locked = !!flight.impact || flight.driveLocked || !flight.propellant;
    const label = flight.route ? 'Cancel route' : flight.pilot?.active ? 'Disengage' : 'Cut thrust';
    if (cut.textContent !== label) cut.textContent = label;
    if (start.disabled !== (active || locked)) start.disabled = active || locked;
    if (cut.disabled !== (!active || locked)) cut.disabled = !active || locked;
  }

  function command(button: HTMLButtonElement, g: number) {
    if (!dialog.open || !dialog.isConnected || document.hidden || button.closest('[hidden], [inert]')) return;
    update();
    if (button.disabled) return;
    burn(g);
    update();
    canvas.focus({ preventScroll: true });
  }
  start.onclick = () => command(start, .38);
  cut.onclick = () => command(cut, 0);
  return update;
}
