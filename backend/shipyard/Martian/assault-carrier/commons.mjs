import { BufferGeometry, Float32BufferAttribute, Mesh, RingGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const lounge = layout.loungeDeck, mess = layout.messDeck;

// Dark acoustic felt and warm upholstery give the off-watch spaces a
// different light balance from the brushed metal service counter.
function surface(name, color, metalness, roughness, light = 0) {
  const paint = material('steel').clone();
  paint.name = name;
  paint.color.setHex(color);
  paint.metalness = metalness;
  paint.roughness = roughness;
  if (light) {
    paint.emissive.setHex(color);
    paint.emissiveIntensity = light;
  }
  return paint;
}

const fabric = surface('Woven upholstery', 0x38636b, .02, .97);
const leather = surface('Saddle upholstery', 0x9e5038, .03, .68);
const felt = surface('Acoustic lining', 0x1d2530, 0, .96);
const linen = surface('Headrest linen', 0xcabd9e, 0, .9);
const ceramic = surface('Galley enamel', 0xadb8bb, .11, .36);
const amber = surface('Courtesy lighting', 0xffac62, .08, .42, .87);
const diffuser = surface('Grow light', 0x84b9b2, .02, .72, .46);
const herbs = [0x4a8540, 0x799b37, 0x275e3e].map((color,i) =>
  surface('Hydroponic foliage ' + i, color, 0, .8, .18));

// Furniture dimensions are full widths and depths, loft profiles take radii.
function bevel(g, finish, profiles) {
  return loft(g, finish, profiles.map(([z, x, y, w, d, c]) => [z, x, y, w/2, d/2, c]));
}

const cushion = new RoundedBoxGeometry(1, 1, 1, 1, .13);
function pad(g, x, y, z, w, d, h, finish = fabric) {
  const part = new Mesh(cushion, finish);
  part.position.set(x, y, z);
  part.scale.set(w, d, h);
  g.add(part);
  return part;
}

// Small herb drums like the rotary gardens in the Rocinante galley. The
// roots stay in a ring of plugs around the grow light, clear of the counter.
// Each plant is a fan of folded leaves, batched once per tint at all drums.
function leafFan(tint) {
  const vertices = [];
  for (let i = 0; i < 90; i++) {
    if (i % 3 !== tint) continue;
    const a = Math.PI * 2 * (Math.floor(i / 5) / 18 + .018 * Math.sin(i));
    const curl = Math.sin(i * 11.2);
    const length = .119 + .306 * (.5 + .5 * Math.cos(i * 17.7));
    const point = (t, w, depth) => {
      const r = .706 - t * length, u = w + t * .185 * curl;
      return [r * Math.cos(a) - u * Math.sin(a), depth, r * Math.sin(a) + u * Math.cos(a)];
    };
    const base = point(0,0,.02), tip = point(1,0,.115 + .05 * Math.cos(4*i));
    // A raised midrib and swept blade give the shoots a curved silhouette
    // when seen across the serving hatch.
    const rib = point(.46, 0, .14);
    for (const sign of sides) {
      const edge = point(.36, sign*.061, .084), end = point(.7, sign*.049, .101);
      vertices.push(...base, ...edge, ...rib, ...rib, ...edge, ...end, ...rib, ...end, ...tip);
    }
  }
  const leaf = new BufferGeometry();
  leaf.setAttribute('position',new Float32BufferAttribute(vertices,3));
  leaf.computeVertexNormals();
  return leaf;
}
const foliage = herbs.map((_,i) => leafFan(i));
const gardenRim = new RingGeometry(.708, .797, 32).rotateX(-Math.PI/2);

function garden(g, x, y, z) {
  const disc = (paint, dy, radius, depth, open = false) => {
    const part = drum(g, 'black', x, y + dy, z, radius, depth, 32, radius, open);
    part.rotation.x = -Math.PI / 2;
    part.material = paint;
  };
  disc(material('steel'), 0, .86, .17);
  disc(material('black'), .09, .799, .15);
  disc(diffuser, .164, .726, .022);
  disc(material('edge'), .264, .726, .18, true);
  disc(material('black'), .231, .773, .13, true);
  disc(material('steel'), .246, .144, .14);
  disc(diffuser, .327, .105, .08);
  for (let i = 0; i < 8; i++) {
    const a = i*Math.PI/4;
    block(g, 'edge', x+.756*Math.cos(a), y+.354, z+.756*Math.sin(a), .125,.054,.083)
      .rotation.y = -a;
  }
  const rim = new Mesh(gardenRim, material('steel'));
  rim.position.set(x,y+.354,z);
  g.add(rim);
  for (let i = 0; i < foliage.length; i++) {
    const leaves = new Mesh(foliage[i], herbs[i]);
    leaves.position.set(x,y + .176,z);
    leaves.rotation.y = x * .83;
    g.add(leaves);
  }
}

// Recessed deck rails carry the upholstered seat shell, armrests and
// handholds. A contoured shell doubles as a foot brace for the row behind.
function settee(g, x, y, facing, seats, finish = fabric) {
  const width = .78 * seats;
  const back = y - .34 * facing;
  block(g, 'black', x, y, lounge + .15, width - .23, .56, .3);
  bevel(g, 'steel', [[.21, x, y, width - .1, .59, .08],
    [.31, x, y, width + .04, .83, .1], [.36, x, y, width, .8, .06]]).position.z = lounge;
  block(g, 'black', x, back, lounge + .66, width, .17, .86).rotation.x = facing * .105;
  block(g, 'plate', x, back - facing*.104, lounge + .72, width - .09, .095, .62).rotation.x = facing * .105;
  block(g, 'oxide', x, back - facing*.143, lounge + 1.039, width, .097, .034);
  // Inset foot rail below the knee. Its two returns bolt to the plinth.
  const toe = y + facing*.53;
  drum(g, 'edge', x, toe, lounge+.16, .029, width-.23, 8).rotation.y = Math.PI/2;
  for (const side of sides) block(g,'steel',x+side*(width/2-.133),y+facing*.394,lounge+.16,.042,.34,.069);
  block(g, 'black', x, back - facing*.08, lounge + .36, width - .07, .13, .07);
  for (const sign of sides) {
    const u = x + sign * (width / 2 + .065);
    bevel(g, 'slate', [[.21, u, y, .14, .6, .03],[.54, u, y, .155, .86, .042],
      [.74, u, y - .02 * facing, .154, .75, .033]]).position.z = lounge;
    block(g, 'black', u, y, lounge + .757, .157, .76, .055);
    block(g, 'edge', u, back - facing * .02, lounge + .765, .087, .085, .28);
  }
  for (let i = 0; i < seats; i++) {
    const u = x + (i - (seats - 1) / 2) * .78;
    pad(g, u, y + facing * .076, lounge + .435, .763, .69, .204, finish);
    const panel = bevel(g, 'slate', [[.49, u, y - .13*facing,.73,.26,.09],
      [.695, u, y - .157*facing,.76,.26,.09],[1.075, u, y - .26*facing,.675,.19,.065]]);
    panel.position.z = lounge;
    panel.material = finish;
    pad(g,u,back + facing*.079,lounge+1.109,.61,.242,.298,linen).rotation.x = facing*.15;
    block(g,'slate',u,back-facing*.053,lounge+1.12,.37,.033,.181).rotation.x = facing*.15;
    if (x > 0 && y < 0) {
      block(g, 'slate', u, back - facing*.146, lounge+.686, .71,.033,.527).rotation.x = facing*.105;
      block(g, 'hot', u+.26, back - facing*.181,lounge+.842,.065,.015,.017).material = amber;
      for (const h of [.497,.54,.583]) {
        block(g, 'black', u, back - facing*(.166 + (h-.686)*.105),lounge+h,.407,.02,.017);
      }
    }
    // Leave actual knuckle clearance behind the rear grab handles.
    block(g, 'black', u, back - facing*.184, lounge + .765, .48, .054, .11);
    for (const s of sides) block(g,'edge',u+s*.182,back-facing*.23,lounge+.789,.041,.11,.038);
    drum(g, 'edge', u, back-facing*.282, lounge+.789,.02,.395,8).rotation.y = Math.PI/2;
  }
}

function table(g, x, y, w, h) {
  block(g, 'black', x, y, lounge + .07, w * .64, .66, .14);
  block(g, 'steel', x, y, lounge + h / 2, w * .45, .28, h);
  bevel(g, 'slate', [[lounge+h-.149,x,y,w-.145,.699,.08],
    [lounge+h-.058,x,y,w+.06,.9,.14], [lounge+h-.017,x,y,w+.06,.9,.14]]);
  bevel(g, 'cream', [[lounge+h-.017,x,y,w,.85,.12],[lounge+h,x,y,w,.85,.12]]).material = ceramic;
}

// A pressure-tight lid and magnetic cup dock keep drinks from becoming
// loose objects when thrust drops. Alternate the finishes of personal mugs.
function flask(g, x, y, z, finish) {
  drum(g, 'black', x,y,z+.012, .098,.024,12);
  drum(g, finish, x,y,z+.129,.066,.22,12,.076);
  drum(g, 'black', x,y,z+.253,.079,.034,12);
  block(g, 'edge', x,y+.044,z+.272,.059,.036,.012);
}

function cinema(g) {
  const x = 10;
  // The inset front face accepts the full panoramic display in walk mode.
  block(g,'black',x,-14.34,lounge+1.96,14.72,.4,3.57);
  block(g,'steel',x,-14.159,lounge+2,10.17,.11,3);
  block(g,'black',x,-14.094,lounge+2,10.044,.075,2.89);
  block(g,'slate',x,-14.062,lounge+2,9.76,.018,2.72);
  block(g,'black',x,-13.916,lounge+.314,10.11,.67,.58);
  for (let i = -4; i <= 4; i++) {
    block(g,'slate',x+i*1.106,-13.565,lounge+.335,1.07,.05,.395);
    for (const dz of [-.066,0,.066]) block(g,'black',x+i*1.106,-13.539,lounge+.335+dz,.93,.021,.027);
  }
  block(g,'hot',x,-13.645,lounge+.11,9.79,.25,.05).material = amber;
  block(g,'hot',x,-14,lounge+3.548,9.84,.054,.03).material = amber;
  for (const side of sides) {
    const u = x + side * 6.153;
    block(g, 'plate', u, -14, lounge + 1.76, 1.965,.323,3.52);
    garden(g,u,-13.86,lounge+1.792);
    for (let i = 0; i < 6; i++) {
      for (const z of [.45,2.79]) block(g,'slate',u,-13.809,lounge+z+i*.09,1.68,.102,.065);
    }
    for (const offset of [5.108,7.206]) {
      const v = x + side*offset;
      block(g,'steel',v,-13.907,lounge+1.855,.17,.577,3.71);
      block(g,'hot',v,-13.608,lounge+1.97,.031,.035,2.98).material = amber;
    }
    // Three bays of louvred acoustic baffle. The clamped overhead rails
    // continue into the uprights, leaving the back of the room open.
    const flank = x + side*7.37;
    for (const y of [-11.8,-8.05,-4.3]) {
      block(g,'black',flank,y,lounge+1.87,.25,3.726,3.74);
      for (let i = -3; i <= 3; i++) {
        block(g,'slate',flank-side*.156,y+i*.46,lounge+1.95,.26,.402,2.91,.23*side).material = felt;
      }
      block(g,'edge',flank-side*.186,y,lounge+.376,.143,3.72,.081);
      block(g,'oxide',flank-side*.206,y,lounge+.3,.106,3.72,.045);
      const post = y - 1.808;
      block(g,'steel',flank-side*.25,post,lounge+1.85,.466,.198,3.7);
      block(g,'hot',flank-side*.495,post,lounge+1.961,.025,.074,2.79).material = amber;
      block(g,'plate',flank-side*.657,post,lounge+3.277,1.138,.192,.234).rotation.y = -.65 * side;
    }
  }
  // Narrow strips embedded along both aisles and dimmed overhead louvers.
  for (const u of [7.7,12.3]) {
    for (const side of sides) {
      const v = u + .685 * side;
      block(g,'black',v,-8,lounge+.026,.086,10.9,.051);
      for (let i = -5; i <= 5; i++) block(g,'hot',v,-8+i,lounge+.055,.036,.468,.014).material = amber;
    }
  }
  for (const u of [5.4, 10, 14.6]) {
    for (const v of [-4, -7.42, -10.84]) {
      settee(g, u, v, -1, 3, u === 10 ? leather : fabric);
      table(g, u, v - 1.18, 1.8, .48);
      flask(g,u+.63,v-1.03,lounge+.48, u === 10 ? 'slate' : 'oxide');
      block(g,'black',u-.313,v-1.25,lounge+.494,.354,.233,.028,.26);
      block(g,'edge',u-.313,v-1.25,lounge+.512,.314,.20,.012,.26);
    }
    block(g,'black',u,-8,lounge+3.634,2.81,11.32,.2).material = felt;
    for (let i = -10; i <= 10; i++) block(g,'steel',u,-8+i*.513,lounge+3.485,2.657,.049,.155);
    for (const side of sides) {
      block(g,'slate',u+side*1.419,-8,lounge+3.519,.146,11.32,.424);
      block(g,'hot',u+side*1.419,-8,lounge+3.297,.061,11.053,.025).material = amber;
    }
  }
}

// Storage below a captive bead counter for each court.
function courtRack(g, y) {
  const x = -19.35;
  block(g,'black',x,y,lounge+1.46,.58,2.48,2.92);
  block(g,'plate',x+.31,y,lounge+1.52,.079,2.36,2.57);
  block(g,'black',x+.371,y,lounge+1.86,.062,2.18,.83);
  block(g,'cream',x+.46,y,lounge+2.56,.26,2.29,.116);
  block(g,'hot',x+.491,y,lounge+2.492,.178,2.09,.03).material = amber;
  for (const side of sides) {
    const z = lounge+1.86+side*.17;
    drum(g,'edge',x+.44,y,z,.018,2.09,8).rotation.x = Math.PI/2;
    const score = side > 0 ? 6 : 4;
    for (let i = 0; i < 11; i++) {
      drum(g,side > 0 ? 'cream' : 'oxide',x+.441,y+(i < score ? -.95 : -.15)+i*.108,z,
        .102,.086,10).rotation.x = Math.PI/2;
    }
    block(g,'steel',x+.42,y+side*1.035,lounge+1.86,.111,.058,.733);
    block(g,'slate',x+.38,y+side*.539,lounge+.853,.095,1.041,.994);
    block(g,'edge',x+.447,y+side*.539,lounge+1.195,.083,.632,.055);
    block(g,'oxide',x+.45,y+side*.539,lounge+.626,.066,.099,.472);
  }
}

function games(g) {
  // Two regulation-size practice tables with net, edge lines and tether points.
  for (const y of [-5.2, -11.25]) {
    const x = -13.9;
    courtRack(g,y);
    block(g, 'slate', x, y, lounge + .025, 8.3, 5.38, .05);
    for (const s of sides) {
      block(g, 'steel', x+s*.92, y, lounge+.096, .34, 1.43, .097);
      block(g, 'edge', x+s*.92, y, lounge+.584, .1, 1.31, .145);
      for (const t of sides) {
        const u = x+s*.92, v = y+t*.51;
        block(g,'edge',u,v,lounge+.345,.095,.1,.46);
        block(g,'oxide',u-s*.243,v,lounge+.38,.076,.088,.708).rotation.y = -s*.795;
        drum(g,'black',u,v,lounge+.574,.097,.14,12).rotation.x = Math.PI/2;
        drum(g,'edge',u,v,lounge+.574,.051,.153,10).rotation.x = Math.PI/2;
        block(g,'cream',x+s*2.78,y+t*1.81,lounge+.055,.68,.047,.01);
      }
      block(g, 'oxide', x, y+s*2.514, lounge+.055, 7.84,.054,.01);
      block(g, 'cream', x, y + s * .75, lounge + .756, 2.74, .025, .014);
      block(g, 'cream', x + s * 1.36, y, lounge + .756, .02, 1.5, .014);
      block(g, 'oxide', x, y + s * .81, lounge + .81, .04, .04, .24);
      drum(g, s > 0 ? 'oxide' : 'black', x + s * .98, y + s * .28, lounge + .77, .09, .02, 12);
      block(g, 'cream', x + s * 1.11, y + s * .28, lounge + .77, .14, .035, .018);
    }
    block(g, 'slate', x, y, lounge + .696, 2.78, 1.56, .08);
    block(g, 'plate', x, y, lounge + .74, 2.74, 1.525, .04).material = fabric;
    block(g, 'cream', x, y, lounge + .76, 2.74, .012, .005);
    for (let i = -23; i <= 23; i++) {
      block(g,'black',x,y+i*.034,lounge+.84,.006,.006,.156);
    }
    for (let i=0; i<4; i++) block(g,'black',x,y,lounge+.78+i*.034,.005,1.62,.006);
    block(g, 'cream', x, y, lounge + .92, .019, 1.62, .015);
  }
  // Magnetic chess sets. Captured men stow in the drawer under the board.
  for (const x of [-4.4, -7.55]) for (const y of [-5.1, -11.1]) {
    table(g, x, y, 1.45, .75);
    for (const side of sides) settee(g, x, y + side * 1.05, -side, 2);
    for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) {
      block(g, 'slate', x + (i - 3.5) * .08, y + (j - 3.5) * .08, lounge + .753, .08, .08, .006);
    }
    for (const side of sides) for (const i of [-3, -2, 0, 1, 3]) {
      const h = i === 0 ? .112 : .064;
      const v = i === 0 ? 3.5 : Math.abs(i) - .5;
      drum(g, side > 0 ? 'black' : 'oxide', x + side * (i + .5) * .08,
        y + side * v * .08, lounge + .755 + h / 2, .029, h, 8, .015);
    }
  }
}

function library(g) {
  // Bound manuals sit behind retaining bars between the uprights.
  const spines = ['edge', 'cream', 'plate', 'oxide', 'slate', 'cream', 'steel'];
  for (const x of [4, 6.4, 8.8, 11.2, 13.6]) {
    block(g, 'slate', x, 14.17, lounge + 1.34, 2.38, .62, 2.68);
    for (const side of sides) {
      block(g, 'plate', x + side * 1.14, 13.78, lounge + 1.5, .08, .35, 2);
    }
    for (const h of [.59, 1.06, 1.53, 2]) {
      block(g, 'steel', x, 13.82, lounge + h, 2.34, .37, .06);
      for (let i = 0; i < 19; i++) {
        const k = (i + Math.round(h * 10 + x)) % spines.length;
        const height = .32 + .022 * (k - 3);
        block(g, spines[k], x - 1 + i * .11, 13.79, lounge + h + .03 + height / 2, .1, .23, height);
      }
      block(g, 'edge', x, 13.64, lounge + h + .18, 2.36, .04, .034);
    }
    block(g, 'hot', x, 13.83, lounge + 2.53, 2.23, .07, .04).material = amber;
  }
  for (const x of [5.2, 10, 14.8]) for (const y of [5, 10.33]) {
    table(g, x, y, 2.63, .73);
    for (const side of sides) {
      settee(g, x, y + side * 1.12, -side, 3);
      block(g, 'black', x + side * .67, y + side * .21, lounge + .75, .36, .26, .04, .13);
      block(g, 'edge', x + side * .67, y + side * .21, lounge + .773, .32, .22, .012, .13);
    }
    block(g, 'slate', x, y, lounge + 1.08, .09, .1, .7);
    block(g, 'steel', x, y, lounge + 1.43, 1.91, .33, .09);
    block(g, 'hot', x, y, lounge + 1.38, 1.84, .31, .028).material = amber;
  }
}

function calls(g) {
  // Sound baffles, camera, screen, keyboard and a message waiting light.
  for (let i = 0; i < 6; i++) {
    const x = -4 - i * 2.23;
    block(g, 'slate', x, 14.15, lounge + 1.38, 2.22, .56, 2.76);
    block(g, 'plate', x, 12.8, lounge + 2.7, 2.22, 2.66, .16);
    for (const side of sides) {
      const u = x + side * 1.07;
      block(g, 'steel', u, 12.72, lounge + 1.33, .085, 2.48, 2.66);
      block(g, 'oxide', u, 11.47, lounge + 1.84, .09, .04, .54);
    }
    block(g, 'black', x, 13.79, lounge + 1.49, 1.43, .17, .95);
    block(g, 'plate', x, 13.69, lounge + 1.49, 1.33, .06, .76).material = fabric;
    drum(g, 'black', x, 13.74, lounge + 2, .053, .13, 12).rotation.x = Math.PI / 2;
    for (let k = -4; k <= 4; k++) {
      block(g, 'cream', x + k * .072, 13.65, lounge + 1.49, .036, .02, .074 + .24 * Math.cos(k * 1.2) ** 2);
    }
    block(g, 'cream', x, 13.55, lounge + .76, 2.06, .85, .1);
    block(g, 'black', x, 13.37, lounge + .83, .61, .21, .04);
    block(g, i % 3 ? 'lamp' : 'hot', x, 11.46, lounge + 2.7, .52, .06, .045);
    // Offset the chair toward the shared divider so the other side
    // has an unobstructed 73 cm approach from the door to the desk.
    const hand = i % 2 ? -1 : 1;
    settee(g, x+hand*.332, 12.46, 1, 1, i%3 ? fabric : leather);
    block(g,'black',x,12.63,lounge+2.593,1.85,2.04,.065).material = felt;
    block(g,'hot',x,12.95,lounge+2.545,1.55,.093,.036).material = amber;
    for (const side of sides) {
      const u = x+side*.987;
      block(g,'slate',u,12.61,lounge+1.424,.096,2.095,1.91).material = felt;
      block(g,'edge',u,11.512,lounge+1.52,.069,.069,1.789);
    }
  }
  for (const x of [-5, -10, -15]) for (const y of [4.24, 8.38]) {
    table(g, x, y, 1.94, .65);
    for (const side of sides) settee(g, x, y + side * 1.04, -side, 2);
  }
}

// A pair of reading places and a return rack on each side of the lounge
// passage. Stay inside the acoustic wing and the shutters at x = ±3.
function readingNook(g, side) {
  const x = side*2.1, y = 3.32;
  for (const s of sides) settee(g,x,y+s*1.19,-s,1,s>0 ? leather : fabric);
  table(g,x,y,1.134,.65);
  block(g,'steel',x+side*.484,y,lounge+.993,.073,.091,.686);
  block(g,'slate',x,y,lounge+1.35,1.081,.171,.087);
  block(g,'hot',x-side*.07,y,lounge+1.293,.902,.124,.03).material = amber;
  flask(g,x-side*.392,y+.212,lounge+.65,'slate');
  block(g,'black',x+side*.079,y-.142,lounge+.664,.263,.361,.028,.1*side);
  block(g,'cream',x+side*.079,y-.142,lounge+.68,.229,.304,.007,.1*side).material = linen;

  // Readers dock upright behind a raised lip with a charge light per slot.
  const u = side*1.962, v = -1.961;
  bevel(g,'slate',[[lounge,u,v,.914,.777,.061],
    [lounge+.641,u,v,1.016,.842,.08],[lounge+.756,u,v,1.016,.842,.08]]);
  block(g,'steel',u,v-.278,lounge+1.193,.987,.225,.881);
  for (const h of [.779,1.207]) {
    block(g,'plate',u,v,lounge+h,1.004,.512,.049);
    for (let i=-1;i<=1;i++) {
      const a = u+i*.313;
      block(g,'black',a,v-.096,lounge+h+.195,.265,.141,.344);
      block(g,'edge',a,v-.019,lounge+h+.205,.221,.019,.264);
      block(g,'plate',a,v+.011,lounge+h+.089,.275,.086,.122);
      block(g,i ? 'ion' : 'hot',a,v+.057,lounge+h+.109,.063,.009,.018);
    }
  }
  block(g,'steel',u,v-.073,lounge+1.651,1.024,.655,.066);
  block(g,'hot',u,v+.215,lounge+1.609,.922,.058,.024).material = amber;
}

function drinks(g, z, x, y) {
  block(g, 'slate', x, y, z + 1.17, 2.5, .87, 2.34);
  block(g, 'oxide', x, y + .44, z + 2, 2.5, .11, .3);
  block(g, 'edge', x, y + .48, z + .89, 2.54, .62, .1);
  for (const dx of [-.78, 0, .78]) {
    const u = x + dx;
    block(g, 'black', u, y + .44, z + 1.38, .7, .06, .87);
    block(g, 'steel', u, y + .61, z + 1.69, .69, .34, .23);
    block(g, dx === 0 ? 'hot' : 'lamp', u, y + .79, z + 1.69, .27, .03, .05);
    drum(g, 'edge', u, y + .65, z + 1.52, .07, .12, 10);
    drum(g, 'cream', u, y + .65, z + 1.05, .082, .22, 12, .1, true);
    drum(g,'black',u,y+.65,z+.952,.121,.023,12);
    drum(g,'steel',u,y+.65,z+1.161,.105,.02,12);
    drum(g,'black',u,y+.65,z+1.18,.035,.034,8);
    block(g,'edge',u,y+.532,z+.99,.244,.031,.068);
  }
}

function messTable(g, x, y) {
  const upholstery = y > 0 ? fabric : leather;
  // Cross frames secure both bench rails and the table to the same two feet.
  for (const side of sides) {
    const u = x + side * 1.04, v = y + side * .77;
    block(g, 'slate', u, y, mess + .09, .24, 1.91, .18);
    block(g, 'steel', u, y, mess + .39, .2, .45, .68);
    for (const sign of sides) block(g, 'steel', u, y + sign * .77, mess + .27, .19, .25, .22);
    bevel(g,'steel',[[mess+.33,x,v,2.92,.38,.053],[mess+.425,x,v,3.03,.45,.063]]);
    // One shared toe bar fixed between the two transverse seat frames.
    drum(g,'edge',x,y+side*.445,mess+.157,.031,2.19,8).rotation.y = Math.PI/2;
    const back = v + side * .264;
    bevel(g,'slate',[[mess+.365,x,back-side*.033,2.965,.146,.048],
      [mess+.85,x,back+side*.022,3.04,.096,.035],
      [mess+.944,x,back+side*.034,2.89,.106,.036]]);
    block(g,'oxide',x,back+side*.034,mess+.949,2.85,.094,.015);
    for (const sign of sides) {
      const a = x + sign * .753;
      block(g,'black',a,back+side*.066,mess+.719,1.402,.048,.33).rotation.x = -side*.117;
      block(g,'edge',a,back+side*.128,mess+.769,.657,.092,.049);
      block(g,'black',a,back+side*.161,mess+.769,.496,.043,.059);
    }
    for (const offset of [-1.125, -.375, .375, 1.125]) {
      block(g, 'plate', x + offset, v, mess + .465, .72, .44, .095).material = upholstery;
      const a = x + offset;
      // A chamfered lumbar pad stops short of the hip, so the whole row
      // can slide in from either end without climbing over a divider.
      bevel(g,'plate',[[mess+.53,a,back-side*.102,.644,.112,.043],
        [mess+.629,a,back-side*.095,.696,.144,.056],
        [mess+.859,a,back-side*.042,.633,.095,.034]]).material = upholstery;
      block(g, 'black', x + offset, y + side * .38, mess + .81, .36, .04, .022);
    }
  }
  bevel(g, 'edge', [[mess+.69,x,y,3,.95,.11],[mess+.79,x,y,3.18,1,.1]]);
  bevel(g, 'cream', [[mess+.79,x,y,3.113,.957,.104],[mess+.808,x,y,3.104,.942,.104]]).material = ceramic;
  // A divided tray in the magnetic catch, plus a capped flask.
  const place = Math.abs(Math.round(x*9 + y*7));
  if (place % 3 === 0) return;
  const u = x + (place % 4 - 1.5)*.75, v = y + (place % 2 ? -.21 : .21);
  bevel(g,'steel',[[mess+.808,u,v,.419,.302,.03],[mess+.842,u,v,.45,.32,.038]]);
  block(g, 'plate', u - .08, v, mess + .848, .24, .28, .012);
  for (const s of sides) block(g, 'edge', u + .131, v + s * .073, mess + .848, .13, .13, .012);
  flask(g, u - Math.sign(u-x)*.333, v, mess + .808, y > 0 ? 'slate' : 'oxide');
}

// Clean trays and wrapped cutlery can be picked up from the cross aisle
// without queuing at the serving hatches. All four units stay between
// the shutters, clear of the first row of benches.
function trayStation(g, side, end) {
  const x = side*2.189, y = end*1.889;
  bevel(g,'slate',[[mess,x,y,1.277,.661,.08],[mess+.143,x,y,1.277,.661,.08],
    [mess+.216,x,y,1.386,.754,.07],[mess+.872,x,y,1.386,.754,.07]]);
  block(g,'edge',x,y,mess+.916,1.467,.856,.088);
  for (const h of [.389,.692]) {
    block(g,'steel',x,y-end*.389,mess+h,1.219,.049,.284);
    block(g,'black',x,y-end*.419,mess+h+.062,.482,.016,.073);
    block(g,'edge',x,y-end*.434,mess+h+.071,.403,.024,.035);
  }
  // Captive stack with a guide at either end and a retaining clip.
  const trays = x-side*.325;
  for (let i=0;i<7;i++) {
    const h = mess+.96+i*.048;
    bevel(g,'plate',[[h,trays,y,.577,.434,.036],[h+.048,trays,y,.619,.483,.045]]);
  }
  for (const s of sides) {
    block(g,'steel',trays+s*.33,y,mess+1.139,.049,.434,.361);
    block(g,'oxide',trays+s*.301,y,mess+1.32,.109,.17,.047);
  }
  // Two steel bins with packs standing on edge under a spring bar.
  for (const s of sides) {
    const u = x+side*.367, v = y+s*.168;
    block(g,'black',u,v,mess+1.039,.509,.306,.158);
    for (let i=-2;i<=2;i++) {
      const a = u+i*.092;
      block(g,'cream',a,v,mess+1.213,.079,.171,.209);
      block(g,'oxide',a,v,mess+1.292,.081,.173,.028);
    }
    for (const t of sides) block(g,'steel',u+t*.238,v,mess+1.222,.021,.097,.239);
    block(g,'edge',u,v,mess+1.331,.482,.046,.027);
  }
}

// Dirty trays leave by the opposite bulkhead, away from the food line.
// Two covered intake slots and a recessed hand rinse share each unit.
function trayReturn(g, x) {
  const y = 14.118;
  bevel(g,'slate',[[mess,x,y,3.08,.74,.082],[mess+2.18,x,y,3.15,.764,.093],
    [mess+2.437,x,y,2.96,.739,.088]]);
  block(g,'oxide',x,y-.39,mess+2.1,2.98,.055,.151);
  block(g,'black',x,y-.408,mess+1.374,2.923,.081,1.064);
  block(g,'edge',x,y-.511,mess+.923,3.06,.329,.09);
  for (const s of sides) {
    const u = x+s*.979;
    for (const h of [1.142,1.544]) {
      block(g,'steel',u,y-.472,mess+h,.913,.117,.355);
      block(g,'black',u,y-.536,mess+h,.795,.031,.19);
      block(g,'edge',u,y-.572,mess+h-.089,.849,.139,.033);
      block(g,'ion',u-.332,y-.546,mess+h+.13,.098,.033,.026);
    }
    block(g,'plate',u,y-.397,mess+.489,.879,.06,.667);
    block(g,'edge',u,y-.44,mess+.694,.453,.069,.045);
  }
  block(g,'cream',x,y-.503,mess+1.753,.861,.24,.202).material = ceramic;
  block(g,'lamp',x,y-.578,mess+1.643,.636,.065,.024);
  drum(g,'edge',x,y-.57,mess+1.574,.042,.157,10);
  drum(g,'edge',x,y-.542,mess+1.02,.196,.105,16,.257);
  drum(g,'slate',x,y-.542,mess+1.073,.205,.019,16);
}

// Sink the appliance bodies behind the hatch frame, with brushed metal
// drawer fronts, locking handles, and recessed warmers visible to the queue.
function kitchen(g, x, i) {
  const face = -13.286;
  block(g,'slate',x,-13.898,mess+1.67,1.981,1.214,3.34);
  block(g,'edge',x,face+.333,mess+.959,1.978,.706,.065);
  for (const h of [.285,.696]) {
    block(g,'plate',x,face+.227,mess+h,1.96,.46,.392);
    block(g,'slate',x,face+.46,mess+h,1.834,.032,.298);
    block(g,'black',x,face+.48,mess+h+.112,.504,.022,.048);
  }
  if (i === 0 || i === 5) {
    garden(g,x,face+.071,mess+1.966);
    block(g,'slate',x,face+.121,mess+3.088,1.876,.285,.271);
    for (const s of sides) block(g,'hot',x+s*.786,face+.27,mess+3.088,.081,.034,.034);
    return;
  }
  // Two combi ovens flank a brightly lined pantry of secured ration tins.
  if (i === 1 || i === 4) {
    for (const z of [1.526,2.617]) {
      const h = z + mess;
      block(g,'steel',x,face+.08,h,1.884,.378,1.046);
      block(g,'edge',x-.164,face+.262,h,1.5,.077,.888);
      block(g,'black',x-.164,face+.305,h-.052,1.34,.05,.613);
      block(g,'edge',x-.164,face+.369,h+.339,1.325,.104,.062);
      block(g,'black',x+.753,face+.286,h,.288,.084,.849);
      block(g,'ion',x+.753,face+.333,h+.211,.214,.021,.073);
      for (const dx of [-.065,.065]) {
        drum(g,dx<0?'edge':'oxide',x+.753+dx,face+.344,h-.181,.047,.09,10).rotation.x = Math.PI/2;
      }
    }
  } else {
    block(g,'cream',x,face,mess+2.032,1.85,.12,2.106).material=ceramic;
    for (const z of [1.04,1.55,2.06,2.57]) {
      block(g,'slate',x,face+.257,mess+z,1.88,.412,.049);
      for (let j = -2; j <= 2; j++) {
        const u = x+j*.342;
        block(g,(j+2)%2?'plate':'cream',u,face+.238,mess+z+.187,.309,.285,.327);
        block(g,j<0?'oxide':'steel',u,face+.384,mess+z+.239,.237,.022,.081);
      }
      block(g,'edge',x,face+.471,mess+z+.113,1.89,.042,.033);
    }
    block(g,'lamp',x,face+.305,mess+3.039,1.818,.202,.047);
  }
}

function galley(g, side) {
  const x = side * 9.4, y = -10.76;
  // The cooks have a clear lane between the ovens and the serving hatch.
  block(g, 'black', x, y, mess + .44, 11.9, 1.16, .88);
  block(g, 'edge', x, y, mess + .93, 12, 1.32, .1);
  block(g, 'steel', x, y + .77, mess + .83, 12, .51, .07);
  block(g, 'oxide', x, y + 1, mess + .87, 12, .06, .09);
  block(g, 'steel', x, y, mess + 2.66, 12, 1.42, .55);
  block(g, 'black', x, y + .72, mess + 2.70, 11.68, .12, .401);
  block(g, 'oxide', x, y + .71, mess + 2.445, 12, .074, .066);
  block(g, 'slate', x, y, mess + 3.337, 11.87, .91, .801);
  block(g, 'hot', x, y+.486, mess + 3.594, 11.46, .078, .062).material = amber;
  for (const dx of [-5.84, -2, 2, 5.84]) {
    const u = x + dx;
    block(g, 'steel', u, y, mess + 1.97, .18, .62, 3.54);
    block(g, 'slate', u,y+.31,mess+1.64,.122,.042,1.303);
    block(g, 'lamp', u,y+.34,mess+1.636,.034,.017,.739);
    block(g, 'edge', u,y+.346,mess+2.199,.201,.635,.124).rotation.x=.765;
  }
  for (let i = 0; i < 6; i++) {
    const u = x - 5 + i * 2;
    kitchen(g,u,i);
    block(g,'plate',u, y+.568, mess+.474,1.959,.106,.71);
    block(g,'slate',u, y+.616, mess+.474,1.857,.038,.594);
    block(g,'black',u, y+.646,mess+.663,.607,.046,.053);
    block(g,'hot',u,y+.593,mess+.094,1.729,.054,.033).material=amber;
    block(g,'black',u,y+.457,mess+3.232,1.876,.056,.369);
    for (let j = -2; j <= 2; j++) {
      block(g,'plate',u,y+.488,mess+3.236+.065*j,1.84,.027,.025);
    }
    block(g, 'lamp', u, y + .45, mess + 2.37, 1.74, .09, .05);
    for (let j = -1; j <= 1; j++) {
      block(g,'edge',u+j*.574,y+.884,mess+.896,.547,.046,.033);
    }
    if (i === 0 || i === 5) {
      for (let j = 0; j < 8; j++) block(g, 'edge', u, y, mess + 1 + .046 * j, .82, .64, .04);
      for (const dx of [-.48,.48]) block(g,'black',u+dx,y,mess+1.2,.068,.61,.458);
    } else {
      block(g, 'slate', u, y, mess + 1.58, 1.91, .77, .11);
      block(g, 'hot', u, y, mess + 1.52, 1.77, .56, .03).material = amber;
      block(g, 'black', u, y+.399, mess+1.571,.555,.05,.128);
      block(g, 'ion', u-.121, y+.436, mess+1.581,.21,.019,.033);
      for (const sign of sides) {
        const v = u + sign * .46;
        block(g, 'steel', v, y, mess + 1.01, .84, .84, .09);
        block(g, 'edge', v, y, mess + 1.07, .75, .75, .06);
        block(g, 'black', v, y, mess + 1.13, .27, .08, .07);
        block(g, 'edge', u + sign * .89, y, mess + 1.26, .046, .06, .57);
      }
    }
  }
  drinks(g, mess, side * 17.78, -13.96);
}

export function commons(g) {
  cinema(g);
  games(g);
  library(g);
  calls(g);
  drinks(g, lounge, -17.95, 3);
  // Fifteen tables per side, eight places per table. Three watches share the mess.
  for (const side of sides) {
    readingNook(g,side);
    for (const end of sides) trayStation(g,side,end);
    galley(g, side);
    trayReturn(g,side*9.8);
    // Leave two straight through aisles and a cross passage behind the
    // last row. The inboard approach connects both ends to the cross aisle.
    for (const x of [4.8,9.8,14.8]) {
      for (const y of [-6.7,-3.33,3.69,7.49,11.29]) messTable(g, side*x, y);
    }
    for (const x of [7.3,12.3]) {
      for (const y of [-4.95,7.49]) {
        const length = y < 0 ? 5.96 : 10.13;
        for (const edge of sides) {
          const u = side*x+edge*.738;
          block(g,'steel',u,y,mess+.019,.06,length,.033);
          for (const t of sides) block(g,'hot',u,y+t*(length/2-.32),mess+.039,.046,.56,.01).material=amber;
        }
      }
    }
  }
}
