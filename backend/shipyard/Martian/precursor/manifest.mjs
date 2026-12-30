// A station can check out independently. The two trays differ only in their radio link.
export const tray = [
  { id:'biped', name:'Biped technicians', count:2, kg:150 },
  { id:'hauler', name:'Service haulers', count:2, kg:100 },
  { id:'micro', name:'Micro rovers', count:5, kg:20 },
  { id:'flyer', name:'Aerial scouts', count:4, kg:20 },
  { name:'Terminal and shelter', count:1, kg:170 },
  { name:'Solar and storage kits', count:2, kg:125 },
  { name:'Tools and spares', count:1, kg:30 },
];
export const cargoKg = 2 * tray.reduce((sum, item) => sum + item.count * item.kg, 0);
export const inventory = Object.fromEntries(tray.filter(item => item.id).map(item => [item.id, 2 * item.count]));
export const robots = Object.values(inventory).reduce((sum, n) => sum + n, 0);
