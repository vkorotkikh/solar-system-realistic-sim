// D01 pressure passage. Use the ship's existing batches, projection and
// enamel for the overhead, and the compartment mounts for the wall kit.
const sides = [-1,1], half = Math.PI/2, bays = 4;
const black = 0x101822, iron = 0x2f3e4e, rib = 0x57697a, steel = 0x9facb1;
const blue = 0x315b85, oxide = 0xcd6227;
const amber = 0xffa249, ice = 0xd9f5ff;

// Leave the first section clear for the torn services over the hull cut.
function spacing({minY,maxY}) {
  const start = minY+.19, end = maxY-2.16;
  return {start,end,pitch:(end-start)/bays};
}

// Two tubes behind a frosted diffuser, with a safety cage that casts
// transverse bands across the light when viewed down the passage.
function luminaire(frame,lamps,halos,lights,x,y,z,length) {
  frame.push([iron,x,y,z+.155,.63,length+.3,.3],
    [steel,x,y,z+.116,.52,length+.17,.089],
    [black,x,y,z+.054,.47,length+.12,.067]);
  for (const s of sides) {
    lamps.push([ice,x+s*.093,y,z+.022,.17,length,.06]);
    frame.push([rib,x+s*.236,y,z+.028,.038,length+.21,.142],
      [rib,x,y+s*(length/2+.073),z+.024,.456,.124,.14]);
  }
  for (let i=-3;i<=3;i++) frame.push([iron,x,y+i*length/7,z-.024,.474,.027,.033]);
  halos.push([0x748b9d,x,y,z-.061,1.75,length+.84,1,0,Math.PI]);
  lights.push([x,y]);
}

function collarCheeks(frame,w,y,z) {
  // Lap the outer edges of the boarding clamps and the recessed backs
  // of the armour panels, even when looking back along the wall.
  const lip = 2.48, width = w-lip;
  for (const s of sides) {
    const x = s*(lip+width/2);
    frame.push([black,x,y+.136,z/2,width+.108,.262,z+.02],
      [rib,x,y-.01,z/2,width-.057,.045,z-.046],
      [iron,x,y-.047,z/2,width-.154,.063,z-.162],
      [blue,x,y-.086,z-.343,width-.132,.026,.153],
      [steel,x,y-.084,z-.485,width-.132,.018,.032]);
    for (let i=0;i<7;i++) {
      frame.push([black,x,y-.084,.284+i*.072,width-.286,.034,.036,0,.35]);
    }
    for (const t of sides) {
      frame.push([black,x+t*.23,y-.099,1.775,.054,.09,1.771]);
    }
  }
}

export function corridorOverhead(corridor,deckTop,frame,lamps,halos,lights) {
  const {halfWidth:w,minY,maxY,ceiling:z} = corridor;
  const {start,end,pitch} = spacing(corridor);
  collarCheeks(frame,w,maxY,z);
  // Recess the ceiling fields above the suit's boost limit. Close the
  // space above the corridor all the way to the freight hall overhead.
  const lid = z+.36;
  frame.push([black,0,(maxY+minY)/2,(deckTop+lid)/2,2*w,maxY-minY,deckTop-lid],
    [iron,0,(maxY+end)/2,z+.19,2*w,maxY-end,.38],
    [iron,0,minY+.08,(deckTop+lid)/2,2*w,.19,deckTop-lid],
    [black,0,minY-.036,z+1.025,3.27,.075,1.108]);
  for (const s of sides) {
    frame.push([rib,s*(w-.76),minY-.028,z+1.18,1.44,.09,1.78],
      [steel,s*(w-.76),minY-.078,z+.54,1.39,.015,.06],
      [blue,s*(w-.76),minY-.078,z+.68,1.39,.015,.18]);
    for (let j=0;j<8;j++) frame.push([black,s*(w-.76),minY-.08,z+1.1+j*.101,.98,.025,.061]);
  }
  for (let i=0;i<=bays;i++) {
    const y = start+i*pitch;
    // Box girder, dark web, contrasting flange and two diagonal returns.
    frame.push([rib,0,y,z+.19,w*2,.325,.42],
      [black,0,y,z+.189,4.78,.344,.22],
      [steel,0,y,z+.006,w*2,.36,.056],
      [iron,0,y,z-.027,4.44,.187,.036]);
    for (const s of sides) {
      frame.push([oxide,s*(w-.44),y,z+.19,.82,.357,.26],
        [black,s*(w-.08),y,z-.15,.17,.34,.48],
        [rib,s*(w-.09),y,z-.137,.27,.572,.084,-half,-s*1.27]);
      for (const sign of sides) {
        frame.push([rib,s*1.11,y+.179*sign,z+.184,.042,2.17,.038,-half,s*.075]);
      }
    }
    if (i===bays) break;
    const cy = y+pitch/2, l = pitch-.37;
    for (const s of sides) {
      // Canted outboard panels and an exposed cable tray in the shadow
      // of the light housings. The centre panels lift out for servicing.
      frame.push([rib,s*(w-.51),cy,z+.175,l,1.05,.08,-half,-s*.32],
        [iron,s*(w-.52),cy,z+.145,l-.072,.87,.082,-half,-s*.32],
        [steel,s*(w-.893),cy,z+.224,l-.132,.041,.031,-half,-s*.32],
        [rib,s*(w-.977),cy,z+.231,.081,l,.21],
        [black,s*1.07,cy,z+.19,.174,l,.28],
        [rib,s*1.07,cy,z+.048,.148,l,.048],
        [blue,s*1.07,cy,z+.019,.072,l,.017]);
      for (const t of sides) {
        const v = cy+t*l*.25;
        frame.push([i%2 ? iron : rib,s*.474,v,z+.321,.906,l*.5-.024,.102],
          [black,s*.471,v,z+.254,.69,.94,.038]);
        for (let j=-3;j<=3;j++) {
          frame.push([rib,s*.471,v+.119*j,z+.203,.65,.067,.078,0,.39]);
        }
        frame.push([steel,s*.475,v+.601,z+.24,.18,.06,.064]);
      }
      luminaire(frame,lamps,halos,lights,s*1.59,cy,z,l-.74);
    }
  }
}

function stanchion({box,light,drum,cable},z) {
  box(black,0,-.034,z/2,.39,.076,z);
  box(rib,0,-.086,z/2,.304,.088,z);
  for (const s of sides) {
    box(steel,s*.143,-.139,1.61,.032,.047,2.92);
    for (const h of [.2,.63,2.27,2.9]) {
      drum(iron,s*.101,-.14,h,.027,.026,.027);
      box(steel,s*.101,-.154,h,.033,.005,.009);
    }
  }
  // Recessed grab rail with a rubber centre grip and two locator lamps.
  box(black,0,-.13,1.46,.211,.031,1.28);
  cable([[0,-.12,1.116],[0,-.187,1.134],[0,-.199,1.235],
    [0,-.199,1.685],[0,-.187,1.786],[0,-.12,1.804]],.022);
  drum(iron,0,-.199,1.46,.028,.362,.028,half);
  for (const s of sides) {
    const h=1.46+s*.513;
    box(steel,0,-.155,h,.149,.042,.148);
    box(iron,0,-.18,h,.12,.018,.118);
    light(ice,0,-.191,h,.089,.014,.058);
    box(oxide,0,-.188,1.46+s*.336,.095,.061,.052);
  }
  box(oxide,0,-.172,2.559,.25,.063,.42);
  for (let i=0;i<4;i++) box(black,0,-.205,2.447+.072*i,.167,.032,.031,.45);
  box(steel,0,-.157,.438,.161,.068,.204);
  light(amber,0,-.191,.438,.111,.016,.119);
}

function services({box,light},drum,length,z) {
  // Paired feed and return, with a different band on each coupling.
  box(black,0,-.014,z-.39,length,.04,.449);
  for (const s of sides) {
    const h = z-.384+s*.103;
    drum(s>0 ? steel : oxide,0,0,h,.076,length,.076);
    for (const t of sides) {
      const y = t*length*.338;
      drum(iron,0,y,h,.093,.138,.093);
      drum(steel,0,y,h,.097,.071,.097);
      box(iron,y,-.062,h,.082,.124,.2);
      box(black,y,-.192,h,.055,.024,.056);
    }
  }
  box(iron,0,-.041,z-.658,length,.087,.106);
  light(amber,0,-.091,z-.658,length-.49,.025,.036);
}

// Paired regulators for the service lines above the freight.
function regulators({box,drum,display,cable,light},z) {
  box(iron,0,-.028,2.06,1.36,.077,.782);
  box(black,0,-.07,2.06,1.24,.045,.689);
  display('pressure',0,-.094,2.248,1.11,.162);
  for (const s of sides) {
    const x = s*.314;
    // Inlet union, short flexible drop and a lockable supply selector.
    box(steel,x,-.107,z-.487,.125,.169,.191);
    drum(iron,x,-.121,z-.609,.052,.09,.052,half);
    cable([[x,-.121,z-.62],[x+s*.052,-.17,2.671],
      [x+s*.028,-.136,2.594],[x,-.104,2.471]],.03);
    drum(steel,x,-.104,2.48,.047,.126,.047,half);
    box(steel,s*.639,-.065,2.06,.042,.042,.714);
    drum(rib,x,-.109,1.94,.185,.052,.185);
    drum(black,x,-.143,1.94,.131,.046,.131);
    drum(oxide,x,-.17,1.94,.096,.042,.096);
    drum(iron,x,-.193,1.94,.067,.018,.067);
    box(steel,x,-.207,1.984,.019,.014,.088);
    for (let j=-4;j<=4;j++) {
      const a = j*.42;
      box(j===4?oxide:steel,x+.154*Math.sin(a),-.14,1.94+.154*Math.cos(a),.015,.014,.019);
    }
    light(ice,s*.044,-.097,1.949,.035,.01,.021);
  }
}

export function corridorWalls(mount,{corridor,panels}) {
  const {halfWidth:w,ceiling:z,minY} = corridor;
  const {start,pitch} = spacing(corridor);
  mount(0,minY).display('RECEIVING',0,-.075,z+1.025,3.074,.939);
  for (const s of sides) {
    const face = y => mount(s*w,y,0,-s*half);
    for (let i=0;i<=bays;i++) {
      const y = start+pitch*i;
      stanchion(face(y),z);
      if (i===bays) break;
      const cy = y+pitch/2, wall = face(cy);
      const {box,light,display,drum} = wall;
      services(wall,mount(s*(w-.098),cy).drum,pitch-.291,z);
      // Leave the lower rail off where cover is moored to the hull.
      const occupied = panels.some(p=>p.height<z && Math.abs(p.x-s*w)<=p.hx+.01 &&
        Math.abs(p.y-cy)<pitch/2+p.hy);
      if (occupied) {
        if (i===bays-1) regulators(wall,z);
        continue;
      }
      box(iron,0,-.04,.176,pitch-.31,.083,.234);
      box(black,0,-.091,.18,pitch-.53,.033,.115);
      light(amber,0,-.115,.18,pitch-.91,.019,.046);
      // Shield the strip against pallet impacts at floor level.
      for (const u of [-1,0,1]) box(rib,u,-.113,.18,.066,.043,.135);
      if (i===0 || i===bays-1) {
        box(black,0,-.021,1.928,2.72,.072,.781);
        display(i===0 ? 'FREIGHT' : 'RECEIVING',0,-.059,1.928,2.618,.678);
        for (const t of sides) {
          box(steel,0,-.045,1.928+t*.387,2.742,.058,.024);
          box(iron,t*1.336,-.066,1.928,.062,.05,.756);
          for (const h of [1.65,2.2]) drum(steel,t*1.336,-.094,h,.016,.014,.016);
        }
      } else {
        box(iron,0,-.027,1.819,1.38,.07,.815);
        box(black,0,-.068,1.819,1.273,.031,.74);
        display(s>0 ? i+1 : 1,0,-.085,1.819,1.18,.602);
        for (const side of sides) box(steel,side*.704,-.078,1.819,.061,.102,.771);
      }
    }
  }
}

// Paint the corridor directly onto the dented magnetic deck. Stencilling
// faces the boarding party, with X reversed for the approach down -Y.
export function corridorMarkings(c,corridor,paint) {
  const {halfWidth:w,minY,maxY} = corridor;
  const {start,pitch} = spacing(corridor);
  c.save();
  for (const s of sides) {
    const shadow=c.createLinearGradient(s*(w-.59),0,s*w,0);
    shadow.addColorStop(0,'#04111a00');
    shadow.addColorStop(.76,'#06101f59');
    shadow.addColorStop(1,'#020811df');
    c.fillStyle=shadow;
    c.fillRect(s*(w-.59),minY,s*.59,maxY-minY);
    c.fillStyle = paint;
    c.fillRect(s*(w-.67),minY,s*.108,maxY-minY);
    c.fillStyle = '#dde1d2';
    c.fillRect(s*(w-.757),minY,s*.036,maxY-minY);
    for (let i=0;i<2*(maxY-minY);i++) {
      c.fillRect(s*(w-.67),minY+i*.5,s*(i%2 ? .147 : .256),.035);
    }
  }
  for (let i=0;i<=bays;i++) {
    const y = start+i*pitch;
    const shade = c.createLinearGradient(0,y-.88,0,y+.88);
    shade.addColorStop(0,'#030d1800');
    shade.addColorStop(.5,'#030d1891');
    shade.addColorStop(1,'#030d1800');
    c.fillStyle = shade;
    c.fillRect(-w,y-.88,2*w,1.76);
  }
  c.translate(0,maxY-2.25);
  c.scale(-1,1);
  c.fillStyle = '#e9e6d3';
  c.textAlign = 'center';
  c.font = 'bold 0.74px sans-serif';
  c.fillText('D01',0,0,1.36);
  for (const s of sides) {
    c.fillStyle = '#19202b';
    c.fillRect(s*.88,-.46,s*1.51,.39);
    c.fillStyle = paint;
    for (let j=0;j<4;j++) {
      const x = s*(.905+j*.34);
      c.beginPath();
      c.moveTo(x,-.43);
      c.lineTo(x+s*.17,-.43);
      c.lineTo(x+s*.328,-.098);
      c.lineTo(x+s*.158,-.098);
      c.fill();
    }
  }
  c.restore();
}
