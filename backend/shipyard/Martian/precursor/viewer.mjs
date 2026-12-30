import { tray, cargoKg } from './manifest.mjs';
import { chapterAt, chapters, duration } from './sequence.mjs';
import { makeStage } from './stage.mjs';
import { catalogue, byId } from './catalogue.mjs';

const $ = query => document.querySelector(query);
const pad = n => String(n).padStart(2,'0');
const categories = [...new Set(catalogue.map(m=>m.category))];
const dialog = $('dialog');
let stage, current, section, alternate, zoomed, lastSite='arcadia';
// A gallery query describes only its pictured model. Do not carry it to the next one.
const modelLink = id => location.href.split(/[?#]/,1)[0]+'#'+id;
$('.brand').href=modelLink('arcadia');
const select = id => {
  dialog.close();
  if (location.hash !== '#'+id) location.href=modelLink(id);
  else $('#reset').click();
};
function element(tag, text) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function menuLink(item) {
  const link=element('a',item.title);
  link.href=modelLink(item.id);
  link.append(element('small',item.code+'  ↗'));
  if (item===current) link.setAttribute('aria-current','true');
  link.onclick=()=>dialog.close();
  return link;
}
function openPanel(list) {
  $('#kind').textContent=list?'Shipyard':current.role;
  $('#heading').textContent=list?'Model library':current.title;
  const content=$('#contents');
  content.replaceChildren();
  if (list) {
    for (const name of categories) {
      content.append(element('h3',name));
      content.append(...catalogue.filter(item=>item.category===name).map(menuLink));
    }
  } else {
    const stats=document.createElement('dl');
    for (const [k,v] of Object.entries(current.stats)) {
      const row=document.createElement('div');
      row.append(element('dt',k),element('dd',v));
      stats.append(row);
    }
    content.append(element('p',current.summary),stats);
    if (current.id==='arcadia' || current.id==='lander') {
      content.append(element('h3','T1 · First equipment lander'));
      const cargo=element('dl','');
      for (const {name,count,kg} of tray) {
        const row=element('div','');
        row.append(element('dt',2*count+' × '+name),element('dd',2*count*kg+' kg'));
        cargo.append(row);
      }
      content.append(cargo,element('p','Two '+cargoKg/2+' kg trays. The separate 460 kg of fixed equipment includes the lifts, wings and startup batteries. The full-size survey rovers fly earlier.'));
    }
    if (current.layout?.length) {
      const items=new Set(current.layout.map(([id])=>id));
      content.append(element('h3','Hardware on site'),...[...items].map(id=>menuLink(byId.get(id))));
    }
    const help=element('p',current.terrain
      ? 'This generated landscape illustrates a candidate site. Drag to orbit, pinch or scroll to zoom and press Home to reset.'
      : 'Concept model • dimensions in metres. Drag to orbit, scroll or pinch to zoom. Download saves the displayed hardware as a GLB file.');
    help.className='help';content.append(help);
  }
  dialog.showModal();
  dialog.scrollTop=0;
}

for (const category of categories) {
  const button=element('button',category);
  button.onclick=()=>{
    if (current.category===category) openPanel(true);
    else select(category==='Surface'?lastSite:catalogue.find(m=>m.category===category).id);
  };
  $('nav').append(button);
}

function render() {
  zoomed=false;
  stage.load(current,alternate);
  const phase = current.phases?.[Number(alternate)];
  $('#role').textContent=current.code+'  /  '+(phase?.role??current.role);
  $('#action').hidden=!current.actions && !phase;
  if (phase) $('#action').textContent=phase.action;
  if (current.actions) $('#action').textContent=current.actions[Number(alternate)];
  $('#demo').hidden=!current.layout || !!current.terrain;
  $('#wire').hidden=$('#download').hidden=!!current.terrain;
  $('#photo').hidden=!current.terrain;
  if (current.terrain) $('#photo').href='views/'+current.id+'.jpg';
  $('#bay').hidden=!['carrier','utility'].includes(current.id) || alternate;
  $('#bay').textContent='Inspect bay';
  $('#pins').replaceChildren();
  $('#labels').hidden=!current.pins?.length;
  for (const id of phase?.pins??current.pins??[]) {
    const item=byId.get(id);
    const button=document.createElement('button');
    button.className='pin';
    button.append(element('span',item.title));
    button.setAttribute('aria-label','Inspect '+item.title);
    button.onclick=()=>select(id);
    $('#pins').append(button);
    stage.pin(button,id);
  }
}
function show(options) {
  stopFilm();
  dialog.close();
  current=byId.get(location.hash.slice(1))??catalogue[0];
  const state=Number(options?.get('state'));
  const states=current.phases??current.actions;
  alternate=Number.isInteger(state) && state>0 && state<states?.length ? state : 0;
  section=catalogue.filter(m=>m.category===current.category);
  if (current.layout?.length) lastSite=current.id;
  document.body.classList.toggle('field',!!current.layout);
  document.title=current.title+' · Mars Precursor';
  for (const b of document.querySelectorAll('nav button')) {
    if (b.textContent===current.category) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
  $('h1').textContent=current.title;
  const lines=current.id==='arcadia' ? ['39.8° N','202.1° E','−3,900 m'] : Object.values(current.stats).slice(0,2);
  $('#meta').replaceChildren(...lines.map(line=>element('span',line)));
  $('#brief span').textContent=current.terrain?'Field notes':current.layout?'Mission brief':'Specifications';
  $('#count').textContent=pad(section.indexOf(current)+1)+' / '+pad(section.length);
  render();
  if (options?.has('bay') && !$('#bay').hidden) $('#bay').click();
}
function step(d) {
  select(section[(section.indexOf(current)+d+section.length)%section.length].id);
}
$('#prev').onclick=()=>step(-1);
$('#next').onclick=()=>step(1);
$('#list').onclick=()=>openPanel(true);
$('#brief').onclick=()=>openPanel(false);
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.clientX<dialog.getBoundingClientRect().left)dialog.close()};
$('#action').onclick=()=>{
  alternate=(Number(alternate)+1)%(current.phases??current.actions).length;
  render();
};
$('#bay').onclick=()=>{
  zoomed=!zoomed;
  stage.home(zoomed);
  $('#bay').textContent=zoomed?'Full ship':'Inspect bay';
};
$('#reset').onclick=()=>{
  zoomed=false;
  stage.home();
  $('#bay').textContent='Inspect bay';
};
function press(button) {
  const enabled=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',String(enabled));
  return enabled;
}
$('#labels').onclick=e=>{$('#pins').hidden=!press(e.currentTarget)};
$('#wire').onclick=e=>stage.wire(press(e.currentTarget));
$('#fullscreen').hidden=!document.fullscreenEnabled;
$('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.onfullscreenchange=()=>{
  const btn=$('#fullscreen');
  btn.title=btn.ariaLabel=document.fullscreenElement?'Exit full screen':'Full screen';
};
$('#download').onclick=async()=>{
  $('#download').disabled=true;
  const message=$('#notice');
  message.hidden=false;message.textContent='Preparing GLB…';
  try {
    await stage.download();
    message.hidden=true;
  } catch (err) {
    console.error(err);
    message.textContent='Could not export this model. Please retry.';
    setTimeout(()=>message.hidden=true,5000);
  } finally { $('#download').disabled=false; }
};
const panel=$('#film'), slider=$('#scrub'), toggle=$('#toggle');
slider.max=duration;
let frame=0, last=0, seconds=0;
function stamp(t) { return Math.floor(t/60)+':'+pad(Math.floor(t%60)); }
function seek(t) {
  seconds=Math.min(duration,Math.max(0,t));
  const shot=stage.seek(seconds);
  $('#scene').textContent='Mars Precursor  /  '+pad(chapterAt(seconds)+1)+' of '+pad(chapters.length);
  $('#shot').textContent=shot.title;
  $('#caption').textContent=shot.caption;
  slider.value=seconds;
  slider.setAttribute('aria-valuetext',stamp(seconds)+' · '+shot.title);
  $('#elapsed').textContent=stamp(seconds)+' / '+stamp(duration);
  if(seconds>=duration) pause();
  else toggle.textContent=frame?'Pause':'Play';
}
function pause(){
  cancelAnimationFrame(frame);
  frame=0;
  toggle.textContent=seconds===duration?'Replay':'Play';
}
function play(){
  if(seconds===duration) seek(0);
  toggle.textContent='Pause';
  last=performance.now();
  const tick=now=>{
    frame=requestAnimationFrame(tick);
    seek(seconds+Math.min(.35,Math.max(0,(now-last)/1000)));
    last=now;
  };
  frame=requestAnimationFrame(tick);
}
function stopFilm(){
  pause();
  document.body.classList.remove('playing');
  panel.hidden=true;
}
function openFilm(time=0,paused=false) {
  if ($('#wire').getAttribute('aria-pressed')==='true') $('#wire').click();
  document.body.classList.add('playing');
  panel.hidden=false;
  seek(time);
  if(!paused) play();
  toggle.focus({preventScroll:true});
}
$('#demo').onclick=()=>openFilm();
toggle.onclick=()=>frame?pause():play();
slider.oninput=()=>{pause();seek(Number(slider.value));};
$('#exit').onclick=()=>{
  stopFilm();
  render();
  $('#demo').focus();
};
document.addEventListener('visibilitychange',()=>{if (document.hidden && frame) pause();});
document.addEventListener('keydown',e=>{
  if (dialog.open || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
  if (!panel.hidden) {
    if(e.key==='Escape') $('#exit').click();
    if(e.code==='Space' && e.target.tagName!=='BUTTON'){e.preventDefault();toggle.click();}
    if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
      e.preventDefault();pause();seek(seconds+(e.key==='ArrowRight'?1:-1));
    }
    return;
  }
  if (e.key==='ArrowRight') step(1);
  if (e.key==='ArrowLeft') step(-1);
  if (e.key==='Home') $('#reset').click();
  if (e.key==='Escape' && !document.fullscreenElement && !current.layout) select(lastSite);
});
function unavailable() {
  pause();
  $('#loading').hidden=$('#ui').hidden=true;
  $('#fallback').hidden=false;
}
try {
  const params=new URLSearchParams(location.search);
  $('#loading').textContent='Preparing the Mars model…';
  stage=makeStage($('#viewport'),select);
  $('#viewport').addEventListener('webglcontextlost',unavailable);
  show(params);
  window.addEventListener('hashchange',()=>show(new URLSearchParams(location.search)));
  $('#loading').hidden=true;
  $('#ui').hidden=false;
  if (params.has('demo') && current.layout?.length) {
    const time=Number(params.get('demo'));
    openFilm(Number.isFinite(time)?time:0,params.has('paused'));
  }
} catch (err) {
  unavailable();
  throw err;
}
