// Physical metres. Each pair of banks shares a potable main on its own
// side of the pressure shell. Their centers alternate along the shoulders.
export const banks = [
  { side: 1, stationM:117, deck:'D20', name:'Engineering' },
  { side:-1, stationM:144, deck:'D13', name:'Marines' },
  { side: 1, stationM:161, deck:'D09', name:'Command' },
  { side:-1, stationM:183, deck:'D04', name:'Crew quarters' },
].map(bank => ({ ...bank, x:bank.side*18, y:18.2 }));

// Nominal capacity of the straight bores, excluding the dished ends.
export const bore = 1.08, length = 9, radius = 1.14;
export const tankOffsetX = 1.5, tankOffsetY = 1.35;
export const bankLitres = Math.round(4*Math.PI*bore**2*length*1000);
export const potable = { x:7.26, y:15.24, height:1.47, radius:.079 };
