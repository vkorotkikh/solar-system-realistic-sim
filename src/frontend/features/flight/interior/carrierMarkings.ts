import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { marineMarkings } from './marineMarkings';
import { icuBeds, medicalMarkings } from './medicalMarkings';
import { chariotIndex, type CarrierDeck } from './carrierDeck';
import { marineHall } from '../../../../../backend/shipyard/Martian/assault-carrier/marineHallLayout.mjs';
import layout from '../../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import { localLevels } from '../../../../../backend/shipyard/Martian/assault-carrier/airDistribution.mjs';
import { flankLifts } from '../../../../../backend/shipyard/Martian/assault-carrier/deckTour.mjs';
import { avionicsPanels, flightOrigin } from '../../../../../backend/shipyard/Martian/assault-carrier/operations.mjs';

// Full-complement design loads. NASA's baseline human activity model gives
// daily gas exchange, not cabin concentrations or measured tank draw.
export function cabinLoads(people: number) {
  return { people, oxygenKg: people*.84, carbonKg: people };
}

const aftBanks:Record<string,string[]> = {
  D21:['PATCH PLATES','SHORING JACKS'],
  D22:['WATER CARTRIDGES','AIR FILTERS'],
  D23:['TRANSFER BREAKERS','FEEDER DISCONNECTS'],
  D24:['PUMP TEST STANDS','SPARE IMPELLERS'],
  D25:['SEALED RETURNS','DECONTAMINATION'],
};

// Dorsal (+Y) and ventral (-Y) destinations at the cross passage.
// D07 uses the room headers in medicalMarkings. D09 has its own hatches.
const branches:Record<string,string[]> = {
  D01:['RECEIVERS','TRACKING'],
  D02:['SIMULATORS','BRIEFING'],
  D05:['CALLS / LIBRARY','GAMES / CINEMA'],
  D06:['MESS TABLES','GALLEY'],
  D08:['AIR TREATMENT','WATER RECOVERY'],
  D10:['DRILL COURTS','RUN / STRENGTH'],
  D11:['BUNKS A / B','BUNKS C / D'],
  D12:['BUNKS A / B','BUNKS C / D'],
  D13:['GOLIATH SHOP','CHARIOT 02'],
  D17:['CABINS A / B','CHARIOT 01'],
  D19:['AID STATION','PALLET TRANSFER'],
  D20:['CONTROL','MACHINERY'],
  ...aftBanks,
};
const liftNames = flankLifts.map(lift => lift.name.toUpperCase()+' LIFT');
const liftColors = ['#6adeca','#f6ae4d'];

export function carrierMarkings(load: ReturnType<typeof cabinLoads>) {
  const root = new Group();
  const plane = new PlaneGeometry();
  const materials: MeshBasicMaterial[] = [];
  let instruments: ReturnType<typeof marineMarkings> | undefined;
  function clear() {
    instruments?.dispose();
    instruments = undefined;
    root.clear();
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    materials.length = 0;
  }

  // Decals face -Y before rotation about the ship's thrust axis.
  function face(x:number,y:number,z:number,w:number,h:number,angle:number,pitch=Math.PI/2,pixels=1024,stencil=false) {
    const paper = document.createElement('canvas');
    paper.width = pixels;
    paper.height = Math.round(pixels*h/w);
    const map = new CanvasTexture(paper);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const material = new MeshBasicMaterial({ map, transparent:stencil, depthWrite:!stencil });
    materials.push(material);
    const mesh = new Mesh(plane,material);
    mesh.scale.set(w,h,1);
    mesh.position.set(x,y,z);
    mesh.rotateZ(angle);
    mesh.rotateX(pitch);
    root.add(mesh);
    const p = paper.getContext('2d')!;
    if (!stencil) {
      p.fillStyle = '#0c1921';
      p.fillRect(0,0,paper.width,paper.height);
    }
    p.textBaseline = 'middle';
    return p;
  }
  // Stretch the paint along the direction of travel to keep it readable
  // at a shallow viewing angle. Reverse the turns for the return journey.
  function turns(deck:CarrierDeck,x:number,y:number,angle:number,side:number,rooms?:string[]) {
    // The bridge between the D20 wells has closer edge strips.
    const width = deck.id==='D20' && y<0 ? 1.72 : 2.1;
    const p = face(x,y,deck.z+.009,width,width/2,angle,0,512,true);
    p.font = 'bold 130px sans-serif';
    for (const dir of [-1,1]) {
      const i = dir===side ? 0 : 1;
      const u = 256+dir*236, v = 128+dir*62;
      p.strokeStyle = p.fillStyle = rooms ? '#dce7ed' : liftColors[i];
      p.lineWidth = 20;
      p.beginPath();
      p.moveTo(u-dir*46,v-46);
      p.lineTo(u,v);
      p.lineTo(u-dir*46,v+46);
      p.stroke();
      p.textAlign = dir<0 ? 'left' : 'right';
      p.fillText((rooms ?? liftNames)[i],u-dir*82,v+6,389);
    }
  }
  function label(text:string,code:string,x:number,y:number,z:number,w:number,h:number,angle=0,accent='#e26737',pitch=Math.PI/2,pixels=1024) {
    const p = face(x,y,z,w,h,angle,pitch,pixels);
    // Small Marine headers use a half-size texture. Keep the lettering
    // in the same 1024-unit coordinate system as the larger signs.
    p.scale(pixels/1024,pixels/1024);
    const height = p.canvas.height*1024/pixels;
    p.fillStyle = accent;
    p.fillRect(0,0,170,height);
    p.fillStyle = '#0e1d28';
    p.font = 'bold ' + Math.round(height*.66) + 'px monospace';
    p.textAlign = 'center';
    p.fillText(code,85,height*.55,144);
    p.textAlign = 'left';
    p.fillStyle = '#e1eef3';
    p.font = 'bold ' + Math.round(height*.66) + 'px sans-serif';
    p.fillText(text,204,height*.55,741);
    p.fillStyle = accent;
    for (let i=0;i<3;i++) p.fillRect(968+i*19,height*.18,10,height*.64);
  }
  function avionicsPanel(s:number,line:string,z:number) {
    const { x,y,z:height,w,h } = avionicsPanels.diagnostics;
    const p = face(s*x,y,z+height,w,h,0);
    p.fillStyle = '#18394a';
    p.fillRect(0,0,1024,72);
    p.fillStyle = '#9ae9fa';
    p.font = 'bold 35px monospace';
    p.fillText('D01   /   SIGNAL PATH',25,38);
    p.fillText('BANK ' + line,870,38);
    p.textAlign = 'center';
    const stages = [['RECEIVE','Bow sensors'],['FILTER','Remove noise'],['TRACK','Match returns']];
    stages.forEach(([stage,detail],i) => {
      const u = 178 + i*334;
      p.fillStyle = '#132e3e';
      p.fillRect(u-141,108,282,133);
      p.fillStyle = i === 2 ? '#6adeca' : '#72b5eb';
      p.fillRect(u-141,108,282,5);
      p.font = 'bold 38px monospace';
      p.fillText(stage,u,157);
      if (i < 2) p.fillText('→',u+167,175);
      p.fillStyle = '#d0e9ed';
      p.font = '28px monospace';
      p.fillText(detail,u,207);
    });
    p.fillStyle = '#6adeca';
    p.font = 'bold 32px monospace';
    p.fillText('POSITION  +  VELOCITY     →     D09 CIC',512,299);
  }
  function processPanel(s:number,line:string,z:number) {
    const p = face(s*4.14,6.102,z+1.613,2.38,.813,0);
    p.fillStyle = '#163b40';
    p.fillRect(0,0,1024,67);
    p.fillStyle = '#acf2d9';
    p.font = 'bold 33px monospace';
    p.fillText('ECLSS   /   TRAIN  ' + line,25,36);
    p.fillText('NOMINAL   ·   ' + load.people + '  ABOARD',519,36,472);
    p.font = '24px monospace';
    for (const [row,steps] of [
      ['RETURN','SEPARATOR','CO₂ BEDS','SUPPLY'],
      ['RECOVERY','FILTERS','POTABLE','O₂ CELL'],
    ].entries()) {
      const y = 128+row*92;
      p.fillStyle = row ? '#60b5ef' : '#60d8ba';
      p.fillRect(96,y-3,810,6);
      steps.forEach((step,i) => {
        const x = 27+i*255;
        p.fillRect(x,y-29,202,58);
        p.fillStyle = '#0c1921';
        p.fillRect(x+3,y-26,196,52);
        p.fillStyle = row ? '#60b5ef' : '#60d8ba';
        p.fillText(step,x+28,y+2);
      });
    }
    p.font = 'bold 26px monospace';
    p.fillStyle = '#d0e9ed';
    p.fillText('SHIP TOTAL / DAY    O₂  ' + load.oxygenKg.toFixed(1) + ' kg     CO₂  ' + load.carbonKg + ' kg',28,305);
  }
  // One canvas spans the three bezels over each squad workbench.
  // The berth numbers match the cabin doors across the table.
  function musterBoard(deck:CarrierDeck,side:number,faceSign:number,zone:string) {
    const p = face(side*9.135,faceSign*2.505,deck.z+2.141,4.695,1.19,faceSign>0 ? Math.PI : 0);
    for (let i=0; i<3; i++) {
      const x = 349*i;
      const color = ['#7be5d4','#f1ae69','#89c7fa'][i];
      const start = (side*faceSign>0 ? 2-i : i)*4;
      const berth = (n:number) => zone + String(start+n).padStart(2,'0');
      p.fillStyle = '#1d3746';
      p.fillRect(x,0,326,38);
      p.fillStyle = color;
      p.fillRect(x,0,5,38);
      p.font = 'bold 15px monospace';
      p.fillText(deck.id+'   /   MARINE QUARTERS',x+17,20);
      p.fillText('0'+(1+start/4),x+286,20);
      p.fillStyle = '#dbedf5';
      p.font = 'bold 24px monospace';
      p.fillText(berth(1)+' – '+berth(4),x+16,65);
      p.font = '13px monospace';
      p.fillText('BERTH PLAN',x+224,65);
      for (let j=0; j<4; j++) {
        const u = x+16+(j>>1)*151, v = 91+(j%2)*48;
        p.fillStyle = '#192e3e';
        p.fillRect(u,v,142,42);
        p.fillStyle = color;
        p.fillRect(u+7,v+10,4,22);
        p.font = 'bold 16px monospace';
        p.fillText(berth(j+1),u+21,v+22);
        p.fillStyle = '#c5d5e2';
        p.font = '14px monospace';
        p.fillText(j%2 ? 'LOWER' : 'UPPER',u+82,v+22);
      }
      p.fillStyle = '#476074';
      p.fillRect(x+16,196,293,1);
      p.font = 'bold 14px monospace';
      p.fillStyle = color;
      p.fillText('MUSTER    /    D13   MARINE PREP',x+16,220);
      p.fillStyle = '#050c12';
      if (i) p.fillRect(x-22,0,22,p.canvas.height);
    }
  }
  function show(deck:CarrierDeck,walk:boolean,docked:boolean) {
    clear();
    if (!walk) return;
    const back = Math.PI, teal = '#6adeca', blue = '#72b5eb';
    const quarters = deck.name === 'Crew quarters' || deck.name === 'Watch quarters';
    const banks = aftBanks[deck.id];
    const berth = chariotIndex(deck);
    instruments = deck.id==='D07' || deck.id==='D19' ? medicalMarkings(deck) : marineMarkings(deck,berth,docked);
    root.add(instruments.screens);
    if (berth >= 0) {
      const number = '0' + (berth+1);
      const header = deck.z + marineHall.gateHead + .19;
      label('MARINE HALL   /   CHARIOT',number,0,-14.56,header,2.73,.25,back);
      label(deck.name.toUpperCase() + '   /   LIFTS',deck.id,0,marineHall.innerY-.01,header,2.73,.25);
      label(docked ? 'CHARIOT   /   BOARDING' : 'GATE SEALED',number,
        0,-28.67,deck.z+2.96,4.66,.48,back,docked ? teal : '#ff674c');
      for (const s of [-1,1]) {
        const task = deck.id === 'D09' ? 'RAPPEL DRILLS' : deck.id === 'D13' ? 'GOLIATH SERVICE'
          : s < 0 ? 'STRETCHER DRILLS' : 'PALLET LOADING';
        label(task,s<0 ? 'A' : 'B',s*11.1,-24.54,deck.z+2.97,6.04,.46,back,blue);
      }
    }
    const rooms = branches[deck.id] ?? (quarters ? ['CABINS A / B','CABINS C / D'] : undefined);
    for (const {side:s,name} of flankLifts) {
      const inward = -s*Math.PI/2;
      label(name.toUpperCase()+' LIFT    /    '+(s<0?'CREW':'STARBOARD'),deck.id,s*19.526,0,deck.z+2.745,1.96,.25,inward,liftColors[s<0?0:1]);
      if (rooms) {
        turns(deck,0,s*1.58,s>0 ? back : 0,s);
        turns(deck,s*4.9,0,-inward,s,rooms);
      }
      const line = s>0 ? 'A' : 'B';
      if (banks) {
        label(banks[0],line,s*2.165,8.9,deck.z+2.87,3.32,.28,inward,teal);
        label(banks[1],line,s*2.165,-8.9,deck.z+2.87,3.32,.28,inward,'#f6ae4d');
        label('FIRE    /    FIRST AID',deck.id,s*10,s*2.045,deck.z+2.4,2.59,.17,s>0 ? 0 : back);
      }
      if (localLevels.includes(deck.z)) {
        const shallow = deck.z === layout.messDeck || layout.troopDecks.includes(deck.z);
        const x = s*(shallow ? 1.667 : 1.809);
        label('WATER   /   O₂ RESERVE',line,x,10.99,deck.z+2.745,1.54,.221,inward,blue);
        label('AIR   /   CO₂ SCRUBBER',line,x,12.9,deck.z+2.745,1.54,.221,inward,teal);
      }
      if (quarters) {
        label('CABINS   01–06',line,s*3.044,8.1,deck.z+2.705,1.78,.252,inward);
        label('CABINS   01–06',s>0?'D':'C',s*3.044,-8.1,deck.z+2.705,1.78,.252,inward);
        label('LAUNDRY   /   LINEN',deck.id,s*18.433,5.72,deck.z+2.608,2.79,.275,inward,teal);
      }
      const bank = s>0 ? '01' : '02';
      switch (deck.id) {
        case 'D01': {
          const { receiver:r, tracking:t } = avionicsPanels;
          label('BOW RECEIVERS',line,s*r.x,r.y,deck.z+r.z,r.w,r.h,0,blue);
          label('TRACKING',line,s*t.x,t.y,deck.z+t.z,t.w,t.h,back,teal);
          avionicsPanel(s,line,deck.z);
          break;
        }
        case 'D20':
          label('SERVICE BUS',line,s*1.78,-4.025,85.656,.91,.1,back,'#f6ae4d',0);
          label('CATWALK',s>0?'STB':'PRT',s*6.62,6.075,88.84,1.87,.304,-s*Math.PI/2);
          label('CONTROL','D20',s*7.26,6.075,88.84,1.87,.304,s*Math.PI/2,teal);
          for (const [i,[x,y]] of layout.pumpAxes.entries()) {
            if (Math.sign(x) !== s) continue;
            const angle = y > 0 ? 0 : back, front = y-Math.sign(y)*.66;
            label('CO₂   FEED    /    REMOTE','T0'+(i+1),x+s*3.3,front,89.19,3.8,.3,angle,teal);
            label('EMERGENCY ONLY','!',x+s*1.39,front,87.75,1.02,.193,angle,'#ffab47');
          }
          break;
        case 'D06':
          label('GALLEY     /     MESS   •   3   SITTINGS',bank,s*9.4,-9.975,deck.z+2.7,11.44,.36,back);
          break;
        case 'D07': {
          if (s>0) {
            label('STERILE SUPPLY',deck.id,0,-7.084,deck.z+3.04,2.12,.228,back,teal,Math.PI/2,512);
            label('STEAM STERILIZERS',deck.id,0,-11.954,deck.z+2.83,2.08,.204,back,teal,Math.PI/2,512);
          }
          const beds = icuBeds.filter(b => b.x*s>0);
          label('BEDS   '+line+'01–'+line+beds.length,'ICU',s*2.976,8.55,deck.z+2.87,1.86,.208,inward,teal,Math.PI/2,512);
          for (const bed of beds) if (bed.isolated) {
            label('ISOLATION',bed.id,bed.x,7.122,deck.z+2.703,1.96,.281,back,'#f6ae4d',Math.PI/2,512);
          }
          // Offset the headers to clear the scanner ring and theatre lamps.
          if (s>0) label('IMAGING',bank,8.6,-12.98,deck.z+3.28,1.8,.31,back,teal,Math.PI/2,512);
          else label('LONG-TERM RECOVERY',bank,-6.35,-12.98,deck.z+3.28,3.3,.37,back,teal);
          label('TRAUMA',bank,s*12.96,-12.98,deck.z+3.28,2.8,.37,back,teal);
          label('OPERATING ROOM',bank,s*12.54,-6.487,deck.z+3.04,2.4,.375,back,teal,Math.PI/2,512);
          label('SCRUB',bank,s*15.66,-6.487,deck.z+2.18,.89,.205,back,teal,Math.PI/2,384);
          label('TRIAGE',bank,s*5.73,-3.067,deck.z+3.15,3,.26,back,teal);
          label('PATHOLOGY',bank,s*15.66,-2.847,deck.z+3.15,3,.26,back,teal);
          break;
        }
        case 'D19':
          if (s<0) {
            label('AID STATION','D19',-9.66,2.166,deck.z+2.746,2.26,.36,0,teal,Math.PI/2,512);
            label('AID STATION','D19',-3.128,3.61,deck.z+2.746,1.86,.31,inward,teal,Math.PI/2,512);
            label('AID STATION   /   C01–06','D19',-16.028,4.39,deck.z+3.216,2.4,.35,inward,teal,Math.PI/2,512);
          }
          break;
        case 'D08':
          label('AIR RETURN',line+'1',s*4.28,9.105,deck.z+3.04,3.47,.26,0,teal);
          label('CO₂   SCRUBBERS',line+'2',s*8.68,9.105,deck.z+3.04,4.28,.26,0,teal);
          label('TRACE FILTERS',line+'3',s*13.48,9.105,deck.z+3.04,4.28,.26,0,teal);
          label('DISTILLATION',line+'4',s*4.28,-9.105,deck.z+3.04,3.47,.26,back,'#f6ae4d');
          label('WATER RECOVERY',line+'5',s*8.68,-9.105,deck.z+3.04,4.28,.26,back,blue);
          label('O₂   ELECTROLYSIS',line+'6',s*13.48,-9.105,deck.z+3.04,4.28,.26,back,blue);
          label('BACKUP AIR',line+'7',s*12.85,2.055,deck.z+2.91,5.42,.26,0,teal);
          label('GREYWATER',line+'8',s*5.87,-2.055,deck.z+2.91,4.7,.26,back,'#f6ae4d');
          label('PUMPS',line+'9',s*14.55,-2.055,deck.z+2.91,2.09,.26,back,blue);
          processPanel(s,line,deck.z);
          break;
        case 'D11':
        case 'D12':
        case 'D13': {
          const recon = deck.id === 'D13' && s>0;
          const number = (n:number) => String(n).padStart(2,'0');
          if (deck.id === 'D13') {
            label(s>0?'HELMET SEAL TEST':'MAG BOOT PULL TEST',line,s*10.7,-2.717,deck.z+2.191,2.53,.124,0,teal);
            label('MARINE PREP   /   '+(s>0?'01–06':'07–12'),line,s*5.59,-4.85,deck.z+3.12,3.69,.35,inward);
            for (let i=0;i<6;i++) {
              const p = face(s*(6.72+i*1.06),-6.557,deck.z+2.408,.435,.127,back,Math.PI/2,192);
              p.fillStyle = '#dc774b';
              p.fillRect(0,0,8,56);
              p.font = 'bold 26px monospace';
              p.fillText('KIT',22,30);
              p.fillStyle = '#e1eef3';
              p.font = 'bold 49px monospace';
              p.fillText(number(i+(s>0?1:7)),85,31);
              for (let j=0;j<6;j++) p.fillRect(155+j*5,10,j%2?2:4,36);
            }
            for (const i of [0,1]) {
              label('GOLIATH   /   PREP',number(i+(s>0?1:3)),s*12.575,-3.34-1.8*i,deck.z+2.95,1.54,.22,inward,teal,Math.PI/2,512);
            }
          }
          label(recon?'FORCE RECON':'MARINE QUARTERS',deck.id,s*16.304,5.95,deck.z+1.61,3.15,.39,-s*Math.PI/2);
          for (const f of [-1,1]) {
            const zone = f>0 ? line : s>0 ? 'D' : 'C';
            const angle = f>0 ? 0 : back;
            const reserve = deck.id === 'D13' && f<0;
            if (!reserve && !recon) musterBoard(deck,s,f,zone);
            const kind = reserve ? 'RESERVE' : recon ? 'RECON' : 'BUNKS';
            for (let i=0;i<3;i++) {
              label(kind+'  '+number(4*i+1)+'–'+number(4*i+4),zone,s*(4.445+i*4.66),f*9.685,deck.z+2.8,1.83,.261,angle,undefined,Math.PI/2,512);
            }
            if (recon) for (let i=0;i<6;i++) {
              label('GOLIATH / RECON',number(i+(f>0?1:7)),5.55+i*1.77,5.95+f*1.23,deck.z+2.92,1.36,.2,angle,teal,Math.PI/2,512);
            }
          }
          break;
        }
        case 'D09': {
          const {x,y,z} = flightOrigin;
          label(s>0?'NAVIGATOR':'PILOT',s>0?'02':'01',x+s*2.48,y+10.215,z+2.275,2.2,.22,0,teal);
          const reserve = s>0 ? 'BACKUP AIR' : 'WATER RESERVE';
          label(reserve,deck.id,s*12.8,-4.648,deck.z+2.533,2.04,.202,back,s>0 ? teal : blue);
          label('D08–D10   /   '+reserve,deck.id,s*12.8,-10.355,deck.z+2.87,3.32,.28,back,s>0 ? teal : blue);
          if (s>0) {
            turns(deck,0,-3.43,0,-1);
            label('WATCH LOCKERS',deck.id,0,1.37,deck.z+2.434,2.18,.138,0,teal);
            label('FLIGHT CONTROL','PRT',-9.23,-.812,deck.z+2.533,1.93,.202,0,teal);
            label('COMBAT INFORMATION','CIC',6.52,-2.084,deck.z+2.533,2.04,.202,0,teal);
            label('COMMS   /   DAMAGE CONTROL','STB',10.4,-2.122,deck.z+2.533,2.04,.202,0,blue);
            label('COMMUNICATIONS',deck.id,10.4,9.495,deck.z+2.73,3.32,.28,0,blue);
            label('DAMAGE CONTROL',deck.id,16.895,6.4,deck.z+2.73,3.32,.28,-Math.PI/2);
            label('CHARIOT   /   MARINE HALL','03',0,-4.648,deck.z+2.533,2.04,.202,back);
            label('FLIGHT DIRECTOR','03',x,y+6.465,z+2.275,2.2,.22,0,teal);
            label('FLIGHT CONTROL',deck.id,x,y+13.25,z+5.36,4.2,.39);
          }
          break;
        }
        case 'D10':
          label('STRENGTH    /    FLYWHEEL',bank,s*10.5,-14.5,129.45,5.6,.316,back);
          label('DRILL COURT',bank,s*10.4,14.5,129.27,4.7,.38);
          break;
      }
    }
  }
  return { root, show, dispose() {
    clear(); plane.dispose();
  } };
}
