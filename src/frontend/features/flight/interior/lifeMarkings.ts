import { sectorPlans } from '../../../../../backend/shipyard/Martian/assault-carrier/compartments.mjs';
import { lifeDoors } from '../../../../../backend/shipyard/Martian/assault-carrier/seals.mjs';
import type { cabinLoads } from './carrierMarkings';
import { amber, red } from './glassPrimitives';
import { lifeProcessPanel } from './lifeProcessPanel';
import { atlas, liftTurns, signAtlas, title, withSigns, type Sign } from './signAtlas';

const sides = [-1,1], air = '#69e0bf', water = '#74bfff';
const train = (x:number) => x>0 ? 'A' : 'B';

export function lifeMarkings(z:number,load:ReturnType<typeof cabinLoads>) {
  const signs:Sign[] = [];
  // Attach destinations to the fixed shutter covers. Read lift directions
  // from the opposite side when returning down either service aisle.
  const {cuts,names} = sectorPlans.D08;
  for (const cut of cuts) {
    const s = Math.sign(cut), dorsal = s>0, ink = dorsal ? air : water;
    const panel = {w:1.5,h:.16,z:z+2.55};
    const doors = lifeDoors(cut);
    const main = names[dorsal ? 2 : 0].toUpperCase();
    const inner = dorsal ? 'AIR / CONTROLS' : 'WATER / PUMPS';
    const outer = dorsal ? 'GAS RESERVE' : 'GAS / BREAKERS';
    for (const {x} of doors) {
      const name = x===0 ? main : Math.abs(x)===Math.abs(doors[0].x) ? outer : inner;
      signs.push({...panel,x,y:cut-s*.099,yaw:dorsal ? 0 : Math.PI,
        draw:title(x===0 ? 'D08' : train(x),name,ink)});
    }
    signs.push({...panel,x:0,y:cut+s*.099,yaw:dorsal ? Math.PI : 0,draw:liftTurns(s)});
  }

  for (const s of sides) {
    const code = train(s), inward = -s*Math.PI/2;
    function plate(name:string,ink:string,x:number,y:number,height:number,w:number,h:number,yaw:number,id='') {
      signs.push({x:s*x,y,z:z+height,w,h,yaw,draw:title(code+id,name,ink)});
    }
    plate('ECLSS CONTROLS',air,5.735,4.565,2.91,1.85,.32,-inward);
    plate('AIR FILTERS',air,1.345,7.79,2.915,1.4,.22,inward);
    plate('AIR DUCTS',air,1.345,13.125,2.915,1.4,.22,inward);
    plate('SUPPLIES',water,1.345,-4.055,2.915,1.4,.22,inward);
    plate('WATER RECOVERY',water,1.345,-7.51,2.915,1.4,.22,inward);

    // Read these small plates from the working side of each cabinet.
    plate('WATER SAMPLES',water,3.92,2.317,1.579,1.09,.126,Math.PI);
    plate('RESPIRATORS',air,1.854,-2.685,2,.525,.094,-inward);
    plate('WATER TESTS',water,1.854,-5.515,2,.699,.094,-inward);
    for (const end of sides) plate('EXTINGUISHERS',red,1.345,end*1.785,2.039,.79,.128,inward);

    // Codes match the train schematic. Offset the distiller and filter
    // headers from the reject line and the rising backup-air duct.
    plate('AIR RETURN',air,4.28,9.116,3.04,2,.247,0,'1');
    plate('CO₂ SCRUBBERS',air,8.68,9.116,3.04,2,.247,0,'2');
    plate('TRACE FILTERS',air,14.17,9.116,3.014,2,.203,0,'3');
    plate('DISTILLATION',amber,4.67,-9.116,3.04,1.21,.2,Math.PI,'4');
    plate('WATER RECOVERY',water,8.68,-9.116,3.04,2,.247,Math.PI,'5');
    plate('O₂ ELECTROLYSIS',water,12.85,-9.116,3.04,2,.247,Math.PI,'6');
    // Front skids are now behind glazing. Carry their IDs on the solid
    // fascia immediately above the corresponding observation windows.
    plate('BACKUP AIR',air,12.85,1.185,2.518,1.85,.225,0,'7');
    plate('GREYWATER',amber,5.87,-1.185,2.518,1.85,.225,Math.PI,'8');
    plate('PUMPS',water,14.55,-1.185,2.518,1.85,.225,Math.PI,'9');
  }

  signs.push({x:0,y:-14.236,z:z+2.49,w:1.78,h:.222,yaw:Math.PI,
    draw:title('D08','SPILL RESPONSE',amber)});
  const panels = sides.map(s => ({
    x:s*4.14,y:6.102,z:z+1.613,w:2.38,h:.813,yaw:0,code:train(s),
  }));
  const boards = atlas(panels,1,1024,350,(p,{code}) => lifeProcessPanel(p,code,load));
  return withSigns([signAtlas(signs),boards]);
}
