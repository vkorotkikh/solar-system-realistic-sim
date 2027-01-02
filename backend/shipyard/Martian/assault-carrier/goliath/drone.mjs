// The simulation owns the centre of the .9 m hit sphere. Build the shell
// around its +Y optical axis, with the zero meridian at the top (+Z).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const steel = 0x84909a, carbon = 0x20252c, iron = 0x424b54;
const ceramic = 0xe6e4d8, vermilion = 0xdb4922;
const quarter = Math.PI / 2;

function hardware() {
  const shell = [], lamps = [];
  // Each profile runs aft to forward. Vary the paint at the shoulders
  // of the profile to catch rolled edges and shade the recessed gaskets.
  function turn(batch, profile, segments=48, centre=0, arc=2*Math.PI) {
    const curve = profile.map(([r,y]) => new T.Vector2(r,y));
    const geometry = new T.LatheGeometry(curve,segments,centre-arc/2,arc);
    const colours = profile.map(([,,colour]) => new T.Color(colour));
    const rgb = [];
    for (let i=0;i<=segments;i++) for (const c of colours) rgb.push(c.r,c.g,c.b);
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.deleteAttribute('uv');
    batch.push(geometry);
    return geometry;
  }

  // Pressure vessel and segmented ceramic fairings. Keep the ducts set
  // into the black belts between the four removable shells.
  turn(shell, [
    [0,-.86,iron],[.32,-.79,iron],[.51,-.663,steel],[.68,-.485,carbon],
    [.79,-.285,carbon],[.836,0,iron],[.79,.285,carbon],[.68,.485,carbon],
    [.51,.663,carbon],[.31,.78,iron],[0,.82,carbon],
  ]);
  for (let i=0;i<4;i++) {
    const a = i*quarter;
    turn(shell, [
      [.49,-.67,carbon],[.534,-.693,iron],[.592,-.649,steel],
      [.697,-.537,iron],[.762,-.442,iron],[.72,-.399,carbon],
    ],10,a+quarter/2,1.48);
    turn(shell, [
      [.741,-.363,carbon],[.804,-.366,steel],[.853,-.223,ceramic],
      [.882,-.069,ceramic],[.88,.099,ceramic],[.85,.249,ceramic],
      [.821,.335,steel],[.752,.308,carbon],
    ],9,a+quarter/2,1.02);
    turn(shell, [
      [.734,.341,carbon],[.801,.359,iron],[.761,.449,ceramic],
      [.698,.547,ceramic],[.66,.586,steel],[.62,.557,carbon],
    ],10,a+quarter/2,1.32);
    turn(shell, [
      [.616,.562,carbon],[.65,.599,steel],[.619,.639,vermilion],
      [.564,.684,vermilion],[.528,.702,vermilion],[.473,.669,carbon],
    ],10,a+quarter/2,1.43);
    // Inlaid exhaust slits and paired stripes at the corner of each panel.
    for (let j=-2;j<=2;j++) {
      turn(shell,[[.75,.48,carbon],[.701,.553,iron]],1,a+quarter/2+j*.076,.042);
    }
    for (const offset of [.27,.39]) {
      turn(shell,[[.616,.65,ceramic],[.57,.689,ceramic]],1,a+offset,.072);
    }
    turn(shell, [
      [.768,-.307,carbon],[.838,-.279,steel],[.889,-.09,iron],
      [.889,.09,iron],[.827,.318,iron],[.772,.301,carbon],
    ],4,a,.455);
    for (let j=-2;j<=2;j++) {
      const y = j*.066, r = .898-.7*y*y;
      turn(shell,[[r-.02,y-.02,carbon],[r,y-.012,steel],[r,y+.011,carbon]],3,a,.282);
    }
    turn(lamps,[[.86,.216,0x71d4ff],[.847,.26,0xcdffff]],4,a,.29);
    turn(shell,[
      [.788,.317,carbon],[.798,.388,steel],[.759,.452,iron],[.684,.551,iron],
      [.663,.565,carbon],[.637,.521,carbon],
    ],4,a,.202);
    turn(lamps,[[.752,.468,0x71d4ff],[.715,.517,0xcdffff]],3,a,.113);
  }

  // Recessed optic, interrupted ranging ring and iris. The convex lens
  // uses a radial falloff so its white centre stays legible at lane depth.
  turn(shell, [
    [.53,.641,carbon],[.522,.699,iron],[.487,.732,steel],[.472,.75,ceramic],
    [.447,.755,steel],[.426,.753,carbon],[.415,.788,iron],[.397,.799,carbon],
    [.298,.831,carbon],[.28,.845,steel],[.254,.851,iron],[.218,.844,carbon],
    [.2,.805,carbon],
  ]);
  for (let i=0;i<4;i++) {
    const a = quarter*i;
    turn(lamps,[[.397,.803,0xf52a09],[.345,.824,0xff7e25]],12,a+quarter/2,1.39);
    turn(shell,[
      [.494,.717,carbon],[.474,.755,steel],[.438,.777,iron],[.407,.798,iron],
      [.354,.827,iron],[.324,.823,steel],[.33,.805,carbon],
    ],3,a,.142);
    turn(shell,[
      [.019,0,steel],[.016,.008,ceramic],[.009,.008,carbon],[.007,.006,carbon],[0,.006,carbon],
    ],6).rotateX(.53).translate(0,.791,.405).rotateY(a);
    for (let j=1;j<=5;j++) {
      turn(shell,[[.471,.754,ceramic],[.442,.762,ceramic]],1,a+j*quarter/6,.044);
    }
  }
  turn(lamps, [
    [.216,.838,0x9d0d04],[.203,.865,0xff6426],[.189,.87,0xa80c00],
    [.164,.878,0xff3805],[.14,.885,0xff9228],[.076,.895,0xffefd2],[0,.9,0xffffff],
  ],32);
  return [mergeGeometries(shell),mergeGeometries(lamps)];
}

export function makeDrone(index) {
  const root = new T.Group();
  root.name = 'MCRN target ' + index;
  const [shell,lamps] = hardware();
  const armour = new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.39});
  const optic = new T.MeshBasicMaterial({vertexColors:true});
  const body = new T.Mesh(shell,armour);
  body.castShadow = body.receiveShadow = true;
  root.add(body,new T.Mesh(lamps,optic));

  let previous = 100, hitTime = -Infinity, last = 0;
  let tilt = 0, rate = 0;
  function update(time,health) {
    root.visible = health>0;
    // Let the stabiliser catch successive hits without moving the centre
    // of the hit sphere. Integrate the damped oscillation between impulses.
    const dt = time-last;
    last = time;
    if (health>previous || dt<0 || !root.visible) {
      hitTime = -Infinity;
      tilt = rate = 0;
    } else if (tilt || rate) {
      const decay = Math.exp(-7*dt), sin = Math.sin(19*dt), cos = Math.cos(19*dt);
      const slope = (rate+7*tilt)/19;
      rate = 19*decay*(slope*cos-tilt*sin);
      tilt = decay*(tilt*cos+slope*sin);
      rate -= 7*tilt;
      if (Math.abs(tilt)+Math.abs(rate)<.0001) tilt = rate = 0;
    }
    if (health<previous && root.visible) {
      hitTime = time;
      rate = Math.min(5,rate+.085*(previous-health));
    }
    previous = health;
    if (!root.visible) return;
    const phase = time*1.4+index*2.4;
    root.rotation.y = .103*Math.sin(phase);
    root.rotation.x = .036*Math.sin(phase*1.43) + tilt;
    const flash = Math.max(0,1-(time-hitTime)*8)**2;
    armour.emissive.setRGB(.35*flash,.055*flash,.009*flash);
    const intensity = 2+.22*Math.cos(phase*2)+4*flash;
    const hp = health/100;
    optic.color.setRGB(intensity,intensity*(.29+.71*hp),intensity*hp);
  }

  function dispose() {
    root.removeFromParent();
    shell.dispose();
    lamps.dispose();
    armour.dispose();
    optic.dispose();
  }

  return {root,update,dispose};
}
