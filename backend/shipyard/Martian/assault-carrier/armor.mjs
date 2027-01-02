import { Group, Mesh, PlaneGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { createGoliath } from './goliath/rig.mjs';

const sides = [-1, 1];
const up = new Vector3(0,0,1);
let template;

// Freeze the articulated suit at rest once. All transport clamps and the
// deployment scene share these buffers, with one draw per finish.
function rackSuit() {
  if (!template) {
    template = createGoliath({ detail:'rack' }).root;
    batch(template);
  }
  return template;
}

function placeSuit(g,suit,x,y,z,yaw,rack) {
  for (const piece of suit.children) {
    const copy = piece.clone();
    copy.position.set(x,y,z);
    copy.rotation.z = yaw;
    if (rack) copy.userData.goliath = rack;
    g.add(copy);
  }
}

// Centre at ankle height in X/Y, feet on z, looking toward local -Y.
export function poweredSuit(g,x,y,z,yaw=0) {
  placeSuit(g,rackSuit(),x,y,z,yaw);
}

// Faces point down the local -Y axis. Each pressed cover draws its edge
// inward toward the operator, keeping a flat landing for the instruments.
function cover(g, finish, x, y, z, w, h, depth, cut, bevel) {
  const part = loft(g,finish,[
    [-depth,0,0,w/2,h/2,cut], [0,0,0,w/2-bevel,h/2-bevel,cut],
  ]);
  part.rotation.x = Math.PI/2;
  part.position.set(x,y,z);
}

// The warning paint, grille slots and flush lenses need only one face.
const sheet = new PlaneGeometry();
function face(g, finish, x, y, z, w, h, pitch=Math.PI/2) {
  const part = new Mesh(sheet,material(finish));
  part.position.set(x,y,z);
  part.scale.set(w,h,1);
  part.rotation.x = pitch;
  g.add(part);
  return part;
}

function bootSled(g, trim) {
  block(g,'slate',0,0,.06,1.44,1.34,.12);
  loft(g,'steel',[
    [.12,0,.073,.59,.534,.06], [.176,0,.073,.568,.516,.054],
  ]);
  // The tracks register the tread at ±20 cm. The heel cup and sliding
  // toe stop close against the boot, with a release in the exposed track.
  for (const s of sides) {
    const x = s*.2;
    block(g,'black',x,-.069,.189,.278,.699,.026);
    block(g,'steel',x,.205,.248,.249,.082,.143);
    block(trim,'black',x,.163,.252,.153,.018,.104);
    for (const f of sides) {
      block(g,'edge',x+f*.127,-.102,.211,.022,.619,.07);
      face(trim,'steel',x+f*.127,-.102,.2465,.008,.59,0);
    }
    loft(g,'oxide',[
      [.201,x,-.273,.114,.051,.018], [.268,x,-.264,.104,.042,.014],
    ]);
    block(trim,'slate',x,-.363,.212,.152,.059,.024);
    face(trim,'ion',x,-.363,.225,.09,.012,0);
    // Outboard non-slip steps, with a recessed strip of hazard paint
    // on the front edge, clear of the tread and the opening toe catch.
    face(trim,'black',s*.456,-.107,.177,.158,.503,0);
    for (let i=0; i<9; i++) face(trim,'plate',s*.456,.09-i*.05,.178,.137,.021,0);
    for (let i=0; i<5; i++) {
      face(trim,'oxide',s*(.156+i*.1),-.558,.121,.054,.128,0).rotation.z = -s*.48;
    }
    face(trim,'black',s*.371,-.671,.065,.559,.042);
    face(trim,'edge',s*.371,-.672,.065,.385,.008);
  }
}

function clampFrame(g, trim) {
  block(g,'black',0,.727,1.463,1.58,.254,2.68);
  cover(g,'slate',0,.51,1.459,1.266,2.428,.12,.133,.034);
  cover(g,'steel',0,.46,1.61,.69,1.98,.074,.064,.016);
  // A sliding crosshead straddles the pack. Keep both spring contacts
  // near the spine so the right one misses the offset launcher.
  cover(g,'black',0,.309,1.91,.525,.227,.088,.037,.011);
  cover(trim,'steel',0,.292,1.91,.313,.181,.024,.036,.007);
  cover(trim,'slate',0,.424,.94,.511,.465,.045,.058,.018);
  for (let i=0; i<6; i++) face(trim,'black',0,.423,.809+i*.04,.361,.018);
  for (const s of sides) {
    block(g,'edge',s*.214,.435,1.716,.087,.21,1.012);
    face(trim,'steel',s*.214,.329,1.716,.032,.976);
    block(trim,'oxide',s*.209,.302,1.91,.046,.028,.131);
    const contact = s*.056;
    drum(g,'steel',contact,.264,1.91,.046,.066,10,.039).rotation.x = Math.PI/2;
    drum(trim,'black',contact,.232,1.91,.035,.016,10).rotation.x = Math.PI/2;
    for (const end of sides) face(trim,'edge',contact+end*.011,.223,1.91,.008,.029);
    // Split feed and return with two pipe saddles between the unions.
    drum(g,'oxide',s*.395,.448,1.56,.029,1.749,8,.029,true);
    for (const h of [.672,2.452]) block(g,'steel',s*.395,.492,h,.091,.192,.093);
    for (const h of [.955,1.982]) block(trim,'steel',s*.395,.467,h,.081,.107,.035);
    // Offset one pad 8 mm for the broader cannon gauntlet.
    const pad = s<0 ? -.422 : .414;
    block(g,'steel',s*.545,.387,1.271,.101,.431,2.11);
    block(g,'black',s*.54,.122,1.404,.084,.207,.454);
    loft(g,'oxide',[
      [1.335,s*.51,.023,.043,.18,.024], [1.482,s*.51,.043,.05,.21,.027],
    ]);
    block(g,'steel',s*.462,-.109,1.411,.08,.099,.087);
    block(g,'black',pad,-.109,1.411,.04,.084,.103);
    drum(trim,'edge',s*.56,.043,1.416,.061,.078,10).rotation.y = Math.PI/2;
    block(trim,'steel',s*.51,-.162,1.449,.041,.01,.011);

    // Telescoping rams hang from sliding carriages. Cant the contact
    // shoes to match the shoulder plates, leaving the helmet clear.
    const x = s*.286;
    block(g,'steel',x,.1,2.668,.138,.859,.183);
    cover(trim,'black',x,-.341,2.629,.117,.077,.016,.01,.004);
    face(trim,'edge',x,-.342,2.629,.061,.012);
    block(trim,'black',x,.011,2.575,.091,.597,.022);
    block(g,'plate',x,0,2.54,.181,.341,.076);
    drum(g,'black',x,0,2.391,.069,.226,10,.069,true);
    drum(trim,'steel',x,0,2.29,.078,.047,10);
    drum(g,'edge',x,0,2.207,.044,.139,10,.044,true);
    const shoe = block(g,'oxide',x,0,2.154,.137,.173,.073);
    shoe.rotation.y = s*.37;
    block(g,'black',s*.27,0,2.107,.126,.139,.044).rotation.y = shoe.rotation.y;
    drum(trim,'steel',x,-.088,2.154,.022,.015,8).rotation.x = Math.PI/2;
  }
}

function stanchions(g, trim) {
  for (const s of sides) {
    const x = s*.675;
    // Draw the posts into flared sockets where they meet the base and
    // the overhead. Keep the brighter edges outboard of the armor.
    loft(g,'black',[
      [.12,x,.177,.103,.264,.047], [.411,x,.183,.078,.219,.027],
      [2.487,x,.183,.078,.219,.027], [2.769,x,.108,.107,.337,.05],
    ]);
    cover(g,'plate',x,-.058,1.451,.132,2.203,.046,.026,.009);
    face(trim,'edge',x+s*.047,-.059,1.451,.007,2.103);
    // The two lenses sit in channels with replaceable end caps. Keep
    // both bulbs clear of the socket manifold and service display.
    for (const z of [.79,2.143]) {
      cover(trim,'black',x,-.076,z,.075,.643,.022,.012,.006);
      face(trim,'lamp',x,-.077,z,.026,.564);
      for (const end of sides) {
        block(trim,'steel',x,-.081,z+end*.308,.091,.036,.048);
        face(trim,'edge',x,-.1,z+end*.308,.046,.006);
      }
    }
    cover(trim,'steel',x,-.093,.263,.157,.166,.074,.025,.014);
    for (let i=0; i<3; i++) face(trim,'black',x,-.094,.222+.032*i,.091,.014);
  }
}

function controls(g, trim) {
  // The diagnostic overlay sits 1 mm in front of the glass. Put the
  // hard keys behind a lip so a glove can feel the release by touch.
  const x = .658;
  cover(g,'black',x,-.229,1.481,.33,.541,.208,.038,.007);
  cover(g,'plate',x,-.259,1.481,.309,.528,.035,.032,.012);
  cover(trim,'black',x,-.269,1.563,.261,.269,.013,.015,.004);
  face(trim,'black',x,-.26,1.353,.243,.082);
  for (let i=0; i<4; i++) {
    const key = x+(i-1.5)*.056;
    block(trim,i?'steel':'oxide',key,-.269,1.353,.044,.022,.054);
    face(trim,i?'edge':'cream',key,-.281,1.358,.021,.005);
    face(trim,i===3?'plate':'ion',key,-.26,1.408,.019,.004);
  }
  block(trim,'steel',x,-.271,1.302,.252,.031,.016);
  for (const s of sides) {
    face(trim,'black',x+s*.071,-.26,1.263,.086,.009);
    face(trim,'steel',x+s*.071,-.261,1.263,.043,.003);
  }

  // Open service couplings on the other post. Pin patterns distinguish
  // the electrical connectors from the two plain fluid ports.
  const port = -.675;
  cover(g,'steel',port,-.123,1.465,.171,.552,.086,.027,.008);
  for (let i=0; i<4; i++) {
    const z = 1.273+i*.127;
    drum(g,'edge',port,-.142,z,.049,.047,8,.042).rotation.x = Math.PI/2;
    drum(trim,'black',port,-.164,z,.032,.012,10).rotation.x = Math.PI/2;
    if (i<2) {
      for (const s of sides) face(trim,'edge',port+s*.012,-.171,z,.007,.023);
    }
    face(trim,i===3?'hot':'oxide',port,-.124,z+.054,.035,.007);
  }
  // A 36 mm rail with a rubber sleeve. Leave room for a gloved hand
  // between the standoffs and behind the grip.
  for (const s of sides) {
    block(g,'steel',-.779,-.074,1.434+s*.237,.135,.231,.044);
    drum(trim,'oxide',-.822,-.169,1.434+s*.204,.025,.023,8);
  }
  drum(g,'edge',-.822,-.169,1.434,.018,.484,8,.018,true);
  drum(trim,'black',-.822,-.169,1.434,.02,.345,8);
}

function canopy(g, trim) {
  // The existing shipboard number plates sit at y = −.54 m.
  loft(g,'steel',[
    [2.758,0,.148,.783,.601,.09], [2.805,0,.148,.828,.649,.084],
    [3.028,0,.148,.828,.649,.084], [3.064,0,.148,.785,.603,.096],
  ]);
  cover(g,'black',0,-.538,2.92,1.484,.25,.044,.017,.005);
  // Deep underside reflector with two guard bridges across the diffuser.
  block(trim,'black',0,-.363,2.742,1.193,.152,.045);
  face(trim,'lamp',0,-.363,2.718,1.076,.071,Math.PI);
  for (const s of sides) {
    block(trim,'steel',s*.203,-.363,2.713,.016,.15,.022);
    face(trim,'edge',s*.71,-.539,2.92,.009,.147);
  }
  cover(g,'slate',0,-.209,3.209,1.56,.291,.95,.057,.026);
  for (const s of sides) for (let i=0; i<5; i++) {
    face(trim,'black',s*.335,-.21,3.123+.043*i,.591,.021);
  }
}

function serviceRack() {
  const g = new Group(), trim = new Group();
  bootSled(g,trim);
  clampFrame(g,trim);
  stanchions(g,trim);
  controls(g,trim);
  canopy(g,trim);
  // The frame already protects the trim. Bake the small fittings before
  // repeating the rack to avoid adding them all to the walk collision set.
  batch(trim);
  for (const part of trim.children) part.userData.walkSurface = true;
  g.add(...trim.children);
  return g;
}

export function armorBay(g) {
  const z = 114, aisle = 5.95, rack = serviceRack();
  // Cabin finishes project UVs onto the buffers. Keep them local to this
  // compartment but share them across the twelve individually wearable suits.
  const suit = rackSuit().clone();
  for (const piece of suit.children) piece.geometry = piece.geometry.clone();
  for (const s of sides) {
    const y = aisle+s*1.77, yaw = s>0 ? 0 : Math.PI;
    block(g,'slate',9.98,y+s*1.227,z+1.818,11.07,.718,3.636);
    block(g,'oxide',9.98,y+s*.88,z+3.462,11.07,.204,.156);
    block(g,'steel',9.98,y+s*.69,z+3.478,10.86,.156,.141);
    block(g,'oxide',9.98,y-s*.844,z+.026,11.06,.077,.041);
    for (let i=0; i<6; i++) {
      const x = 5.55+1.77*i;
      const origin = new Vector3(x,y,z);
      for (const piece of rack.children) {
        const copy = piece.clone();
        copy.rotateOnWorldAxis(up,yaw);
        copy.position.applyAxisAngle(up,yaw).add(origin);
        g.add(copy);
      }
      placeSuit(g,suit,x,y,z+.202,yaw,(s > 0 ? 1 : 7)+i);
    }
  }
}
