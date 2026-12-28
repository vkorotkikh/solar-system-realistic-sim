import { ExtrudeGeometry, Group, Mesh, Shape, Vector2 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { stencil } from './panels.mjs';
import layout from './layout.json' with { type: 'json' };

export const landingRamp = { y:-2.58, z:16.95, run:2.9, drop:2.23, tread:.024 };
// Local nozzle X, longitudinal station and skid X, mirrored across the keel.
export const landingStations = [[5.37,4.4,3.41],[4.5,14.6,2.57]];
const sides = [-1,1];
const length = layout.dropshipLengthM;
const rampLatch = { y:.03, z:18.57 };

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

function cabin(g) {
  // The docking collar and lower pressure bulkhead back the boarding ladder.
  drum(g,'steel',0,0,.46,1.9,.74,16);
  drum(g,'black',0,0,.09,1.52,.1,20);
  drum(g,'plate',0,0,.03,1.3,.06,12);
  loft(g,'slate',[
    [.55,0,0,2.39,2.17,.6],[1.48,0,0,3.22,3.09,.55],[2.8,0,0,3.23,3.13,.55],
  ]);
  block(g,'steel',0,-1.415,3.2,5.84,3.33,.8);
  block(g,'steel',0,-2.83,10.275,5.8,.5,13.35);
  block(g,'slate',0,2.89,5.76,5.8,.48,5.92);
  // The cabin module adds a short interdeck slab with the ladder aperture
  // between Z 3.6 and 8.72. The rest of the roof steps down above the ramp.
  profile(g,'slate',0,5.8,[
    [8.72,.03],[8.72,3.13],[9.1,3.35],[13.77,3.35],[15.24,1.51],
    [18.48,1.51],[19.57,.8],[19.57,.03],
  ]);
  for (const s of sides) {
    block(g,'plate',s*2.54,1.45,5.76,.78,2.4,5.92);
    const hinge = [landingRamp.z,landingRamp.y];
    const latch = [rampLatch.z,rampLatch.y];
    profile(g,'plate',s*2.59,.68,[
      [3.6,-2.58],[3.6,.25],[8.72,.25],[8.72,.03],latch,hinge,
    ]);
    profile(g,'slate',s*2.46,.42,[
      hinge,latch,[19.73,.03],[19.73,-.66],[17.76,-2.72],[16.95,-2.72],
    ]);
    profile(g,'oxide',s*2.258,.038,[
      [17.27,-2.36],[18.64,-.18],[18.81,-.18],[17.44,-2.36],
    ]);
    // Tiled cheek armor and two hardpoints framing the mouth of the airlock.
    loft(g,'steel',[
      [10,s*3.32,-.38,1.04,3.24,.53],[14.61,s*3.32,-.38,1,3.24,.56],
      [16.54,s*3.31,-.78,.96,2.68,.49],[18.57,s*3.16,-.3,.91,1.72,.36],
      [19.74,s*3.03,.21,.77,.97,.29],
    ]);
    loft(g,'slate',[
      [15.92,s*3.63,-1.13,1.29,2.23,.48],[17.66,s*3.48,-.99,1.18,2.23,.47],
      [19.91,s*3.31,.09,.94,1.01,.23],
    ]);
    block(g,'black',s*3.33,.12,19.93,1.29,1.18,.065);
    block(g,'steel',s*3.33,.12,19.97,1.15,.78,.042);
    for (const d of sides) block(g,'lamp',s*3.33+d*.231,.18,length-.011,.37,.28,.022);
    for (let i=0; i<4; i++) block(g,'steel',s*3.33,-.37-i*.08,19.953,1.08,.036,.045);
    // Split sensor glass and the louvered shield over its upper edge.
    profile(g,'black',s*1.59,1.84,[[13.77,3.35],[13.87,3.39],[15.32,1.63],[15.17,1.53]]);
    const array = new Group();
    array.position.set(s*1.59,2.51,14.595);
    array.rotation.x = Math.atan2(1.76,1.45);
    g.add(array);
    block(array,'slate',0,.01,0,1.67,.032,1.98);
    block(array,'black',0,.03,0,1.54,.014,1.87);
    for (let j=0;j<3;j++) block(array,'steel',0,.058,-.79+j*.14,1.49,.077,.093);
    block(array,'edge',0,.047,.72,1.36,.022,.034);
    block(g,'plate',s*1.72,3.427,13.4,2.14,.205,.81);
    block(g,'oxide',s*1.72,3.542,13.64,2.14,.033,.16);
  }
  loft(g,'plate',[
    [15,0,.89,2.89,.65,.24],[18.37,0,.89,2.89,.65,.24],
    [19.96,0,.51,2.86,.47,.19],
  ]);
  block(g,'black',0,.48,19.973,4.31,.37,.043);
  for (let i=-5; i<=5; i++) block(g,'steel',i*.37,.48,length-.015,.25,.24,.03);
  block(g,'slate',0,1.54,17.12,4.91,.11,2.38);
  for (const s of sides) {
    block(g,'plate',s*1.21,1.601,17.12,2.31,.075,2.17);
    block(g,'oxide',s*1.21,1.65,17.95,2.31,.034,.16);
    for (let i=0;i<4;i++) block(g,'steel',s*1.66,1.652,16.38+i*.2,.85,.037,.10);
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
    drum(g,'steel',s*1.74,-2.68,16.93,.23,1.1,12).rotateY(Math.PI/2);
  }
  for (let i=0;i<14;i++) block(panel,'slate',0,tread/2,.15+i*(run-.3)/13,4.05,tread,.093);
}

function nacelle(g, side) {
  const x = 5.97*side;
  // The throat, annular gimbal and insulated cowl share the flight jet origin.
  drum(g,'black',x,0,1.58,1.57,1.99,16,1.44);
  drum(g,'steel',x,0,.82,1.51,.61,16,1.58,true);
  drum(g,'edge',x,0,.51,.54,.14,16,.54,true);
  drum(g,'black',x,0,.59,.53,.08,16);
  for (const r of [.72,1.1,1.44]) drum(g,'edge',x,0,.65,r,.19,16,r,true);
  for (let i=0;i<8;i++) {
    const a = i*Math.PI/4;
    block(g,'steel',x+.97*Math.cos(a),.97*Math.sin(a),.588,.76,.093,.13,a);
  }
  loft(g,'black',[
    [1.47,x,0,1.61,1.78,.62],[3.31,side*5,0,2.59,3.18,.73],
    [11.87,side*4.8,0,2.4,3.18,.72],[15.72,side*4.54,-.92,1.97,2.41,.66],
    [18.55,side*3.71,-.63,1.27,1.48,.49],
  ]);
  // Long slab-sided engine covers, drawn in courses with black access seams.
  for (const [a,b,paint] of [[2.71,3.43,'oxide'],[3.5,7.5,'slate'],[7.58,10.24,'plate'],[10.32,12.54,'slate']]) {
    loft(g,paint,[a,b].map(z => [z,side*5.03,-.06,2.6,3.31,.82]));
  }
  loft(g,'steel',[
    [12.61,side*5.03,-.06,2.6,3.31,.82],[14.66,side*4.81,-.46,2.29,2.89,.84],
    [17.88,side*4.26,-.76,1.62,2.15,.57],[19.25,side*3.56,-.04,.99,1.12,.31],
  ]);
  loft(g,'oxide',[
    [16.12,side*4.56,-.6,2.03,2.59,.72],[16.57,side*4.48,-.64,1.93,2.49,.68],
  ]);
  // The two steering ports are normal to the first sloping cheek plate.
  const blister = new Group();
  blister.position.set(side*7.365,-.34,13.635);
  blister.rotation.y = -side*Math.atan(.53/2.05);
  g.add(blister);
  block(blister,'slate',0,0,0,.15,3.47,1.84);
  block(blister,'black',side*.08,0,0,.064,2.79,1.53);
  for (const row of sides) {
    for (const [paint,x,r] of [['steel',.111,.58],['edge',.142,.48],['black',.167,.4]]) {
      drum(blister,paint,side*x,row*.64,0,r,.045,12).rotation.y=side*Math.PI/2;
    }
    block(blister,'oxide',side*.09,row*1.52,0,.05,.095,1.49);
  }
  const outer = side*7.64;
  block(g,'black',outer,0,8.04,.06,3.72,7.85);
  for (let i=0;i<3;i++) {
    const z = 5.54+i*2.48;
    block(g,'slate',side*7.68,.46,z,.051,2.51,2.32);
    block(g,'black',side*7.717,1.18,z,.038,.46,1.16);
    block(g,'edge',side*7.744,1.18,z,.049,.094,.98);
    for (const d of sides) {
      block(g,'steel',side*7.721,-.79,z+d*.71,.083,.19,.39);
      block(g,'oxide',side*7.72,1.48,z+d*.86,.035,.36,.055);
    }
  }
  for (let i=0;i<19;i++) block(g,'steel',side*7.687,-1.37,4.55+i*.39,.13,.52,.18);
  stencil(g,'MCRN',.46,side*7.729,.12,8.02,side);
  block(g,'oxide',side*7.67,-2.05,7.93,.09,.11,8.63);
  block(g,'cream',side*7.67,-2.05,11.25,.108,.11,1.62);
  block(g,'hot',side*7.68,1.93,3.17,.17,.27,.41);
  // Split covers, domed navigation sensors and recessed roof vents.
  block(g,'black',side*5.07,3.25,6.63,2.67,.13,5.28);
  for (let i=0;i<8;i++) block(g,'steel',side*5.07,3.33,4.34+i*.54,2.43,.16,.29);
  vertical(g,'black',side*5.31,3.38,10.79,1.07,.27);
  vertical(g,'plate',side*5.31,3.62,10.79,.96,.28,.72);
  vertical(g,'steel',side*5.31,3.82,10.79,.72,.17,.43);
  vertical(g,'black',side*5.31,3.95,10.79,.42,.16,.32);
  block(g,'slate',side*5.48,2.05,15.59,1.17,.72,1.13);
  block(g,'black',side*5.48,2.06,16.19,1.03,.55,.18);
  block(g,'ion',side*5.48,2.17,16.3,.66,.12,.055);
}

function gear(g,side,open) {
  // Each foot is stowed inboard of its jet without blanking the aperture.
  for (const [axis,station,skid] of landingStations) {
    const x = side*axis, leg = side*skid;
    vertical(g,'slate',x,-3.12,station,1.17,.73,1.37);
    vertical(g,'steel',x,-3.466,station,1.02,.22,1.09);
    vertical(g,'oxide',x,-3.527,station,.92,.103);
    vertical(g,'black',x,-3.56,station,.83,.09);
    vertical(g,open?'lamp':'slate',x,-3.594,station,.74,.032);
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
  // Four segmented wear plates protect the pressure floor at touchdown.
  block(g,'black',0,-3.11,9.7,3.82,.14,13.17);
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

function dorsal(g) {
  // Raised forward gun house with a pair of trunnions under the roof sight.
  vertical(g,'black',0,3.38,12.11,1.59,.24);
  vertical(g,'steel',0,3.57,12.11,1.45,.26);
  loft(g,'plate',[
    [10.76,0,4,1.15,.36,.16],[11.24,0,4.18,1.43,.61,.24],
    [12.99,0,4.18,1.43,.61,.24],[13.74,0,4.03,.98,.36,.17],
  ]);
  loft(g,'black',[[13.28,0,4.01,.81,.28,.12],[14.25,0,3.91,.68,.21,.11]]);
  block(g,'slate',0,4.93,12.03,1.42,.36,1.27);
  block(g,'black',0,4.93,12.71,1.19,.26,.17);
  block(g,'ion',0,4.94,12.804,.43,.12,.045);
  for (const s of sides) {
    drum(g,'steel',s*1.38,4.14,12.18,.42,.37,12).rotation.y=Math.PI/2;
    drum(g,'oxide',s*1.58,4.14,12.18,.26,.05,12).rotation.y=Math.PI/2;
    const gun = new Group();
    g.add(gun);
    gun.position.set(s*.34,3.95,14.15);
    gun.rotation.x=.225;
    drum(gun,'steel',0,0,.6,.18,1.33,12);
    drum(gun,'black',0,0,2.17,.107,2.06,12);
    drum(gun,'plate',0,0,3.18,.143,.44,12);
    drum(gun,'black',0,0,3.41,.087,.024,12);
    block(g,'plate',s*2.11,3.32,4.48,1.19,.49,3.56);
    block(g,'oxide',s*2.11,3.59,3.94,1.15,.062,.28);
    for (let i=0;i<5;i++) block(g,'black',s*2.11,3.583,4.58+i*.28,.83,.05,.13);
    const antenna = drum(g,'steel',s*1.58,4.2,5.96,.035,2.36,8,.019);
    antenna.rotation.x=-.72;
    vertical(g,'black',s*1.58,3.43,5.13,.18,.51);
  }
  vertical(g,'black',0,3.31,4.43,1.02,.45);
  vertical(g,'steel',0,3.59,4.43,.92,.32,.72);
  loft(g,'steel',[
    [3.64,0,4.1,.62,.46,.19],[4.69,0,4.1,.71,.46,.21],
    [5.32,0,3.93,.55,.27,.12],
  ]);
  for (const s of sides) drum(g,'black',s*.25,3.97,6.2,.096,2.12,10);
  for (let i=0;i<6;i++) block(g,'steel',0,3.178,7.53+i*.19,3.14,.114,.097);
}

export function lander(open = false) {
  const craft = new Group();
  cabin(craft);
  ramp(craft,open);
  belly(craft);
  dorsal(craft);
  for (const side of sides) {
    nacelle(craft,side);
    gear(craft,side,open);
  }
  return craft;
}
