// Use the same rounding on the flight HUD and on every crew display.
export function missionTime(seconds: number) {
  seconds = Math.floor(seconds + 1e-8);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)]
    .map(n => String(n).padStart(2,'0')).join(':');
}
