import { Group, Vector3 } from 'three';
import { block, drum, material } from '../battlecruiser-precursor/forms.mjs';

// The ship and the crew integrator use the same stair pitch and landing.
export const watchPlatform = {
  halfWidth:3.87, start:7.25, top:9.72, end:12.94, height:2.65, stairWidth:1.38, underside:2.44,
};
const { halfWidth, start, top, end, height, stairWidth, underside } = watchPlatform;
const sides = [-1,1];
const up = new Vector3(0,0,1);

function pipe(g, a, b, r, finish='edge') {
  const from = new Vector3(...a), to = new Vector3(...b);
  const delta = to.clone().sub(from);
  const center = from.lerp(to,.5);
  const tube = drum(g,finish,center.x,center.y,center.z,r,delta.length(),10);
  tube.quaternion.setFromUnitVectors(up,delta.normalize());
  return tube;
}

// Recessed return grilles double as foot restraints. Only the two end
// markers light up, keeping reflections off the chart and console glass.
function grating(g, x, y, z, width, depth, slots) {
  block(g,'black',x,y,z+.004,width,depth,.011);
  block(g,'plate',x,y,z+.011,width-.038,depth-.038,.009);
  const pitch = (width-.11)/slots;
  for (const s of sides) {
    const v = y+s*(depth/2-.061);
    block(g,'steel',x,v,z+.017,width-.124,.041,.009);
    block(g,'hot',x+s*(width/2-.116),v,z+.022,.081,.017,.004);
    for (let i=0;i<slots;i++) {
      const u = x+(i+.5-slots/2)*pitch;
      block(g,'black',u,y+s*depth*.2,z+.016,pitch*.59,depth*.245,.005);
    }
  }
}

function deckAndStairs(g) {
  const y = (top+end)/2;
  block(g,'black',0,y,(height+underside)/2,2*halfWidth,end-top,height-underside);
  block(g,'steel',0,y,height-.043,2*halfWidth,end-top,.086);
  for (let i=-4; i<=4; i++) {
    block(g,'slate',i*.85,y,height,.839,end-top-.04,.009);
  }
  // The stairwell is open between stringers. The tread edges carry
  // contrasting anti-slip noses and a warm locator on either side.
  const count=12, rise=height/count, run=(top-start)/count;
  for (let n=0;n<count;n++) {
    const v = start+(n+.5)*run, z = (n+1)*rise;
    block(g,'steel',0,v,z-.037,stairWidth,run+.025,.074);
    block(g,'black',0,v,z+.001,stairWidth-.05,run-.027,.009);
    block(g,'edge',0,v-run*.5,z-.017,stairWidth,.04,.034);
    for (const s of sides) {
      block(g,'hot',s*.556,v-run*.5-.021,z-.019,.095,.008,.019);
      block(g,'plate',0,v+s*.035,z+.006,stairWidth-.209,.024,.004);
    }
  }
  for (const s of sides) {
    const x = s*stairWidth/2;
    const rail = block(g,'slate',x,(start+top)/2,height/2+.07,.124,Math.hypot(top-start,height),.18);
    rail.rotation.x = Math.atan2(height,top-start);
    for (let i=0;i<3;i++) {
      const a = i/3, b = a+.28;
      pipe(g,[x-s*.066,start+a*(top-start),height*a+.07],[x-s*.066,start+b*(top-start),height*b+.07],.016,'lamp');
    }
  }
  for (const s of sides) grating(g,s*2.86,10.19,height+.005,.7,.57,8);
  // The crew simulator resolves this whole volume as one stair and a
  // two-sided slab. The railings added later remain individual colliders.
  for (const mesh of g.children) mesh.userData.walkSurface = true;
}

export function watchFloor(g) {
  const work = new Group();
  deckAndStairs(work);
  g.add(...work.children.slice());
  const red = material('hot').clone();
  red.color.setHex(0xaa2016);
  red.emissive.setHex(0xff452d);
  red.emissiveIntensity = 1.55;
  red.name = 'Operations task lighting';
  block(g,'slate',0,8,.01,7.9,9.97,.02);
  for (let i=-3;i<=3;i++) {
    for (const j of [4.02,6,7.98,9.96,11.94]) {
      block(g,'steel',i*1.12,j,.023,1.108,1.966,.022);
    }
  }
  for (const s of sides) {
    const x = s*stairWidth/2;
    for (const v of [3.78,4.86,5.94,7.02]) grating(g,s*1.74,v,.034,.68,.96,9);
    for (const v of [4.17,5.25,6.33]) grating(g,s*3.39,v,.034,.65,.86,7);

    // Red task light under the overhang washes only the recessed stations.
    for (const u of [1.3,2.8]) {
      block(g,'black',s*u,10.04,underside-.043,1.3,.24,.086);
      block(g,'hot',s*u,10.04,underside-.089,1.18,.077,.014).material = red;
    }
    for (const v of [10.86,11.62,12.38]) {
      block(g,'black',s*2.23,v,underside-.048,3.24,.1,.096);
    }
    // Removable edge guards, with warning paint confined to the joins.
    for (const u of [1.28,2.3,3.32]) {
      block(g,'plate',s*u,top-.01,height-.103,1.002,.069,.184);
      block(g,'black',s*u,top-.048,height-.103,.935,.018,.119);
      block(g,'hot',s*u,top-.059,height-.103,.43,.012,.026).material = red;
      for (const t of sides) {
        for (const offset of [.319,.405]) {
          block(g,'oxide',s*(u+t*offset),top-.062,height-.103,.042,.017,.105).rotation.y=-s*t*.52;
        }
      }
    }
    // Insulated grip sections end at the bare metal joints. The top
    // rail returns to the platform just inside the pressure shell.
    const a = start+.025, b = top+.075, c = height+1.04;
    for (const v of [a,(a+b)/2,b]) {
      const z = (v-a)/(b-a)*height;
      pipe(g,[x,v,z],[x,v,z+1.04],.036);
      drum(g,'black',x,v,z+.105,.061,.14,12);
      drum(g,'oxide',x,v,z+.972,.042,.071,8);
    }
    for (const z of [.52,1.04]) {
      pipe(g,[x,a,z],[x,b,height+z],.037);
      pipe(g,[x,b,height+z],[s*3.78,b,height+z],.038);
    }
    pipe(g,[s*3.78,b,c],[s*3.78,b,height+.06],.034);
    for (const t of [.25,.75]) {
      const point = k => [x,a+(b-a)*k,1.04+k*height];
      pipe(g,point(t-.201),point(t+.201),.043,'black');
      for (const d of [-.2,.2]) pipe(g,point(t+d-.006),point(t+d+.006),.045,'oxide');
    }
    for (const u of [1.15,2.13,3.22]) {
      pipe(g,[s*(u-.322),b,c],[s*(u+.322),b,c],.042,'black');
    }
    for (const u of [1.6,2.67]) {
      pipe(g,[s*u,b,height],[s*u,b,c],.036);
      drum(g,'black',s*u,b,height+.065,.068,.11,12);
    }
  }
}
