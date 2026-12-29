import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { loft, material } from './kit.mjs';

// Local dimensions in mm on the +X leg. Rows run ankle to knee, columns
// run around the outside from the front. Mirror the winding with the leg.
const point = (x,y,z) => new Vector3(x,y,z);
function surface({g,side}, finish, rows, loop=false, flat=false) {
  const positions = [], triangles = [], n = rows[0].length;
  for (const row of rows) {
    const start = positions.length / 3;
    for (const p of row) positions.push(side*p.x/1000,p.y/1000,p.z/1000);
    if (!start) continue;
    for (let j=0; j<n-(loop ? 0 : 1); j++) {
      const a = start+j, b = start+(j+1)%n;
      triangles.push(a-n,b-n,b, a-n,b,a);
    }
  }
  if (side < 0) triangles.reverse();
  const geo = new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setIndex(triangles);
  const shell = flat ? geo.toNonIndexed() : geo;
  shell.computeVertexNormals();
  g.add(new Mesh(shell,material(finish)));
}

// The lip rolls off the face, then returns into the dark backing. Keep the
// face and the lip on separate smoothing groups for a sharp specular line.
function lip(leg, rim, inside, accent) {
  const back = rim.map(inside);
  if (!leg.hero) return surface(leg,'shadow',[back,rim],true,true);
  const bevel = rim.map((p,i) => {
    const across = rim[(i+1)%rim.length].clone().sub(rim[(i+rim.length-1)%rim.length]);
    const out = p.clone().sub(back[i]).normalize();
    return p.clone().addScaledVector(across.cross(out).normalize(),1.1).addScaledVector(out,-1.25);
  });
  surface(leg,accent,[bevel,rim],true,true);
  surface(leg,'shadow',[back,bevel],true,true);
}

function panel(leg, rows, inside, accent='plate', finish='plate') {
  surface(leg,finish,rows);
  const sides = rows.slice(1,-1);
  const rim = [...rows[0],...sides.map(r=>r.at(-1)),...rows.at(-1).slice().reverse(),
    ...sides.reverse().map(r=>r[0])];
  lip(leg,rim,inside,accent);
}

// Calf fullness peaks behind the ankle axis. The lateral crest and cut at
// the back of the boot need independent profiles at every azimuth.
// [z, x centre, half width, front y, rear y]
const form = [
  [220,194,61,-28,108], [276,194,65,-23,122], [302,194,68,-19,133],
  [340,191,74,-27,127], [400,190,84,-35,128], [470,186,89,-46,134],
  [508,183,86,-49,130], [550,179,80,-55,121], [585,174,76,-62,104],
  [630,168,72,-72,87],
];
function calf(deg,z,offset=0) {
  const k = form.findIndex(r=>r[0]>=z);
  const a = form[k-1], b = form[k];
  const t = (z-a[0])/(b[0]-a[0]);
  const [,cx,rx,front,rear] = a.map((v,i)=>v+(b[i]-v)*t);
  const rad = deg*Math.PI/180;
  const curve = v => Math.sign(v)*Math.abs(v)**.89;
  return point(cx+(rx+offset)*curve(Math.sin(rad)),
    (front+rear)/2-((rear-front)/2+offset)*curve(Math.cos(rad)),z);
}

function shin(leg) {
  const {hero} = leg;
  const recess = p => point(183,42,p.z).lerp(p,.76);
  // Continuous backing cut high at the Achilles damper. The aperture for
  // the knee flexor slopes from the outer lip toward the back of the leg.
  const cuts = [
    [0,232,558],[28,232,559],[55,239,579],[90,268,604],[112,292,602],
    [145,319,565],[180,326,554],[210,321,555],[236,299,571],
    [270,262,565],[305,238,556],[334,232,556],[360,232,558],
  ];
  const stations = [];
  for (let i=0; i<cuts.length-1; i++) {
    const steps = hero ? 4 : 1;
    for (let j=0; j<steps; j++) stations.push(cuts[i].map((v,k)=>v+(cuts[i+1][k]-v)*j/steps));
  }
  const rings = (hero ? [0,.1,.2,.32,.42,.53,.61,.68,.76,.84,.93,1] : [0,.37,.69,1])
    .map(t=>stations.map(([deg,low,high])=>calf(deg,low+t*(high-low))));
  surface(leg,'plate',rings,true);
  lip(leg,rings[0],recess,'plate');
  lip(leg,rings.at(-1).slice().reverse(),recess,'copper');

  // Independent top/bottom control points keep the diagonal chevron sharp
  // across the anterior ridge. The outside end flares up below the knee.
  const skirt = [
    [-61,447,-57,562],[-39,414,-31,556],[-11,388,-6,558],[13,363,16,558],
    [34,388,37,564],[56,437,58,589],[75,487,80,615],[96,529,106,622],
  ];
  const front = [];
  for (let i=0; i<skirt.length; i++) {
    if (i && hero) for (const t of [.25,.5,.75]) front.push(skirt[i-1].map((v,k)=>v+(skirt[i][k]-v)*t));
    front.push(skirt[i]);
  }
  const crown = (hero ? [0,.14,.3,.46,.6,.75,.88,1] : [0,.44,1])
    .map(t=>front.map(([l,a,r,b])=>calf(l+(r-l)*t,a+(b-a)*t,5.5)));
  panel(leg,crown,recess,'copper');
  if (hero) {
    // A fine expansion seam runs from the medial cut to the instep.
    const seam = rings.slice(0,6).map(row=>{
      const p = row.at(-2);
      const left = p.clone().lerp(row.at(-3),.08);
      const right = p.clone().lerp(row.at(-1),.08);
      left.y -= .25;
      right.y -= .25;
      return [left,right];
    });
    surface(leg,'shadow',seam);
  }

  // Posterior splint narrows above the boot hinge.
  const rear = [
    [316,149,193],[367,144,197],[421,138,201],[465,137,207],
    [501,138,215],[552,137,218],[581,132,211],
  ].filter((_,i)=>hero || i%2===0);
  panel(leg,rear.map(([z,a,b],i)=>Array.from({length:hero ? 12 : 4},(_,j)=>{
    const t = j/(hero ? 11 : 3);
    return calf(a+t*(b-a),z-(i===rear.length-1 ? 21*t : 0),4);
  })),recess);
}

// The patella is three interlocking pieces. The narrow spine sits proud of
// the medial wing and pitches farther forward as it rises past the socket.
function kneecap(leg) {
  const {hero} = leg;
  const mount = p => point(162,-32,p.z).lerp(p,.56);
  const shell = rows => {
    const face = rows.map(row=>row.map(([x,y,z])=>point(x,y+(735-z)*.08,z)));
    panel(leg,face,mount,'copper');
  };
  shell([
    [[105,-51,582],[124,-72,569],[148,-79,569],[171,-80,570]],
    [[96,-62,612],[114,-87,611],[145,-101,611],[174,-103,611]],
    [[78,-62,652],[106,-105,653],[141,-118,653],[172,-117,652]],
    [[78,-66,672],[109,-110,678],[139,-128,685],[173,-126,686]],
    [[109,-99,717],[124,-116,718],[138,-134,719],[169,-133,719]],
  ]);
  shell([
    [[191,-83,568],[210,-74,569],[219,-51,579]],
    [[190,-102,610],[220,-85,615],[235,-45,619]],
    [[187,-119,658],[226,-94,656],[248,-51,652]],
    [[185,-129,692],[221,-107,686],[246,-59,676]],
    [[181,-132,725],[201,-126,724],[231,-80,700]],
  ]);
  shell([
    [[151,-85,555],[178,-84,557],[210,-74,560]],
    [[149,-109,591],[178,-107,592],[213,-94,596]],
    [[146,-129,641],[176,-128,641],[211,-113,644]],
    [[142,-141,687],[173,-141,687],[206,-127,687]],
    [[139,-148,735],[170,-147,735],[198,-135,734]],
  ]);

  // The bronze knee stays and rear tension straps wind in opposite
  // directions, terminating under the pivot even at full compression.
  // [z, centre x/y, radii x/y, angle from front]
  const bronze = [
    [579,174,22,77,85,58], [614,170,11,80,85,74],
    [653,165,0,85,88,86], [692,161,-14,88,92,89],
    [706,158,-19,89,94,90], [716,156,-21,87,88,91],
    [725,156,-24,84,77,90],
  ];
  const rear = [
    [554,177,31,79,84,171], [590,174,22,78,87,163],
    [625,169,9,81,90,151], [665,164,-6,84,92,134],
    [698,160,-16,84,91,116], [714,158,-21,84,86,102],
    [725,156,-24,81,72,92],
  ];
  const backing = p=>point(162,-10,p.z).lerp(p,.78);
  for (const side of [-1,1]) {
    function strap(path,width,exponent) {
      const curve = v=>Math.sign(v)*Math.abs(v)**exponent;
      const n = hero ? 6 : 2;
      return path.map(([z,x,y,rx,ry,angle])=>Array.from({length:n+1},(_,i)=>{
        const a = (side*angle+(2*i/n-1)*width)*Math.PI/180;
        return point(x+rx*curve(Math.sin(a)),y-ry*curve(Math.cos(a)),z);
      }));
    }
    panel(leg,strap(bronze,10,1),backing,'shadow','copper');
    if (hero) panel(leg,strap(rear,7,.8),backing,'shadow','plate');
  }
}

function radialProfile(center,axis,n) {
  const u = point(0,1,0).cross(axis).normalize(), v = axis.clone().cross(u);
  return (d,r) => Array.from({length:n},(_,i)=>{
    const angle = i*2*Math.PI/n;
    return center.clone().addScaledVector(axis,d)
      .addScaledVector(u,r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle));
  });
}

// The bellows follow the knee pin, exposing successive folds as the
// patella rotates out from under the thigh cuff. Taper into the side stays.
function kneeSeal(leg) {
  const pin = point(156,-24,725);
  const rows = [];
  for (let i=0; i<=24; i++) {
    const a = (i*4.5-4)*Math.PI/180;
    const r = [94,99,100,99][i%4];
    rows.push(Array.from({length:17},(_,j)=>{
      const t = (j-8)*Math.PI/17;
      const d = r*Math.cos(t);
      return point(pin.x+82*Math.sin(t),pin.y-d*Math.cos(a),pin.z+d*Math.sin(a));
    }));
  }
  surface(leg,'rubber',rows);

  // Stepped outboard bearing with a recessed race around the pin.
  const rim = radialProfile(pin,point(1,0,0),20);
  surface(leg,'rubber',[rim(74,22),rim(95,22),rim(97,20),rim(97,18)],true);
  surface(leg,'edge',[rim(97,18),rim(99,17),rim(99,14)],true);
  surface(leg,'shadow',[rim(99,14),rim(97,13),rim(97,8)],true);
  surface(leg,'plate',[rim(97,8),rim(100,7),rim(100,.1)],true);
}

// The angular vane forms a heat shield over the outboard manoeuvring jet.
// The axis and the 11 mm opening also locate the plume in the rig.
function thruster(leg) {
  const {hero} = leg;
  const vane = [
    [[257,1,361],[279,8,357],[302,16,373],[303,47,373],[284,55,357],[254,62,364]],
    [[256,-8,391],[281,-5,392],[315,10,395],[314,47,395],[296,65,392],[261,73,393]],
    [[263,0,426],[278,2,427],[302,15,428],[301,46,429],[286,57,431],[264,68,435]],
    [[260,12,495],[268,12,495],[276,19,496],[276,44,495],[269,52,494],[259,54,494]],
  ].map(row=>row.map(p=>point(...p)));
  for (let i=0; i<5; i++) {
    const face = vane.map(row=>row.slice(i,i+2));
    surface(leg,i===0 || i===4 ? 'shadow':'plate',face.slice(1));
    surface(leg,'shadow',face.slice(0,2));
    if (hero && (i===1 || i===3)) {
      // Paired side ports sit flush to the two compound bevels on the cowl.
      const [[a,b],[c,d]] = face;
      const u = b.clone().sub(a).add(d).sub(c).normalize();
      const axis = u.clone().cross(c.clone().sub(a).add(d).sub(b)).normalize();
      const center = a.clone().add(b).add(c).add(d).multiplyScalar(.25);
      const port = radialProfile(center,axis,16);
      surface(leg,'edge',[port(-3,8.6),port(2,7.4)],true);
      surface(leg,'copper',[port(2,7.4),port(2,6.4)],true);
      surface(leg,'rubber',[port(2,6.4),port(.9,5),port(.8,.1)],true);
    }
  }
  const top = vane.at(-1);
  surface(leg,'plate',[top,top.map(p=>point(p.x-6,p.y,p.z+6))]);
  surface(leg,'shadow',[vane[0].map(p=>point(p.x-23,p.y,p.z+1)),vane[0]]);

  const axis = point(.29,.03,-.9566).normalize();
  const u = point(0,1,0).cross(axis).normalize(), v = axis.clone().cross(u);
  const n = hero ? 24 : 8;
  const ring = (d,r) => Array.from({length:n},(_,i)=>{
    const angle = i*2*Math.PI/n;
    return point(286,31,360).addScaledVector(axis,d)
      .addScaledVector(u,r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle));
  });
  surface(leg,'shadow',[ring(-37,20),ring(-4,15)],true);
  surface(leg,'edge',[ring(-4,15),ring(0,14)],true);
  surface(leg,'copper',[ring(0,14),ring(0,11)],true);
  surface(leg,'rubber',[ring(0,11),ring(-11,7),ring(-12,.2)],true);
}

export function greave(g,side,hero) {
  const leg = {g,side,hero};
  loft(g,'weave',[
    [.145,.054,.065,side*.188,.033],[.242,.054,.061,side*.194,.046],
    [.332,.058,.066,side*.191,.052],[.463,.074,.079,side*.186,.046],
    [.545,.071,.077,side*.179,.033],[.590,.072,.081,side*.174,.022],
    [.625,.075,.083,side*.169,.009],[.664,.078,.086,side*.164,-.006],
    [.704,.079,.086,side*.159,-.018],[.727,.074,.081,side*.156,-.023],
    [.75,.063,.071,side*.156,-.027],[.768,.042,.053,side*.156,-.027],
  ],hero ? 32 : 10);
  shin(leg);
  kneecap(leg);
  if (hero) kneeSeal(leg);
  thruster(leg);
}
