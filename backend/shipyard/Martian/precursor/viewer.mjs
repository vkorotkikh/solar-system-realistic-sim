import { makeStage } from './stage.mjs';
import { catalogue, byId } from './catalogue.mjs';

const $ = query => document.querySelector(query);
const pad = n => String(n).padStart(2,'0');
const categories = [...new Set(catalogue.map(m=>m.category))];
const dialog = $('dialog');
let stage, current, section, alternate, zoomed, lastSite='arcadia';
const select = id => {
  dialog.close();
  if (location.hash !== '#'+id) location.hash=id;
  else stage.home();
};
function element(tag, text) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function menuLink(item) {
  const link=element('a',item.title);
  link.href='#'+item.id;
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
    if (current.layout) {
      const items=new Set(current.layout.map(([id])=>id));
      content.append(element('h3','Hardware on site'),...[...items].map(id=>menuLink(byId.get(id))));
    }
    const help=element('p','Concept model • dimensions in metres. Drag to orbit, scroll or pinch to zoom. Download saves the displayed hardware as a GLB file.');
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
  $('#bay').hidden=!['carrier','utility'].includes(current.id) || alternate;
  $('#bay').textContent='Inspect bay';
  $('#pins').replaceChildren();
  $('#labels').hidden=!current.pins;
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
function show() {
  dialog.close();
  current=byId.get(location.hash.slice(1))??catalogue[0];
  alternate=false;
  section=catalogue.filter(m=>m.category===current.category);
  if (current.layout) lastSite=current.id;
  document.body.classList.toggle('field',!!current.layout);
  document.title=current.title+' · Mars Precursor';
  for (const b of document.querySelectorAll('nav button')) {
    if (b.textContent===current.category) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
  $('h1').textContent=current.title;
  const lines=current.id==='arcadia' ? ['39.8° N','202.1° E','−3,900 m'] : Object.values(current.stats).slice(0,2);
  $('#meta').replaceChildren(...lines.map(line=>element('span',line)));
  $('#brief span').textContent=current.layout?'Mission brief':'Specifications';
  $('#count').textContent=pad(section.indexOf(current)+1)+' / '+pad(section.length);
  render();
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
  alternate=current.phases ? (Number(alternate)+1)%current.phases.length : !alternate;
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
document.addEventListener('keydown',e=>{
  if (dialog.open || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key==='ArrowRight') step(1);
  if (e.key==='ArrowLeft') step(-1);
  if (e.key==='Home') $('#reset').click();
  if (e.key==='Escape' && !document.fullscreenElement && !current.layout) select(lastSite);
});
try {
  stage=makeStage($('#viewport'),select);
  show();
  window.addEventListener('hashchange',show);
  $('#loading').hidden=true;
  $('#ui').hidden=false;
} catch (err) {
  $('#loading').textContent='The 3D explorer needs a browser with WebGL 2 enabled.';
  throw err;
}
