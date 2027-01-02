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
      <svg viewBox="-54 -2 108 230">
        <!-- Front elevation in centimetres. The pack rises behind the left shoulder. -->
        <path class="lamp-missile suit-inset" d="M12 34V21H18L21 27V36Z"/>
        <g id="hud-plates">
          <!-- Overlapping shoulder shells, elbow seals and tapered gauntlets. -->
          <path d="M14 32L28 36 36 45 35 49 37 53 36 56Q39 60 39 71L27 68 23 62 22 46 16 43Z"/>
          <path class="suit-light" d="M15 33L28 36 36 45 27 42 18 40Z"/>
          <path class="suit-cut" d="M21 42L35 48M24 49L36 55M26 56L32 65"/>
          <path class="suit-inset" d="M28 69L37 72 39 80 29 82ZM34 108L43 110 43 119 38 126 33 126 31 120Z"/>
          <path d="M28 81L39 77 42 79 44 112 34 109 29 94Z"/>
          <path class="suit-cut" d="M37 81L39 96 42 99M32 117L37 119 40 115"/>
          <!-- Hip guard, split thigh plate, knee, greave and ankle cuff. -->
          <path d="M19 101Q30 111 26 142L23 151 7 149 3 129 6 117Z"/>
          <path class="suit-cut" d="M4 129L14 118 27 122M14 118V138L25 145"/>
          <path class="suit-inset" d="M7 154L10 151 22 153 25 159 22 169 12 170Z"/>
          <path d="M12 170L23 168Q30 181 25 194L26 208 13 208Z"/>
          <path class="suit-cut" d="M12 182L21 189 26 186M21 189L19 205M13 201L25 199"/>
          <path class="suit-inset" d="M13 210H25L30 217V222H13Z"/>
        </g>
        <use href="#hud-plates" transform="scale(-1 1)"/>
        <path class="visor-sole" d="M13 222H30V225H13ZM-13 222H-30V225H-13Z"/>
        <path class="visor-jet" d="M27 178L32 189 27 191ZM-27 178L-32 189-27 191Z"/>
        <path class="suit-inset" d="M-19 87H19V103L5 124H-5L-19 103Z"/>
        <path d="M-13 32Q0 41 13 32L20 44 21 65 16 76H-16L-21 65-20 44Z"/>
        <path class="suit-cut" d="M-14 37L0 49 14 37M0 49V54L-10 63-20 66M-20 54L-14 57-13 62"/>
        <path class="suit-light" d="M-6 39H6L0 45Z"/>
        <!-- Two upper magazines, four lower retainers and outboard canisters. -->
        <path class="suit-inset" d="M0 51H6V70H0ZM8 51H14V70H8ZM-14 73H14V92H-14ZM-22 77H-17V90H-22ZM17 77H22V90H17Z"/>
        <path d="M-7 74V91M0 74V91M7 74V91M-13 79H13M-6 95H6L4 103H-4Z"/>
        <!-- Raised brow over the smoked pressure shield and chin key. -->
        <path d="M-5 2V0H5V2Q13 5 13 14V25L5 34H-5L-13 25V14Q-13 5-5 2Z"/>
        <path class="suit-inset" d="M-10 12L-5 9H5L10 12 8 23 3 31H-3L-8 23Z"/>
        <path class="suit-light" d="M-4 3H4V6H-4ZM-8 14L-4 12H4L-5 16-6 21Z"/>
        <path class="lamp-wrist suit-inset" d="M-42 88L-48 94-50 115-49 121-43 122-41 117Z"/>
        <path class="suit-cut" d="M-49 112L-42 113M-46 122L-45 116"/>
        <path class="lamp-rifle" transform="translate(0 73) rotate(-32)"
          d="M-39-4H-22L-19-7H-6V-12H9V-7H30V-4H40V0H30V4H8V15H1V5H-9L-12 14H-18L-16 4H-31L-39 9Z"/>
      </svg>
      <i id="hud-propellant"></i>
    </div>
`;

export function headingDegrees(yaw:number) {
  // Bearing zero points along the firing lanes or local deck −Y.
  const degrees = -yaw*180/Math.PI - 90;
  return { text:String((Math.round(degrees)%360+360)%360).padStart(3,'0')+'°', ticks:String((degrees%10)*5) };
}
