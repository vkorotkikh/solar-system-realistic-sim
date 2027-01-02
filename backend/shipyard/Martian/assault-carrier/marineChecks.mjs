import { CatmullRomCurve3, Group, LatheGeometry, Mesh, RingGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { graphite } from './consoleControls.mjs';
import { magBoot } from './goliath/boot.mjs';
import { helmet } from './goliath/helmet.mjs';

const sides = [-1,1];

// Clipped instrument housings on both faces of the prep lane. Set the
// final bevel back from the glass, with the long dimension across X.
export function fascia(g,paint,x,y,z,w,d,h,corner,normal=-1) {
  const lip = Math.min(.009,d*.32,corner*.42);
  const panel = loft(g,paint,[
    [-d/2,0,0,w/2,h/2,corner],
    [d/2-lip,0,0,w/2,h/2,corner],
    [d/2,0,0,w/2-lip,h/2-lip,corner-lip/2],
  ]);
  panel.rotation.x = -normal*Math.PI/2;
  panel.position.set(x,y,z);
  return panel;
}

// Keep the pointer inside the raised bezel. The short graduations and
// coloured limits are printed on the dial, behind the sweep of the hand.
function gauge(g,x,angle) {
  const z = 1.688;
  const dial = (paint,y,r,h,rim=r) => {
    drum(g,paint,x,y,z,r,h,32,rim).rotation.x = Math.PI/2;
  };
  const arc = (paint,y,inner,outer,start,end) => {
    const ring = new Mesh(new RingGeometry(inner,outer,32,1,start,end-start),material(paint));
    ring.rotation.x = Math.PI/2;
    ring.position.set(x,y,z);
    g.add(ring);
  };
  dial('black',-.035,.141,.066);
  dial('edge',-.066,.14,.019,.131);
  dial('black',-.076,.124,.006);
  dial('cream',-.08,.112,.004);
  const rim = new Mesh(new LatheGeometry([
    [.13,.071],[.13,.093],[.126,.098],[.114,.098],[.112,.093],[.112,.078],
  ].map(point => new Vector2(...point)),32),material('steel'));
  rim.position.set(x,0,z);
  rim.rotation.x = Math.PI;
  g.add(rim);
  arc('steel',-.0825,.077,.079,-.59,3.73);
  arc('oxide',-.083,.092,.106,-.59,.13);
  for (let i=-12;i<=12;i++) {
    const a = i*.18, major = i%3===0;
    const radius = major ? .092 : .099;
    block(g,'black',x+Math.sin(a)*radius,-.084,z+Math.cos(a)*radius,
      major ? .004 : .002,.001,major ? .022 : .011).rotation.y = a;
  }
  block(g,'oxide',x+.034*Math.sin(angle),-.089,z+.034*Math.cos(angle),
    .006,.004,.129).rotation.y = angle;
  dial('black',-.091,.015,.012);
  dial('edge',-.099,.008,.006);
  // Pressure unit etched under the needle, in bar.
  const stroke = (dx,dz,w,h) => block(g,'black',x+dx,-.084,z-.046+dz,w,.001,h);
  for (const i of [-1,0]) {
    const u = i*.019;
    stroke(u-.006,i ? .004 : -.003,.003,i ? .023 : .009);
    stroke(u+.006,0,.003,.015);
    for (const s of sides) stroke(u,s*.006,.012,.003);
  }
  stroke(0,0,.012,.002);
  stroke(.013,0,.003,.015);
  stroke(.018,.006,.01,.003);
}

// Each readout sits between two guard rails, above a selector with
// independent reset and run keys. Walk applies the traces to the black glass.
function readout(g,x,z,w,h) {
  fascia(g,'steel',x,.138,z,w+.056,.154,h+.064,.023);
  block(g,'black',x,.058,z,w+.01,.008,h+.01);
  for (const s of sides) {
    block(g,'black',x+s*(w/2+.018),.052,z,.013,.028,h-.022);
    block(g,'edge',x+s*(w/2+.018),.037,z,.006,.005,h-.059);
  }
  const keys = z-h/2-.121;
  fascia(g,'steel',x,.14,keys,w+.056,.156,.162,.021).material = graphite;
  fascia(g,'black',x,.055,keys,.233,.021,.118,.012);
  drum(g,'edge',x-.062,.032,keys,.04,.039,12,.035).rotation.x = Math.PI/2;
  drum(g,'steel',x-.062,.008,keys,.031,.016,12).rotation.x = Math.PI/2;
  block(g,'cream',x-.054,-.001,keys+.017,.004,.004,.022).rotation.y = .43;
  for (const s of sides) {
    const key = x+.052+s*.029;
    fascia(g,s<0?'steel':'oxide',key,.037,keys-.01,.045,.029,.061,.006);
    block(g,s<0?'ion':'edge',key,.042,keys+.037,.032,.01,.006);
    block(g,'edge',x+.052+s*.058,.028,keys-.009,.006,.04,.085);
  }
}

// The pressure collar takes the same Mk II helmet as the racks across the
// deck. Route supply and return hoses down to the sides of the mandrel.
function sealCheck(g,parts) {
  helmet(parts,'rack');
  drum(g,'black',0,-.065,1.033,.252,.066,32,.238);
  drum(g,'steel',0,-.065,1.092,.233,.058,32);
  drum(g,'edge',0,-.065,1.13,.234,.018,32,.224);
  drum(g,'oxide',0,-.065,1.148,.204,.018,32);
  drum(g,'steel',0,-.065,1.182,.173,.054,24,.126);
  drum(g,'black',0,-.065,1.212,.127,.019,24);
  for (let i=-3; i<=3; i++) {
    const a = i*.49;
    drum(g,'edge',.187*Math.sin(a),-.065-.187*Math.cos(a),1.16,.009,.009,6);
  }
  // Registration marks on the jig's backing plate let the technician
  // align the helmet before tightening the two over-centre latches.
  fascia(g,'black',0,.149,1.557,.788,.085,1.039,.073);
  fascia(g,'steel',0,.102,1.557,.753,.037,1.004,.061).material = graphite;
  for (const s of sides) {
    block(g,'black',s*.303,.08,1.49,.047,.011,.656);
    for (let i=-5;i<=5;i++) {
      block(g,i?'edge':'ion',s*.303,.073,1.49+i*.055,i%5 ? .019 : .039,.005,.006);
    }
    block(g,'steel',s*.236,-.087,1.123,.047,.088,.082);
    block(g,'black',s*.228,-.11,1.168,.044,.116,.026);
    block(g,'oxide',s*.228,-.147,1.177,.027,.073,.012);
    for (let i=0;i<5;i++) block(g,'black',s*.149,.077,1.882+i*.021,.228,.018,.012);
    block(g,'edge',s*.147,.076,2.003,.183,.018,.009);

    // Each bottle has two steel bands anchored into the backplate.
    // Place them outboard of the dial and its needle at all angles.
    const x = s*.894, u = s*.58;
    drum(g,'steel',x,.059,1.412,.111,.824,20);
    drum(g,'edge',x,.059,1.866,.111,.084,20,.048);
    drum(g,'black',x,.059,1.939,.037,.067,12);
    drum(g,'oxide',x,.059,1.986,.066,.026,12);
    for (const z of [1.154,1.761]) {
      block(g,'black',x,.164,z,.198,.091,.091);
      drum(g,'black',x,.059,z,.12,.069,20);
      drum(g,'edge',x,.059,z,.121,.035,20);
      block(g,'steel',x,-.062,z,.063,.026,.078);
      block(g,'oxide',x,-.077,z,.039,.01,.021);
    }
    drum(g,'edge',s*.746,.059,1.937,.019,.317,10).rotation.y = Math.PI/2;
    drum(g,'edge',u,.059,1.907,.019,.096,10);
    fascia(g,'black',u,.095,1.546,.353,.217,.766,.039);
    fascia(g,'steel',u,-.013,1.548,.329,.034,.735,.032).material = graphite;
    gauge(g,u,s*.58);
    for (const t of sides) for (const h of [1.886,1.215]) {
      drum(g,'edge',u+t*.127,-.034,h,.008,.012,6).rotation.x = Math.PI/2;
    }
    block(g,'black',u,-.036,1.483,.218,.02,.044);
    for (let j=-2;j<=2;j++) block(g,j===2?'hot':'ion',u+j*.036,-.049,1.483,.024,.008,.008);
    for (const [paint,y,r,h] of [['steel',-.05,.08,.054],['edge',-.084,.062,.031],
      ['black',-.115,.048,.043],['oxide',-.134,.042,.021]]) {
      drum(g,paint,u,y,1.334,r,h,10).rotation.x = Math.PI/2;
    }
    const hose = new CatmullRomCurve3([
      [u,-.134,1.334],[u,-.212,1.319],[s*.538,-.26,1.173],
      [s*.422,-.212,1.058],[s*.352,-.098,1.069],[s*.299,-.065,1.08],
    ].map(p => new Vector3(...p)));
    g.add(new Mesh(new TubeGeometry(hose,23,.019,8),material(s>0?'oxide':'black')));
    drum(g,'edge',s*.26,-.065,1.08,.043,.076,10).rotation.y = Math.PI/2;
    drum(g,'black',s*.3,-.065,1.08,.031,.035,10).rotation.y = Math.PI/2;
    readout(g,s*1.208,1.562,.218,.416);
  }
  return 1.223-1.8;
}

// Independent steel pads let the pair of overhead rams pull against the
// magnetic soles. The two load traces sit outboard of the lifting bridge.
function bootCheck(g,parts) {
  fascia(g,'steel',0,-.033,1.877,1.264,.208,.174,.036);
  fascia(g,'black',0,-.144,1.877,1.164,.023,.113,.02);
  for (const s of sides) {
    magBoot(parts,s,false);
    const x = s*.2;
    block(g,'steel',x,-.065,1.039,.354,.537,.078);
    block(g,'edge',x,-.065,1.089,.331,.503,.022);
    block(g,'black',s*.534,-.033,1.403,.128,.182,.806);
    block(g,'edge',s*.534,-.131,1.399,.049,.026,.731);
    for (const z of [1.052,1.735]) fascia(g,'steel',s*.534,-.043,z,.162,.241,.099,.019);
    for (let i=0;i<6;i++) {
      block(g,'oxide',s*(.103+i*.056),-.16,1.877,.032,.018,.082).rotation.y = -s*.49;
    }
    drum(g,'edge',s*.534,-.165,1.877,.033,.032,6).rotation.x = Math.PI/2;
    drum(g,'black',x,-.016,1.701,.082,.292,12);
    drum(g,'edge',x,-.016,1.467,.049,.217,12);
    for (const z of [1.56,1.755]) drum(g,'steel',x,-.016,z,.091,.046,12);
    drum(g,'oxide',x,-.016,1.354,.076,.059,12);
    readout(g,s*.963,1.699,.478,.595);
  }
  return 1.1;
}

// The two stations face the prep lanes (−Y). Stow service tools below
// each end of the test bed, leaving the central heel bar clear.
export function testBench(starboard) {
  const g = new Group();
  block(g,'slate',0,.293,1.143,2.794,.125,2.286);
  block(g,'steel',0,.217,1.554,2.674,.061,1.177);
  block(g,'black',0,.039,2.191,2.803,.605,.146);
  block(g,starboard?'oxide':'plate',0,-.274,2.191,2.803,.041,.146);
  // The fascia carries the test name in Walk.
  block(g,'black',0,-.292,2.191,2.617,.008,.136);
  loft(g,'edge',[[.894,0,0,1.417,.374,.067],[.961,0,0,1.417,.374,.067],
    [.976,0,0,1.402,.359,.061]]);
  block(g,'black',0,-.065,.988,2.684,.559,.024);
  drum(g,'edge',0,-.192,.194,.043,1.283,10).rotation.y = Math.PI/2;
  for (const s of sides) {
    const x = s*.97;
    block(g,'slate',x,0,.447,.777,.631,.894);
    block(g,'steel',s*.585,-.192,.193,.107,.179,.189);
    for (const z of [.25,.619]) {
      fascia(g,'black',x,-.322,z,.731,.043,.354,.035);
      fascia(g,'steel',x,-.345,z,.704,.039,.325,.029);
      fascia(g,'black',x,-.366,z+.056,.389,.021,.092,.013);
      block(g,'edge',x,-.389,z+.064,.31,.028,.03);
      for (const t of sides) block(g,'edge',x+t*.15,-.371,z+.064,.027,.039,.033);
      block(g,starboard?'hot':'ion',x+s*.286,-.365,z+.056,.053,.012,.013);
    }
    for (let i=0;i<3;i++) {
      const u = s*(.222+i*.438);
      block(g,'steel',u,-.173,2.098,.432,.129,.055);
      block(g,'lamp',u,-.176,2.069,.387,.063,.009);
      block(g,'black',u,-.229,2.069,.431,.015,.028);
    }
    block(g,'black',s*1.352,.085,1.559,.068,.211,1.114);
  }
  const parts = new Group(), tools = new Group();
  const dz = starboard ? sealCheck(tools,parts) : bootCheck(tools,parts);
  // Every tool lies inside the counter footprint. Keep the individual
  // gauge needles, rams and keys out of the collision list in Walk.
  for (const piece of [...tools.children]) {
    piece.userData.walkSurface = true;
    g.add(piece);
  }
  // Bake the boot subassemblies before installation to preserve their
  // millimetre-to-metre transforms and keep every deck child a single mesh.
  batch(parts);
  for (const piece of [...parts.children]) {
    piece.position.set(0,-.065,dz);
    g.add(piece);
  }
  return g;
}
