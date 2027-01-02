import type { cabinLoads } from './carrierMarkings';
import { amber, bar, dark, dim, grid, ice, label, line, mint, white, type Pen } from './glassPrimitives';

// The two 1024 × 350 boards share the design load for the whole ship.
// The equipment numbers refer to the local racks in each machinery train.
export function lifeProcessPanel(p:Pen, train:string, load:ReturnType<typeof cabinLoads>) {
  const air = '#69e0bf', water = '#74bfff', strip = '#163342';
  bar(p,0,0,1024,350,dark);
  bar(p,0,0,722,56,strip);
  bar(p,0,0,96,56,air);
  p.textBaseline = 'middle';
  p.textAlign = 'center';
  label(p,'D08',48,30,34,dark);
  label(p,'ECLSS  /  TRAIN '+train,294,30,34);
  label(p,'PROCESS FLOW',606,30,25,ice);
  line(p,20,200,616,200);

  function arrow(x:number,y:number,ink:string) {
    for (const s of [-1,1]) line(p,x-13,y+s*9,x,y,ink,5);
  }
  function vessel(x:number,y:number,w:number,h:number,ink:string) {
    p.beginPath();
    p.roundRect(x-w/2,y-h/2,w,h,10);
    p.fillStyle = strip;
    p.fill();
    p.lineWidth = 4;
    p.strokeStyle = ink;
    p.stroke();
  }
  for (const [row,stages] of [['RETURN','CO₂ BEDS','TRACE FILTERS'],['DISTILLER','RECOVERY','O₂ CELL']].entries()) {
    const y = 112+row*144, ink = row ? water : air;
    for (let x=20;x<720;x+=24) for (let v=y-40;v<y+40;v+=24) bar(p,x,v,2,2,grid);
    line(p,20,y,row ? 526 : 698,y,ink,4);
    for (const x of [48,242,452]) arrow(x,y,ink);
    stages.forEach((name,i) => {
      const x = 116+i*210;
      bar(p,x-96,y+43,40,32,ink);
      label(p,train+(row*3+i+1),x-76,y+61,24,dark);
      p.textAlign = 'left';
      label(p,name,x-46,y+61,25,white,154);
      p.textAlign = 'center';
    });
  }

  // Blower, twin scrubbers and the four trace cartridges.
  p.beginPath();
  p.arc(116,112,30,0,Math.PI*2);
  p.fillStyle = strip;
  p.fill();
  p.lineWidth = 4;
  p.strokeStyle = air;
  p.stroke();
  for (let i=0;i<6;i++) {
    const a = i*Math.PI/3;
    line(p,116+4*Math.cos(a),112+4*Math.sin(a),116+21*Math.cos(a+.49),112+21*Math.sin(a+.49),air,7);
  }
  for (const x of [304,348,506,526,546,566]) {
    const w = x<400 ? 34 : 14;
    vessel(x,112,w,60,air);
    for (const y of [96,128]) bar(p,x-w/2,y,w,4,air);
  }
  arrow(698,112,air);
  label(p,'AIR',43,84,23,air);
  label(p,'SUPPLY',652,84,23,air);

  // Distiller, membrane stack and electrolysis. Oxygen joins the supply
  // duct while hydrogen exits via its own service line.
  for (const x of [94,138]) {
    vessel(x,256,34,60,water);
    for (let i=-1;i<=1;i++) line(p,x-10,256+12*i,x+10,256+12*i,water,3);
  }
  label(p,'H₂O',43,228,23,water);
  for (let i=0;i<6;i++) bar(p,284,228+10*i,84,6,water);
  label(p,'POTABLE',432,228,22,water);
  vessel(536,256,80,60,water);
  for (let x=510;x<=562;x+=13) bar(p,x,236,4,40,water);
  line(p,576,242,664,242,air,4);
  line(p,664,244,664,112,air,4);
  for (const s of [-1,1]) line(p,664+s*9,156,664,143,air,5);
  bar(p,658,106,12,12,air);
  label(p,'O₂',690,196,24,air);
  line(p,576,270,698,270,amber,4);
  arrow(698,270,amber);
  label(p,'H₂',678,302,24,amber);

  bar(p,722,0,302,350,'#102532');
  bar(p,722,0,302,56,'#204352');
  label(p,'SHIP DESIGN LOAD',873,30,27,ice);
  label(p,load.people+' PEOPLE  /  24 h',873,86,24,dim,270);
  for (const [i,[name,amount,color]] of [
    ['O₂ DEMAND',load.oxygenKg.toFixed(1),mint],['CO₂ REMOVAL',String(load.carbonKg),ice],
  ].entries()) {
    const y = 145+i*116;
    line(p,742,y-32,1004,y-32);
    label(p,name,873,y,26,color);
    label(p,amount+' kg',873,y+52,48,white,266);
  }
}
