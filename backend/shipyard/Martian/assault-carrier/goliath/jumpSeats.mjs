// The backplate straddles the Goliath pack. The seat pan is 700 mm above
// deck and the tread supports the soles 130 mm above deck.
import * as T from 'three';
import { grain } from './vessel.mjs';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const frame=0x435058, steel=0xaab5b7, black=0x141b1f, rubber=0x2a3135, trim=0xb34e25;
const quarter=Math.PI/2;

// Use a continuous strip over the shoulder and around the pauldron. Keep
// the two rows of stitching aligned when the belt turns towards the latch.
function restraints(group,texture) {
  const positions=[],uv=[],indices=[];
  const weave=texture(64,128,ctx=>{
    ctx.fillStyle='#613323';
    ctx.fillRect(0,0,64,128);
    ctx.fillStyle='#bb461d';
    ctx.fillRect(4,0,56,128);
    for (let y=0;y<128;y+=2) {
      ctx.fillStyle=y%4 ? '#23191438' : '#ffdfaa3d';
      ctx.fillRect(0,y,64,1);
    }
    ctx.fillStyle='#ffd593';
    for (const x of [7,55]) for (let y=0;y<128;y+=8) ctx.fillRect(x,y,2,5);
  });
  if (weave) weave.wrapT=T.RepeatWrapping;
  function belt(s,y,d,points,waist=false) {
    const path=new T.CatmullRomCurve3(points.map(([x,v,z])=>new T.Vector3(s*x,y+d*v,z)));
    const length=path.getLength(), steps=Math.ceil(length/.04);
    const axis=waist ? new T.Vector3(0,0,1) : new T.Vector3(0,1,0);
    for (let i=0;i<=steps;i++) {
      const u=i/steps,p=path.getPointAt(u),t=path.getTangentAt(u);
      const w=axis.clone().addScaledVector(t,-t.dot(axis)).setLength(.036);
      const a=positions.length/3;
      for (const dir of [-1,1]) {
        positions.push(...p.clone().addScaledVector(w,dir).toArray());
        uv.push((dir+1)/2,u*length/.144);
      }
      if (i) indices.push(a-2,a-1,a,a,a-1,a+1);
    }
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
    web.name='Four-point restraints';
    group.add(web);
  }
  return {belt,finish};
}

export function jumpSeats({group,boxes,pads,pipes,lamps,batch},texture) {
  const occupied=[],cushions=[];
  const vinyl=texture(256,256,ctx=>{
    ctx.fillStyle='#f1f3f3';
    ctx.fillRect(0,0,256,256);
    ctx.strokeStyle='#676f77';
    ctx.lineWidth=4;
    ctx.strokeRect(21,21,214,214);
    ctx.setLineDash([5,3]);
    ctx.strokeStyle='#fff';
    ctx.lineWidth=1.5;
    ctx.strokeRect(25,25,206,206);
    grain(ctx,.23,'source-over');
  });
  const {belt,finish}=restraints(group,texture);
  for (const s of [-1,1]) for (let i=0;i<4;i++) {
    const y=9.14+i*1.2, seated=i<3;
    if (seated) occupied.push({s,y});
    boxes.push([black,2.423*s,y,1.542,.13,1.024,2.34],
      [frame,2.343*s,y,1.446,.073,.866,1.74],
      [frame,2.034*s,y,.557,.705,.92,.091],
      [black,1.49*s,y,.058,.598,.932,.112],
      [trim,1.196*s,y,.08,.027,.86,.044]);
    cushions.push([rubber,2.039*s,y,.639,.669,.853,.125],
      [rubber,2.345*s,y,1.21,.086,.675,1.027],
      [black,2.256*s,y,1.89,.212,.504,.353]);
    // Padded brow guard and individual seat telltales.
    pads.push([frame,2.26*s,y,2.263,.382,.98,.186],
      [black,2.082*s,y,2.242,.067,.827,.117]);
    lamps.push([0xdcfaff,2.04*s,y,2.229,.023,.557,.04],
      [seated ? 0x80ebbd : 0xff9635,2.041*s,y+.358,2.24,.024,.067,.06]);
    for (let j=-4;j<=4;j++) boxes.push([frame,s*(1.49+.06*j),y,.122,.029,.882,.016]);
    for (const d of [-1,1]) {
      const rail=y+d*.451;
      pipes.push([steel,2.288*s,rail,1.402,.026,1.69,.026,quarter],
        [black,2.288*s,rail,.944,.045,.691,.045,quarter],
        [trim,2.288*s,rail,1.261,.049,.053,.049,quarter],
        [frame,2.249*s,rail,.55,.086,.105,.086],
        [steel,2.249*s,rail+d*.057,.55,.045,.025,.045]);
      boxes.push([frame,2.07*s,rail,.346,.651,.068,.073,0,s*.55],
        [black,2.327*s,rail,2.052,.178,.106,.247],
        [trim,2.35*s,rail,2.462,.04,.095,.324]);
      cushions.push([rubber,2.212*s,y+d*.301,1.896,.274,.094,.303,0,0,-s*d*.2],
        [rubber,2.233*s,y+d*.387,.803,.329,.104,.234]);
      // Belt guides are set below the head restraint. The empty pair
      // keeps the same anchor locations as the strapped-in Marines.
      const guide=y+d*.23;
      pads.push([black,2.293*s,guide,1.667,.078,.156,.1]);
      for (const dz of [-.027,.027]) {
        pipes.push([steel,2.248*s,guide,1.668+dz,.009,.128,.009]);
      }
      if (seated) {
        belt(s,y,d,[[2.295,.23,1.671],[2.058,.216,1.661],[1.916,.185,1.639],
          [1.807,.153,1.552],[1.763,.124,1.389],[1.779,.095,1.232],[1.79,.035,1.12]]);
        belt(s,y,d,[[2.267,.391,.825],[2.083,.318,.905],[1.876,.222,1.014],
          [1.782,.119,1.077],[1.789,.044,1.112]],true);
        boxes.push([black,1.756*s,y+d*.125,1.389,.022,.092,.081,d*-.18]);
        for (const dz of [-.026,.026]) {
          boxes.push([steel,1.741*s,y+d*(.125+dz*.18),1.389+dz,.013,.104,.014,d*-.18]);
        }
      } else {
        belt(s,y,d,[[2.295,.23,1.671],[2.222,.23,1.667],[2.184,.241,1.549],
          [2.22,.265,1.133],[2.197,.27,.91],[2.074,.303,.732]]);
        belt(s,y,d,[[2.262,.389,.825],[2.021,.35,.781],[1.88,.345,.742]],true);
        pads.push([steel,2.066*s,y+d*.304,.749,.109,.103,.038],
          [black,2.038*s,y+d*.304,.768,.027,.078,.016]);
      }
    }
    if (seated) {
      pads.push([steel,s*1.775,y,1.12,.053,.153,.126],
        [black,s*1.746,y,1.12,.026,.125,.104],
        [0xb52c14,s*1.73,y,1.12,.021,.084,.065]);
      boxes.push([0xffddab,s*1.717,y,1.12,.008,.055,.011]);
    }
  }
  batch(cushions,new RoundedBoxGeometry(1,1,1,2,.22),
    new T.MeshStandardMaterial({map:vinyl,bumpMap:vinyl,bumpScale:.12,roughness:.81})).name='Jump seat pads';
  finish();
  return occupied;
}
