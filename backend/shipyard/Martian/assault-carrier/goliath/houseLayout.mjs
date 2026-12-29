// Metres, Z up. Facing down the hall from the gate, +X is on the left.
// The renderer, contact solver, drone routes and hit tests share these solids.
export const spawn = {x:0,y:8};
export const starts = [
  {x:0,y:-4}, {x:6,y:-7.5}, {x:-7.5,y:-12.5},
  {x:3,y:-18}, {x:-2,y:-26},
];
export const zones = [
  {id:'01',name:'GATE',y:1},
  {id:'02',name:'COURT',y:-10},
  {id:'03',name:'RELAY',y:-21},
  {id:'04',name:'DEPOT',y:-30},
];

const half = .09, wall = 3.3, cover = 1.66;
function across(zone,y,minX,maxX,height=wall) {
  return {zone,x:(minX+maxX)/2,y,hx:(maxX-minX)/2,hy:half,height,angle:0};
}
function along(zone,x,far,near,height=wall) {
  return {zone,x,y:(far+near)/2,hx:half,hy:(near-far)/2,height,angle:0};
}

export const panels = [
  // A low screen at the start and three ways through the entrance.
  across('01',4.5,-2.8,.85,cover),
  across('01',1,-9,-2.2),
  across('01',1,2.2,9),
  along('01',-4,-4.5-half,1-half),
  along('01',4.8,-2.5,1-half),
  across('01',-4.5,-8,-4-half,cover),
  across('01',-5,1.85,5.6,cover),

  // Wraparound court. The centre island breaks the view into the rear rooms.
  across('02',-7,-11,-7.5),
  across('02',-10,-3.2,2.8),
  along('02',-3.2+half,-14.5,-10-half),
  across('02',-10,5.5,11),
  along('02',8,-15.5,-10-half),
  across('02',-14,-9,-6,cover),
  across('02',-14.5,-.6,3.2,cover),
  along('02',5.5,-18.5,-14.5),

  // Offset portals between the relay room and the two side passages.
  across('03',-18,-11,-6.8),
  along('03',-4,-24,-18),
  across('03',-21,-4+half,-.8),
  across('03',-21,2.25,8.5),
  along('03',2.25+half,-25.5,-21-half),
  across('03',-24,-9,-6.5,cover),
  across('03',-25.5,5,11),

  // Two open bays and a return passage behind the depot.
  across('04',-27,-4.5,-.5,cover),
  across('04',-30,-8.5,-4),
  along('04',-4-half,-34,-30-half),
  across('04',-30,-1.5,4.5),
  along('04',4.5-half,-33,-30-half),
  across('04',-32.5,7.25,11,cover),
];
