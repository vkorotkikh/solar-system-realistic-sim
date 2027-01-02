// The backplate straddles the Goliath pack. The seat pan is 700 mm above
// deck and the tread supports the soles 130 mm above deck.
import * as T from 'three';
import { deploymentAt } from './deployment.mjs';
import { grain } from './vessel.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const frame=0x435058, steel=0xaab5b7, black=0x141b1f, rubber=0x43484b, trim=0xb34e25;
const quarter=Math.PI/2, sides=[-1,1], guideHeight=1.537;
const {smoothstep}=T.MathUtils;

// Use a continuous strip over the shoulder and around the pauldron. Keep
// the two rows of stitching aligned when the belt turns towards the latch.
export function restraints(group,texture,name='Four-point restraints') {
  const positions=[],uv=[],indices=[];
  const weave=texture(96,192,ctx=>{
    const tape=ctx.createLinearGradient(0,0,96,0);
    for (const [u,color] of [[0,'#49261b'],[.08,'#e5884a'],[.13,'#8c391d'],
      [.18,'#b54b25'],[.82,'#bd5426'],[.87,'#913e1f'],[.92,'#d87940'],[1,'#49261b']]) {
      tape.addColorStop(u,color);
    }
    ctx.fillStyle=tape;
    ctx.fillRect(0,0,96,192);
    for (let y=0;y<192;y+=2) {
      ctx.fillStyle=y%4 ? '#2319143a' : '#ffdfaa32';
      ctx.fillRect(0,y,96,1);
      for (let x=0;x<96;x+=6) ctx.fillRect(x+y%4,y,3,2);
    }
    ctx.fillStyle='#ffd593';
    for (const x of [10,84]) for (let y=0;y<192;y+=9.6) ctx.fillRect(x,y,2,6);
  });
  if (weave) weave.wrapT=T.RepeatWrapping;
  function belt(s,y,d,points,waist=false) {
    const start=positions.length/3;
    const path=new T.CatmullRomCurve3(points.map(([x,v,z])=>new T.Vector3(s*x,y+d*v,z)));
    const length=path.getLength(), steps=Math.ceil(length/.04);
    const axis=waist ? new T.Vector3(0,0,1) : new T.Vector3(0,1,0);
    for (let i=0;i<=steps;i++) {
      const u=i/steps,p=path.getPointAt(u),t=path.getTangentAt(u);
      const w=axis.clone().addScaledVector(t,-t.dot(axis)).normalize();
      const out=w.clone().cross(t).multiplyScalar(waist ? -s*d : s);
      // Bank the outside edge down onto the pauldron while the inside
      // rides over the raised piping of the vest's shoulder strap.
      const bank=.46*smoothstep(p.z,1.48,1.59)*(1-smoothstep(Math.abs(p.x),1.96,2.14));
      w.addScaledVector(out,-d*bank).normalize();
      // Chamfer the bound edges so the tape keeps a visible thickness
      // as the player looks edge-on at the tops of the shoulders.
      for (const v of [-.036,-.032,.032,.036]) {
        const edge=Math.abs(v)===.036;
        positions.push(...p.clone().addScaledVector(w,v).addScaledVector(out,edge ? 0 : .003).toArray());
        uv.push(.5+v/.072,u*length/.144);
        const a=positions.length/3-1;
        if (i && v>-.036) indices.push(a-5,a-4,a-1,a-1,a-4,a);
      }
    }
    return {start,steps};
  }
  function finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const web=new T.Mesh(g,new T.MeshStandardMaterial({
      map:weave,color:weave ? 0xffffff : trim,roughness:.83,side:T.DoubleSide,
    }));
    web.name=name;
    group.add(web);
    return web;
  }
  return {belt,finish};
}

// Both the fixed and retracting belts start on the same guides. The two
// chest magazines push the strap on the Marine's left farther forward.
export function securedBelts(belt,s,y,d) {
  const spare=s*d<0, x=spare ? 1.699 : 1.755;
  belt(s,y,d,[[2.295,.245,guideHeight],[2.247,.245,guideHeight],[2.086,.234,1.611],
    [2.043,.229,1.631],[1.998,.226,1.638],[1.948,.229,1.626],
    [1.895,.208,1.602],[1.85,.174,1.566],[1.814,.15,1.528],
    [spare ? 1.753 : 1.798,.135,1.481],[x,.13,1.443],[x,.116,1.327],
    [spare ? 1.693 : 1.715,.095,1.26],[1.707,.056,1.171],[1.692,.038,1.145]]);
  belt(s,y,d,[[2.267,.391,.825],[2.082,.33,.928],[1.941,.277,1.031],
    [1.833,.242,1.081],[1.707,.15,1.121],[1.691,.061,1.137]],true);
  return x;
}

function upholstery(texture) {
  const map=texture(384,384,c=>{
    // Tension along the seams, stitched piping and a fine woven centre.
    const panel=c.createRadialGradient(188,172,55,192,192,242);
    panel.addColorStop(0,'#fbfbf7');
    panel.addColorStop(.78,'#c6c9c9');
    panel.addColorStop(1,'#616d78');
    c.fillStyle=panel;
    c.fillRect(0,0,384,384);
    for (let i=0;i<384;i+=4) {
      c.fillStyle='#43495129';
      c.fillRect(i,0,1,384);
      c.fillRect(0,i,384,1);
    }
    for (const [inset,width,color] of [[24,10,'#545b62'],[22,3,'#ecece8'],[34,2,'#eee8dd']]) {
      if (inset===34) c.setLineDash([8,4]);
      c.lineWidth=width;
      c.strokeStyle=color;
      c.beginPath();
      c.roundRect(inset,inset,384-inset*2,384-inset*2,30);
      c.stroke();
    }
    grain(c,.17,'source-over');
  });
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.034,roughness:.87});
}

function bootShadows(batch,texture,occupied) {
  const map=texture(128,64,c=>{
    c.scale(2,1);
    const shade=c.createRadialGradient(32,32,8,32,32,32);
    shade.addColorStop(0,'#020408');
    shade.addColorStop(.46,'#020408ce');
    shade.addColorStop(1,'transparent');
    c.fillStyle=shade;
    c.fillRect(0,0,64,64);
  });
  if (!map) return;
  const soles=[];
  for (const {s,y} of occupied) for (const d of sides) {
    soles.push([0xffffff,1.495*s,y+.286*d,.1303,.58,.333,1,0,0,-s*d*.08]);
  }
  batch(soles,new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false,
  })).name='Boot rail shadows';
}

export function jumpSeats({group,boxes,pads,pipes,lamps,halos,batch},texture) {
  const occupied=[],stationary=[],cushions=[];
  const {belt,finish}=restraints(group,texture);
  for (const s of sides) for (let i=0;i<4;i++) {
    const y=9.14+i*1.2, seated=i<3;
    // Moving riders supply their own belts. Leave no cast-in hardware
    // or contact shadows suspended over the empty seat after release.
    const deploying=deploymentAt(s,y);
    if (seated) {
      const station={s,y};
      occupied.push(station);
      if (!deploying) stationary.push(station);
    }
    boxes.push([black,2.423*s,y,1.317,.13,1.024,2.04],
      [frame,2.343*s,y,1.446,.073,.866,1.74],
      [frame,2.034*s,y,.557,.705,.92,.091],
      [black,1.677*s,y,.554,.035,.803,.083],
      [trim,1.652*s,y,.556,.027,.204,.025],
      [black,1.506*s,y,.059,.59,.932,.11],
      [frame,1.207*s,y,.066,.028,.934,.104],
      [black,1.199*s,y,.06,.014,.49,.051]);
    lamps.push([0x92d3f0,1.193*s,y,.06,.006,.392,.023]);
    for (let j=-4;j<=4;j++) boxes.push([frame,s*(1.504+.06*j),y,.122,.029,.882,.016]);
    cushions.push([black,2.047*s,y,.615,.681,.859,.088],
      [rubber,2.345*s,y,1.21,.086,.675,1.027],
      [rubber,2.256*s,y,1.89,.212,.504,.353]);

    // A recessed light and latch telltale behind the padded brow.
    pads.push([frame,2.26*s,y,2.247,.382,.98,.18],
      [black,2.082*s,y,2.242,.067,.89,.117]);
    boxes.push([rubber,2.046*s,y,2.238,.011,.632,.066]);
    for (const j of [-1,0,1]) lamps.push([0xdcfaff,2.04*s,y+j*.191,2.238,.014,.177,.034]);
    lamps.push([seated ? 0x80ebbd : 0xff9635,2.041*s,y+.373,2.24,.024,.061,.049]);
    halos.push([0x365969,2.023*s,y,2.238,.188,.861,1,0,-s*quarter]);

    for (const d of sides) {
      const rail=y+d*.451;
      // The two telescoping guide rods end at the pan hinges. Tie the
      // diagonal struts to the same rails that carry the boot support.
      pipes.push([steel,2.288*s,rail,1.402,.026,1.69,.026,quarter],
        [black,2.288*s,rail,.944,.045,.691,.045,quarter],
        [trim,2.288*s,rail,1.261,.049,.053,.049,quarter],
        [frame,2.288*s,rail,1.314,.041,.05,.041,quarter],
        [frame,2.249*s,rail,.55,.086,.105,.086],
        [steel,2.249*s,rail+d*.057,.55,.045,.025,.045]);
      boxes.push([frame,2.07*s,rail,.346,.651,.068,.073,0,s*.55],
        [black,2.334*s,rail,.156,.151,.11,.254],
        [frame,2.021*s,rail,.072,.736,.068,.111],
        [frame,2.326*s,rail,2.026,.157,.102,.285],
        [black,2.285*s,rail,1.876,.098,.106,.094],
        [trim,2.123*s,rail,2.247,.115,.082,.14],
        [steel,2.054*s,rail,2.247,.032,.034,.036,.77],
        [steel,1.654*s,y+d*.127,.556,.033,.025,.047],
        [frame,1.647*s,y+d*.311,.554,.032,.124,.04],
        [trim,1.194*s,y+d*.34,.068,.008,.141,.061],
        [steel,1.506*s,rail,.117,.578,.033,.029],
        [black,1.735*s,y+d*.283,.15,.056,.268,.077],
        [frame,1.709*s,y+d*.283,.174,.022,.212,.046]);
      cushions.push([rubber,2.212*s,y+d*.301,1.896,.274,.094,.303,0,0,-s*d*.2],
        [rubber,2.233*s,y+d*.387,.803,.329,.104,.234],
        [rubber,2.039*s,y+d*.198,.65,.655,.387,.10],
        [rubber,2.323*s,y+d*.251,1.196,.116,.156,.815,0,0,-s*d*.18]);
      // Belt guides are set below the head restraint. The empty pair
      // keeps the same anchor locations as the strapped-in Marines.
      const guide=y+d*.245;
      pads.push([black,2.293*s,guide,guideHeight,.078,.156,.1]);
      for (const dz of [-.027,.027]) {
        pipes.push([steel,2.248*s,guide,guideHeight+dz,.009,.128,.009]);
      }
      if (deploying) continue;
      if (seated) {
        const x=securedBelts(belt,s,y,d);
        // The web passes over a keeper between the two steel bars.
        for (const offset of [-.046,.046]) {
          boxes.push([black,(x-.004)*s,y+d*(.121+offset),1.371-offset*.14,.024,.016,.083,d*-.14]);
        }
        for (const dz of [-.031,.031]) {
          boxes.push([steel,(x-.021)*s,y+d*(.121+dz*.14),1.371+dz,.013,.106,.013,d*-.14]);
        }
      } else {
        belt(s,y,d,[[2.295,.245,guideHeight],[2.222,.245,guideHeight],[2.202,.241,1.461],
          [2.232,.265,1.133],[2.222,.27,.91],[2.074,.303,.732]]);
        belt(s,y,d,[[2.262,.389,.825],[2.137,.361,.754],[2.063,.303,.721]],true);
        pads.push([steel,2.066*s,y+d*.304,.736,.109,.103,.038],
          [black,2.038*s,y+d*.304,.755,.027,.078,.016]);
      }
    }
    if (seated && !deploying) {
      pads.push([steel,s*1.688,y,1.149,.052,.155,.118],
        [black,s*1.661,y,1.149,.022,.139,.107]);
      pipes.push([frame,s*1.647,y,1.149,.048,.016,.048,0,0,quarter],
        [black,s*1.636,y,1.149,.037,.009,.037,0,0,quarter]);
      boxes.push([0xc73f24,s*1.623,y,1.149,.022,.069,.027,-.43],
        [steel,s*1.61,y,1.149,.006,.012,.012,.36]);
      for (const d of sides) boxes.push([trim,s*1.648,y+d*.058,1.149,.012,.009,.052]);
    }
  }
  batch(cushions,new RoundedBoxGeometry(1,1,1,1,.18),upholstery(texture)).name='Jump seat pads';
  bootShadows(batch,texture,stationary);
  finish();
  return occupied;
}
