import { CylinderGeometry, Group, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry } from 'three';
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

// A stamped insert shares the backing plate's collider. Use only the
// exposed face for the insets repeated on every rack and locker door.
const stamp = new Shape();
stamp.moveTo(-.42,-.5);
for (const [x,z] of [[.42,-.5],[.5,-.42],[.5,.42],[.42,.5],[-.42,.5],[-.5,.42],[-.5,-.42]]) {
  stamp.lineTo(x,z);
}
const inset = new ShapeGeometry(stamp).rotateX(Math.PI/2);
const strip = new PlaneGeometry().rotateX(Math.PI/2);
const upright = new CylinderGeometry(.5,.5,1,8,1,true).rotateX(Math.PI/2);
const handrail = new CylinderGeometry(.5,.5,1,8).rotateZ(Math.PI/2);
function trim(mesh, shape) {
  if (shape) mesh.geometry = shape;
  mesh.userData.walkSurface = true;
}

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
function bunks(fit, triple = false, marine = false, cover = triple ? watchCloth : cloth) {
  const stations = triple ? [.32, 1.4, 2.48] : [.46, 1.74];
  const roof = triple ? 3.55 : 2.96;
  const base = stations[0];
  fit(graphite,0,.5,base/2,2.21,.98,base);
  for (const s of sides) {
    fit('steel',s*1.12,.5,roof/2,.08,1,roof);
    fit('plate',s*.54,-.012,base/2,1.02,.05,base-.08).geometry = casing;
    fit('black',s*.54,-.05,base/2,.26,.04,.083);
    fit('edge',s*.54,-.074,base/2,.174,.017,.029);
    fit(copper,s*.54+.273,-.046,base/2+.012,.084,.02,.044);
    if (marine) {
      trim(fit(graphite,s*.54,-.042,base/2,.893,.01,.241),inset);
      trim(fit('steel',s*.54,-.043,base/2,.85,.01,.203),inset);
      trim(fit('ion',s*.54,-.044,base-.155,.136,.01,.01),strip);
    }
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
    const widths = marine && cover === watchCloth ? [.523,.295] : [.282,.466];
    privacy(fit,h+.054,next-h-.117,cover,widths[tier%2]);
    if (marine) berthFittings(fit,h,next,tier,cover);
    if (tier && marine) {
      // Fold the rail away from the gathered curtain. Both stanchions
      // land on the forward flange of the mattress frame.
      fit(graphite,.153,-.219,h+.42,.84,.051,.066).geometry = handrail;
      for (const u of [-.215,.521]) {
        fit('steel',u,-.219,h+.227,.041,.06,.388);
        fit(graphite,u,-.131,h+.026,.072,.229,.068);
        trim(fit('oxide',u,-.219,h+.42,.104,.068,.089));
        trim(fit('edge',u,-.255,h+.42,.03,.01,.035),inset);
      }
    } else if (tier) {
      fit('oxide',.283,-.16,h+.42,1.044,.051,.066).geometry = casing;
      for (const u of [-.215,.642]) fit('steel',u,-.153,h+.236,.041,.06,.376);
    }
  }
  const top = stations.at(-1) + .46;
  for (const u of [-1.088,-.692]) {
    const rail = fit('steel',u,-.081,top/2,.064,.077,top);
    if (marine) {
      rail.geometry = upright;
      for (const h of [.14,top-.066]) trim(fit('oxide',u,-.081,h,.078,.088,.132));
    }
  }
  for (let h=.33;h<top-.22;h+=.33) {
    fit('edge',-.89,-.12,h,.438,.111,.05);
    fit(graphite,-.89,-.137,h+.027,.303,.077,.01);
  }
}

// Hooded night lighting under the upper bunk, shielded from the aisle.
// A book or slate rides under the elastic lip of the wall pocket.
function berthFittings(fit,h,next,tier,cover) {
  // The upper hood hangs off the front roof rail, the lower off the
  // underside of the mattress tray. Keep the top harness visible.
  const v = tier ? .112 : .407;
  trim(fit(graphite,-.055,v,next-.089,1.032,.213,.091),casing);
  trim(fit('lamp',-.055,v,next-.138,.755,.068,.013));
  trim(fit('steel',-.055,v-.113,next-.097,.985,.042,.054));
  trim(fit(tier ? sand : cover,-.365,.883,h+.727,.312,.048,.174));
  trim(fit('edge',-.365,.856,h+.764,.225,.01,.017),strip);
  trim(fit(graphite,-.341,.835,h+.534,.408,.01,.057),inset);
  trim(fit('edge',.778,.83,h+.61,.029,.01,.081),strip);
  trim(fit('black',.435,.848,h+.624,.37,.01,.02),strip);
  trim(fit('ion',.335,.846,h+.625,.166,.01,.009),strip);
  // Recessed latch plate and rubber edging on the aisle side.
  trim(fit(graphite,.269,-.083,h+.008,1.75,.01,.072),inset);
  trim(fit('edge',.269,-.084,h+.025,1.66,.01,.009),strip);
  trim(fit('oxide',-.426,-.085,h+.003,.173,.01,.019),strip);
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

// Wall returns sit above the recessed grab bars. The short wash of
// light below each bar also outlines the doorway in blackout conditions.
function entryPanel(fit,s) {
  const x = s*1.572;
  fit('black',s*1.535,9.731,2.788,1.024,.06,.299);
  for (let i=0;i<4;i++) trim(fit('steel',s*1.535,9.679,2.69+.065*i,.944,.074,.024));
  fit(graphite,x,9.725,1.232,.969,.06,2.143);
  fit('steel',x,9.68,1.245,.873,.053,1.99);
  trim(fit(graphite,x,9.65,1.298,.724,.01,1.723),inset);
  trim(fit('slate',x,9.647,1.298,.675,.01,1.663),inset);
  trim(fit('black',x,9.644,1.311,.218,.01,1.192),inset);
  trim(fit('oxide',x,9.646,.339,.854,.023,.062));
  trim(fit('lamp',x,9.648,.283,.539,.01,.016),strip);
  for (const h of [.856,1.767]) {
    fit(graphite,x,9.603,h,.108,.136,.106);
    trim(fit('oxide',x,9.527,h,.088,.094,.113));
  }
  fit('edge',x,9.527,1.311,.052,.064,.988).geometry = upright;
  trim(fit(leather,x,9.527,1.311,.064,.073,.437),upright);
  // The inboard edge carries a flush call button and occupancy light.
  const key = s*1.32;
  trim(fit(graphite,key,9.635,1.416,.144,.038,.331));
  trim(fit('ion',key,9.613,1.511,.095,.01,.027),strip);
  trim(fit('edge',key,9.613,1.378,.092,.01,.084),inset);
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
    const cover = s < 0 ? cloth : watchCloth;
    bay(liner,s*2.29,11.47+setback/2,1.873,.074,3.44-setback,3.746);
    bay(graphite,s*2.234,11.47+setback/2,.245,.048,3.44-setback,.31);
    bay('edge',s*2.22,11.47+setback/2,.39,.061,3.42-setback,.049);
    fit('plate',s*1.602,9.84,1.873,1.31,.171,3.746);
    fit('steel',s*.935,9.84,1.29,.082,.247,2.58);
    fit('oxide',s*.885,9.82,1.21,.032,.189,2.29);
    fit('edge',s*.95,9.702,1.12,.061,.048,.46);
    fit('slate',s*1.499,10.142,1.441,1.102,.448,2.882);
    fit(graphite,s*1.499,10.184,2.943,1.105,.567,.122);
    fit(cover,s*1.499,10.161,3.219,1.026,.481,.438).geometry = cushion;
    for (const dx of [-.283,.283]) fit(webbing,s*1.499+dx,10.161,3.218,.064,.49,.443);
    for (const h of [.78,2.1]) {
      locker(doors,10.402,s*1.499,h,.71,1.27,.41);
      trim(fit(graphite,s*1.499,10.451,h,.636,.01,1.157),inset);
      trim(fit('steel',s*1.499,10.453,h,.606,.01,1.115),inset);
      trim(fit(liner,s*1.499,10.482,h+.41,.449,.01,.074),strip);
    }
    entryPanel(fit,s);
    trim(bay('edge',s*.798,11.435+setback/2,.077,.019,3.139-setback,.006));
    trim(bay('oxide',s*.798,12.781,.078,.042,.322,.011));
    bunks(room(g,side*(center+s*1.165),face*13.19,z,side,face),false,true,cover);
  }
  fit('plate',0,9.84,3.137,1.902,.171,1.218);
  // Project the illuminated room number over the recessed doorway.
  if (recon) bay('steel',0,10.215,2.782,1.902,.9,.474);
  bay(graphite,0,9.73,2.8,1.917,.08,.35);
  for (const s of sides) trim(bay('oxide',s*.955,9.722,2.8,.072,.091,.345));
  bay('black',0,9.84+setback/2,2.502,1.914,.27+setback,.116);
  bay('lamp',0,9.84,2.43,1.68,.061,.038);
  bay('steel',0,11.78,3.61,3.81,.28,.235);
  bay('lamp',0,11.78,3.461,3.54,.139,.081);
  for (const u of [-1.18,0,1.18]) trim(bay(graphite,u,11.78,3.458,.067,.19,.093));
  fit('oxide',0,9.87,.082,1.722,.095,.014);
}

// Recessed bottle sockets straddle the centreline. The lid and a
// push-to-drink valve keep a flask usable during a coast.
function flask(fit,u,v,paint) {
  trim(fit(graphite,u,v,.871,.166,.166,.047),bottle);
  fit(paint,u,v,.962,.116,.116,.198).geometry = bottle;
  trim(fit('steel',u,v,1.055,.122,.122,.045),bottle);
  trim(fit('black',u,v,1.09,.075,.075,.031),bottle);
  trim(fit(copper,u,v,1.112,.043,.043,.018),bottle);
}

// Six seats share a pair of heel rails. The back plates carry the
// folded pull handles on the aisle side, lap belts on the seat side.
function squadSeat(fit,u,y,s) {
  const v = y+s*.97;
  fit('steel',u,v,.207,.356,.339,.258).geometry = casing;
  fit(leather,u,v,.49,.842,.451,.126).geometry = cushion;
  fit('steel',u,y+s*1.186,.634,.27,.064,.451);
  fit(graphite,u,y+s*1.206,.706,.666,.084,.354).geometry = casing;
  fit(leather,u,y+s*1.145,.706,.61,.069,.291).geometry = cushion;
  trim(fit('steel',u,y+s*1.249,.708,.591,.01,.28),inset);
  trim(fit('black',u,y+s*1.251,.766,.336,.01,.098),inset);
  trim(fit('edge',u,y+s*1.254,.769,.253,.012,.029));
  trim(fit('oxide',u,y+s*1.252,.615,.506,.01,.033),strip);
  for (const t of sides) trim(fit(webbing,u+t*.186,v,.55,.363,.063,.024,t*s*.32));
  trim(fit(graphite,u,v-s*.058,.565,.086,.104,.028));
  trim(fit(copper,u,v-s*.058,.582,.058,.067,.014));
}

// Flat slates sit in their retainers clear of the hinged kit case.
function worktable(fit,x,y) {
  fit('slate',x,y,.055,3.04,2.85,.088).geometry = casing;
  for (const s of sides) {
    fit('black',x+s*1.105,y,.393,.191,.713,.673).geometry = casing;
    fit('steel',x+s*1.105,y,.398,.237,.537,.576);
    fit('steel',x+s*1.105,y,.223,.133,.966,.086);
    fit('edge',x,y+s*.489,.223,2.642,.062,.074).geometry = handrail;
    fit(graphite,x,y+s*.614,.771,2.617,.041,.053);
    for (const t of sides) trim(fit('oxide',x+t*1.206,y+s*.637,.771,.201,.01,.041),strip);
    fit(graphite,x,y+s*.97,.389,2.796,.467,.096).geometry = casing;
    for (const dx of [-.916,0,.916]) squadSeat(fit,x+dx,y,s);
    const u = x+s*.781, v = y+s*.268;
    fit('black',u,v,.871,.508,.336,.045).geometry = casing;
    fit(readout,u,v,.895,.45,.283,.012);
    for (const t of sides) trim(fit('steel',u+t*.251,v,.88,.037,.118,.054));
    trim(fit('ion',u+s*.252,v,.909,.011,.079,.007));
    flask(fit,x+s*1.196,y+s*.154,s<0 ? cloth : watchCloth);
  }
  fit('steel',x,y,.766,2.94,1.217,.134).geometry = casing;
  fit(graphite,x,y,.82,2.83,1.132,.061).geometry = casing;
  fit(graphite,x,y,.864,.779,.448,.051).geometry = casing;
  fit('plate',x,y,.934,.612,.34,.128).geometry = casing;
  trim(fit('steel',x,y,.991,.652,.356,.053),casing);
  for (const s of sides) {
    trim(fit(webbing,x+s*.19,y,.959,.046,.369,.135));
    trim(fit('oxide',x+s*.19,y,1.034,.075,.07,.02));
    trim(fit('edge',x,y+s*.504,.853,2.296,.016,.006));
  }
}

function squadLocker(fit,u,signal) {
  fit('plate',u,2.875,1.423,.852,.101,2.598);
  fit(graphite,u,2.948,1.469,.692,.051,2.29);
  trim(fit('steel',u,2.975,1.467,.643,.01,2.205),inset);
  trim(fit(graphite,u,2.977,1.437,.583,.01,1.968),inset);
  trim(fit('slate',u,2.979,1.437,.536,.01,1.896),inset);
  trim(fit('oxide',u,2.986,2.14,.668,.017,.072));
  fit('black',u-.204,2.987,1.261,.123,.045,.535);
  fit('edge',u-.204,3.028,1.263,.061,.059,.345).geometry = upright;
  for (const h of [1.095,1.432]) trim(fit('steel',u-.204,3.018,h,.079,.081,.049));
  trim(fit(signal,u+.139,2.984,2.443,.178,.01,.031),strip);
  for (const h of [.546,.617,.688]) trim(fit('black',u,2.983,h,.477,.01,.04),strip);
  for (const h of [.468,2.316]) trim(fit('edge',u+.387,2.941,h,.043,.046,.149));
}

// The inboard end of each locker bank opens directly onto the crossing.
// The two soft rescue packs have independent shelf straps and pull tabs.
function rescueRack(fit) {
  fit('slate',2.45,2.61,.108,1.18,.98,.216);
  fit('steel',2.45,3.011,1.445,1.18,.178,2.458);
  fit('plate',2.45,2.61,2.727,1.18,.98,.106);
  fit('lamp',2.45,2.231,2.65,.842,.078,.048);
  for (const s of sides) {
    fit('steel',2.45+s*.55,2.521,1.445,.08,.802,2.458);
    trim(fit('oxide',2.45+s*.55,2.113,1.445,.057,.014,1.973));
  }
  for (const h of [.25,1.416]) {
    fit(graphite,2.45,2.543,h,1.02,.758,.068);
    const mid = h+.533;
    fit('oxide',2.45,2.572,mid,.956,.692,.998).geometry = cushion;
    trim(fit(leather,2.45,2.258,mid,.86,.138,.733),casing);
    for (const s of sides) {
      trim(fit(liner,2.45,2.184,mid,s<0 ? .398 : .131,.014,s<0 ? .131 : .398));
      const x = 2.45+s*.322;
      trim(fit(webbing,x,2.526,mid,.081,.698,1.018));
      trim(fit('edge',x,2.162,mid-.212,.112,.05,.125));
      trim(fit(copper,x,2.127,mid-.212,.071,.021,.092));
    }
  }
}

// The squad bulkheads and the back of the armor shop face the freight
// passage. Split the handrail at each service panel for a gloved grip.
function passageRails(fit,start,end,y) {
  const pitch = (end-start)/4;
  for (let i=0; i<4; i++) {
    const x = start+(i+.5)*pitch;
    fit('steel',x,y-.037,1.42,pitch-.08,.074,2.51);
    trim(fit(graphite,x,y-.076,1.733,pitch-.3,.01,1.49),inset);
    trim(fit('slate',x,y-.078,1.733,pitch-.385,.01,1.413),inset);
    for (const h of [.47,.56,.65]) trim(fit('black',x,y-.076,h,pitch-.65,.01,.045),strip);
    for (const s of sides) {
      const u = x+s*(pitch/2-.34);
      fit('steel',u,y-.161,1.108,.091,.174,.106);
      trim(fit('oxide',u,y-.25,1.108,.142,.08,.098));
    }
    fit('edge',x,y-.25,1.108,pitch-.58,.057,.057).geometry = handrail;
    fit('slate',x,y-.134,2.514,pitch-.26,.12,.147);
    trim(fit('lamp',x,y-.199,2.514,pitch-.43,.012,.043),strip);
  }
}

function squadSpace(fit) {
  // A workbench between two banks of squad equipment. Stop the rails
  // short of the pressure shutter at 3 m on either side of the crossing.
  rescueRack(fit);
  passageRails(fit,3.16,15.58,2.12);
  fit('slate',9.31,2.213,1.87,12.54,.186,3.74);
  fit('oxide',9.31,2.323,2.896,12.54,.045,.086);
  fit('black',9.31,2.448,3.13,12.54,.312,.208);
  for (const s of sides) {
    const x = s<0 ? 4.846 : 13.542;
    fit('steel',x,2.58,1.39,3.56,.528,2.78);
    for (let i=0; i<4; i++) squadLocker(fit,x-1.326+i*.884,i%2 ? 'lamp' : 'ion');
    fit('lamp',x,2.536,3.009,3.42,.098,.059);
    for (const y of [3.91,8.206]) {
      fit('slate',9.135+s*3.325,y,3.627,6.564,.361,.232);
      fit('lamp',9.135+s*3.325,y,3.49,6.084,.125,.058);
      for (let j=0; j<5; j++) trim(fit(graphite,9.135+s*(.31+1.507*j),y,3.483,.076,.249,.099));
    }
  }
  fit('steel',9.135,2.653,.455,4.857,.685,.906);
  fit('edge',9.135,2.695,.947,4.944,.854,.097).geometry = casing;
  for (let i=0; i<6; i++) {
    const x = 7.126+i*.805;
    fit('slate',x,3.03,.456,.751,.094,.728);
    fit('edge',x,3.094,.695,.262,.052,.071);
    fit(i%2?cloth:'plate',x,2.671,1.148,.583,.397,.317).geometry = casing;
    trim(fit(graphite,x,2.873,1.153,.51,.01,.084),inset);
    trim(fit('edge',x,2.875,1.153,.186,.01,.053),strip);
    for (const s of sides) {
      fit(webbing,x+s*.163,2.671,1.148,.052,.409,.327);
      trim(fit('oxide',x+s*.163,2.889,1.152,.079,.031,.089));
    }
  }
  fit('black',9.135,2.397,2.141,4.87,.16,1.338);
  for (let i=0; i<3; i++) {
    const u = 7.538+i*1.597;
    fit(readout,u,2.488,2.141,1.501,.031,1.193);
    // The three leaves share one roster in the walk view. The sloped
    // sill and its night light stay visible in the deck plans.
    fit('steel',u,2.511,1.517,1.506,.076,.045).geometry = casing;
    fit('ion',u,2.551,1.512,.21,.01,.011);
    trim(fit('lamp',u,2.543,1.49,1.282,.025,.014));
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
  fit(graphite,16.289,5.95,2.584,.136,2.762,.141);
  fit('lamp',16.218,5.95,2.561,.022,2.449,.044);
  for (const s of sides) {
    const v = 5.88+s*1.944;
    fit('edge',16.415,5.88+s*2.21,1.478,.158,.065,2.956);
    fit(graphite,16.305,v,1.489,.067,.291,2.571);
    fit('edge',16.168,v,1.248,.051,.051,1.023).geometry = upright;
    for (const h of [.744,1.753]) {
      fit('steel',16.244,v,h,.189,.095,.083);
      trim(fit('oxide',16.168,v,h,.081,.081,.107));
    }
    trim(fit('ion',16.268,v,2.302,.015,.113,.022));
    trim(fit('slate',16.317,5.88+s*.879,.956,.039,1.694,.626));
    for (const h of [.876,.96,1.044]) trim(fit(graphite,16.292,5.88+s*.879,h,.019,1.436,.041));
  }
}

export function marines(g) {
  for (const z of layout.troopDecks) {
    for (const side of sides) for (const face of sides) {
      const fit = room(g,0,0,z,side,face);
      const deployment = z === layout.troopDecks[0];
      const recon = deployment && side>0 && face>0;
      for (let i=0; i<3; i++) marineRoom(g,side,face,z,4.445+i*4.66,recon);
      // The reserve cabins open onto the two D13 boarding lanes. Their
      // work area is occupied by the kit lockers and suit checks instead.
      if (recon) {
        armorBay(g);
        passageRails(fit,4.445,15.515,2.594);
      } else if (!deployment || face>0) {
        squadSpace(fit);
      }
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

// A pair of seats with a boot drawer below. The cushion and its back
// split at the hip restraint. Passage furniture faces local +v.
function bootBench(fit,u,cover) {
  fit(graphite,u,.27,.26,1.44,.54,.39);
  fit('plate',u,.548,.274,1.33,.051,.24);
  fit('edge',u,.587,.307,.36,.041,.044);
  fit('oxide',u,.065,.808,1.4,.13,.725);
  for (const s of sides) {
    const x = u+s*.347;
    fit(leather,x,.354,.514,.665,.515,.129).geometry = cushion;
    fit(cover,x,.167,.877,.66,.163,.547).geometry = cushion;
    fit(webbing,x+s*.245,.321,.577,.068,.26,.028);
    fit(copper,x+s*.245,.431,.597,.088,.084,.028);
  }
}

// Folded spare bedding rides in a sling above the two vented lockers.
function linenLocker(fit,u,cover) {
  fit('slate',u,.26,.827,1.44,.52,1.65);
  for (const s of sides) {
    const x = u+s*.349;
    fit('plate',x,.536,.87,.665,.06,1.422);
    fit(graphite,x-s*.215,.572,.974,.108,.027,.36);
    fit('edge',x-s*.215,.598,.974,.037,.042,.231);
    for (const h of [.363,.432,.501]) fit('black',x,.57,h,.403,.019,.031);
  }
  fit('oxide',u,.288,1.66,1.44,.576,.075);
  for (const [i,paint] of [sand,cover].entries()) {
    fit(paint,u,.272,1.841+i*.274,1.307,.51,.286).geometry = cushion;
  }
  for (const s of sides) fit(webbing,u+s*.376,.281,1.976,.078,.551,.561);
}

// The heads of successive frames carry the lighting and two continuous
// handrails. Keep the middle of the ceiling open in the deck plan.
function passage(fit) {
  fit('black',9.65,8.1,.035,13.2,3.35,.07);
  for (const s of sides) {
    const v = 8.1+s*1.36;
    fit('oxide',9.65,8.1+s*.943,.078,13.2,.063,.016);
    fit('slate',9.65,v,3.31,13.2,.635,.86);
    fit('steel',9.65,v,2.825,13.2,.685,.118);
    fit('oxide',9.65,8.1+s*.93,2.668,13.1,.052,.054);
  }
  for (const x of [3.18,7.45,11.85,16.12]) {
    fit('steel',x,8.1,2.916,.242,2.12,.411);
    fit('lamp',x,8.1,2.688,.131,1.54,.045);
    for (const s of sides) {
      const v = 8.1+s*1.43;
      fit('steel',x,v,1.415,.209,.49,2.724);
      fit('oxide',x,v,1.902,.222,.499,.176);
      fit('edge',x,8.1+s*1.103,1.204,.046,.059,.986);
      for (const h of [.741,1.667]) fit('black',x,8.1+s*1.143,h,.076,.122,.078);
      fit('steel',x,8.1+s*.975,2.702,.13,.29,.176);
    }
  }
  fit(graphite,3.061,8.1,2.705,.027,1.84,.32);
}

// Pantry and laundry share a stainless worktop and closed drawers. The
// rear chase leaves room for hoses behind the captive bottle sockets.
function counter(fit,u) {
  fit('slate',u,.45,.427,1.84,.9,.854);
  for (const h of [.301,.664]) {
    fit('plate',u,.908,h,1.757,.069,.327);
    fit('edge',u,.973,h+.062,.51,.074,.063);
  }
  fit('edge',u,.548,.913,1.88,1.096,.118).geometry = casing;
  fit(graphite,u,.194,1.478,1.841,.388,1.011);
  fit('steel',u,.374,2.317,1.84,.748,.667);
  fit(liner,u,.752,2.317,1.756,.053,.555);
  fit('slate',u,.797,2.177,.431,.043,.08);
  fit('lamp',u,.653,1.968,1.492,.107,.039);
}

const bottle = new CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2);
function pantry(fit) {
  counter(fit,0);
  // A retaining bar holds the flasks under the hot and cold couplers.
  fit('plate',0,.493,1.666,1.29,.231,.452).geometry = casing;
  fit(readout,0,.619,1.718,.706,.033,.195);
  fit('ion',0,.642,1.718,.481,.024,.035);
  fit('oxide',0,.955,1.089,1.055,.046,.05);
  for (const hand of sides) {
    const x = hand*.361;
    fit('steel',x,.713,1.491,.27,.362,.137);
    fit(hand>0?'oxide':'ion',x,.889,1.491,.165,.037,.064);
    fit('edge',x,.771,1.389,.08,.08,.073).geometry = bottle;
    fit(graphite,x,.771,.996,.273,.273,.075).geometry = bottle;
    fit(hand>0?cloth:watchCloth,x,.771,1.183,.195,.195,.318).geometry = bottle;
    fit('edge',x,.771,1.343,.104,.104,.04).geometry = bottle;
    fit('steel',hand*.49,.955,1.03,.055,.056,.138);
  }
}

// Extend the pantry along the cabin wall. The six sliding ration trays
// have independent catches so a crew member can open one in free fall.
function rationTrays(fit) {
  counter(fit,0);
  for (const s of sides) {
    fit('steel',s*.875,.692,1.478,.058,.608,1.012);
    const u = s*.423;
    for (const [i,paint] of [cloth,'plate',sand].entries()) {
      const h = 1.139+i*.296;
      fit(graphite,u,.695,h-.144,.846,.614,.035);
      fit(paint,u,.708,h,.791,.62,.253).geometry = casing;
      fit(graphite,u,1.015,h,.676,.045,.173);
      fit('edge',u,1.077,h,.301,.079,.057);
      trim(fit('oxide',u+s*.253,1.051,h,.065,.027,.103));
    }
  }
}

// A short return screens the reading desks and the pantry from passing
// freight. The vertical grip faces the crossing, clear of the sill.
function cabinReturn(fit) {
  fit('plate',2.46,2.309,1.324,1.18,.132,2.648);
  trim(fit(graphite,2.46,2.241,1.321,1.057,.01,2.478),inset);
  trim(fit('steel',2.46,2.239,1.321,.988,.01,2.411),inset);
  for (const h of [.42,.501,.582]) trim(fit('black',2.46,2.237,h,.762,.01,.044),strip);
  for (const h of [.884,1.851]) {
    fit('steel',2.18,2.164,h,.087,.158,.111);
    trim(fit('oxide',2.18,2.08,h,.091,.093,.102));
  }
  fit('edge',2.18,2.08,1.368,.052,.052,.993).geometry = upright;
  fit('slate',2.46,2.118,2.517,1.18,.25,.156);
  trim(fit('lamp',2.46,1.991,2.517,.931,.01,.052),strip);
}

// Folding counters flank four sealed drums. Each opening has a lock,
// a status strip and a glazed door.
const drumFace = new CylinderGeometry(.5,.5,1,16);
function laundry(fit,cover) {
  fit('slate',0,.459,1.212,2.676,.918,2.424);
  fit('steel',0,.578,2.608,2.998,1.156,.38);
  fit(graphite,0,1.168,2.608,2.92,.038,.316);
  for (const s of sides) {
    const u = s*2.424;
    counter(fit,u);
    for (const dx of [1.413,3.436]) fit('plate',s*dx,.54,1.201,.125,1.08,2.402);
    fit('oxide',s*3.436,1.081,1.264,.1,.028,.566);
    for (const [i,paint] of [cover,sand,cover].entries()) {
      fit(paint,u,.639,1.065+i*.178,1.141,.553,.184).geometry = cushion;
    }
    for (const dx of [-.311,.311]) fit(webbing,u+dx,.65,1.239,.069,.58,.539);
    const x = s*.618;
    for (const h of [.602,1.713]) {
      fit(liner,x,.954,h+.062,1.198,.104,1.08);
      fit('slate',x,1.015,h+.469,1.115,.041,.21);
      fit(readout,x-.212,1.046,h+.467,.535,.024,.142);
      fit('ion',x-.276,1.065,h+.467,.318,.018,.042);
      for (const dx of [.209,.379]) fit(dx<.3?'edge':'oxide',x+dx,1.058,h+.469,.112,.07,.112);
      fit('steel',x,1.036,h,.778,.079,.778).geometry = drumFace;
      fit('edge',x,1.087,h,.711,.039,.711).geometry = drumFace;
      fit('black',x,1.111,h,.61,.028,.61).geometry = drumFace;
      fit(readout,x,1.131,h,.486,.024,.486).geometry = drumFace;
      fit('slate',x+s*.364,1.118,h,.154,.084,.277);
      fit(copper,x+s*.364,1.171,h,.072,.049,.21);
    }
  }
}

// The cross passage doubles as a response station. Keep the first-aid
// chest and fire bottles outside the freight lane marked on the deck.
function emergency(fit) {
  fit(graphite,0,.077,1.226,2.77,.154,2.452);
  fit('oxide',0,.264,2.329,2.82,.528,.246);
  fit('lamp',0,.45,2.18,2.426,.12,.055);
  fit('steel',0,.239,.247,2.76,.478,.487);
  fit(liner,.584,.306,1.281,1.234,.313,1.235);
  for (const s of sides) {
    const x = -.721+s*.256;
    fit('oxide',x,.328,1.157,.346,.346,1.32).geometry = bottle;
    fit(graphite,x,.328,1.828,.199,.199,.114).geometry = bottle;
    fit('edge',x,.328,1.943,.08,.09,.13);
    fit(copper,x+.091,.328,2.033,.297,.088,.06);
    fit('edge',x-.149,.371,1.597,.051,.054,.571);
    for (const h of [.757,1.596]) fit('steel',x,.327,h,.374,.374,.078).geometry = bottle;
    fit('oxide',.584,.473,1.281,s>0 ? .627 : .217,.026,s>0 ? .217 : .627);
    fit(graphite,.584+s*.529,.492,1.281,.075,.088,.279);
    const u = s*4.011;
    fit('slate',u,.236,2.84,5.201,.472,.446);
    fit('lamp',u,.342,2.59,4.734,.071,.055);
    fit('oxide',u,.242,1.14,4.839,.053,.059);
    for (const dx of [-2.36,0,2.36]) fit('steel',u+dx,.12,1.14,.076,.264,.126);
  }
}

// Screened workstations let the off-watch crew read or write without
// lighting a sleeping cabin. Fixed stools have heel rails and lap belts.
function carrel(fit,u,cover) {
  fit('slate',u,.109,1.221,1.864,.218,2.442);
  fit('steel',u,.381,2.357,1.846,.762,.136);
  fit('lamp',u,.683,2.264,1.212,.067,.05);
  fit(graphite,u,.246,1.523,1.269,.12,.777);
  fit(readout,u,.319,1.523,1.164,.036,.684);
  for (const [i,width] of [.643,.815,.699,.463].entries()) {
    fit(i?liner:'ion',u-.49+width/2,.343,1.726-.101*i,width,.016,i ? .027 : .053);
  }
  fit('edge',u,.458,.843,1.728,.558,.099).geometry = casing;
  fit('slate',u,.563,.914,.741,.257,.053).geometry = casing;
  fit('steel',u,.959,.236,.223,.223,.472);
  fit(cover,u,.959,.503,.577,.435,.139).geometry = cushion;
  fit('edge',u,.453,.216,1.796,.059,.06);
  for (const s of sides) {
    fit('plate',u+s*.899,.597,1.141,.066,1.194,2.282);
    fit(webbing,u+s*.176,.958,.571,.061,.393,.041);
    fit(copper,u+s*.176,.837,.602,.077,.098,.032);
  }
}

function ventral(g,side,z,cover) {
  // The inboard lockers stand outside both D17 stair rails. Leave the
  // pod landing open between the flank lift and the end seats.
  const bank = room(g,side*3.05,-11.88,z,-side,1);
  bank('steel',.407,0,1.375,.814,4.023,2.75);
  for (const y of [-1.494,-.498,.498,1.494]) locker(bank,.85,y,1.339,.96,2.423,.8);
  for (const y of [-3.315,-5.205]) carrel(room(g,side*3.05,y,z,-side,1,true),0,cover);
  const flank = room(g,side*19.63,-10.78,z,-side,1,true);
  for (const s of sides) carrel(flank,s*2.198,cover);
  linenLocker(flank,0,cover);
}

export function quarters(g) {
  for (const z of [...layout.crewDecks, ...layout.watchDecks]) {
    for (const side of sides) for (const face of sides) {
      // Opposing rows open onto through passages off the centre aisle.
      const fit = room(g, 0, 0, z, side, face);
      passage(fit);
      emergency(room(g,side*9.65,face*2.22,z,side,-face));
      const cover = layout.watchDecks.includes(z) ? watchCloth : cloth;
      cabinReturn(fit);
      if (face>0) {
        rationTrays(room(g,side*3.05,3.315,z,-side,1,true));
        pantry(room(g,side*3.05,5.205,z,-side,1,true));
        laundry(room(g,side*19.63,5.72,z,-side,1,true),cover);
      } else ventral(g,side,z,cover);
      for (const s of sides) {
        const y = face * (8.1 - s * 1.68);
        for (const [i,x] of [5.25,9.65,14.05].entries()) {
          cabin(g,side*x,y,z,side,-face*s);
          // Keep a bench opposite each locker. The doors stay recessed
          // beside them and the aisle remains clear for its full length.
          const furnish = s === (i%2 ? -1 : 1) ? bootBench : linenLocker;
          furnish(room(g,side*x,y,z,side,face*s),1.225,cover);
        }
      }
    }
  }
}
