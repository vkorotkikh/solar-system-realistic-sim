import * as T from 'three';

// Marker centres follow the actual housings. Let the depth buffer hide the far side.
const groups = {
  'pdc-cyan':   ['Four-sided', '#0ff5f7'],
  'pdc-pink':   ['Aft', '#ff25d2'],
  'pdc-red':    ['Bilateral', '#ff4235'],
  'pdc-forward':['Shoulder shielding', '#73f696'],
  'pdc-bow':    ['Bow pair', '#ad8cff'],
  'pdc-yellow': ['Single ventral', '#ffed27'],
};

function markerMaterial(color) {
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.arc(32,32,27,0,2*Math.PI);
  ctx.fill();
  ctx.lineWidth=6;
  ctx.strokeStyle='#061019';
  ctx.stroke();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.SpriteMaterial({map, toneMapped:false, depthWrite:false});
}

export function forwardPart(key) {
  return key==='pdc-bow' || key==='pdc-forward' || key.startsWith('pdc-support-');
}

export function mountLayout(meshes, element, length, spec) {
  const camera = new T.OrthographicCamera(-1,1,1,-1,1,3000);
  const markers = new T.Group();
  const sets = Object.entries(groups).map(([key,[name,color]])=>{
    const row=document.createElement('li');
    row.style.setProperty('--dot',color);
    const count=document.createElement('b');
    row.append(document.createElement('i'),name,count);
    element.append(row);
    const material=markerMaterial(color);
    const mounts=meshes.filter(m=>m.userData.key===key);
    for (const m of mounts) {
      const dot = new T.Sprite(material);
      const lift=spec.pivotM+spec.podRiseM+spec.podHeightM/2+.25;
      const offset = key==='pdc-pink' ? new T.Vector3(0,0,-lift) : new T.Vector3(lift,0,0);
      dot.position.copy(offset.applyQuaternion(m.quaternion)).add(m.position);
      dot.userData.mount=m;
      dot.userData.anchor=dot.position.clone();
      if (key==='pdc-forward') {
        const neighbour=mounts.find(other => other!==m && other.quaternion.equals(m.quaternion));
        if (neighbour) dot.userData.gap=m.position.clone().sub(neighbour.position);
      }
      markers.add(dot);
    }
    return {key,mounts,count};
  });

  function refresh(active,standard,forward) {
    markers.visible=active;
    for(const dot of markers.children){
      const m=dot.userData.mount;
      dot.visible=m.visible;
    }
    let total=0;
    for(const {key,mounts,count} of sets){
      const n=(key==='pdc-yellow' && !standard) || (forwardPart(key) && !forward) ? 0 : mounts.length;
      count.textContent=String(n);
      total+=n;
    }
    return total;
  }

  function position(ship,angle,w,h,compact) {
    const detail = {
      'bow-pair': {eye:[.14,.37,1],center:[0,13,537],height:40,width:68},
      shoulder: {eye:[1,.1,.87],center:[40,0,383],height:65,width:65},
    }[angle];
    const end=angle==='aft'||angle==='forward'||!!detail;
    const eyes={ventral:[0,0,1],starboard:[-1,0,0],quarter:[-1,0,1],aft:[0,0,-1],forward:[0,0,1]};
    ship.rotation.set(end ? 0 : -Math.PI/2,0,0);
    ship.position.set(0,end ? 0 : -length/2,end ? -length/2 : 0);
    if (detail) ship.position.set(...detail.center).negate();
    const side=compact ? 0 : 275, bottom=compact ? element.parentElement.offsetHeight+18 : 0;
    const height=Math.max(1,h-bottom);
    const scale=Math.max((detail?.height ?? (end ? 232 : length*1.105))/height,
      (detail?.width ?? (end ? 232 : 276))/(w-side));
    const cy=-bottom/2;
    camera.zoom=1;
    camera.left=(-w/2-side/2)*scale;
    camera.right=(w/2-side/2)*scale;
    camera.top=(h/2+cy)*scale;
    camera.bottom=(-h/2+cy)*scale;
    camera.position.set(...(detail?.eye ?? eyes[angle])).setLength(800);
    camera.updateProjectionMatrix();
    const size=scale*(detail ? 17 : compact ? 10 : 14);
    for (const dot of markers.children) {
      const {anchor, gap, mount}=dot.userData;
      dot.scale.setScalar(size);
      dot.position.copy(anchor);
      if (angle==='forward' && mount.userData.key!=='pdc-pink') {
        // Keep the colour in front of each barrel when looking down it.
        dot.position.z+=spec.muzzleM;
        // Separate the two dots along the plate edge on narrow screens.
        if (gap) dot.position.addScaledVector(gap,Math.max(0,size/gap.length()-1)/2);
      }
    }
  }
  return {camera, markers, refresh, position};
}
