import { loft } from './kit.mjs';
import { faceShield } from './visor.mjs';
import { wearer } from './wearer.mjs';
import { dome, crest } from './helmetCrown.mjs';
import { cheek, mandible } from './helmetFace.mjs';
import { fitting, panel, surface } from './helmetTools.mjs';

function temple(g,s,hero) {
  // Bridge from the stepped lens seat to the rear of the skull. The
  // undercut on the lower edge makes room for the jaw and its filtered port.
  panel(g,s,hero,[
    [[76,-140,1998],[94,-124,1983],[108,-96,1968],[118,-67,1969],
     [123,-38,1980],[120,-5,1991],[108,28,1996],[83,68,2000],[44,95,2000],[0,101,1999]],
    [[90,-132,2056],[106,-116,2041],[117,-91,2023],[125,-62,2027],
     [127,-33,2031],[125,5,2034],[113,46,2040],[87,80,2040],[44,100,2037],[0,104,2036]],
    [[95,-138,2073],[107,-110,2063],[117,-87,2051],[123,-60,2056],
     [126,-29,2060],[123,10,2066],[111,48,2075],[85,82,2080],[42,97,2081],[0,99,2082]],
    [[97,-140,2108],[105,-111,2109],[111,-89,2110],[115,-60,2110],
     [117,-29,2115],[111,10,2126],[99,46,2137],[78,71,2147],[42,82,2157],[0,83,2160]],
    [[88,-117,2135],[99,-102,2135],[103,-83,2137],[109,-56,2137],
     [109,-27,2140],[101,9,2149],[89,42,2161],[71,60,2170],[41,70,2177],[0,70,2181]],
  ]);
}

function receiver(g,s,hero) {
  // Low-profile comms housing nesting into the rear quarter of the shell.
  const {plate,disc,bolt} = fitting(g,s,[103,58,2041],[.837,.547,.05]);
  const housing = [[-41,-19],[-29,-35],[21,-35],[40,-20],[46,10],[23,36],
    [7,46],[-9,46],[-32,32],[-41,17]];
  plate('shadow',housing,5,29,hero ? 2 : 0);
  plate('plate',housing.map(([x,y]) => [.92*x,.91*y]),13,9,hero ? 3 : 0);
  if (!hero) return;
  plate('shadow',[[-30,-16],[-21,-23],[16,-23],[32,-10],[32,9],[10,30],
    [-4,30],[-28,13]],14,2,1);
  plate('rubber',[[-26,-15],[-18,-19],[12,-19],[27,-9],[27,9],[9,26],
    [-2,26],[-24,12]],14.7,1.5);
  disc('shadow',1,0,18,15,2,20);
  disc('plate',1,0,15,15.7,1,20);
  plate('edge',[[10,-25],[18,-25],[27,-17],[27,-12],[-6,22],[-14,22],[-22,14],[-22,9]],18,6,1.8);
  plate('plate',[[13,-23],[22,-15],[-10,19],[-18,11]],19,2,1);
  bolt(-11,12,20,5);
  bolt(15,-15,20,4);
  bolt(-28,-19,14,3);
  bolt(29,14,14,3);
  bolt(0,35,14,3);
}

function latch(g,hero) {
  const {plate,disc} = fitting(g,1,[0,108,2082],[0,1,0]);
  disc('shadow',0,0,27,4,8,hero ? 40 : 10);
  disc('plate',0,0,23,6,3,hero ? 40 : 10);
  if (hero) {
    disc('rubber',0,0,22,7,2,40);
    disc('edge',0,0,19,8,2,40);
    disc('plate',0,0,18,8.6,1,40);
    plate('shadow',[[-8,-3],[8,-3],[8,24],[5,33],[-5,33],[-8,24]],10,14,2);
    plate('edge',[[-4,2],[4,2],[4,26],[-4,26]],11,2,1);
    plate('copper',[[-3,18],[3,18],[3,22],[-3,22]],11.3,.8);
    plate('shadow',[[-39,39],[39,39],[39,41],[-39,41]],-2,6);
    for (const s of [-1,1]) {
      const port = fitting(g,s,[54,92,2116],[.26,.96,.13]);
      port.disc('shadow',0,0,13,3,13,24);
      port.disc('plate',0,0,10,4,2,24);
      port.bolt(0,0,5,6);
      const catchPlate = fitting(g,s,[33,105.5,2021],[.28,.95,-.12]);
      catchPlate.plate('rubber',[[-17,1],[13,-5],[16,-1],[-16,6]],1.4,7);
      catchPlate.plate('plate',[[-13,1],[12,-3],[13,-1],[-13,4]],2,3);
      catchPlate.bolt(-19,2,.7,3.5);
    }
  }
  // Heel of the latch spans the seam between the side plates.
  panel(g,1,hero,[
    [[70,78,2002],[36,98,1994],[0,104,1992],[-36,98,1994],[-70,78,2002]],
    [[74,85,2031],[41,105,2029],[0,110,2029],[-41,105,2029],[-74,85,2031]],
    [[68,85,2038],[39,104,2038],[0,108,2038],[-39,104,2038],[-68,85,2038]],
  ],'shadow');
}

// The visor and shell use the same cut edge. Turn a continuous flange under
// the removable plates, then curl the padding into the hood behind the ears.
// Both walls matter through the smoked glass at oblique viewing angles.
function pressureShell(g,rim,hero) {
  const lip = rim.map(p => p.toArray());
  const section = (rx,y,rz) => rim.map(({x,z}) => {
    const r = Math.hypot(x,z-2040);
    const curve = t => Math.sign(t)*Math.abs(t/r)**.75;
    return [rx*curve(x),y,2040+rz*curve(z-2040)];
  });
  const seat = section(64,-70,94);
  surface(g,1,'shadow',[seat,section(98,-101,123),lip]);
  const pad = section(80,-123,108);
  surface(g,1,'rubber',[lip,pad]);
  surface(g,1,'shadow',hero ? [pad,section(78,-118,106),seat] : [pad,seat]);
}

// The nape guard slips under the latch and side plates. Raise its rear
// edge to follow the collar, leaving the flexible convolutions exposed.
function nape(g,hero) {
  const n = hero ? 32 : 12;
  const band = (radius,z) => Array.from({length:n+1},(_,i)=>{
    const a = i*2*Math.PI/n;
    return [radius*Math.sin(a),-10-radius*Math.cos(a),z-12*Math.cos(a)];
  });
  const base = band(100,1965), lip = band(101,1968);
  surface(g,1,'shadow',[band(89,1962),base]);
  surface(g,1,hero ? 'oxide' : 'copper',[base,lip]);
  surface(g,1,'plate',[lip,band(105,1987),band(94,1997)]);
}

function lining(g,hero) {
  // Carry the bottom of the bellows inside the torso through a full lean.
  const seal = [[1.8,.05,.05],[1.86,.089,.092]];
  if (hero) {
    for (let i=0; i<8; i++) {
      const z = 1.88+i*.013;
      seal.push([z,.091,.091,0,-.011],[z+.003,.095,.095,0,-.011],[z+.011,.094,.094,0,-.011]);
    }
  }
  seal.push([2.01,.097,.096,0,-.011]);
  loft(g,'rubber',seal,hero ? 32 : 10);
  const liner = loft(g,'shadow',[
    [1.907,.044,.056,0,-.121,1],[1.927,.064,.087,0,-.085,1],
    [1.949,.082,.11,0,-.056,1],
    [1.975,.102,.115,0,-.038,1],[1.988,.11,.126,0,-.042,1],
    [1.997,.119,.132,0,-.039,1],
    [2.034,.123,.138,0,-.037,1],[2.102,.116,.137,0,-.038,1],
    [2.139,.108,.131,0,-.041,1],[2.174,.092,.112,0,-.044,1],
    [2.204,.061,.083,0,-.042,1],[2.223,.034,.045,0,-.044,1],
  ],hero ? 40 : 12);
  if (hero) {
    // Recess the front of the hood without moving its temple or neck seams.
    const {position} = liner.geometry.attributes;
    for (let i=0;i<position.count;i++) {
      const y = position.getY(i);
      if (y<-.085) position.setY(i,-.085+.25*(y+.085));
    }
    liner.geometry.computeVertexNormals();
    wearer(g);
  }
}

export function helmet(g,detail) {
  const hero = detail === 'hero';
  lining(g,hero);
  pressureShell(g,faceShield(g,hero),hero);
  nape(g,hero);
  crest(g,hero);
  latch(g,hero);
  for (const s of [-1,1]) {
    dome(g,s,hero);
    temple(g,s,hero);
    mandible(g,s,hero);
    cheek(g,s,hero);
    receiver(g,s,hero);
  }
}
