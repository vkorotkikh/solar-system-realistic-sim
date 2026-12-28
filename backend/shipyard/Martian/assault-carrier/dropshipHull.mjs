import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, Path, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { shell, stencil } from './panels.mjs';
import { addSkiffPDC } from './skiffPDC.mjs';
import layout from './layout.json' with { type: 'json' };

const length = layout.dropshipLengthM;
export const landingRamp = { y:-2.58, z:length-3.05, run:2.9, drop:2.23, tread:.024 };
// Local nozzle X, longitudinal station and skid X, mirrored across the keel.
export const landingStations = [[5.96,4.4,3.58],[5.64,14.6,3.45]];
const sides = [-1,1];
export const rampLatch = { y:.03, z:length-1.43 };

// Draw a profile in the same Z/Y coordinates as the production side section.
// Extruding separate sill, roof and side plates keeps both cabins hollow.
function profile(g, finish, x, width, points) {
  const outline = new Shape(points.map(([z,y]) => new Vector2(z,y)));
  const geometry = new ExtrudeGeometry(outline,{depth:width,bevelEnabled:false});
  const part = new Mesh(geometry.rotateY(-Math.PI/2),material(finish));
  part.position.x = x + width/2;
  g.add(part);
}

function vertical(g, finish, x, y, z, radius, height, top = radius) {
  return drum(g,finish,x,y,z,radius,height,16,top).rotateX(-Math.PI/2);
}

// The ramp docks inboard. A solid, chamfered engine bulkhead with a
// recessed red position light faces out between the departure nozzles.
function stern(g) {
  loft(g,'slate',[
    [.14,0,.38,2.59,1.12,.39],[1.75,0,-.73,3.04,2.23,.46],
    [2.32,0,-.16,3.03,2.87,.42],[2.8,0,-.235,2.98,2.895,.39],
  ]);
  loft(g,'steel',[
    [.09,0,.4,2.3,1.025,.34],[.19,0,.4,2.44,1.085,.36],
  ]);
  loft(g,'black',[
    [.047,0,0,.72,.29,.115],[.215,0,0,.93,.406,.16],
  ]);
  const light = block(g,'hot',0,0,.03,1.08,.226,.06);
  light.name = 'Stern signal';
  light.material = light.material.clone();
  light.material.name = 'Chariot red';
  light.material.color.setHex(0xbe0d08);
  light.material.emissive.setHex(0xff0b04);
  for (const s of sides) {
    // Flank radiator fins and a recessed service cover on the aft bevel.
    block(g,'black',s*1.54,.42,.088,1.06,1.34,.067);
    for (let i=0;i<7;i++) block(g,'steel',s*1.54,-.07+i*.154,.052,.88,.078,.045);
    // The exhaust apertures are outboard of these maintenance latches.
    block(g,'plate',s*2.76,.31,.147,.86,.98,.082);
    for (const t of sides) block(g,'black',s*2.76,.31+t*.31,.093,.66,.065,.039);
  }
}

function cabin(g) {
  stern(g);
  block(g,'steel',0,-1.415,3.2,5.84,3.33,.8);
  block(g,'steel',0,-2.83,(3.6+landingRamp.z)/2,5.8,.5,landingRamp.z-3.6);
  // The cabin module adds a short interdeck slab with the ladder aperture
  // between Z 3.6 and 8.72. The rest of the roof steps down above the ramp.
  profile(g,'slate',0,5.8,[
    [8.72,.03],[8.72,2.71],[12.37,2.71],[12.94,2.08],[15.87,1.89],[18.82,1.51],
    [20.46,1.51],[21.08,.84],[21.08,.03],
  ]);
  for (const s of sides) {
    block(g,'plate',s*2.54,1.45,5.76,.78,2.4,5.92);
    const hinge = [landingRamp.z,landingRamp.y];
    const latch = [rampLatch.z,rampLatch.y];
    profile(g,'plate',s*2.59,.68,[
      [3.6,-2.58],[3.6,.25],[8.72,.25],[8.72,.03],latch,hinge,
    ]);
    profile(g,'slate',s*2.46,.42,[
      hinge,latch,[21.08,.03],[21.08,-.26],[19.42,-2.72],[landingRamp.z,-2.72],
    ]);
    profile(g,'oxide',s*2.258,.038,[
      [19.27,-2.36],[20.64,-.18],[20.81,-.18],[19.44,-2.36],
    ]);
    block(g,'black',s*3.53,.12,21.85,1.29,1.18,.065);
    block(g,'steel',s*3.53,.12,21.91,1.15,.78,.042);
    for (const d of sides) {
      drum(g,'black',s*3.53+d*.236,.18,21.98,.22,.035,12);
      drum(g,d===-s?'lamp':'hot',s*3.53+d*.236,.18,length-.011,.149,.022,12);
    }
    for (let i=0; i<4; i++) block(g,'steel',s*3.53,-.37-i*.08,21.92,1.08,.036,.045);
  }
  loft(g,'plate',[
    [17,0,.89,2.89,.65,.24],[20.37,0,.89,2.89,.65,.24],
    [21.11,0,.51,2.86,.47,.19],
  ]);
  block(g,'black',0,.48,21.125,4.31,.37,.043);
  for (let i=-5; i<=5; i++) block(g,'steel',i*.37,.48,21.15,.25,.24,.03);
  block(g,'slate',0,1.54,19.88,4.91,.11,1.21);
  for (const s of sides) {
    block(g,'plate',s*1.21,1.601,19.88,2.31,.075,1.17);
    block(g,'steel',s*1.21,1.65,19.95,2.31,.034,.16);
    for (let i=0;i<4;i++) block(g,'steel',s*1.66,1.652,19.47+i*.12,.85,.037,.10);
  }
}

// In landing configuration the outer ramp leaf slides past the hinge leaf.
// In flight it retracts and the whole assembly seals the sloping end face.
function ramp(g, open) {
  const panel = new Group();
  g.add(panel);
  const { y, z, tread } = landingRamp;
  const reach = open ? landingRamp.run : rampLatch.z - z;
  const drop = open ? landingRamp.drop : y - rampLatch.y;
  panel.position.set(0,y,z);
  panel.rotation.x = Math.atan2(drop,reach);
  const run = Math.hypot(drop,reach);
  block(panel,'steel',0,-.08,run/2,4.5,.16,run);
  block(panel,'black',0,-.171,run/2,4.11,.05,run-.45);
  for (const s of sides) {
    block(panel,'slate',s, -.217,run/2,1.95,.071,run-.57);
    block(panel,'oxide',s,-.259,run-.65,1.95,.033,.24);
    block(panel,'plate',s*2.14,.04,run/2,.18,.18,run);
    for (let i=0;i<5;i++) block(panel,'lamp',s*2.14,.139,.31+i*(run-.62)/4,.064,.02,.13);
    drum(g,'steel',s*1.9,-2.68,z-.02,.23,.65,12).rotateY(Math.PI/2);
  }
  for (let i=0;i<14;i++) block(panel,'slate',0,tread/2,.15+i*(run-.3)/13,4.05,tread,.093);
}

function thruster(g, side) {
  const x = layout.dropshipJetOffsetM*side;
  // Recess the throat in the aft plate. Only the rim stands proud.
  drum(g,'steel',x,0,.155,.715,.103,20,.749,true);
  drum(g,'black',x,0,.338,.689,.45,20,.318,true);
  drum(g,'edge',x,0,.131,.659,.027,20,.69,true);
  drum(g,'black',x,0,.59,.321,.08,20);
  for (const r of [.36,.44,.53]) drum(g,'steel',x,0,.94-r,r,.052,20,r,true);
  for (let i=0;i<8;i++) {
    const a = i*Math.PI/4;
    block(g,'steel',x+.596*Math.cos(a),.596*Math.sin(a),.182,.124,.031,.074,a);
  }
}

// The same uninterrupted chine runs from the clipped aft corners to
// the forward lamp recesses. Its upper face is one sloped armor plate.
function skirt(g, side) {
  const beam = layout.dropshipWidthM/2 - .02; // Reserve 20 mm for the outboard trim.
  // The inboard hatch surround and the outer skirt end at different
  // stations. The four diagonal corners remain straight in plan view.
  const ring = (z,edge,high,low) => [
    [2.32,low+.13],[2.48,low],[edge-1.15,low],[edge,low+Math.min(1.13,(high-low)*.35)],
    [edge,high-.5],[edge-.427,high],[2.67,high],[2.32,high-.26],
  ].map(([x,y]) => [side*x,y,z]);
  const rings = [
    ring(.21,beam-2.89,1.53,-1.08),ring(1.74,beam-1.41,1.55,-2.81),
    ring(3.21,beam,1.55,-3.08),ring(8.22,beam,1.55,-3.3),
    ring(8.43,beam-.47,1.51,-3.3),ring(13.66,beam-.47,1.51,-3.3),
    ring(13.87,beam,1.55,-3.3),ring(18.83,beam,1.55,-3.17),
    ring(20.96,beam-2.09,1.55,-2.74),ring(21.86,beam-2.97,.87,-.96),
  ];
  shell(g,rings,['slate','steel','plate','steel','slate','slate','slate','steel'],.085,side<0);
  for (const end of [rings[0],rings.at(-1)]) {
    const face = new Shape(end.map(([x,y]) => new Vector2(x,y)));
    if (end===rings[0]) {
      face.holes.push(new Path().absarc(side*layout.dropshipJetOffsetM,0,.705,0,Math.PI*2,true));
    }
    const cap = new Mesh(new ExtrudeGeometry(face,{depth:.089,bevelEnabled:false}),material('steel'));
    cap.position.z = end[0][2]-.0445;
    g.add(cap);
  }

  // Recess the service doors between the two full-width shoulders.
  const rim = inset => side*(beam-.47+inset);
  block(g,'black',rim(.013),-.657,11.044,.033,2.51,5.17);
  for (const z of [9.75,12.34]) {
    block(g,'plate',rim(.034),-.657,z,.03,2.39,2.505);
    block(g,'slate',rim(.05),.227,z,.032,.158,2.13);
    block(g,'steel',rim(.07),.227,z,.02,.083,1.98);
    for (const t of sides) {
      block(g,'black',rim(.073),.227,z+t*.79,.026,.147,.064);
      block(g,'slate',rim(.056),-1.53,z+t*.977,.02,.077,.22);
    }
  }
  block(g,'black',side*4.5,.01,21.922,.69,1.32,.048);
  block(g,'steel',side*4.5,.01,21.954,.592,1.22,.036);
  for (const t of sides) block(g,'slate',side*4.5,.01+t*.516,21.98,.53,.039,.031);

  // Recessed hardpoints sit just inside each corner break. Two thin
  // recognition bands line up with the ports on the lower side armor.
  for (const z of [3.58,18.45]) {
    block(g,'black',side*7.937,.42,z,.086,.42,.45);
    block(g,'steel',side*7.97,.42,z,.04,.34,.37);
    for (const dy of [-.073,.073]) {
      drum(g,'black',side*7.992,.42+dy,z,.063,.016,8).rotateY(Math.PI/2);
    }
    block(g,'black',side*7.22,1.562,z,.4,.023,.46);
    block(g,'steel',side*7.22,1.576,z,.32,.013,.37);
  }
  for (const z of [4.32,17.72]) {
    block(g,'oxide',side*6.515,1.562,z,2.02,.021,.116);
    block(g,'oxide',side*7.774,1.308,z,.656,.018,.116,-side*.863);
    block(g,'oxide',side*7.989,.047,z,.022,2.08,.116);
  }
  stencil(g,'MCRN',.41,side*7.97,.432,6.178,side);
  for (const z of [14.68,15.04,15.4]) {
    block(g,'black',side*7.983,-.186,z,.026,1.55,.177);
    block(g,'steel',side*7.996,-.186,z,.008,1.348,.092);
  }
  // Thin maintenance seams leave the large armor plates uninterrupted.
  for (const z of [3.27,8.15,13.94,18.76]) block(g,'black',side*5.25,1.552,z,4.42,.01,.022);
  for (const z of [8.54,13.55]) block(g,'steel',side*6.05,1.51,z,2.03,.024,.05);
  for (const z of [8.84,10.34,11.75,13.28]) {
    block(g,'steel',side*7.18,1.49,z,.17,.089,.35);
    block(g,'black',side*7.19,1.54,z,.07,.021,.119);
  }
  for (const z of [1.79,20.33]) {
    const theta=side*(z<10?1:-1)*Math.PI/4;
    block(g,'steel',side*5.948,1.555,z,1.19,.02,.071).rotation.y=-theta;
  }
}

function gear(g,side,open) {
  // Each foot is stowed inboard of its jet without blanking the aperture.
  for (const [axis,station,skid] of landingStations) {
    const x = side*axis, leg = side*skid;
    vertical(g,'slate',x,-3.12,station,.704,.73,.84);
    vertical(g,'steel',x,-3.466,station,.631,.22,.694);
    vertical(g,'oxide',x,-3.527,station,.561,.103);
    vertical(g,'black',x,-3.56,station,.509,.09);
    vertical(g,open?'lamp':'slate',x,-3.594,station,.45,.032);
    block(g,'black',leg,-3.21,station,.94,.39,2.21);
    block(g,'steel',leg,-3.407,station,.72,.24,1.89);
    if (open) {
      vertical(g,'slate',leg,-3.83,station,.37,.64,.46);
      vertical(g,'edge',leg,-4.34,station,.253,.62);
      vertical(g,'oxide',leg,-4.51,station,.32,.17);
      for (const s of sides) {
        block(g,'steel',leg,-4.06,station+s*.48,.25,1.37,.19).rotation.x=s*.51;
      }
    }
    const foot = open ? -4.78 : -3.62;
    block(g,'steel',leg,foot+.07,station,1.1,.24,1.63);
    block(g,'black',leg,foot-.095,station,1.12,.13,1.7);
    for (const end of sides) block(g,'oxide',leg,foot+.02,station+end*.825,1.07,.18,.085);
  }
}

function belly(g) {
  // Segmented wear plates protect the pressure floor at touchdown.
  block(g,'black',0,-3.11,10.92,3.82,.14,15.56);
  block(g,'slate',0,-3.197,17.54,3.65,.096,2.23);
  for (let i=0;i<4;i++) {
    const z=4.86+i*3.22;
    block(g,'slate',0,-3.197,z,3.65,.096,3.12);
    for (const s of sides) {
      block(g,'steel',s*.94,-3.25,z,1.63,.094,2.94);
      block(g,'oxide',s*1.69,-3.31,z,.067,.035,2.94);
      block(g,'black',s*1.21,-3.306,z-.91,.47,.024,.69);
      for (let j=0;j<3;j++) block(g,'plate',s*1.21,-3.334,z-.70-j*.2,.39,.049,.1);
    }
  }
}

// The flight deck behind the tower also forms the narrow upper spine.
// Its roof hatches and stowed equipment sit below the PDC's line of sight.
function spine(g) {
  // Loft across horizontal slices. The aft bevel stops at the edge of
  // the vents. The underside above the pilot pair stays level at 2.65 m.
  const section = (y, aft, fore, radius, cut) => [y,0,-(aft+fore)/2,radius,(fore-aft)/2,cut];
  loft(g,'slate',[
    section(1.45,1.75,2.8,3.15,.31),section(2.65,2.01,2.8,3.15,.31),
  ]).rotateX(-Math.PI/2);
  loft(g,'slate',[
    section(2.65,2.01,12.3,3.15,.31),section(3.99,2.31,12.3,2.14,.29),
  ]).rotateX(-Math.PI/2).name = 'Flight deck roof';
  for (const x of [-1.02,0,1.02]) {
    block(g,'black',x,1.495,.965,.874,.056,1.112);
    for (let i=0;i<6;i++) block(g,'steel',x,1.529,.555+i*.164,.733,.045,.094);
  }

  // The aft turntable and offset blister are visible from overhead.
  // Both are modeled as sensors, separate from the forward gun pair.
  const array = new Group();
  array.name = 'Aft optical array';
  array.position.set(0,3.99,3.67);
  g.add(array);
  vertical(array,'black',0,.053,0,.735,.123);
  vertical(array,'steel',0,.18,0,.589,.16);
  vertical(array,'oxide',0,.259,0,.549,.062);
  loft(array,'slate',[[-.664,.41,.524,1.24,.33,.143],[.724,.41,.524,1.24,.33,.143]]);
  block(array,'black',.34,.523,-.684,2.04,.44,.086);
  for (const x of [-.378,.002,.947]) {
    const r = x>.5 ? .192 : .136;
    drum(array,'steel',x,.521,-.804,r,.192,16);
    drum(array,'black',x,.521,-.912,r*.84,.038,16);
    drum(array,'ion',x,.521,-.937,r*.45,.019,16);
  }
  for (const s of sides) {
    block(array,'plate',.73,.874,s*.485,1.434,.07,.172);
    block(array,'steel',-.51,.864,s*.229,.503,.053,.41);
    block(array,'black',1.657,.514,s*.308,.042,.29,.498);
    for (let i=0;i<4;i++) block(array,'steel',1.68,.514,s*(.128+i*.119),.02,.253,.054);
  }
  loft(g,'steel',[[.97,3.9,1.668,.46,.14,.12],[2.33,3.9,1.668,.46,.14,.12]]);
  vertical(g,'black',3.9,1.829,1.65,.3,.082);
  vertical(g,'slate',3.9,1.906,1.65,.28,.089,.19);

  // A single removable cover and recessed catches between the two chines.
  block(g,'black',0,3.986,6.595,3.6,.049,2.59);
  block(g,'slate',0,4.006,6.595,3.42,.039,2.41);
  block(g,'steel',0,4.023,6.595,3.18,.027,2.16);
  for (const s of sides) {
    for (const z of [5.69,7.5]) {
      block(g,'black',s*1.445,4.032,z,.19,.032,.17);
      block(g,'steel',s*1.445,4.051,z,.106,.014,.087);
    }
    const cheek = new Group();
    cheek.position.set(s*2.645,3.32,7.16);
    cheek.rotation.z = s*Math.atan2(1.01,1.34);
    g.add(cheek);
    block(cheek,'black',0,0,0,.036,.971,8.72);
    for (const z of [-2.86,0,2.86]) block(cheek,'slate',s*.021,0,z,.03,.89,2.802);
  }

  // Five short capped cylinders sit together just aft of the vertical step.
  block(g,'black',0,4.014,11.5,1.44,.092,.94);
  for (const [x,z] of [[0,0],[-.4,-.2],[-.4,.2],[.4,-.2],[.4,.2]]) {
    vertical(g,'steel',x,4.228,11.5+z,.178,.365,.159);
    vertical(g,'black',x,4.405,11.5+z,.18,.079);
    vertical(g,'plate',x,4.459,11.5+z,.129,.044);
  }
}

// The command tower steps up from the flight deck. Both optic recesses
// follow the same 70 degree forward face all the way down to the bow.
export const towerAngle = 70 * Math.PI / 180;
const towerHeight = 4.83;

function sensorHouse(g) {
  const tower = new Group();
  tower.name = 'Forward sensor housing';
  g.add(tower);
  const towerFront = y => 18.14 + (towerHeight-y)/Math.tan(towerAngle);
  // Wind the flat rings counterclockwise from above. The four rectangular
  // edges of the well meet four long armor faces and four clipped corners.
  const ring = (y,w,c) => {
    const fore = towerFront(y), aft = 12.3;
    return [
      [-w+c,y,fore],[w-c,y,fore],[w,y,fore-c],[w,y,aft+c],
      [w-c,y,aft],[-w+c,y,aft],[-w,y,aft+c],[-w,y,fore-c],
    ];
  };
  const base = ring(1.55,3.42,.87), roof = ring(towerHeight,2.56,.73);
  const well = y => [[-1.86,y,17.95],[1.86,y,17.95],[1.86,y,13],[-1.86,y,13]];
  const rim = well(towerHeight), floor = well(2.14);
  const points = [];
  const quad = (a,b,c,d) => points.push(...a,...b,...c,...a,...c,...d);
  for (let i=0;i<8;i++) {
    const j = (i+1)%8;
    quad(base[i],base[j],roof[j],roof[i]);
    if (i>0 && i<7) points.push(...base[0],...base[j],...base[i]);
  }
  for (let i=0;i<4;i++) {
    const j = (i+1)%4;
    quad(roof[2*i],roof[2*i+1],rim[j],rim[i]);
    points.push(...roof[2*i+1],...roof[2*j],...rim[j]);
    quad(rim[i],rim[j],floor[j],floor[i]);
  }
  quad(...floor);
  const skin = new BufferGeometry();
  skin.setAttribute('position',new Float32BufferAttribute(points,3));
  skin.computeVertexNormals();
  const housing = new Mesh(skin,material('slate'));
  housing.name = 'Raked tower face';
  tower.add(housing);
  for (const s of sides) {
    // The instrument panels follow the inward taper. The adjacent tube
    // packs stand vertically on the deck.
    const panel = new Group();
    panel.position.set(s*2.99,3.19,15.8);
    panel.rotation.z = s*Math.atan2(.86,towerHeight-1.55);
    tower.add(panel);
    block(panel,'steel',0,0,0,.068,1.59,2.865);
    block(panel,'slate',s*.041,0,0,.033,1.48,2.778);
    for (const x of sides) for (const y of sides) {
      const h=y*.235, z=.7+x*.275;
      block(panel,'black',s*.063,h,z,.044,.392,.476);
      block(panel,'steel',s*.085,h,z,.017,.208,.315);
      block(panel,'black',s*.096,h,z,.011,.135,.253);
    }
    for (let i=0;i<5;i++) block(panel,'black',s*.063,-.32+i*.16,-.64,.03,.077,.85);

    const rack = new Group();
    rack.position.set(s*3.78,1.55,13.47);
    g.add(rack);
    block(rack,'slate',0,.091,0,.909,.19,2.145);
    for (const z of [-.685,0,.685]) {
      vertical(rack,'steel',0,.928,z,.314,1.545);
      vertical(rack,'black',0,1.688,z,.323,.137);
      vertical(rack,'plate',0,1.8,z,.244,.116,.164);
    }
    for (const h of [.423,1.409]) {
      block(rack,'slate',s*.303,h,0,.077,.154,2.1);
      for (const z of [-1.025,1.025]) block(rack,'slate',-s*.37,h,z,1.4,.154,.079);
    }
    const eye = new Group();
    eye.position.set(s*1.13,3.32,towerFront(3.32));
    eye.rotation.x = towerAngle - Math.PI/2;
    tower.add(eye);
    block(eye,'black',0,0,0,1.66,.71,.192);
    for (const d of sides) {
      const x = d*.338;
      drum(eye,'steel',x,0,.15,.266,.21,12,.21);
      drum(eye,'black',x,0,.27,.193,.04,12);
      drum(eye,d===s?'edge':'ion',x,0,.297,.087,.019,12);
    }
  }
}

// Three splayed braces carry each forward gun's bearing. The sight sits
// above the receiver, with a single long barrel inside the bow envelope.
function remoteGun(g,side) {
  const turret = new Group();
  turret.name = side<0 ? 'Port remote gun' : 'Starboard remote gun';
  turret.position.set(side*4.25,1.55,19.55);
  g.add(turret);
  vertical(turret,'black',0,.042,0,.9,.114,.835);
  for (let i=0;i<3;i++) {
    const brace = new Group();
    brace.rotation.y = i*2*Math.PI/3;
    turret.add(brace);
    block(brace,'steel',0,.355,.49,.158,.75,.159).rotation.x = -Math.atan2(.46,.56);
    block(brace,'slate',0,.123,.707,.237,.115,.215);
  }
  vertical(turret,'steel',0,.659,0,.439,.142,.388);
  vertical(turret,'black',0,.803,0,.311,.168);
  vertical(turret,'slate',0,1.024,0,.252,.342,.31);
  loft(turret,'slate',[
    [-.725,0,1.49,.312,.253,.103],[-.53,0,1.5,.442,.37,.128],
    [.52,0,1.5,.442,.37,.128],[.725,0,1.50,.285,.229,.098],
  ]);
  for (const s of sides) {
    block(turret,'steel',s*.357,1.154,-.088,.192,.657,.35);
    drum(turret,'steel',s*.448,1.5,-.088,.191,.119,12).rotateY(Math.PI/2);
    drum(turret,'black',s*.514,1.5,-.088,.133,.041,12).rotateY(Math.PI/2);
    block(turret,'black',s*.443,1.556,.265,.047,.214,.247);
  }
  loft(turret,'black',[
    [-.465,0,1.947,.221,.126,.071],[-.281,0,2.07,.278,.26,.072],
    [.307,0,2.07,.278,.26,.072],[.42,0,2.068,.228,.183,.051],
  ]);
  drum(turret,'steel',0,2.084,.45,.158,.12,12);
  drum(turret,'ion',0,2.084,.517,.089,.024,12);
  drum(turret,'black',0,1.5,.797,.138,.271,12);
  drum(turret,'steel',0,1.5,1.621,.052,1.403,12);
  drum(turret,'black',0,1.5,2.337,.081,.166,12);
}

function dorsal(g, open) {
  spine(g);
  sensorHouse(g);
  addSkiffPDC(g, open);
  for (const side of sides) remoteGun(g,side);
}

export function lander(open = false) {
  const craft = new Group();
  cabin(craft);
  ramp(craft,open);
  belly(craft);
  dorsal(craft,open);
  for (const side of sides) {
    thruster(craft,side);
    skirt(craft,side);
    gear(craft,side,open);
  }
  return craft;
}
