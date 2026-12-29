import { Group, MeshStandardMaterial, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { block, loft } from '../battlecruiser-precursor/forms.mjs';
import { armorBay } from './armor.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const cloth = new MeshStandardMaterial({ name: 'Sea green blanket', color: 0x3c6a69, roughness: .94 });
const watchCloth = new MeshStandardMaterial({ name: 'Watch blanket', color: 0x466480, roughness: .94 });
const sand = new MeshStandardMaterial({ name: 'Quilted cushion', color: 0xcebea5, roughness: .91 });
const liner = new MeshStandardMaterial({ name: 'Cabin liner', color: 0xb7c2c3, roughness: .84 });
const webbing = new MeshStandardMaterial({ name: 'Woven webbing', color: 0x1d2128, roughness: .94 });
const graphite = new MeshStandardMaterial({ name: 'Graphite frame', color: 0x202631, metalness: .32, roughness: .31 });
const leather = new MeshStandardMaterial({ name: 'Upholstered bolsters', color: 0x485462, roughness: .78 });
const copper = new MeshStandardMaterial({ name: 'Copper trim', color: 0xe58343, metalness: .32, roughness: .43 });
const readout = new MeshStandardMaterial({ name: 'Rack display', color: 0x123746,
  emissive: 0x0a535d, emissiveIntensity:.66, roughness:.42 });

// The clipped pad profile has unit bounds for collision measurements.
const cushion = loft(new Group(), 'cream', [
  [-.5, 0, 0, .47, .46, .075], [.17, 0, 0, .5, .5, .085], [.5, 0, 0, .39, .40, .12],
]).geometry;
const casing = loft(new Group(), 'slate', [
  [-.5, 0, 0, .5, .5, .08], [.5, 0, 0, .47, .47, .08],
]).geometry;

// Room plans use metres from the entrance. Reflect the furniture along
// with its room and keep each solid available to the walking simulator.
function room(g, x, y, z, side, face, transverse = false) {
  return (paint, u, v, h, w, d, t, yaw = 0) => {
    const a = x + side * (transverse ? v : u);
    const b = y + face * (transverse ? u : v);
    const mesh = block(g, paint.isMaterial ? 'plate' : paint, a, b, z + h,
      w, d, t, side * face * (transverse ? Math.PI / 2 - yaw : yaw));
    if (paint.isMaterial) mesh.material = paint;
    return mesh;
  };
}

// Recessed wet head, 2 m square. The shower and drain share the open
// standing space between the vacuum toilet and the washbasin.
function head(fit) {
  fit('slate', 0, 1, .07, 2, 2, .14);
  fit('edge', 0, .88, .15, .32, .32, .02);
  for (const u of [-.085, 0, .085]) fit('black', u, .88, .163, .035, .24, .008);
  for (const s of sides) fit(liner, s * .96, 1, 1.49, .08, 2, 2.98);
  fit(liner, 0, 1.96, 1.49, 1.84, .08, 2.98);
  fit('steel', 0, .05, 2.65, 1.84, .1, .66);
  fit('lamp', 0, -.015, 2.42, .8, .04, .055);
  fit('plate', -.59, .06, 1.23, .66, .12, 2.18);
  fit(cloth, -.58, -.015, 1.46, .54, .035, 1.22);
  fit('edge', -.31, -.04, 1.1, .045, .06, .4);
  fit('steel', -.52, 1.74, .69, .58, .36, 1.1);
  fit(liner, -.52, 1.44, .35, .43, .54, .42).geometry = casing;
  fit('cream', -.52, 1.4, .59, .48, .56, .08).geometry = cushion;
  fit('black', -.52, 1.4, .636, .29, .38, .016).geometry = cushion;
  fit('edge', -.52, 1.54, 1.04, .22, .047, .064);
  fit('plate', .7, .62, .5, .44, .78, .72);
  fit('cream', .66, .62, .9, .52, .84, .08).geometry = casing;
  fit('steel', .64, .62, .945, .32, .6, .018).geometry = cushion;
  fit('black', .64, .62, .957, .054, .054, .009);
  fit('edge', .455, .62, .796, .07, .43, .024);
  fit('edge', .83, .62, 1.04, .06, .06, .21);
  fit('edge', .77, .62, 1.16, .18, .06, .055);
  fit('edge', .89, .62, 1.59, .06, .8, .65);
  fit(readout, .851, .62, 1.59, .019, .71, .57);
  fit('lamp', .847, .62, 1.881, .057, .61, .024);
  fit('steel', .33, 1.85, 1.69, .07, .1, 1.34);
  fit('edge', .33, 1.61, 2.34, .24, .53, .08);
  fit('slate', .33, 1.48, 2.293, .18, .216, .027);
  fit('steel', .33, 1.844, 1.13, .43, .11, .248);
  fit('oxide', .33, 1.78, 1.13, .19, .09, .14);
  for (const s of sides) fit('edge', .33+s*.148, 1.773, 1.13, .054, .098, .127);
}

// The edges pinch together at a sewn seam. Share these two low-poly
// profiles across all 600 berths, including the spares on the watch decks.
function bedding(tuck) {
  const shape = new RoundedBoxGeometry(1,1,1,1,tuck);
  const p = shape.getAttribute('position');
  for (let i=0; i<p.count; i++) {
    const edge = Math.max(Math.abs(p.getX(i)),Math.abs(p.getY(i)));
    p.setZ(i,p.getZ(i)*(1-tuck*(2*edge)**4));
  }
  return shape;
}
const duvet = bedding(.115), pillow = bedding(.295);

// Pleat a single sheet, gathered more tightly where the tie catches it.
// The fabric is visible from both sides when the floor is cut open.
function gatheredSheet() {
  const sheet = new PlaneGeometry(1,1,16,2).rotateX(Math.PI/2);
  const p = sheet.attributes.position;
  for (let i=0; i<p.count; i++) {
    const waist = Math.abs(p.getZ(i)) < .01;
    const fold = (i % 17) % 2 ? .5 : -.5;
    p.setXYZ(i,p.getX(i)*(waist ? .72 : 1),fold*(waist ? .61 : 1),p.getZ(i));
  }
  sheet.computeVertexNormals();
  return sheet;
}
const curtain = gatheredSheet();

function privacy(fit, h, clearance, color, width) {
  const mid = h+clearance/2, center = 1.063-width/2;
  fit(graphite,0,-.107,h+clearance,2.16,.048,.042);
  fit(color,center,-.132,mid,width,.09,clearance-.02).geometry = curtain;
  fit(webbing,center,-.16,mid,width*.81,.032,.083);
  fit(copper,center,-.184,mid,width*.61,.019,.048);
  fit('edge',center-width*.34,-.184,mid,.036,.024,.105);
}

// Individual racks share a foot ladder. An open pair of roof rails
// keeps the top restraint visible in both the floor plan and cutaway.
function bunks(fit, triple = false, marine = false) {
  const stations = triple ? [.32, 1.4, 2.48] : [.46, 1.74];
  const roof = triple ? 3.55 : 2.96;
  const base = stations[0], cover = triple ? watchCloth : cloth;
  fit(graphite,0,.5,base/2,2.21,.98,base);
  for (const s of sides) {
    fit('steel',s*1.12,.5,roof/2,.08,1,roof);
    fit('plate',s*.54,-.012,base/2,1.02,.05,base-.08).geometry = casing;
    fit('black',s*.54,-.05,base/2,.26,.04,.083);
    fit('edge',s*.54,-.074,base/2,.174,.017,.029);
    fit(copper,s*.54+.273,-.046,base/2+.012,.084,.02,.044);
  }
  fit('plate',0,.98,(base+roof)/2,2.16,.06,roof-base);
  for (const v of [.01,.91]) fit('steel',0,v,roof-.05,2.18,.12,.1);
  for (const [tier,h] of stations.entries()) {
    fit(graphite,0,.45,h,2.18,1,.1);
    fit('edge',0,-.061,h+.018,2.14,.038,.031);
    fit('cream',0,.46,h+.12,2.12,.96,.14);
    fit(cover,-.25,.46,h+.234,1.58,.999,.143).geometry = duvet;
    fit(cover,-.25,-.019,h+.192,1.47,.069,.168).geometry = cushion;
    fit(sand,-.751,.46,h+.301,.034,.882,.009);
    fit(leather,.405,.46,h+.294,.185,.915,.046).geometry = casing;
    fit(sand,.783,.47,h+.255,.503,.696,.164).geometry = pillow;
    crashHarness(fit,h,marine);

    const next = stations[tier+1] ?? roof;
    // Wall equipment is reachable from the pillow. Keep the lamp clear
    // of the occupant and the pocket under the edge of the upper berth.
    fit(graphite,.536,.914,h+.61,.781,.091,.33).geometry = casing;
    fit(readout,.435,.863,h+.61,.436,.023,.203);
    fit('ion',.377,.846,h+.659,.273,.013,.016);
    for (let i=0;i<5;i++) fit(i===4?'oxide':'edge',.28+i*.077,.846,h+.579,.057,.012,.041);
    fit('oxide',.778,.853,h+.61,.078,.043,.128);
    fit(graphite,.545,.887,h+.846,.665,.157,.062);
    fit('lamp',.545,.807,h+.835,.518,.022,.027);
    fit(leather,-.341,.897,h+.576,.566,.115,.235).geometry = cushion;
    fit(webbing,-.341,.829,h+.621,.559,.027,.042);
    fit(copper,-.341,.813,h+.621,.076,.017,.038);
    privacy(fit,h+.054,next-h-.117,cover, tier%2 ? .466 : .282);
    if (tier) {
      fit('oxide',.283,-.16,h+.42,1.044,.051,.066).geometry = casing;
      for (const u of [-.215,.642]) fit('steel',u,-.153,h+.236,.041,.06,.376);
    }
  }
  const top = stations.at(-1) + .46;
  for (const u of [-1.088,-.692]) fit('steel',u,-.081,top/2,.064,.077,top);
  for (let h=.33;h<top-.22;h+=.33) {
    fit('edge',-.89,-.12,h,.438,.111,.05);
    fit(graphite,-.89,-.137,h+.027,.303,.077,.01);
  }
}

// Four-point restraints close on a common quick release. Marine racks
// add a deeper head cradle, foot stop and reinforced shoulder reels.
function crashHarness(fit,h,marine) {
  for (const s of sides) {
    const v = .46+s*.405;
    if (marine) {
      fit(graphite,.785,v,h+.308,.522,.126,.231).geometry = cushion;
      fit(leather,.768,v,h+.383,.42,.139,.128).geometry = cushion;
      fit('oxide',.433,.46+s*.264,h+.316,.141,.138,.063).geometry = casing;
    } else {
      fit(graphite,.433,.46+s*.264,h+.318,.113,.124,.058);
    }
    fit(webbing,.229,.46+s*.139,h+.349,.505,.072,.024,s*.534);
    fit(copper,.229,.46+s*.139,h+.363,.495,.035,.008,s*.534);
    fit('edge',.303,.46+s*.182,h+.376,.049,.091,.015,s*.534);
    fit(webbing,-.036,.46+s*.264,h+.339,.087,.42,.032);
    fit(copper,-.036,.46+s*.264,h+.359,.043,.39,.008);
    fit('edge',-.036,.46+s*.416,h+.37,.11,.061,.024);
  }
  fit(graphite,-.034,.46,h+.367,.16,.16,.034).geometry = casing;
  fit('oxide',-.034,.46,h+.395,.085,.09,.022);
  fit(webbing,-.036,-.038,h+.184,.09,.079,.292);
  fit('edge',-.036,-.083,h+.177,.144,.028,.09);
  fit(copper,-.036,-.101,h+.177,.096,.012,.043);
  if (marine) fit(leather,-.954,.466,h+.343,.18,.889,.113).geometry = cushion;
}

// Cabin and combat lockers share recessed latches and air returns.
// The inboard face is +u in both mirrored plans.
function locker(fit, u, v, h, width, height, stripe) {
  fit('plate', u, v, h, .09, width, height);
  fit('oxide', u+.058, v, h+stripe, .04, width, .13);
  const latch = v - width*.31;
  fit('black', u+.053, latch, h, .036, .115, .36);
  fit('edge', u+.089, latch, h, .05, .037, .24);
  fit('ion', u+.074, latch, h+.147, .018, .048, .016);
  for (const offset of [.17,.214,.258]) {
    fit('slate', u+.049, v, h-height/2+offset, .018, width*.52, .022);
  }
}

// Each squad occupies three four-berth rooms off a common work area.
// The personal lockers face the bunks on the inside of the entrance wall.
function marineRoom(g,side,face,z,center,recon) {
  // Behind the Goliath shop, recess the entry wall and lockers. Even
  // at the grab bars this leaves a 1.09 m passage to the end cabin.
  const setback = recon ? .9 : 0;
  const bay = room(g,side*center,0,z,side,face);
  const fit = room(g,side*center,face*setback,z,side,face);
  const doors = room(g,side*center,face*setback,z,side,face,true);
  bay('slate',0,11.96,.032,4.64,4.38,.064);
  bay(graphite,0,11.9+setback/2,.068,1.69,4.01-setback,.012);
  for (const s of sides) {
    bay(liner,s*2.29,11.47+setback/2,1.873,.074,3.44-setback,3.746);
    bay(graphite,s*2.234,11.47+setback/2,.245,.048,3.44-setback,.31);
    bay('edge',s*2.22,11.47+setback/2,.39,.061,3.42-setback,.049);
    fit('plate',s*1.602,9.84,1.873,1.31,.171,3.746);
    fit('steel',s*.935,9.84,1.29,.082,.247,2.58);
    fit('oxide',s*.885,9.82,1.21,.032,.189,2.29);
    fit('edge',s*.95,9.702,1.12,.061,.048,.46);
    fit('slate',s*1.499,10.142,1.441,1.102,.448,2.882);
    fit(graphite,s*1.499,10.184,2.943,1.105,.567,.122);
    fit(s<0?cloth:leather,s*1.499,10.161,3.219,1.026,.481,.438).geometry = cushion;
    for (const dx of [-.283,.283]) fit(webbing,s*1.499+dx,10.161,3.218,.064,.49,.443);
    for (const h of [.78,2.1]) locker(doors,10.402,s*1.499,h,.71,1.27,.41);
    fit('black',s*1.535,9.731,2.788,1.024,.06,.299);
    for (let i=0;i<6;i++) fit('steel',s*(1.175+i*.145),9.677,2.788,.078,.063,.227);
    fit('slate',s*1.572,9.725,1.232,.969,.06,2.143);
    fit('steel',s*1.572,9.68,1.245,.873,.053,1.99);
    fit('oxide',s*1.572,9.647,.502,.88,.038,.129);
    for (const h of [.856,1.767]) fit(graphite,s*1.558,9.603,h,.056,.136,.079);
    fit('edge',s*1.558,9.527,1.311,.052,.064,.988);
    bunks(room(g,side*(center+s*1.165),face*13.19,z,side,face),false,true);
  }
  fit('plate',0,9.84,3.137,1.902,.171,1.218);
  // Project the illuminated room number over the recessed doorway.
  if (recon) bay('steel',0,10.215,2.782,1.902,.9,.474);
  bay('oxide',0,9.73,2.8,1.917,.08,.35);
  bay('black',0,9.84+setback/2,2.502,1.914,.27+setback,.116);
  bay('lamp',0,9.84,2.43,1.68,.061,.038);
  bay('steel',0,11.78,3.61,3.81,.28,.235);
  bay('lamp',0,11.78,3.461,3.54,.139,.081);
  fit('oxide',0,9.87,.082,1.722,.095,.014);
}

// Fixed tables, heel bars and tablet clips give the squad somewhere to
// work in free fall. The benches leave both ends of the aisle open.
function worktable(fit,x,y) {
  fit('slate',x,y,.055,3.04,2.85,.088).geometry = casing;
  for (const s of sides) {
    fit('black',x+s*1.105,y,.393,.191,.713,.673).geometry = casing;
    fit('steel',x+s*1.105,y,.398,.237,.537,.576);
    fit('steel',x+s*1.105,y,.223,.133,.966,.086);
    fit('edge',x,y+s*.489,.223,2.642,.062,.074);
    fit('oxide',x,y+s*.614,.771,2.617,.041,.053);
    fit(graphite,x,y+s*.97,.389,2.796,.467,.096).geometry = casing;
    for (const dx of [-.916,0,.916]) {
      const u = x+dx;
      fit('steel',u,y+s*.97,.207,.356,.339,.258).geometry = casing;
      fit(leather,u,y+s*.97,.49,.842,.451,.126).geometry = cushion;
      fit('steel',u,y+s*1.186,.634,.27,.064,.451);
      fit('oxide',u,y+s*1.206,.706,.666,.084,.354).geometry = casing;
      fit(leather,u,y+s*1.145,.706,.61,.069,.291).geometry = cushion;
      fit(copper,u,y+s*1.063,.501,.061,.181,.125);
    }
    const u = x+s*.781, v = y+s*.268;
    fit('black',u,v,.871,.508,.336,.045).geometry = casing;
    fit(readout,u,v,.895,.45,.283,.012);
    for (let i=0; i<4; i++) fit(i?'edge':'ion',u,v+.098-.05*i,.907,.298-.026*i,.019,.008);
    fit(graphite,x+s*1.235,y,.897,.177,.345,.124).geometry = casing;
    fit(copper,x+s*1.235,y,.961,.119,.284,.022);
  }
  fit('steel',x,y,.766,2.94,1.217,.134).geometry = casing;
  fit(liner,x,y,.82,2.83,1.132,.061).geometry = casing;
  fit(graphite,x,y,.864,.779,.448,.051).geometry = casing;
  fit('plate',x,y,.934,.612,.34,.128).geometry = casing;
  for (const dx of [-.19,.19]) fit(webbing,x+dx,y,.999,.046,.385,.028);
}

function squadSpace(fit) {
  // A workbench between the two banks of squad equipment. Keep the
  // inboard end open, with a continuous cross passage at each bulkhead.
  fit('slate',9.135,2.213,1.87,12.89,.186,3.74);
  fit('oxide',9.135,2.323,2.896,12.89,.045,.218);
  fit('black',9.135,2.448,3.13,12.89,.312,.208);
  for (const s of sides) {
    const x = 9.135+s*4.407;
    fit('steel',x,2.58,1.39,3.612,.528,2.78);
    for (let i=0; i<4; i++) {
      const u = x-1.326+i*.884;
      fit('plate',u,2.875,1.423,.852,.101,2.598);
      fit('slate',u,2.948,1.469,.692,.051,2.29);
      fit('oxide',u,2.986,2.14,.668,.028,.16);
      fit('black',u-.204,2.987,1.261,.123,.045,.535);
      fit('edge',u-.204,3.028,1.263,.061,.059,.345);
      fit(i%2?'lamp':'ion',u+.165,2.984,2.443,.178,.042,.043);
      for (const v of [.52,.61,.7]) fit('black',u,2.986,v,.477,.039,.055);
    }
    fit('lamp',x,2.536,3.009,3.42,.098,.059);
    for (const y of [3.91,8.206]) {
      fit('slate',9.135+s*3.325,y,3.627,6.564,.361,.232);
      fit('lamp',9.135+s*3.325,y,3.49,6.084,.125,.058);
    }
  }
  fit('steel',9.135,2.653,.455,4.857,.685,.906);
  fit('edge',9.135,2.695,.947,4.944,.854,.097).geometry = casing;
  for (let i=0; i<6; i++) {
    const x = 7.126+i*.805;
    fit('slate',x,3.03,.456,.751,.094,.728);
    fit('edge',x,3.094,.695,.262,.052,.071);
    fit(i%2?cloth:'plate',x,2.671,1.148,.583,.397,.317).geometry = casing;
    for (const s of sides) fit(webbing,x+s*.163,2.671,1.148,.052,.409,.327);
  }
  fit('black',9.135,2.397,2.141,4.87,.16,1.338);
  for (let i=0; i<3; i++) {
    const u = 7.538+i*1.597;
    fit(readout,u,2.488,2.141,1.501,.031,1.193);
    fit('ion',u-.281,2.516,2.55,.652,.026,.062);
    for (let j=0;j<5;j++) {
      const length = .552+.12*((j+i)%4);
      fit('edge',u-.536+length/2,2.514,2.361-.168*j,length,.028,.064);
      fit(j===i?'hot':'ion',u+.569,2.514,2.361-.168*j,.087,.028,.063);
    }
  }
  for (const x of [6.916,11.354]) worktable(fit,x,5.97);
}

// Screen the wet heads from the squad tables and suit aisle. Entry is
// from either end, with the unit marking visible across the common room.
function privacyScreen(fit) {
  fit('slate',16.43,5.88,1.478,.115,4.42,2.956);
  fit('steel',16.36,5.88,1.499,.059,4.322,2.735);
  fit('oxide',16.317,5.88,.41,.039,4.322,.136);
  fit(graphite,16.337,5.95,1.61,.059,3.358,.518);
  fit('lamp',16.31,5.95,2.565,.052,2.449,.062);
  for (const s of sides) fit('edge',16.415,5.88+s*2.21,1.478,.158,.065,2.956);
}

export function marines(g) {
  for (const z of layout.troopDecks) {
    for (const side of sides) for (const face of sides) {
      const fit = room(g,0,0,z,side,face);
      const deployment = z === layout.troopDecks[0];
      const recon = deployment && side>0 && face>0;
      for (let i=0; i<3; i++) marineRoom(g,side,face,z,4.445+i*4.66,recon);
      if (recon) armorBay(g);
      // The reserve cabins open onto the two D13 boarding lanes. Their
      // work area is occupied by the kit lockers and suit checks instead.
      else if (!deployment || face>0) squadSpace(fit);
      if (face>0) privacyScreen(fit);
      // Keep the ventral flank clear for the breaching pod lock.
      for (const y of face>0 ? [4.5,6.6] : [10.9,13])
        head(room(g,side*17.23,face*y,z,side,face,true));
    }
  }
}

function cabin(g, x, y, z, side, face) {
  const fit = room(g, x, y, z, side, face);
  fit('plate', 0, 2.1, .03, 4.4, 4.2, .06);
  fit('slate',-.36,1.26,.067,2.14,2.39,.014);
  for (const s of sides) {
    fit(liner,s*2.16,2.1,1.87,.08,4.2,3.74);
    fit(graphite,s*2.082,2.1,3.62,.092,4,.238);
  }
  fit('plate', 0, 4.14, 1.87, 4.24, .12, 3.74);
  // Sliding door stowed in its pocket beside the racks.
  fit(liner, -1.64, .06, 1.87, .96, .12, 3.74);
  fit('steel', 1.26, .06, 1.87, 1.72, .12, 3.74);
  fit('steel', -.38, .06, 3.08, 1.56, .12, 1.32);
  fit('oxide', 0, -.012, 2.62, 4.4, .036, .19);
  fit('lamp', -.38, -.029, 2.47, 1.52, .065, .06);
  fit(graphite,-1.398,-.034,1.43,.218,.07,.418);
  fit(readout,-1.398,-.074,1.45,.166,.022,.304);
  fit('ion',-1.398,-.089,1.55,.106,.012,.023);
  fit('plate',1.55,-.025,1.27,1.016,.06,2.082);
  fit('oxide',1.55,-.068,.514,.991,.031,.141);
  fit('edge',1.148,-.101,1.302,.047,.085,.638);
  for (const u of [-1.16,.4]) {
    fit(graphite,u,.06,1.24,.087,.158,2.48);
    fit('edge',u,.142,1.215,.051,.032,2.314);
    fit(copper,u,.168,1.282,.041,.027,.418);
  }

  // Watch cabins use the same footprint with a third tier and narrower lockers.
  const watch = layout.watchDecks.includes(z);
  const roof = watch ? 3.55 : 2.96;
  // Run services behind the rack. Moving it outboard opens the space
  // between the berth curtain and the wet head for access to the desk.
  fit('slate',2.02,1.32,roof/2,.2,2.32,roof);
  bunks(room(g,x+side*.91,y+face*1.32,z,side,face,true),watch);
  const doors = watch ? 3 : 2, pitch = 1.8 / doors;
  fit('slate', -1.82, 1.09, 1.41, .6, 1.8, 2.82);
  for (let i = 0; i < doors; i++) {
    locker(fit, -1.5, .19 + (i+.5)*pitch, 1.39, watch ? .56 : .86, 2.55, .8);
  }
  fit('steel', -.43, 2.03, 3.66, .53, 3.88, .16);
  fit('lamp', -.43, 2.03, 3.566, .14, 3.52, .033);
  head(room(g, x - side * 1.11, y + face * 2.07, z, side, face));

  // The work position faces the rear bulkhead. Leave the port side
  // of the chair open so the sitter can slide in past the partition.
  fit(graphite,1.003,3.988,1.489,2.083,.169,1.434);
  fit('steel',1.057,3.587,.822,2.012,.52,.079).geometry = casing;
  fit('edge',.856,3.676,.261,1.086,.073,.061);
  for (const u of [.353,1.36]) fit('steel',u,3.86,.265,.063,.39,.074);
  fit('slate', 1.77, 3.75, .44, .64, .63, .88);
  for (const h of [.28,.63]) {
    fit('plate', 1.77, 3.416, h, .59, .065, .327);
    fit('edge', 1.77, 3.36, h+.089, .27, .063, .037);
  }
  fit('cream', 1, 3.72, .9, 2.12, .72, .1).geometry = casing;
  fit('steel',.896,3.86,1.15,.12,.09,.46);
  fit('black',.896,3.78,1.48,1.18,.09,.66);
  fit(readout,.896,3.72,1.48,1.06,.04,.56);
  for (const [h, length] of [[1.64, .63], [1.52, .81], [1.41, .54], [1.32, .68]]) {
    fit(h > 1.6 ? 'ion' : liner, .34 + length / 2, 3.694, h, length, .019, .033);
  }
  fit('slate', .73, 3.53, .98, .64, .24, .05).geometry = casing;
  for (const v of [3.47,3.52,3.57,3.62]) {
    fit('edge', .665, v, 1.008, .439, .028, .012);
    fit('black', .975, v, 1.008, .077, .028, .012);
  }
  fit(graphite,.924,3.043,.093,.62,.48,.076).geometry = casing;
  fit('steel',.924,3.043,.296,.14,.14,.386);
  fit('oxide',.924,3.043,.49,.594,.507,.084).geometry = casing;
  fit(leather,.924,3.043,.566,.561,.468,.111).geometry = cushion;
  fit('steel',.924,2.785,.802,.09,.09,.617);
  fit(leather,.924,2.84,.939,.529,.12,.428).geometry = cushion;
  for (const u of [.707,1.141]) {
    fit(webbing,u,3.018,.601,.065,.387,.046);
    fit(copper,u,3.173,.626,.079,.094,.023);
  }
  fit('steel', 1, 3.83, 2.21, 2.12, .49, .1);
  fit('lamp', .8, 3.58, 2.17, 1.42, .07, .055);
  for (const [i, paint] of ['oxide', 'black', 'cream', cloth].entries()) {
    fit(paint, 1.48 + .13 * i, 3.84, 2.44, .11, .32, .36);
  }
  fit(cloth,.574,3.832,2.455,1.072,.429,.39).geometry = cushion;
  for (const u of [.285,.858]) fit(webbing,u,3.832,2.455,.068,.438,.398);
  fit(webbing, 1.679, 3.66, 2.437, .622, .045, .055);
  for (const u of [1.368, 1.99]) fit('edge', u, 3.756, 2.395, .039, .267, .26);
}

export function quarters(g) {
  for (const z of [...layout.crewDecks, ...layout.watchDecks]) {
    for (const side of sides) for (const face of sides) {
      // Opposing rows open onto a through passage, aligned with the lift.
      const fit = room(g, 0, 0, z, side, face);
      fit('black', 9.65, 8.1, .04, 13.2, 3.15, .08);
      for (const s of sides) {
        fit('oxide', 9.65, 8.1 + s * 1.33, .09, 13.2, .08, .02);
        for (const x of [5.25, 9.65, 14.05]) {
          cabin(g, side * x, face * (8.1 - s * 1.68), z, side, -face * s);
        }
      }
    }
  }
}
