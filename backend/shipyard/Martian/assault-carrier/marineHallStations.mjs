import { CircleGeometry, Mesh } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';
import { marking } from './marineHall.mjs';

const sides = [-1,1];
const quarterTurn = Math.PI/2;

// Flush paint, inserts and instrument faces share the hall's finish batches.
// The supporting hardware supplies the collision envelope.
function face(g,finish,x,y,z,w,h,angle = 0) {
  marking(g,finish,x,y,z,w,h).rotation.set(-quarterTurn,0,angle);
}

function cross(g,x,y,z,size,wall = false) {
  for (const w of [size,size*.33]) {
    const h = size*1.33-w;
    if (wall) face(g,'oxide',x,y,z,w,h);
    else marking(g,'oxide',x,y,z,w,h);
  }
}

// D17. A split pad lets the frame fold at the knee. The outboard rails
// continue past the padding to form grab handles at the head and foot.
function stretcher(g,x,y,floor) {
  for (const t of sides) {
    const u = x+t*.432;
    drum(g,'edge',u,y,floor+.886,.032,2.496,8).rotation.x = quarterTurn;
    for (const s of sides) {
      const v = y+s*1.107;
      block(g,'edge',u,y+s*.62,floor+.617,.073,.086,.57).rotation.x = s*.57;
      drum(g,'oxide',u,v,floor+.886,.044,.242,8).rotation.x = quarterTurn;
      block(g,'black',u,y+s*.953,floor+.886,.104,.065,.102);
    }
  }
  block(g,'steel',x,y,floor+.869,.883,1.936,.124);
  for (const [offset,length] of [[-.228,1.432],[.725,.438]]) {
    const v = y+offset;
    loft(g,'cream',[
      [floor+.931,x,v,.394,length/2,.08],
      [floor+1.077,x,v,.369,length/2-.012,.074],
    ]);
  }
  block(g,'slate',x,y-.746,floor+1.107,.508,.322,.118);
  for (const s of sides) {
    block(g,'oxide',x+s*.31,y-.746,floor+1.135,.106,.327,.165);
  }
  for (const v of [y-.366,y+.62]) {
    block(g,'black',x,v,floor+1.068,.865,.084,.032);
    for (const t of sides) {
      block(g,'black',x+t*.428,v,floor+.979,.028,.084,.173);
    }
    block(g,'edge',x,v,floor+1.095,.149,.109,.024);
    marking(g,'oxide',x+.024,v,floor+1.11,.068,.069);
  }
  cross(g,x,y+.08,floor+1.0795,.345);

  // Two latched first-aid cases in a common rack, with recessed pulls.
  block(g,'slate',x,-24.783,floor+1.927,1.842,.354,1.177);
  face(g,'lamp',x,-24.602,floor+2.45,1.48,.021);
  for (const t of sides) {
    const u = x+t*.427;
    block(g,'cream',u,-24.56,floor+1.91,.786,.206,.816);
    face(g,'steel',u,-24.454,floor+2.2,.359,.097);
    face(g,'black',u,-24.451,floor+2.191,.29,.053);
    cross(g,u,-24.454,floor+1.87,.338,true);
    for (const s of sides) {
      const latch = u+s*.298;
      face(g,'slate',latch,-24.454,floor+1.91,.063,.816);
      face(g,'edge',latch,-24.451,floor+1.73,.095,.114);
      face(g,'black',latch,-24.448,floor+1.711,.069,.026);
    }
  }
}

function cargo(g,x,y,floor) {
  block(g,'steel',x,y,floor+.471,1.72,2.17,.17);
  for (const s of sides) {
    const v = y+s*.514;
    loft(g,'slate',[
      [floor+.556,x,v,.79,.485,.105],
      [floor+1.304,x,v,.79,.485,.105],
    ]);
    loft(g,'plate',[
      [floor+1.262,x,v,.82,.499,.098],
      [floor+1.3795,x,v,.79,.499,.12],
    ]);
    marking(g,'cream',x+.17,v,floor+1.382,.424,.28);
    for (const [j,w] of [.021,.009,.014,.023,.016].entries()) {
      marking(g,'black',x-.012+j*.034,v,floor+1.385,w,.193);
    }
    for (const t of sides) {
      const u = x+t*.546;
      block(g,'oxide',u,v,floor+.96,.107,1.019,.855);
      block(g,'edge',u,v+.517,floor+.99,.146,.045,.135);
      face(g,'black',u,v+.542,floor+.99,.112,.061);
      const rib = x+t*.8;
      block(g,'steel',rib,v,floor+.904,.052,.761,.568);
      for (const h of [.746,.85,1.113]) {
        marking(g,'black',rib+t*.028,v,floor+h,.046,.677).rotation.y = t*quarterTurn;
      }
    }
    face(g,'black',x,v+.488,floor+1.097,.512,.177);
    face(g,'edge',x,v+.491,floor+1.143,.437,.047);
  }
  // The cable passes through a two-jaw travelling block above the sling.
  block(g,'steel',x,y,floor+3.3,1.27,1.22,.52);
  block(g,'black',x,y,floor+2.953,.85,.68,.245);
  drum(g,'edge',x,y,floor+2.55,.046,.602,8,.046,true);
  block(g,'slate',x,y,floor+2.238,.467,.268,.21);
  for (const t of sides) {
    block(g,'oxide',x+t*.27,y,floor+1.8,.075,.085,1.03).rotation.y = -t*.55;
    block(g,'black',x+t*.528,y,floor+1.42,.139,.216,.116);
    face(g,'lamp',x+t*.472,y+.613,floor+3.264,.217,.043);
    for (let j=0;j<4;j++) {
      face(g,'slate',x+t*(.077+.075*j),y+.613,floor+3.298,.048,.24,.32);
    }
    marking(g,'oxide',x+t*.638,y,floor+3.174,.062,.897).rotation.y = t*quarterTurn;
    face(g,'oxide',x+t*.155,y+.137,floor+2.238,.059,.184,.49);
  }
}

// The trolley shoes carry both the stretcher and cargo skid on the same
// track spacing. The offset from each rail to the leg is taken by the shoe.
function loadDrill(g,x,y,floor) {
  for (const t of sides) {
    const u = x+t*.57;
    block(g,'black',u,y,floor+.209,.15,2.53,.146);
    marking(g,'edge',u,y,floor+.285,.096,2.48);
    for (const s of sides) {
      block(g,'plate',x+t*.518,y+s*.773,floor+.344,.284,.412,.152);
      block(g,'oxide',u,y+s*1.13,floor+.36,.173,.14,.173);
      marking(g,'black',u,y+s*1.13,floor+.449,.125,.04);
      face(g,'black',x+t*.518,y+s*.773+.209,floor+.347,.206,.079);
      face(g,'ion',x+t*.518,y+s*.773+.212,floor+.347,.102,.022);
    }
  }
  if (x>0) cargo(g,x,y,floor);
  else stretcher(g,x,y,floor);
}

// D13. The guards rotate with the two lifting arms. Recessed shaft ends
// and their clocking marks sit on both cheeks of the elbow bearings.
const hub = new CircleGeometry(1,8);
function serviceArm(g,x,y,floor,s) {
  const u = x+s*.803;
  block(g,'steel',u,y-.697,floor+1.371,.28,.451,2.476);
  for (const [v,h] of [[-.49,2.23],[.477,1.71],[.157,.966]]) {
    const pivot = y+v, z = floor+h;
    drum(g,'slate',u,pivot,z,.189,.29,8).rotation.y = quarterTurn;
    for (const t of sides) {
      const pin = new Mesh(hub,material('edge'));
      pin.position.set(u+t*.148,pivot,z);
      pin.scale.setScalar(.11);
      pin.rotation.y = t*quarterTurn;
      pin.userData.walkSurface = true;
      g.add(pin);
      marking(g,'black',u+t*.151,pivot,z,.029,.134).rotation.set(.54,t*quarterTurn,0);
    }
  }
  // Expose a shorter cover on the lower actuator, leaving the bright
  // piston visible between the guard and the lower clevis.
  for (const [v,h,length,rake] of [[-.006,1.97,1.098,1.077],[.317,1.338,.81,-.407]]) {
    const upper = rake>0, travel = upper ? 0 : .09;
    const a = y+v-Math.sin(rake)*travel, b = floor+h+Math.cos(rake)*travel;
    const span = length-.199-travel*2;
    block(g,upper?'black':'edge',u,y+v,floor+h,.147,.137,length).rotation.x = rake;
    block(g,upper?'oxide':'steel',u,a,b,.226,.25,span).rotation.x = rake;
    for (const t of sides) {
      marking(g,upper?'slate':'oxide',u+t*.116,a,b,span-.08,.107).rotation.set(rake,t*quarterTurn,0);
      marking(g,'edge',u+t*.119,a,b,span-.159,.02).rotation.set(rake,t*quarterTurn,0);
    }
  }
  block(g,'edge',x+s*.651,y+.157,floor+.966,.256,.134,.144);
  block(g,'black',x+s*.522,y+.157,floor+.966,.114,.419,.235);
  for (const h of [.916,.97,1.024]) face(g,'steel',x+s*.522,y+.369,floor+h,.084,.017);
  block(g,'steel',u,y+.087,floor+.26,.228,1.597,.219);
  marking(g,'lamp',u,y+.67,floor+.372,.059,.336);
}

function armorService(g,x,y,floor) {
  block(g,'black',x,y-.918,floor+1.393,1.858,.383,2.511);
  block(g,'plate',x,y-.674,floor+1.361,1.445,.177,2.181);
  block(g,'slate',x,y-.492,floor+1.414,.462,.231,1.484);
  face(g,'black',x,y-.373,floor+1.414,.354,1.358);
  for (const s of sides) {
    const boot = x+s*.25;
    block(g,'steel',boot,y+.23,floor+.227,.412,1.189,.183);
    block(g,'black',boot,y+.23,floor+.319,.316,1.067,.057);
    block(g,'oxide',boot,y+.759,floor+.372,.407,.097,.149);
    face(g,'black',boot,y+.81,floor+.38,.28,.043);
    for (let j=0;j<5;j++) marking(g,'plate',boot,y-.181+j*.183,floor+.35,.278,.046);
    block(g,'edge',x+s*.333,y-.531,floor+1.48,.094,.159,1.592);
    for (const h of [.935,1.898]) {
      drum(g,'oxide',x+s*.333,y-.397,floor+h,.108,.133,6).rotation.x = quarterTurn;
      face(g,'black',x+s*.333,y-.327,floor+h,.093,.075);
      face(g,'ion',x+s*.333,y-.324,floor+h,.053,.015);
    }
    serviceArm(g,x,y,floor,s);
  }
  for (let j=0;j<7;j++) face(g,'steel',x,y-.37,floor+.956+j*.151,.265,.075);
  loft(g,'plate',[
    [floor+2.3755,x,y-.397,.9615,.5665,.115],
    [floor+2.6205,x,y-.397,.9615,.5665,.115],
  ]);
  face(g,'slate',x,y+.173,floor+2.498,1.695,.145);
  for (const t of sides) for (let j=0;j<4;j++) {
    face(g,'black',x+t*(.419+j*.104),y+.176,floor+2.498,.051,.115,-.36);
  }
  marking(g,'lamp',x,y+.034,floor+2.371,1.593,.096).rotation.x = Math.PI;
  // Keep an unbroken face for the service display above the hard keys.
  const panel = x+Math.sign(x)*1.029;
  block(g,'steel',panel,y+.502,floor+.732,.089,.135,1.212);
  block(g,'black',panel,y+.525,floor+1.363,.319,.21,.562);
  for (const t of sides) {
    face(g,'edge',panel+t*.149,y+.633,floor+1.422,.017,.326);
    face(g,t>0?'hot':'ion',panel+t*.059,y+.633,floor+1.608,.101,.013);
    block(g,t>0?'oxide':'plate',panel+t*.072,y+.641,floor+1.177,.117,.04,.064);
  }
}

// D09. The two lines leave their drums tangentially. A rubber sheath
// covers each splice above a sprung snap link and recessed deck fitting.
function belay(g,x,y,floor) {
  const reel = y+.108, line = y+.4;
  drum(g,'steel',x,reel,floor+6.067,.113,2.238,10,.113,true).rotation.y = quarterTurn;
  drum(g,'oxide',x,reel,floor+6.067,.263,.477,12,.263,true).rotation.y = quarterTurn;
  for (const t of sides) {
    const u = x+t*.164;
    drum(g,'slate',x+t*.247,reel,floor+6.067,.379,.064,12).rotation.y = quarterTurn;
    drum(g,'cream',u,reel,floor+6.067,.306,.129,12).rotation.y = quarterTurn;
    drum(g,'cream',u,line,floor+3.369,.027,5.392,6,.027,true);
    drum(g,'black',u,line,floor+.907,.067,.51,8,.041);
    drum(g,'edge',u,line,floor+.677,.071,.105,8);
    // The inboard limb of each link is the silver gate.
    block(g,'oxide',u+t*.068,line,floor+.5,.039,.057,.298).rotation.y = -.19*t;
    block(g,'edge',u-t*.068,line,floor+.5,.039,.057,.298).rotation.y = .19*t;
    block(g,'oxide',u,line,floor+.632,.126,.058,.035);
    block(g,'oxide',u,line,floor+.357,.217,.058,.035);
    block(g,'black',u,line,floor+.267,.252,.219,.155);
    block(g,'steel',u,line,floor+.332,.09,.145,.139);
  }
}

function rappel(g,x,y,floor) {
  block(g,'slate',x,-24.809,floor+4.769,2.741,.35,2.968);
  block(g,'plate',x,-24.762,floor+1.398,2.741,.449,2.507);
  for (const s of sides) {
    const u = x+s*1.063;
    block(g,'steel',u,y-.46,floor+6.12,.154,2.087,.369);
    block(g,'edge',u,y-.086,floor+6.364,.108,.263,.392);
    block(g,'steel',u,-24.589,floor+4.742,.132,.156,2.776);
    block(g,'steel',u,-24.476,floor+1.445,.132,.159,2.367);
    for (const [v,h,length] of [[-24.394,1.445,2.269],[-24.508,4.742,2.681]]) {
      face(g,'black',u,v,floor+h,.083,length);
      face(g,'oxide',u,v+.003,floor+h,.038,length-.118);
      face(g,'lamp',u,v+.006,floor+h+.5*length-.226,.046,.297);
    }
  }
  belay(g,x,y,floor);
  // Alternate the reach and depth of the climbing holds. Bolts sit on
  // two adjustment tracks per bay with an indexed position at each hold.
  for (let i=0;i<10;i++) {
    const high = i>=4, s = i%2 ? 1 : -1;
    const wall = high ? -24.631 : -24.535;
    const u = x+s*(.438+.091*(i%3-1)), w = i%3===1 ? .239 : .183;
    const h = floor+(high ? 3.527+(i-4)*.479 : .521+i*.55);
    face(g,'black',x+s*.438,wall,h,.47,.243);
    face(g,'edge',x+s*.438,wall+.003,h+.082,.373,.012);
    loft(g,s>0?'cream':'oxide',[
      [h-.093,u,wall+.082,w*.68,.096,.05],
      [h+.066,u,wall+.119,w,.134,.061],
    ]);
    marking(g,'slate',u,wall+.242,h+.035,.042,.042)
      .rotation.x = -quarterTurn-Math.atan(.075/.159);
    for (let j=0;j<3;j++) face(g,'edge',x+s*.896,wall,h+j*.074,.062,.018);
  }
  // Segmented landing mats stop before the transverse aisle.
  for (const t of sides) {
    block(g,'plate',x+t*.516,y+.349,floor+.164,1.019,1.817,.055);
    for (const s of sides) {
      marking(g,'black',x+t*.516,y+.349+s*.435,floor+.194,1.018,.017);
    }
  }
}

export function hallStations(g,s,floor,index) {
  const exercise = [loadDrill,armorService,rappel][index];
  for (const center of [9.6,12.6]) {
    const x = s*center, y = -23.42;
    block(g,'slate',x,y,floor+.068,2.54,2.85,.136);
    for (const t of sides) {
      const u = x+t*1.14;
      marking(g,'black',u,y,floor+.139,.146,2.736);
      marking(g,'oxide',u,y,floor+.142,.052,2.607);
      for (let j=0;j<4;j++) {
        marking(g,'oxide',x+t*(.456+.115*j),y+1.331,floor+.14,.066,.117,-t*.482);
      }
    }
    exercise(g,x,y,floor);
  }
}
