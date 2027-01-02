// Deck 01. The boarding collar interrupts the aft wall of a passage running
// across the ship. Reuse the hull batches, compartment atlas and deck canvas.
const sides = [-1,1], half = Math.PI/2;
const black = 0x101822, iron = 0x2f3e4e, rib = 0x57697a, steel = 0x9facb1;
const amber = 0xffb253, ice = 0xd9f5ff;
const doors = [
  {side:-1,label:'MAINTENANCE',coat:0xe69637,signal:amber},
  {side:1,label:'PLANNING',coat:0x589bd0,signal:0x77cdff},
];
const axis = 10.4, radius = 2.4, bays = 8;
export { doors as corridorDoors, axis as doorAxis };

// A removable cage protects twin light strips along each traffic lane.
function luminaire(frame,lamps,halos,lights,x,y,z,length) {
  frame.push([iron,x,y,z+.22,length+.28,.66,.31],
    [steel,x,y,z+.174,length+.17,.54,.093],
    [black,x,y,z+.112,length+.12,.48,.066]);
  for (const s of sides) {
    lamps.push([ice,x,y+s*.093,z+.076,length,.17,.06]);
    frame.push([rib,x,y+s*.236,z+.083,length+.21,.038,.142],
      [rib,x+s*(length/2+.073),y,z+.079,.124,.456,.14]);
  }
  for (let i=-3;i<=3;i++) frame.push([iron,x+i*length/7,y,z+.024,.027,.474,.033]);
  halos.push([0x748b9d,x,y,z-.015,length+.84,1.75,1,0,Math.PI]);
  lights.push([x,y]);
}

function roof(corridor,deckTop,frame,lamps,halos,lights) {
  const {halfWidth:w,minY,maxY,ceiling:z} = corridor;
  const mid = (minY+maxY)/2, span = maxY-minY, pitch = 2*w/bays;
  // Continuous dark backing above the removable sections. Keep every
  // solid at or above the trace plane, even in the middle of the passage.
  const lid = z+.36;
  frame.push([black,0,mid,(deckTop+lid)/2,2*w,span,deckTop-lid],
    [iron,0,maxY+.063,z+.19,2*w,.147,.38]);
  for (let i=0;i<bays;i++) {
    const x = -w+pitch*(i+.5), width = pitch-.32;
    if (i) {
      const u = x-pitch/2;
      frame.push([iron,u,mid,z+.19,.21,span,.38],
        [steel,u,mid,z+.047,.29,span,.054],
        [black,u,mid,z+.016,.119,span,.031]);
    }
    // Between the transverse frames a cable trunk flanks each side of
    // the vented centre panels. Sloping access covers meet the wall ribs.
    for (const s of sides) {
      const at = offset => mid+s*offset;
      frame.push([rib,x,at(2.67),z+.212,width,1.09,.077,0,-s*.29],
        [iron,x,at(2.67),z+.177,width-.096,.889,.056,0,-s*.29],
        [steel,x,at(2.321),z+.242,width-.187,.044,.026,0,-s*.29],
        [rib,x,at(2.093),z+.213,width,.09,.317],
        [rib,x,at(1.091),z+.196,width,.197,.349],
        [iron,x,at(1.091),z+.026,width,.114,.044],
        [steel,x,at(1.091),z+.005,width-.068,.041,.009]);
      const u = x+s*width*.25;
      frame.push([rib,u,mid,z+.308,width*.5-.036,1.93,.126],
        [iron,u,mid,z+.23,width*.5-.141,1.82,.086],
        [black,u,mid,z+.168,1.31,1.08,.057]);
      for (let j=-4;j<=4;j++) {
        frame.push([rib,u,mid+.113*j,z+.118,1.265,.063,.092,0,.42]);
      }
      luminaire(frame,lamps,halos,lights,x,at(1.59),z,width-.72);
    }
  }
}

// The pod supplies the clamps and torn alloy to either side of the cut.
// Overlap its outer lip, then tile the hull all the way to both end walls.
function aftWall(frame,lamps,{halfWidth:w,maxY:y,ceiling:z},{side:s,coat,signal}) {
  const lip = 2.79, width = w-lip, count = 5, pitch = width/count;
  frame.push([black,s*(lip+width/2),y+.088,z/2,width+.075,.17,z]);
  for (let i=0;i<count;i++) {
    const x = s*(lip+(i+.5)*pitch);
    frame.push([iron,x,y-.01,z/2,pitch-.046,.05,z-.03],
      [black,x,y-.043,.501,pitch-.156,.036,.756],
      [rib,x,y-.047,2.988,pitch-.14,.06,.78],
      [iron,x,y-.078,2.984,pitch-.25,.04,.628],
      [coat,x,y-.104,2.852,pitch-.253,.026,.16],
      [steel,x,y-.103,2.715,pitch-.253,.024,.032]);
    // Lapped impact plates with two catches in each recessed seam.
    for (const t of sides) {
      const u = x+t*pitch*.24;
      frame.push([rib,u,y-.054,1.718,pitch*.47,.075,1.58],
        [i%2 ? 0x425565 : 0x4b6172,u,y-.093,1.718,pitch*.47-.083,.041,1.482],
        [black,u,y-.116,1.126,.329,.026,.089],
        [steel,u,y-.127,1.141,.268,.02,.023]);
      for (const h of [1.235,2.237]) {
        frame.push([iron,x+t*.094,y-.11,h,.158,.046,.163],
          [steel,x+t*.088,y-.137,h,.119,.023,.042]);
      }
    }
    for (let j=0;j<6;j++) {
      frame.push([rib,x,y-.071,.299+j*.084,pitch-.298,.083,.038,0,.33]);
    }
    const post = s*(lip+i*pitch);
    frame.push([iron,post,y-.056,z/2,.146,.158,z],
      [steel,post,y-.132,z/2,.058,.039,z-.176],
      [black,post,y-.155,.476,.143,.045,.354]);
    lamps.push([signal,post,y-.181,.476,.079,.013,.243]);
    // An insulated grab bar on alternating panels.
    if (i%2) {
      const u = x+s*pitch*.26;
      frame.push([black,u,y-.113,1.753,.175,.036,.819],
        [steel,u,y-.164,1.753,.038,.046,.611],
        [iron,u,y-.169,1.753,.053,.059,.447]);
      for (const t of sides) {
        frame.push([rib,u,y-.141,1.753+t*.324,.149,.116,.072],
          [coat,u,y-.193,1.753+t*.324,.105,.031,.058]);
      }
    }
  }
}

// The far face is visible on looking back from the operations deck.
// Seat the shutter in a recessed track above the full 4.8 m opening.
function header(frame,lamps,{minY,ceiling:z},deckTop,{side,coat,signal}) {
  const x = side*axis, w = radius*2, h = deckTop-z;
  frame.push([iron,x,minY/2,z+h/2+.033,w,minY,h-.066],
    [black,x,minY+.198,z+.218,w,.42,.324],
    [rib,x,-.039,z+h/2,w-.047,.098,h-.053],
    [iron,x,-.093,z+h/2,w-.218,.046,h-.198],
    [black,x,-.123,z+1.302,w-.431,.026,1.036],
    [coat,x,-.135,z+.513,w-.209,.041,.208],
    [steel,x,-.129,z+.321,w-.209,.041,.047]);
  for (let i=-3;i<=3;i++) frame.push([rib,x,-.147,z+1.302+i*.135,w-.537,.082,.056,0,.36]);
  for (const s of sides) {
    frame.push([steel,x,.2+s*.131,z+.041,w-.06,.066,.082]);
    for (let j=0;j<3;j++) {
      lamps.push([signal,x+s*(1.39+j*.16),minY+.201,z+.038,.112,.283,.065]);
    }
  }
  lamps.push([signal,x,minY+.201,z+.038,w-2.29,.074,.065]);
}

export function corridorOverhead(corridor,deckTop,frame,lamps,halos,lights) {
  roof(corridor,deckTop,frame,lamps,halos,lights);
  for (const door of doors) {
    aftWall(frame,lamps,corridor,door);
    header(frame,lamps,corridor,deckTop,door);
  }
}

function stanchion({box,light,drum,cable},z,coat,signal) {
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
    box(coat,0,-.172,1.46+s*.336,.095,.061,.052);
  }
  box(coat,0,-.172,2.559,.25,.063,.42);
  for (let i=0;i<4;i++) box(black,0,-.205,2.447+.072*i,.167,.032,.031,.45);
  box(steel,0,-.157,.438,.161,.068,.204);
  light(signal,0,-.191,.438,.111,.016,.119);
}

function sign({box,display},label,width) {
  const z = 2.145, h = width*.34;
  box(black,0,-.021,z,width+.141,.055,h+.126);
  display(label,0,-.051,z,width,h);
  for (const s of sides) {
    box(steel,0,-.046,z+s*(h/2+.034),width+.113,.028,.026);
    box(iron,s*(width/2+.024),-.058,z,.053,.033,h+.073);
  }
}

// A rotated mount lets the usual hinge tilt run across the sign face.
// Point outboard on the forward bulkhead and toward -Y on both end walls.
function arrows({box},{light},direction,signal) {
  box(iron,0,-.028,2.145,1.068,.067,.965);
  box(black,0,-.057,2.145,1.011,.031,.902);
  for (const s of sides) {
    box(steel,0,-.062,2.145+s*.45,1.03,.026,.019);
    for (const t of sides) {
      light(signal,0,s*.211,2.145+t*.15,.036,.486,.106,-direction*t*.858);
    }
  }
}

export function corridorWalls(mount,{corridor}) {
  const {halfWidth:w,ceiling:z,minY,maxY} = corridor;
  const mid = (minY+maxY)/2;
  const forward = x => mount(x,minY,0,Math.PI);
  sign(forward(0),'COMMAND SUPPORT',3.35);
  for (const {side:s,label,coat,signal} of doors) {
    const x = s*axis;
    for (const t of sides) {
      stanchion(forward(x+t*(radius+.213)),z,coat,signal);
    }
    sign(forward(s*(axis+radius+w)/2),label,2.86);
    arrows(forward(s*2.343),mount(s*2.343,minY+.087,0,-half),s,signal);
    sign(mount(s*w,mid+.52,0,-s*half),'LIFT',2.51);
    arrows(mount(s*w,mid-1.394,0,-s*half),mount(s*(w-.087),mid-1.394),-1,signal);
    for (const [a,b] of [[.12,axis-radius-.441],[axis+radius+.441,w-.087]]) {
      const {box,light} = forward(s*(a+b)/2);
      const width = b-a;
      box(iron,0,-.033,.921,width,.072,.306);
      box(coat,0,-.071,.946,width,.027,.147);
      box(steel,0,-.072,.834,width,.026,.024);
      box(black,0,-.029,.214,width,.065,.133);
      light(signal,0,-.068,.215,width-.32,.024,.045);
    }
  }
}

function chevron(c,x,y) {
  c.beginPath();
  c.moveTo(x-.24,y-.39);
  c.lineTo(x+.09,y-.39);
  c.lineTo(x+.417,y);
  c.lineTo(x+.09,y+.39);
  c.lineTo(x-.24,y+.39);
  c.lineTo(x+.087,y);
  c.fill();
}

// Every support-deck door has the same steel tread, cut to its own sill.
export function threshold(c,x,y,w,d) {
  const left = x-w/2;
  c.fillStyle = '#17212b';
  c.fillRect(left,y-d/2,w,d);
  c.fillStyle = '#818d94';
  c.fillRect(left,y-d*.394,w,d*.788);
  c.fillStyle = '#303f4b';
  for (let u=.08;u<w-.06;u+=.15) c.fillRect(left+u,y-d*.32,.048,d*.64);
}

export function strokeRoute(c,coat) {
  c.strokeStyle = '#13212d88';
  c.lineWidth = .34;
  c.stroke();
  c.strokeStyle = '#'+coat.toString(16);
  c.lineWidth = .24;
  c.stroke();
}

export function corridorMarkings(c,{halfWidth:w,minY,maxY},paint) {
  c.save();
  // Transverse seams sit in the shadow of each overhead frame.
  for (let i=0;i<=bays;i++) {
    const x = -w+2*w*i/bays;
    const shade = c.createLinearGradient(x-.74,0,x+.74,0);
    shade.addColorStop(0,'#030d1800');
    shade.addColorStop(.5,'#030d1873');
    shade.addColorStop(1,'#030d1800');
    c.fillStyle = shade;
    c.fillRect(x-.74,minY,1.48,maxY-minY);
  }
  for (const {side,coat} of doors) {
    c.save();
    c.scale(side,1);
    // Keep clear of the armoured uprights. Match the two lift paths
    // painted on the inner deck exactly at the forward sill (Y = 0).
    threshold(c,axis,minY/2,2*radius,minY);
    c.beginPath();
    c.moveTo(.33,1.7);
    c.lineTo(axis-.66,1.7);
    c.lineTo(axis,1.04);
    c.lineTo(axis,0);
    strokeRoute(c,coat);
    c.fillStyle = '#e9e6d3';
    for (const x of [2.95,3.57,7.14,7.76]) chevron(c,x,1.7);
    for (const x of [3.19,3.81]) chevron(c,x,maxY-1.107);
    c.fillStyle = paint;
    c.fillRect(2.9,maxY-.56,w-2.9,.097);
    c.fillRect(w-.49,minY,.091,maxY-minY-.56);
    for (let i=0;i<27;i++) {
      c.fillStyle = '#dde1d2';
      c.fillRect(3.08+i*.5,maxY-.463,.045,i%2 ? .107 : .23);
    }
    c.restore();
  }
  c.translate(0,maxY-1.03);
  c.scale(-1,1);
  c.fillStyle = '#e9e6d3';
  c.textAlign = 'center';
  c.font = 'bold 0.74px sans-serif';
  c.fillText('D01',0,0,1.36);
  c.restore();
}
