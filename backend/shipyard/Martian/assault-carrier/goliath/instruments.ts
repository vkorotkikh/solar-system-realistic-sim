// Shared helmet glass for the carrier and the standalone range. Each scene
// mounts a single set of these instruments.
export const instruments = `
    <canvas id="hud-radar" width="480" height="480" role="img"
      aria-label="Local map, 18 metres. Facing up, north marked N."></canvas>
    <svg class="visor-brow" viewBox="0 0 600 24" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 2Q300 32 600 2" pathLength="600" stroke-dasharray="96 4 30 4 30 4 30 4 92 12"/>
      <path d="M0 2Q300 32 600 2" pathLength="600" stroke-dasharray="2 9" stroke-width="3"/>
    </svg>
    <svg class="visor-compass" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 57Q500 -17 1000 57"/>
      <g id="hud-bearing">
        <path d="M0 52Q500 -22 1000 52" pathLength="1000" stroke-dasharray="1 4" stroke-width="5"/>
        <path d="M0 50Q500 -24 1000 50" pathLength="1000" stroke-dasharray="1 49" stroke-width="10"/>
      </g>
      <path d="M500 2v24" stroke="white" stroke-width="2"/>
    </svg>
    <div id="hud-heading"></div>
    <div class="visor-suit" aria-hidden="true">
      <svg viewBox="-31 0 62 132">
        <g id="hud-plates">
          <path d="M0 2Q7 2 7 9L5 17H0M0 7L6 8 4 14 0 15
            M0 19L8 18 13 21 12 35 6 39 0 37M0 37L10 42 9 53 4 57H0
            M8 18L16 17 21 20 22 27 16 26 13 29M16 27L14 39 20 42 22 28
            M15 42L22 44 27 60 21 63 16 54ZM22 64L26 62 28 68 25 72 22 70Z
            M0 58H6L10 62 2 71H0M3 72L11 59 15 67 14 86 6 88Z
            M6 90L14 88 15 96 9 99 6 96ZM8 100L15 97 17 108 15 119 10 119Z"/>
        </g>
        <use href="#hud-plates" transform="scale(-1 1)"/>
        <path class="visor-sole" d="M9 121H16L19 126V129H8ZM-9 121H-16L-19 126V129H-8Z"/>
        <path class="visor-jet" d="M11 44l3 3-2 9M-11 44l-3 3 2 9"/>
        <path class="lamp-wrist" d="M-23 46l-4 2-3 14h4"/>
        <path class="lamp-missile" d="M9 16v-5h7v5"/>
        <path class="lamp-rifle" d="M-21 61l37-26 3 3-37 27Z"/>
      </svg>
      <i id="hud-propellant"></i>
    </div>
`;

export function headingDegrees(yaw:number) {
  // Bearing zero points along the firing lanes or local deck −Y.
  const degrees = -yaw*180/Math.PI - 90;
  return { text:String((Math.round(degrees)%360+360)%360).padStart(3,'0')+'°', ticks:String((degrees%10)*5) };
}
