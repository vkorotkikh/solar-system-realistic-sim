import { CatmullRomCurve3, ExtrudeGeometry, Matrix4, Mesh, Shape, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import layout from './layout.json' with { type: 'json' };

const sides = [-1, 1];
const head = layout.tankAftM + layout.tankLengthM;
const quarter = Math.PI / 2;

function paint(name, color) {
  const finish = material('plate').clone();
  finish.name = name;
  finish.color.setHex(color);
  return finish;
}

const insulation = paint('CO₂ insulation', 0x40888f);
const amber = paint('Service isolation', 0xffb740);
const blue = paint('Coolant return', 0x3978ae);

// Work in positive offsets from the lift in each quadrant. Build bends
// about two orthogonal radii so the pipe bore is constant through the turn.
function fittings(g, sx, sy) {
  function panel(finish,x,y,z,w,d,h,angle=0) {
    return block(g,finish,sx*x,sy*y,z,w,d,h,sx*sy*angle);
  }
  function tube(axis,finish,x,y,z,r,length,sides=16,top=r) {
    const part = drum(g,finish,sx*x,sy*y,z,r,length,sides,top);
    if (axis === 'x') part.rotation.y = sx*quarter;
    if (axis === 'y') part.rotation.x = -sy*quarter;
    return part;
  }
  function bend(x,y,z,a,b) {
    const arc = new Mesh(new TorusGeometry(.42,.198,12,8,quarter),insulation);
    arc.position.set(sx*x,sy*y,z);
    arc.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(a,b,new Vector3().crossVectors(a,b)));
    g.add(arc);
  }
  function cable(name,r,points) {
    const path = new CatmullRomCurve3(points.map(([x,y,z]) => new Vector3(sx*x,sy*y,z)));
    g.add(new Mesh(new TubeGeometry(path,points.length*2,r,8),material(name)));
  }
  return {panel, tube, bend, cable};
}

// Anchor each heavy union to the pan, on either side of the flexible
// section. Only the lower half of the insulated run rests in the shoe.
function saddle(panel,x,y,sy) {
  panel('steel',x,y,84.427,.256,1.139,.066);
  panel('slate',x,y,84.566,.142,.259,.236);
  panel('steel',x,y,84.687,.248,.574,.109);
  for (const side of sides) {
    panel('plate',x,y+side*.345,84.63,.123,.109,.531).rotation.x = sy*side*.513;
    panel('edge',x,y+side*.484,84.473,.183,.117,.029);
  }
}

function headers(g, tankX, tankY) {
  const sx = Math.sign(tankX), sy = Math.sign(tankY);
  const {panel,tube,bend,cable} = fittings(g,sx,sy);
  const x = Math.abs(tankX), y = Math.abs(tankY), out = x+7.35;
  // Match the penetration diameters and centers of the skids above.
  // The suction lifts directly out of the standpipe. The discharge seats
  // on the outer of the two large risers alongside the tank.
  for (const [axis,offset,z,bore,neck] of [[x,y,head,.29,.8],[out,y+1,head+1,.238,.65]]) {
    tube('z','steel',axis,offset,z+.065,neck,.13,24);
    tube('z','plate',axis,offset,z+.289,neck,.318,24,bore+.03);
    tube('z','plate',axis,offset,(86+z+.448)/2,bore,86-z-.448).material = insulation;
    tube('z','edge',axis,offset,z+.497,bore+.106,.098);
    tube('z','oxide',axis,offset,85.684,bore+.024,.089);
  }

  // The second riser collects vapor from the head of the tank. Show the
  // relief header, its isolation gear and a bellows across the service bay.
  const z = 85, track = 3.77;
  tube('z','steel',x,track,84.147,.453,.294,20,.247);
  tube('z','plate',x,track,84.437,.198,.286).material = insulation;
  tube('z','edge',x,track,84.412,.268,.094);
  bend(x+.42,track,z-.42,new Vector3(-sx,0,0),new Vector3(0,0,1));
  tube('x','plate',(x+out)/2,track,z,.198,out-x-.84).material = insulation;
  bend(out-.42,track+.42,z,new Vector3(0,-sy,0),new Vector3(sx,0,0));
  tube('y','plate',out,5.365,z,.198,2.35).material = insulation;
  tube('y','steel',out,6.321,z,.235,.502,16,.355);
  tube('z','steel',out,y-1,85.064,.64,.128,20);
  for (const u of [9.777,11.32,12.013,13.363,15.483]) {
    if (u !== 12.013) saddle(panel,u,track,sy);
    tube('x','black',u,track,z,.248,.141);
    for (const d of sides) tube('x','edge',u+d*.071,track,z,.309,.065);
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4;
      tube('x','slate',u,track+.277*Math.sin(a),z+.277*Math.cos(a),.022,.245,6);
    }
  }
  for (let i=0; i<11; i++) tube('x','steel',12.188+i*.099,track,z,.256,.046);
  for (const d of sides) {
    tube('x','edge',12.688,track+.285*d,z,.027,1.611,8);
    panel('slate',14.392+d*.411,track,84.582,.128,.462,.507);
    tube('x','plate',14.392+d*.411,track,z,.237,.126).material = amber;
  }
  // Coarse manual wheel with a locked stem and a position flag.
  tube('x','steel',10.563,track,z,.332,.786,16);
  tube('z','slate',10.563,track,85.32,.242,.146,12,.158);
  tube('z','edge',10.563,track,85.463,.082,.256,10);
  const rim = new Mesh(new TorusGeometry(.349,.031,6,24),amber);
  rim.position.set(sx*10.563,sy*track,85.586);
  g.add(rim);
  for (let i=0; i<3; i++) panel('oxide',10.563,track,85.586,.697,.041,.04,i*Math.PI/3);
  tube('z','black',10.563,track,85.604,.097,.062,8);
  panel('cream',10.563,track,85.643,.125,.025,.018);

  // A separate low cable raceway carries power to the local transducers.
  panel('black',12.18,3.452,84.352,10.21,3.14,.084);
  for (const d of sides) {
    panel('slate',12.18,3.43+d*1.513,85.068,10.286,.111,1.383);
    panel('slate',12.18+d*5.069,3.43,85.068,.143,3.067,1.383);
  }
  for (const u of [7.48,9.71,11.63,13.64,15.618,17.018]) {
    panel('steel',u,3.451,84.422,.117,3.11,.062);
    panel('plate',u,2.575,84.571,.124,.882,.267);
    panel('edge',u,2.575,84.919,.114,.853,.053);
  }
  for (let i=0; i<4; i++) {
    const wire = tube('x','black',12.17,2.289+i*.183,84.792,.078,10.28,10);
    if (i === 0) wire.material = blue;
    if (i === 3) wire.material = material('oxide');
  }
  for (const u of [8.02,14.39]) {
    panel('slate',u,2.789,85.012,1.232,1.026,.359);
    panel('plate',u,2.789,85.203,1.159,.959,.056);
    panel('black',u,2.846,85.242,1.014,.643,.026);
    for (let i=0; i<9; i++) panel('steel',u-.426+i*.106,2.846,85.28,.066,.582,.073).rotation.y = .38;
    for (let i=0; i<5; i++) panel(i===0?'hot':'ion',u-.389+i*.113,2.408,85.241,.059,.037,.022);
    for (const d of sides) {
      cable('black',.046,[[u+d*.422,2.809,85.064],[u+d*.718,2.894,85.09],
        [u+d*.839,2.616,85.066],[u+d*.814,2.484,84.812]]);
    }
  }
  for (const u of [8.873,12.181,15.49]) {
    panel('slate',u,4.823,85.501,2.811,.154,.286);
    panel('lamp',u,4.735,85.538,2.331,.058,.054);
  }
}

function blower(g,x,y) {
  // Recessed axial impeller with pitched blades under a fixed safety guard.
  drum(g,'slate',x,y,84.837,1.013,.958,24);
  drum(g,'steel',x,y,85.295,1.053,.093,24);
  drum(g,'black',x,y,85.353,.944,.032,24);
  for (let i=0; i<11; i++) {
    const a = i*2*Math.PI/11;
    const blade = block(g,'plate',x+.552*Math.cos(a),y+.552*Math.sin(a),85.46,.695,.22,.042,a+.195);
    blade.rotateX(.446);
  }
  drum(g,'edge',x,y,85.466,.277,.184,16,.226);
  drum(g,'oxide',x,y,85.578,.141,.052,12);
  for (const r of [.446,.662,.887,1.01]) {
    const guard = new Mesh(new TorusGeometry(r,.018,5,32),material('steel'));
    guard.position.set(x,y,85.597);
    g.add(guard);
  }
  for (let i=0; i<4; i++) block(g,'edge',x,y,85.631,2.051,.038,.032,i*Math.PI/4);
  for (let i=0; i<8; i++) {
    const a=i*Math.PI/4;
    drum(g,'steel',x+Math.cos(a),y+Math.sin(a),85.488,.033,.327,6);
    const mark = a+Math.PI/8;
    block(g,'oxide',x+.982*Math.cos(mark),y+.982*Math.sin(mark),85.361,.058,.332,.022,mark).material = amber;
  }
}

function distribution(g,side) {
  const {panel,tube,cable} = fittings(g,side,-1);
  // Leave the power trunk's 5.1 m head clear. The blowers share a plenum
  // beneath the paired inverter cabinets and draw through two coarse guards.
  // Trim the pan to the 32-sided trunk jacket, closing the gap under
  // the catwalk even when looking across a well from the opposite rail.
  const pan = new Shape();
  pan.moveTo(0,-11.714);
  pan.lineTo(6.856*side,-11.714);
  pan.lineTo(6.856*side,-1.99);
  for (let i=2; i<=8; i++) {
    const a = i*Math.PI/16;
    pan.lineTo(side*5.1*Math.cos(a),-5.1*Math.sin(a));
  }
  pan.closePath();
  const liner = new Mesh(new ExtrudeGeometry(pan,{depth:.084,bevelEnabled:false}),material('black'));
  liner.position.z = 84.307;
  g.add(liner);
  panel('slate',1.073,8.366,85.072,.162,6.736,1.376);
  panel('slate',6.783,7.007,85.072,.146,9.424,1.376);
  panel('slate',5.692,2.361,85.072,2.249,.137,1.376);
  panel('slate',3.963,11.634,85.072,5.713,.165,1.376);
  panel('black',5.537,2.644,85.024,1.856,.525,.733);
  panel('steel',5.327,5.549,84.842,2.372,.512,.802);
  for (const x of [1.488,3.887,6.502]) {
    panel('steel',x,8.448,84.482,.147,6.473,.177);
    panel('edge',x,8.448,84.582,.281,6.473,.053);
  }
  for (const y of [6.767,9.468]) {
    const x=side*2.776;
    blower(g,side*5.191,-y);
    loft(g,'slate',[[84.391,x,-y,.939,1.127,.153],[85.18,x,-y,.939,1.127,.153],
      [85.277,x,-y,.837,1.025,.123]]);
    panel('steel',2.776,y,85.284,1.534,1.904,.052);
    panel('black',2.776,y+.153,85.324,1.262,1.303,.036);
    for (let i=0; i<12; i++) panel('plate',2.776,y-.403+i*.102,85.372,1.165,.058,.083).rotation.x=.44;
    panel('black',2.776,y-.716,85.342,1.289,.279,.069);
    for (let i=0; i<6; i++) {
      panel('steel',2.257+i*.207,y-.711,85.398,.14,.202,.053);
      panel(i===0?'hot':'ion',2.257+i*.207,y-.773,85.438,.073,.029,.031);
    }
    for (const x of [1.312,6.551]) {
      panel('black',x,y,85.39,.29,2.296,.447);
      panel('lamp',x,y,85.619,.071,1.637,.023);
    }
    for (const d of sides) {
      panel('steel',3.948,y+d*.557,84.763,.687,.349,.592);
      // Bolt the scroll to the equipment rails. An angled stay keeps
      // the impeller guard clear of the cable run beneath it.
      panel('steel',6.216,y+d*.461,84.612,.726,.161,.176);
      panel('edge',6.203,y+d*.461,84.834,.088,.147,.66).rotation.y = -side*.738;
      panel('oxide',6.416,y+d*.461,84.707,.098,.164,.037);
      panel('steel',2.776,y+d*1.029,85.246,.704,.087,.089);
      for (const x of [2.41,3.142]) panel('edge',x,y+d*1.026,85.269,.101,.168,.064);
      cable('black',.071,[[2.664+d*.215,y+.93,85.008],[2.664+d*.215,y+1.289,85.035],
        [3.932,y+1.301,84.935],[4.458,y+.936,84.914],[4.633,y+.446,84.875]]);
    }
  }
  // The paired feeder bundles are strapped to a common cable channel
  // at the rear of the well, below the return walkway.
  panel('slate',3.979,11.343,84.852,5.471,.425,.739);
  for (const d of sides) {
    tube('x','black',3.979,11.343+d*.092,85.241,.085,5.132,10);
    panel('steel',3.979,11.343+d*.221,85.276,5.463,.053,.193);
  }
  for (let i=0;i<7;i++) {
    const u = 1.541+i*.811;
    panel('edge',u,11.343,85.378,.077,.508,.052);
    panel('oxide',u,11.083,85.272,.082,.044,.212);
  }
  for (let i=0; i<3; i++) {
    const x = 4.639+i*.72;
    tube('y','steel',x,4.205,84.99,.201,2.687).material = i===1?blue:material('edge');
    for (const y of [3.443,4.667,5.219]) {
      tube('y','slate',x,y,84.99,.264,.146);
      tube('y','edge',x,y,84.99,.279,.056).material = amber;
    }
    panel('steel',x,4.667,84.593,.235,.157,.39);
  }
}

export function engineeringPlant(g) {
  for (const [x,y] of layout.tankAxes) headers(g,x,y);
  for (const side of sides) distribution(g,side);
  // Thin inspection markings on the exposed upper head of the power trunk.
  for (let i=-5; i<=5; i++) {
    const a = i*Math.PI/18;
    block(g,'oxide',4.79*Math.sin(a),-4.79*Math.cos(a),85.754,.641,.084,.008,a);
    block(g,'edge',4.46*Math.sin(a),-4.46*Math.cos(a),85.754,.246,.037,.008,a);
  }
}
