import * as T from 'three';
import { inspectionMount } from './pdcDetail.mjs';

// Local pedestal X points up, barrel Z projects to the left of the screen.
const upright = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  new T.Vector3(0,1,0), new T.Vector3(0,0,-1), new T.Vector3(-1,0,0)
));
const cameras = {
  profile: [[.42,.05,1], 4.7, 3.03],
  front: [[-1,.53,-.56], 4.54, 3.06],
  rear: [[1,.27,.63], 4.5, 3.05],
  wide: [[.46,.45,1], 16, 10]
};

export function pdcView(ship, markers, spec, show, render) {
  const $ = id => document.getElementById(id);
  const sites = markers.children.map(dot => dot.userData.mount);
  const station = $('station'), angle = $('mount-view'), burst = $('burst'), slow = $('slow');
  for (const m of sites) {
    const number = m.name.split('-').pop().padStart(2, '0');
    const group = m.userData.label.replace(/ mounts?$/i,'');
    station.add(new Option(group + ' ' + number + ' · ' + Math.round(m.position.z) + ' m', m.name));
  }
  $('caliber').textContent=spec.caliberMm+' mm';
  station.value = 'pdc-bow-1';
  let detail, previous, elapsed = 0, firing = false;
  function stop() {
    previous = undefined;
    elapsed = 0;
    firing = false;
    burst.textContent = 'Fire burst';
    detail?.pose(0);
  }
  burst.onclick = () => {
    if (firing) stop();
    else {
      firing = true;
      burst.textContent = 'Stop';
    }
    render();
  };
  slow.onclick = () => slow.setAttribute('aria-pressed',slow.getAttribute('aria-pressed')!=='true');
  station.onchange = angle.onchange = () => show('pdc-close');
  $('map-back').onclick = () => show('pdc');
  // The two detail maps open on a matching turret. Direct marker taps
  // select their exact station independently of the current camera.
  $('layout').querySelector('[data-view="pdc-close"]').addEventListener('click', () => {
    const group = {shoulder:'pdc-forward', 'bow-pair':'pdc-bow'}[$('angle').value];
    if (group && sites[station.selectedIndex]?.userData.key !== group) station.value = group + '-1';
  }, {capture:true});

  function reset(active) {
    stop();
    if (detail) detail.root.visible = active;
    if (!active) return;
    sites.forEach((site,i)=>{
      const option = station.options[i];
      option.hidden = option.disabled = !site.visible;
    });
    if (!sites[station.selectedIndex]?.visible) station.value = 'pdc-cyan-8';
    if (!detail) {
      detail = inspectionMount(sites[0],spec);
      ship.add(detail.root);
    }
    const selected = sites[station.selectedIndex];
    selected.visible = false;
    detail.root.position.copy(selected.position);
    detail.root.quaternion.copy(selected.quaternion);
    if (selected.userData.key==='pdc-pink') detail.root.rotateY(Math.PI/2);
  }

  function position(camera,w,h) {
    const {root} = detail;
    ship.quaternion.copy(upright).multiply(root.quaternion.clone().invert());
    ship.position.copy(root.position).applyQuaternion(ship.quaternion).negate();
    ship.position.add(new T.Vector3(.37,-spec.pivotM+.17,0));
    const [base,width,height] = cameras[angle.value];
    const key = sites[station.selectedIndex].userData.key;
    const wide = angle.value==='wide';
    // Keep narrow screens inside the clearance to the adjacent cowl and bell.
    const limit = wide ? 22 : 6;
    let eye = [...base];
    if (key==='pdc-forward') {
      // Look from the free side of each pair. Camera Z is the opposite
      // of the pedestal's Y, along the edge of the shielding plate.
      const {gap} = markers.children[station.selectedIndex].userData;
      if (gap) {
        const edge = new T.Vector3(0,-1,0).applyQuaternion(root.quaternion);
        eye[2] = Math.sign(edge.dot(gap))*Math.abs(eye[2]);
      }
      if (wide) eye = [-.8,.8,eye[2]];
    } else if (key==='pdc-pink') {
      // Rise over the rim of the adjacent drive.
      if (angle.value==='rear') eye=[1,1.1,.68];
      if (wide) eye=[-.56,.81,1];
    }
    const top = $('pdc-close').offsetHeight + 22;
    const avail = Math.max(h-top-24, h*.48);
    const scale = Math.max(height/avail,width/w);
    const distance = scale*h/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
    camera.zoom = Math.min(1,limit/distance);
    camera.setViewOffset(w,h,0,(24-top)/2,w,h);
    camera.position.set(...eye).setLength(distance*camera.zoom);
  }
  function tick(time) {
    if (!firing) return false;
    elapsed += (time - (previous ?? time)) * (slow.getAttribute('aria-pressed')==='true' ? .00025 : .001);
    previous = time;
    if (!detail.pose(elapsed)) stop();
    return firing;
  }
  function pick(ray,hit) {
    // Adjacent markers can share a tap on small displays. Among visible
    // sprites pick the one whose centre is nearest to the pointer.
    const taps = ray.intersectObjects(markers.children.filter(m=>m.visible),false);
    const center = new T.Vector2(.5,.5);
    const marker = taps.filter(m=>!hit || m.distance <= hit.distance+2)
      .sort((a,b)=>a.uv.distanceToSquared(center)-b.uv.distanceToSquared(center))[0];
    if (!marker) return false;
    station.value = marker.object.userData.mount.name;
    show('pdc-close');
    return true;
  }
  return {reset, position, tick, pick, get root(){ return detail?.root; }};
}
