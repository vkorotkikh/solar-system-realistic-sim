import { Group, Mesh, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three';
import { block, drum, loft, material } from '../battlecruiser-precursor/forms.mjs';

// The ship and the crew integrator use the same stair pitch and landing.
export const watchPlatform = {
  halfWidth:3.87, start:7.25, top:9.72, end:12.94, height:2.65, stairWidth:1.38, underside:2.44,
};
const { halfWidth, start, top, end, height, stairWidth, underside } = watchPlatform;
const sides = [-1,1];
const up = new Vector3(0,0,1);
const task = material('hot').clone();
task.name = 'Operations task lighting';
task.color.setHex(0xe08662);
task.emissive.setHex(0xff7047);
task.emissiveIntensity = .62;

function pipe(g, from, to, radius, finish='edge') {
  const delta = to.clone().sub(from);
  const center = from.clone().lerp(to,.5);
  const tube = drum(g,finish,center.x,center.y,center.z,radius,delta.length(),10);
  tube.quaternion.setFromUnitVectors(up,delta.normalize());
}

// Trim the adjoining pipes to the tangents. Each bend has its own bounds,
// so the rail can turn onto the gallery without closing the stair opening.
function bend(g, corner, incoming, outgoing, trim) {
  const a = corner.clone().addScaledVector(incoming,-trim);
  const b = corner.clone().addScaledVector(outgoing,trim);
  const curve = new QuadraticBezierCurve3(a,corner,b);
  g.add(new Mesh(new TubeGeometry(curve,5,.017,10),material('edge')));
  return [a,b];
}

function grip(g, from, to) {
  const axis = to.clone().sub(from).normalize();
  pipe(g,from,to,.021,'black');
  for (const [p,sign] of [[from,-1],[to,1]]) {
    pipe(g,p,p.clone().addScaledVector(axis,sign*.014),.022,'oxide');
  }
}

function guard(g, side) {
  const x = side*stairWidth/2;
  const supports = [stairWidth/2,1.6,2.67,3.78];
  const a = start+.025, b = top+.075, outer = side*supports.at(-1);
  const base = new Vector3(x,a,1.04), turn = new Vector3(x,b,height+1.04);
  const endPost = new Vector3(outer,b,turn.z);
  const slope = turn.clone().sub(base).normalize(), across = new Vector3(side,0,0);
  const [foot,rise] = bend(g,base,up,slope,.09);
  const [crest,landing] = bend(g,turn,slope,across,.056);
  const [endGrip,returnTop] = bend(g,endPost,across,up.clone().negate(),.09);
  pipe(g,rise,crest,.017);
  pipe(g,landing,endGrip,.017);
  // The intermediate rail is bare tubing below the insulated handholds.
  pipe(g,new Vector3(x,a,.52),new Vector3(x,b,height+.52),.012,'steel');
  pipe(g,new Vector3(x,b,height+.52),new Vector3(outer,b,height+.52),.012,'steel');
  const post = (u,v,z,to) => {
    pipe(g,new Vector3(u,v,z),to,.017);
    drum(g,'steel',u,v,z+.011,.048,.022,10);
    drum(g,'slate',u,v,z+.042,.034,.056,10,.021);
    drum(g,'steel',u,v,to.z-.018,.021,.036,10);
  };
  post(x,a,.05,foot);
  post(x,(a+b)/2,height/2+.09,base.clone().lerp(turn,.5));
  post(x,b,height,new Vector3(x,b,turn.z-.008));
  post(outer,b,height,returnTop);

  for (const t of [0,.5]) grip(g,base.clone().lerp(turn,t+.051),base.clone().lerp(turn,t+.449));
  for (let i=1;i<supports.length;i++) {
    const u = supports[i-1], v = supports[i];
    if (i<supports.length-1) post(side*v,b,height,new Vector3(side*v,b,turn.z));
    grip(g,new Vector3(side*(u+.12),b,turn.z),new Vector3(side*(v-.12),b,turn.z));
  }
}

// Flush access panels with a captive pull at the forward edge.
function panel(g, x, y, z, width, depth) {
  block(g,'slate',x,y,z-.007,width,depth,.014);
  if (x===0) return; // Keep the central landing clear of fittings.
  const v = y-depth/2+.148;
  block(g,'black',x,v,z+.0005,.126,.038,.002);
  block(g,'steel',x,v,z+.002,.092,.017,.002);
}

// Low-profile air returns with a removable, clipped cover.
function grating(g, x, y, z, width, depth) {
  const w = width/2, d = depth/2;
  block(g,'black',x,y,z+.002,width,depth,.006);
  loft(g,'steel',[
    [z+.004,x,y,w-.005,d-.005,.026],
    [z+.01,x,y,w-.011,d-.011,.026],
  ]);
  for (const s of sides) {
    const v = y+s*(d-.064);
    block(g,'black',x,v,z+.011,.24,.043,.003);
    block(g,'edge',x,v,z+.014,.181,.018,.006);
    for (let i=-3;i<=3;i++) {
      block(g,'black',x+i*width/9,y+s*d*.425,z+.011,width*.053,d*.51,.003);
    }
  }
}

function stringer(g, side) {
  const x = side*stairWidth/2;
  const pitch = Math.atan2(height,top-start);
  // Recess the web between two narrow flanges, with its ends seated in
  // the deck shoe and the edge of the landing.
  const a = start+.135, b = top-.009;
  const y = (a+b)/2, z = (y-start)*Math.tan(pitch)-.049;
  const length = (b-a)/Math.cos(pitch);
  block(g,'slate',x,y,z,.036,length,.142).rotation.x = pitch;
  for (const s of sides) {
    block(g,'steel',x,y,z,.082,length,.014).rotateX(pitch).translateZ(s*.072);
  }
  block(g,'steel',x,start+.094,.046,.116,.222,.027);
}

function deckAndStairs(g) {
  const y = (top+end)/2;
  const frame = height-underside-.086;
  block(g,'black',0,y,underside+frame/2,2*halfWidth,end-top,frame);
  block(g,'steel',0,y,height-.043,2*halfWidth,end-top,.086);
  for (let i=-4; i<=4; i++) {
    for (const s of sides) {
      panel(g,i*.85,y+s*(end-top)/4,height+.0045,.842,(end-top)/2-.012);
    }
  }
  // Folded tread trays with non-slip inserts, a brushed leading edge and
  // small markers on the first, last and intermediate steps.
  const count=12, rise=height/count, run=(top-start)/count;
  for (let n=0;n<count;n++) {
    const v = start+(n+.5)*run, z = (n+1)*rise;
    const nose = v-run/2;
    // Stop the last tray exactly at the leading edge of the gallery.
    block(g,'steel',0,v-.004,z-.024,stairWidth,run+.008,.048);
    block(g,'black',0,v,z+.001,stairWidth-.105,run-.042,.008);
    block(g,'edge',0,nose,z-.008,stairWidth-.078,.029,.021);
    for (const s of sides) {
      block(g,'slate',0,v+s*.039,z+.005,stairWidth-.169,.013,.004);
      block(g,'oxide',s*.558,nose-.015,z-.008,.077,.004,.014);
      drum(g,'steel',s*(stairWidth/2+.021),v+run/2-.055,z-.039,.012,.01,6).rotation.y = Math.PI/2;
      if (n%4===0 || n===count-1) {
        block(g,'black',s*.558,nose-.01,z-.032,.084,.011,.021);
        block(g,'hot',s*.558,nose-.016,z-.032,.052,.004,.008).material = task;
      }
    }
  }
  for (const side of sides) {
    stringer(g,side);
    grating(g,side*2.55,10.38,height+.005,.65,.57);
  }
  // The crew simulator resolves this whole volume as one stair and a
  // two-sided slab. The railings added later remain individual colliders.
  for (const mesh of g.children) mesh.userData.walkSurface = true;
}

export function watchFloor(g) {
  const work = new Group();
  deckAndStairs(work);
  g.add(...work.children.slice());
  block(g,'black',0,8,.01,7.9,9.97,.02);
  for (let i=-3;i<=3;i++) {
    for (const j of [4.02,6,7.98,9.96,11.94]) {
      panel(g,i*1.12,j,.034,1.111,1.969);
    }
  }
  for (const s of sides) {
    for (const v of [4.02,6]) grating(g,s*2.24,v,.034,.58,.8);
    grating(g,s*3.36,6,.034,.55,.72);
    grating(g,s*1.12,7.98,.034,.55,.72);

    // Two hooded task lights above each recessed station.
    for (const u of [1.3,2.8]) {
      block(g,'steel',s*u,10.04,underside-.023,.87,.122,.046);
      block(g,'black',s*u,10.04,underside-.048,.801,.078,.016);
      block(g,'hot',s*u,10.04,underside-.057,.68,.028,.006).material = task;
    }
    for (const v of [10.86,11.62,12.38]) {
      block(g,'black',s*2.23,v,underside-.033,3.24,.069,.066);
    }
    // Removable edge guards, with warning paint confined to the joins.
    for (const u of [1.28,2.3,3.32]) {
      block(g,'slate',s*u,top-.01,height-.103,1.008,.049,.184);
      block(g,'steel',s*u,top-.036,height-.061,.971,.013,.028);
      for (const t of sides) {
        block(g,'oxide',s*(u+t*.423),top-.036,height-.125,.033,.008,.085).rotation.y=-s*t*.52;
        block(g,'edge',s*(u+t*.454),top-.044,height-.061,.018,.005,.017);
      }
    }
    guard(g,s);
  }
}
