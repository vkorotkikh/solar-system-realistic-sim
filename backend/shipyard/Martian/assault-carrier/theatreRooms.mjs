import {
  CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, Path, Shape, TubeGeometry, Vector3,
} from 'three';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const deck = layout.infirmaryDeck, sides = [-1, 1];
const panel = loft(new Group(), 'slate', [
  [-.5,0,0,.5,.5,.07], [.24,0,0,.5,.5,.07], [.5,0,0,.475,.475,.07],
]).geometry.rotateX(-Math.PI/2);
const puck = new CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2);
const spout = new TubeGeometry(new CatmullRomCurve3([
  [0,0,0], [0,.15,.06], [0,.251,.05], [0,.286,-.026], [0,.286,-.08],
].map(p => new Vector3(...p))), 11,.018,8);

// A folded steel trough. Leave the top open all the way to the two drains.
function rim(path, w, d, c) {
  path.moveTo(w-c,-d);
  for (const [x,y] of [[w,-d+c],[w,d-c],[w-c,d],[-w+c,d],[-w,d-c],[-w,-d+c],[-w+c,-d]]) {
    path.lineTo(x,y);
  }
  path.closePath();
  return path;
}
const profile = rim(new Shape(),.725,.253,.042);
profile.holes.push(rim(new Path(),.67,.208,.048));
const basin = new ExtrudeGeometry(profile, {
  depth:.184, bevelSize:.008, bevelThickness:.009, bevelSegments:1,
});

function scrub(box, trim) {
  const x = 15.66;
  box('steel', x,-6.37,.409,1.32,.46,.542);
  trim('sea', x,-6.129,.433,1.22,.026,.476,panel);
  box('steel', x,-6.26,.706,1.43,.49,.052);
  box('edge', x,-6.26,.738,1,1,1,basin);
  box('enamel', x,-6.564,1.503,1.54,.072,1.646);
  trim('sea', x,-6.509,2.18,1.05,.038,.273,panel);
  box('steel', x,-6.436,1.963,1.54,.184,.104);
  trim('lamp', x,-6.384,1.897,1.382,.06,.028);

  for (const t of sides) {
    const u = x+t*.36;
    trim('black', u,-6.26,.735,.111,.111,.009,puck);
    for (const j of [-1,0,1]) trim('edge', u+j*.021,-6.26,.741,.008,.081,.005);
    trim('edge', u,-6.514,1.323,.115,.115,.039,puck).rotation.x = -Math.PI/2;
    trim('edge', u,-6.504,1.323,1,1,1,spout);
    trim('steel', u,-6.218,1.221,.046,.046,.051,puck);
    // Soap cartridge, optical sensor and a knee paddle on each side.
    trim('steel', u+t*.236,-6.458,1.418,.17,.14,.327,panel);
    trim('sea', u+t*.236,-6.381,1.45,.068,.018,.131);
    trim('edge', u+t*.236,-6.418,1.233,.051,.051,.058,puck);
    trim('black', u,-6.512,1.107,.126,.036,.083,panel);
    trim('ion', u,-6.491,1.11,.043,.013,.013);
    trim('edge', u,-6.088,.439,.308,.059,.188,panel);
  }

  // Recessed glove packs with tear-off tabs just beyond the wet area.
  trim('slate', 16.73,-6.55,1.48,.416,.114,.848,panel);
  for (const t of sides) {
    const z = 1.48+t*.187;
    box('enamel', 16.73,-6.442,z,.347,.102,.336,panel);
    trim('black', 16.73,-6.384,z,.219,.016,.079,panel);
    trim('sea', 16.73,-6.366,z-.036,.144,.029,.095);
    trim('amber', 16.846,-6.386,z+.107,.051,.017,.035);
  }
}

function entrance(box, trim) {
  const centre = 12.54;
  // The two leaves park against the walls, exposing 2.28 m of clear deck.
  // The jamb on the inner side returns to the existing film partition.
  box('steel', 10.15,-7.021,1.5925,.142,.37,3.185);
  trim('steel', 10.226,-7.033,1.62,.03,.394,3.24);
  box('slate', 10.115,-6.718,1.5925,.23,.236,3.185);
  trim('slate', 10.25,-6.718,2.975,.04,.236,.63);
  box('slate', 10.815,-6.766,1.33,1.17,.14,2.66);
  box('slate', 15.365,-6.766,1.33,3.37,.14,2.66);
  box('plate', 15.947,-6.648,1.33,2.206,.096,2.66);
  box('steel', 13.66,-6.718,3.2,6.78,.236,1.08);
  trim('enamel', 12.54,-6.568,3.216,4.516,.064,.968);
  trim('slate', centre,-6.517,3.04,2.663,.054,.502,panel);
  trim('black', centre,-6.505,3.453,3.9,.078,.159,panel);
  for (const h of [3.42,3.466,3.512]) trim('edge', centre,-6.461,h,3.68,.024,.019);
  trim('black', centre,-6.5495,2.695,4.497,.101,.07);
  trim('lamp', centre,-6.488,2.7,2.142,.022,.043);

  for (const t of sides) {
    const x = centre+t*1.755, edge = centre+t*1.14;
    box('enamel', x,-6.64,1.33,1.09,.112,2.64);
    trim('steel', x,-6.559,1.706,.818,.05,.732,panel);
    trim('black', x,-6.526,1.706,.761,.016,.677,panel);
    trim('foam', x,-6.51,1.706,.713,.016,.629,panel);
    for (const z of [1.576,1.619]) trim('sea', x,-6.499,z,.655,.006,.018);
    trim('edge', x+t*.254,-6.499,1.934,.092,.006,.031);
    trim('sea', x,-6.559,1.164,1.061,.05,.227);
    trim('steel', x,-6.559,.224,1.061,.05,.301,panel);
    box('black', edge+t*.035,-6.612,1.33,.07,.168,2.66);
    trim('amber', edge+t*.035,-6.519,1.331,.043,.026,2.492);
    trim('steel', edge+t*.123,-6.503,.86,.044,.162,.051);
    trim('steel', edge+t*.123,-6.478,1.218,.044,.112,.051);
    box('edge', edge+t*.123,-6.409,1.039,.044,.044,.406,puck);
    trim('slate', x,-6.509,3.021,.523,.054,.191,panel);
    trim('ion', x,-6.475,3.021,.407,.024,.048);
    // Inside face, stainless kick plates and a recessed wash-down seal.
    trim('enamel', x,-6.863,1.354,1.085,.054,2.509);
    trim('sea', x,-6.903,1.164,1.056,.026,.227);
    trim('edge', x,-6.903,.258,1.056,.026,.273);
    trim('amber', edge+t*.035,-6.87,1.337,.049,.068,2.524);
  }
  // Touchless door controls on both sides of the sterile boundary.
  for (const [x,y,f] of [[10.115,-6.6,1],[14.11,-6.89,-1]]) {
    trim('steel', x,y+f*.021,1.546,.181,.042,.441,panel);
    trim('black', x,y+f*.053,1.546,.135,.022,.363,panel);
    trim('ion', x,y+f*.071,1.639,.076,.014,.029);
    trim('edge', x,y+f*.071,1.486,.089,.089,.013,puck).rotation.x = -Math.PI/2;
  }
  trim('enamel', 15.859,-6.863,1.347,2.033,.054,2.48);
  trim('sea', 15.859,-6.903,1.164,2.033,.026,.227);
  trim('slate', centre,-6.908,3.059,4.08,.158,.486,panel);
  for (let j=-2;j<=2;j++) trim('edge', centre,-6.995,3.06+j*.062,3.76,.028,.021);
  trim('lamp', centre,-6.934,2.799,3.8,.086,.034);

  // Flush sterile pack hatches above the scrub station on the clean side.
  box('slate', 15.859,-6.908,1.895,1.823,.036,.949,panel);
  for (const i of [-1,0,1]) {
    const x = 15.859+i*.581;
    trim('edge', x,-6.948,1.895,.555,.044,.858,panel);
    trim('steel', x,-6.984,1.698,.387,.028,.091,panel);
    trim('amber', x,-7.006,1.715,.258,.016,.032);
    trim('enamel', x,-6.974,2.101,.196,.008,.062);
    trim('enamel', x,-6.975,2.101,.062,.01,.196);
  }
}

function outerWall(box, trim) {
  // The return meets the rear supply column and leaves a separate aisle
  // outboard for the suit lockers. Keep the theatre light's boom unobstructed.
  box('steel', 17,-9.578,1.87,.1,5.484,3.74);
  box('steel', 17.044,-12.39,1.83,.132,.14,3.66);
  for (const i of [-1,0,1]) {
    const y = -9.578+i*1.81;
    trim('enamel', 16.94,y,1.728,.02,1.792,3.134);
    trim('sea', 16.918,y,1.164,.024,1.79,.227);
    trim('steel', 16.921,y,.531,.018,1.536,.375);
    trim('black', 16.904,y,.531,.016,1.444,.272);
    for (let j=-2;j<=2;j++) trim('plate', 16.887,y,.53+j*.049,.018,1.37,.021);
    trim('plate', 16.767,y,3.511,.366,1.78,.396);
    trim('lamp', 16.707,y,3.295,.167,1.62,.036);
  }
}

export function theatreRooms(g, finish) {
  for (const s of sides) {
    function box(paint, x, y, z, w, d, h, geometry) {
      const part = block(g, 'steel', s*x, y, deck+z, w, d, h);
      if (geometry) part.geometry = geometry;
      part.material = finish(paint);
      return part;
    }
    // Trim shares the collision envelope of its wall, leaf or counter.
    function trim(...args) {
      const part = box(...args);
      part.userData.walkSurface = true;
      return part;
    }
    entrance(box, trim);
    outerWall(box, trim);
    scrub(box, trim);
  }
}
