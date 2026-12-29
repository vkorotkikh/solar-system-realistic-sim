import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { block, drum, loft } from '../battlecruiser-precursor/forms.mjs';

const deck = 86;
const sides = [-1, 1];
const up = new Vector3(0, 0, 1);
const upholstery = new MeshStandardMaterial({
  name: 'CIC upholstery', color: 0x344456, metalness: .04, roughness: .91,
});
const harness = new MeshStandardMaterial({
  name: 'Gold webbing', color: 0xff9923, roughness: .84, emissive: 0xc65705, emissiveIntensity: .48,
});
const piping = new MeshStandardMaterial({
  name: 'Harness edging', color: 0xffdd80, roughness: .67, emissive: 0xf9a229, emissiveIntensity: .38,
});
const monitor = new MeshStandardMaterial({
  name: 'Power monitoring glass', color: 0x051621, roughness: .23, emissive: 0x0a2b36,
});
export const engineeringSeats = [
  ...sides.flatMap(side => [8.09, 10.03].map(y => ({x: side * 4.42, y, yaw: -side * Math.PI/2}))),
  ...sides.map(side => ({x: side * 3.85, y: 4.31, yaw: Math.PI})),
];

// A watchkeeper faces local +Y. The vertical live overlay faces -Y
// before yaw and sits 4 mm in front of the physical display glass.
const screen = { forward: 1.38, height: .782, width: 1.46, elevation: 1.575 };
export const engineeringScreens = engineeringSeats.map(({ x, y, yaw }) => ({
  x: x - Math.sin(yaw) * screen.forward,
  y: y + Math.cos(yaw) * screen.forward,
  z: deck + screen.elevation, yaw, width: screen.width, height: screen.height,
}));

// Follow a belt through each guide. A separate narrow stripe picks out
// the webbing edge under the low red watch lights.
function belt(g, path, across, width) {
  const centers = path.map(point => new Vector3(...point));
  const axes = centers.map((point, i) => {
    const along = (centers[i+1] ?? point).clone().sub(centers[i-1] ?? point).normalize();
    const normal = new Vector3().crossVectors(across, along).normalize();
    return {normal, right: new Vector3().crossVectors(along, normal)};
  });
  function strip(material, left, right, offset) {
    const vertices = [], indices = [];
    centers.forEach((point,i) => {
      for (const t of [left, right]) {
        const p = point.clone().addScaledVector(axes[i].right, t*width).addScaledVector(axes[i].normal,offset);
        vertices.push(p.x,p.y,p.z);
      }
      const j = i*2;
      if (i) indices.push(j-2,j-1,j,j-1,j+1,j);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    g.add(new Mesh(geometry,material));
  }
  strip(harness,-.5,.5,0);
  for (const side of sides) strip(piping,side*.376-.033,side*.376+.033,.0014);
}

function restraints(g) {
  const left = new Vector3(-1,0,0);
  for (const s of sides) {
    belt(g, [
      [s*.038,.099,.771], [s*.116,.026,.923], [s*.163,-.041,1.108],
      [s*.202,-.107,1.267], [s*.228,-.165,1.402], [s*.232,-.266,1.444],
      [s*.232,-.449,1.459], [s*.233,-.557,1.433], [s*.233,-.593,1.39],
      [s*.233,-.589,1.292],
    ], left, .088);
    // Metal slides with a short exposed run between the two bars.
    const u = s*.192;
    for (const t of [-1, 1]) {
      block(g,'edge',u+t*.05,-.079,1.215,.013,.025,.084).rotation.x = .38;
      block(g,'edge',u,-.077-t*.013,1.215+t*.033,.104,.026,.014).rotation.x = .38;
    }
    belt(g, [
      [s*.048,.099,.739], [s*.18,.092,.741], [s*.269,.085,.759],
      [s*.345,.079,.759], [s*.399,.069,.709], [s*.404,.066,.577],
    ], new Vector3(0,0,s), .082);
    // Rear inertia reels retain the loaded webbing behind the shoulder slots.
    block(g,'black',s*.233,-.549,1.281,.157,.135,.098).rotation.x = .19;
    block(g,'edge',s*.233,-.612,1.302,.121,.023,.025);
  }
  belt(g, [[0,.113,.74],[0,.184,.676],[0,.34,.652],[0,.393,.609],[0,.403,.537],[0,.371,.494]],
    new Vector3(1,0,0), .072);
  for (const [finish, radius, y] of [['black',.104,.098],['edge',.087,.122],['oxide',.064,.143]]) {
    drum(g,finish,0,y,.757,radius,.027,16).rotation.x = -Math.PI/2;
  }
  block(g,'cream',0,.16,.757,.072,.012,.018);
}

export function seat(g, armControls = true) {
  // Deck runners, energy absorbers, travel stops and two split heel cups.
  loft(g,'steel',[[.002,0,.079,.483,.647,.083],[.047,0,.079,.458,.626,.08]]);
  drum(g,'black',0,0,.154,.29,.215,16,.22);
  drum(g,'edge',0,0,.287,.155,.184,16);
  for (const s of sides) {
    block(g,'black',s*.341,.085,.063,.084,1.175,.038);
    block(g,'edge',s*.341,.085,.084,.028,1.149,.018);
    for (const y of [-.217,.174]) {
      drum(g,'steel',s*.307,y,.168,.067,.19,10);
      drum(g,'edge',s*.307,y,.312,.042,.116,10);
    }
    block(g,'black',s*.198,.604,.116,.086,.16,.154);
    block(g,'steel',s*.198,.646,.205,.239,.326,.055).rotation.x = .44;
    block(g,'oxide',s*.198,.491,.161,.239,.049,.091).rotation.x = .44;
    for (const d of [-.075,0,.075]) {
      block(g,'edge',s*.198,.622+d,.235+d*.47,.189,.032,.015).rotation.x = .44;
    }
  }

  // The seat pan and segmented back follow a reclined torso. The shoulder
  // shell narrows around the head so the strap guides remain exposed.
  loft(g,'black',[
    [.352,0,-.028,.35,.356,.076],[.44,0,-.013,.432,.407,.103],[.536,0,-.039,.426,.388,.105],
  ]);
  loft(g,'black',[
    [.462,0,-.271,.422,.16,.08],[1.03,0,-.378,.381,.132,.083],
    [1.326,0,-.425,.436,.124,.07],[1.454,0,-.462,.351,.113,.059],
    [1.524,0,-.49,.254,.1,.056],[1.795,0,-.532,.236,.093,.047],
    [1.849,0,-.545,.184,.078,.037],
  ]);
  loft(g,'slate',[
    [.53,0,.055,.303,.327,.054],[.603,0,.056,.31,.327,.051],[.636,0,.065,.276,.29,.074],
  ]).material = upholstery;
  for (const [z,v,w,h] of [[.618,-.128,.275,.246],[.885,-.215,.281,.222],[1.126,-.281,.303,.224]]) {
    loft(g,'slate',[
      [z,0,v,w-.025,.102,.043],[z+.031,0,v-.007,w,.124,.048],
      [z+h-.035,0,v-.052,w,.118,.048],[z+h,0,v-.061,w-.012,.096,.04],
    ]).material = upholstery;
  }
  loft(g,'slate',[
    [1.421,0,-.367,.171,.11,.043],[1.516,0,-.374,.197,.124,.049],
    [1.726,0,-.411,.194,.116,.048],[1.775,0,-.416,.149,.095,.031],
  ]).material = upholstery;
  for (const s of sides) {
    loft(g,'steel',[
      [.505,s*.347,-.022,.074,.374,.037],[.679,s*.331,-.064,.068,.322,.034],
      [.743,s*.321,-.117,.049,.244,.027],
    ]);
    loft(g,'slate',[
      [.728,s*.32,-.106,.054,.152,.032],[1.2,s*.328,-.23,.061,.145,.03],
      [1.393,s*.35,-.295,.056,.098,.033],
    ]).material = upholstery;
    loft(g,'oxide',[
      [1.455,s*.214,-.354,.053,.115,.036],[1.561,s*.244,-.346,.059,.151,.032],
      [1.769,s*.241,-.395,.053,.129,.033],[1.797,s*.222,-.4,.041,.106,.027],
    ]);
    // Arm controls, rear damper rails and amber safety telltales remain
    // visible from the center aisle when looking over the operator's shoulder.
    block(g,'steel',s*.442,-.058,.655,.074,.292,.427).rotation.x = -.2;
    loft(g,'black',[
      [.815,s*.448,.018,.074,.298,.024],[.903,s*.448,.018,.087,.33,.039],
      [.938,s*.448,.018,.073,.307,.036],
    ]);
    block(g,'slate',s*.448,-.081,.941,.137,.41,.049).material = upholstery;
    if (armControls) {
      drum(g,'oxide',s*.448,.242,.957,.043,.044,10);
      block(g,'ion',s*.448,.162,.946,.079,.024,.012);
    }
    block(g,'steel',s*.281,-.492,.947,.073,.091,.874).rotation.x = .19;
    block(g,'edge',s*.281,-.542,.947,.028,.018,.726).rotation.x = .19;
    block(g,'hot',s*.162,-.626,1.645,.073,.019,.028);
    block(g,'steel',s*.231,-.302,1.41,.144,.125,.038).rotation.x = -.33;
    block(g,'steel',s*.168,-.564,.851,.051,.148,.066).rotation.x = .19;
  }
  block(g,'steel',0,-.537,1.017,.461,.077,.571).rotation.x = .19;
  for (let i=0; i<5; i++) block(g,'black',0,-.572-.009*i,.952+.046*i,.283,.027,.023).rotation.x = .19;
  block(g,'edge',0,-.638,.862,.367,.042,.037);
  block(g,'black',0,-.638,.862,.223,.05,.048);
  block(g,'oxide',0,-.622,1.645,.207,.04,.085);
  for (const x of [-.056,0,.056]) block(g,'black',x,-.644,1.645,.027,.01,.087).rotation.y = -.5;
  restraints(g);
}

// A cable chase rises behind each monitor. The folded sides of the hood
// screen adjacent stations without blocking access from the centre aisle.
function monitorBay(g) {
  loft(g,'slate',[
    [2.071,0,1.526,.78,.143,.055],[2.274,0,1.45,.831,.228,.049],
    [2.371,0,1.475,.831,.206,.041],
  ]);
  block(g,'black',0,1.172,2.298,1.693,.154,.119);
  block(g,'steel',0,1.178,2.368,1.711,.213,.037);
  for (const s of sides) {
    const x = s*.82;
    loft(g,'steel',[
      [.895,x,1.392,.047,.196,.021],[1.126,x,1.398,.047,.232,.021],
      [1.354,x,1.421,.047,.214,.021],[1.936,x,1.421,.047,.214,.021],
      [2.256,x,1.413,.047,.24,.021],
    ]);
    block(g,'black',x,1.206,1.627,.105,.056,.561);
    block(g,'oxide',x,1.172,1.773,.079,.018,.192);
    drum(g,'steel',x,1.125,1.518,.021,.273,8);
    for (const h of [1.386,1.65]) block(g,'edge',x,1.151,h,.06,.078,.05);
    // Separate conduit and cold plate for each half of the electronics bay.
    block(g,'plate',s*.47,1.529,2.504,.504,.164,.348);
    block(g,'black',s*.47,1.438,2.518,.42,.031,.212);
    for (let i=0;i<5;i++) block(g,'steel',s*(.312+i*.079),1.41,2.518,.04,.047,.195);
    for (const x of [.374,.566]) {
      drum(g,x<.5?'edge':'black',s*x,1.542,2.858,.049,.393,10);
      block(g,'slate',s*x,1.542,2.713,.132,.141,.071);
    }
    block(g,'steel',s*.47,1.563,3.343,.376,.222,.687);
    block(g,'oxide',s*.47,1.563,3.146,.391,.237,.071);
    block(g,'black',s*.47,1.563,3.683,.438,.278,.151);
    for (let i=0;i<3;i++) {
      block(g,'slate',s*(.171+i*.234),1.077,2.297,.213,.044,.086);
      block(g,i===0?'ion':'edge',s*(.171+i*.234),1.05,2.297,.126,.017,.017);
    }
  }
}

// Keep the aisle clear by cantilevering the instrument tray from the
// side cheeks. The two pedals and their runners slide below the tray.
function terminal(g) {
  const { forward, elevation, width, height } = screen;
  loft(g,'steel',[
    [.003,0,1.254,.819,.442,.086],[.071,0,1.254,.791,.418,.079],
  ]);
  loft(g,'slate',[
    [.071,0,1.55,.748,.146,.046],[.816,0,1.538,.752,.151,.042],
    [1.238,0,1.561,.766,.144,.039],
  ]);
  for (const s of sides) {
    loft(g,'plate',[
      [.071,s*.681,1.219,.113,.385,.047],[.547,s*.681,1.233,.084,.36,.056],
      [.814,s*.681,1.065,.112,.494,.036],[.906,s*.681,1.054,.117,.491,.057],
    ]);
    block(g,'oxide',s*.681,.728,.687,.151,.046,.334).rotation.x = .84;
    block(g,'black',s*.681,.847,.325,.132,.045,.295);
    for (let i=0; i<5; i++) block(g,'edge',s*.681,.821,.238+.041*i,.1,.021,.011);
    block(g,'steel',s*.481,1.327,.577,.078,.214,.479);
    drum(g,'edge',s*.481,1.205,.577,.06,.051,10).rotation.x = Math.PI/2;
  }

  // Sloped input deck with a central keypad, surrounded by guarded
  // switches, two indexed knobs and a luminous command strip.
  loft(g,'black',[
    [.804,0,.999,.712,.398,.066],[.858,0,.987,.824,.462,.076],
    [.941,0,1.009,.828,.448,.072],
  ]);
  block(g,'oxide',0,.531,.886,1.471,.024,.047);
  const slope = .19;
  const tray = (finish, u, v, h, w, d, t) => block(g,finish,u,
    .964+v*Math.cos(slope)-h*Math.sin(slope),1.013+v*Math.sin(slope)+h*Math.cos(slope),
    w,d,t).rotateX(slope);
  tray('plate',0,0,0,1.581,.789,.122);
  tray('black',0,-.13,.064,.82,.367,.024);
  for (let row=0; row<4; row++) {
    for (let column=0; column<9; column++) {
      const w = row===0 && column===4 ? .225 : .063;
      if (row===0 && (column===3 || column===5)) continue;
      const finish = column===8 ? 'oxide' : row===3 ? 'edge' : 'plate';
      tray(finish,(column-4)*.084,-.252+.077*row,.087,w,.056,.024);
    }
  }
  tray('black',0,.186,.065,.804,.192,.031);
  for (const s of sides) {
    tray('ion',s*.182,.204,.083,.305,.014,.012);
    tray('edge',s*.21,.153,.082,.238,.027,.009);
    tray('steel',s*.58,-.079,.066,.223,.482,.021);
    for (let i=0; i<3; i++) {
      const u = s*(.516+i*.064);
      tray('black',u,-.198,.083,.044,.181,.024);
      tray(i===2 ? 'oxide' : 'edge',u,-.226+.045*i,.106,.052,.039,.026);
    }
    const dial = tray('black',s*.58,.027,.084,.15,.15,.023);
    const knob = drum(g,'edge',0,0,0,.056,.047,12);
    knob.rotation.x = slope;
    knob.position.copy(dial.position);
    knob.translateZ(.026);
    tray('black',s*.58,.051,.134,.014,.043,.011);
    tray('hot',s*.58,.213,.075,.118,.022,.019);
    tray('steel',s*.756,-.021,.089,.033,.565,.078);
    tray('edge',s*.756,-.021,.129,.037,.445,.017);
  }

  // A recessed glass face and gasket register against engineeringScreens.
  // The fallback readout is visible in the yard, beneath live flight graphics.
  loft(g,'steel',[
    [1.048,0,1.54,.751,.145,.065],[1.162,0,1.547,.828,.133,.066],
    [2.016,0,1.547,.828,.133,.058],[2.118,0,1.546,.751,.142,.053],
  ]);
  const glass = forward+.004;
  block(g,'black',0,glass+.031,elevation,width+.074,.052,height+.077);
  block(g,'black',0,glass+.007,elevation,width+.012,.014,height+.015).material = monitor;
  for (const s of sides) {
    block(g,'black',s*.783,1.372,elevation,.064,.102,.858);
    block(g,'edge',s*.784,1.315,elevation,.018,.022,.521);
    block(g,'oxide',s*.783,1.316,elevation+.355,.038,.016,.065);
    block(g,'black',0,1.37,elevation+s*.418,1.501,.109,.043);
    block(g,'steel',s*.65,1.236,2.068,.067,.345,.056);
    block(g,'black',s*.657,1.372,2.048,.155,.099,.047);
    block(g,'hot',s*.657,1.316,2.048,.103,.02,.021);
  }
  block(g,'black',0,1.26,2.096,1.579,.393,.055);
  block(g,'lamp',0,1.117,2.064,.926,.049,.023);
  for (let i=0; i<6; i++) {
    const w = [.364,.518,.238,.483,.553,.32][i];
    block(g,'edge',-.642+w/2,glass-.001,elevation+.143-.069*i,w,.002,.021);
    block(g,i===2 ? 'oxide' : 'plate',.158+.082*i,glass-.001,elevation-.195+w/3,.047,.002,w*.667);
  }
  block(g,'ion',-.387,glass-.001,elevation+.273,.502,.002,.018);
  monitorBay(g);
}

export function engineeringStations(g) {
  const station = new Group();
  seat(station);
  terminal(station);
  for (const { x, y, yaw } of engineeringSeats) {
    const position = new Vector3(x, y, deck);
    for (const part of station.children) {
      const copy = part.clone();
      copy.rotateOnWorldAxis(up, yaw);
      copy.position.applyAxisAngle(up, yaw);
      copy.position.add(position);
      g.add(copy);
    }
  }
}
